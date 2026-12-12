// video-exporter.js — WebCodecs（ブラウザ内蔵の高速動画変換エンジン）＋ mp4-muxer で外部通信ゼロのMP4動画を書き出すモジュール（未対応ブラウザ時は MediaRecorder へ安全切替）

import { ArrayBufferTarget, Muxer } from "../vendor/mp4-muxer.mjs";

/**
 * 現在のブラウザが WebCodecs（VideoEncoder + AudioEncoder）による MP4 直出しに対応しているか調べる。
 * width: 動画幅px, height: 動画高さpx → 戻り値: Promise<{ supported, videoCodec, hasAudioEncoder, modeLabel }>
 */
export async function checkVideoExportSupport(width = 1080, height = 1080) {
  const hasVideoEncoder = typeof VideoEncoder !== "undefined" && typeof VideoFrame !== "undefined";
  const hasAudioEncoder = typeof AudioEncoder !== "undefined" && typeof AudioData !== "undefined";

  if (!hasVideoEncoder) {
    return {
      supported: false,
      videoCodec: null,
      hasAudioEncoder: false,
      modeLabel: "MediaRecorder フォールバック（PC Chrome / Edge / 最新Safari 推奨）"
    };
  }

  // H.264 の標準プロファイル（avc1.42001f / 4d001f）と高解像度用レベルを順にチェックする
  const candidates = [
    "avc1.4d001f",
    "avc1.42001f",
    "avc1.4d002a",
    "avc1.42002a",
    "avc1.640028"
  ];

  let selectedCodec = null;
  for (const codec of candidates) {
    try {
      const check = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate: 4_500_000,
        framerate: 30
      });
      if (check?.supported) {
        selectedCodec = codec;
        break;
      }
    } catch {
      // 非対応コーデック候補は次の候補へ進む
    }
  }

  let audioSupported = false;
  if (hasAudioEncoder) {
    try {
      const aCheck = await AudioEncoder.isConfigSupported({
        codec: "mp4a.40.2",
        numberOfChannels: 1,
        sampleRate: 48000,
        bitrate: 128_000
      });
      audioSupported = Boolean(aCheck?.supported);
    } catch {
      audioSupported = false;
    }
  }

  if (!selectedCodec) {
    return {
      supported: false,
      videoCodec: null,
      hasAudioEncoder: audioSupported,
      modeLabel: "MediaRecorder フォールバック（H.264 エンコーダ未対応環境）"
    };
  }

  return {
    supported: true,
    videoCodec: selectedCodec,
    hasAudioEncoder: audioSupported,
    modeLabel: audioSupported
      ? `WebCodecs 高速 MP4（H.264 ${selectedCodec} ＋ AAC）`
      : `WebCodecs MP4（映像 H.264 ${selectedCodec}）`
  };
}

/**
 * 1コマずつオフラインで描画・エンコードして、X / Threads / iPhone で再生しやすい MP4 ファイルを生成する。
 * options: { width, height, fps, durationSec, channels, sampleRate, renderFrameFn, onProgress } → 戻り値: Promise<{ blob, extension, mimeType, mode }>
 */
export async function exportCardVideo(options) {
  const {
    width,
    height,
    fps = 30,
    durationSec,
    channels,
    sampleRate = 48000,
    renderFrameFn,
    onProgress
  } = options;

  const probe = await checkVideoExportSupport(width, height);
  if (probe.supported && probe.hasAudioEncoder) {
    return encodeWithWebCodecsMp4({
      width,
      height,
      fps,
      durationSec,
      channels,
      sampleRate,
      videoCodec: probe.videoCodec,
      renderFrameFn,
      onProgress
    });
  }

  // WebCodecs または AudioEncoder が無い環境では MediaRecorder へ安全フォールバックする
  return encodeWithMediaRecorderFallback({
    width,
    height,
    fps,
    durationSec,
    channels,
    sampleRate,
    renderFrameFn,
    onProgress
  });
}

/**
 * WebCodecs + mp4-muxer を使い、実時間より速く正確なオフラインレンダリングで MP4 を組み立てる。
 */
async function encodeWithWebCodecsMp4(opts) {
  const {
    width,
    height,
    fps,
    durationSec,
    channels,
    sampleRate,
    videoCodec,
    renderFrameFn,
    onProgress
  } = opts;

  const numChannels = Math.min(2, Math.max(1, channels?.length || 1));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  // 映像と音声のトラックを1つのMP4コンテナ（ファイルの箱）に束ねる Muxer を準備する
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: "avc", width, height, frameRate: fps },
    audio: { codec: "aac", numberOfChannels: numChannels, sampleRate },
    fastStart: "in-memory"
  });

  let encodeError = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => { encodeError = err; }
  });
  videoEncoder.configure({
    codec: videoCodec,
    width,
    height,
    bitrate: 4_500_000,
    framerate: fps
  });

  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
    error: (err) => { encodeError = err; }
  });
  audioEncoder.configure({
    codec: "mp4a.40.2",
    numberOfChannels: numChannels,
    sampleRate,
    bitrate: 128_000
  });

  // 1. 映像フレームを1コマずつ描き、エンコードしたら必ず frame.close() でメモリを解放する
  const totalFrames = Math.max(1, Math.ceil(durationSec * fps));
  const frameDurationUs = Math.round(1_000_000 / fps);

  for (let i = 0; i < totalFrames; i += 1) {
    if (encodeError) throw encodeError;

    const timeSec = i / fps;
    renderFrameFn(ctx, width, height, timeSec);

    const frame = new VideoFrame(canvas, {
      timestamp: Math.round((i * 1_000_000) / fps),
      duration: frameDurationUs
    });
    try {
      while (videoEncoder.encodeQueueSize > 8) {
        await sleepMs(4);
      }
      videoEncoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
    } finally {
      // メモリリーク（ブラウザの描画枠パンク）を防ぐため確実に破棄する
      frame.close();
    }

    if (i % 6 === 0 || i === totalFrames - 1) {
      onProgress?.({
        phase: "video",
        ratio: ((i + 1) / totalFrames) * 0.85,
        message: `映像をMP4エンコード中 (${i + 1}/${totalFrames} コマ)`
      });
      await sleepMs(0);
    }
  }

  // 2. 音声データを 1024 サンプル単位の塊にして AAC へエンコードする
  if (channels && channels[0]?.length) {
    const totalSamples = Math.min(channels[0].length, Math.round(durationSec * sampleRate));
    const chunkSamples = 1024;
    for (let offset = 0; offset < totalSamples; offset += chunkSamples) {
      if (encodeError) throw encodeError;
      const count = Math.min(chunkSamples, totalSamples - offset);
      const planar = new Float32Array(count * numChannels);
      for (let ch = 0; ch < numChannels; ch += 1) {
        const src = channels[Math.min(ch, channels.length - 1)];
        planar.set(src.subarray(offset, offset + count), ch * count);
      }

      const audioData = new AudioData({
        format: "f32-planar",
        sampleRate,
        numberOfFrames: count,
        numberOfChannels: numChannels,
        timestamp: Math.round((offset / sampleRate) * 1_000_000),
        data: planar
      });
      try {
        audioEncoder.encode(audioData);
      } finally {
        audioData.close();
      }
    }
  }

  onProgress?.({ phase: "finalize", ratio: 0.94, message: "映像と音声をMP4ファイルへ結合中…" });

  await Promise.all([videoEncoder.flush(), audioEncoder.flush()]);
  videoEncoder.close();
  audioEncoder.close();
  muxer.finalize();

  if (encodeError) throw encodeError;

  const blob = new Blob([target.buffer], { type: "video/mp4" });
  onProgress?.({ phase: "done", ratio: 1, message: "MP4 書き出し完了" });

  return {
    blob,
    extension: "mp4",
    mimeType: "video/mp4",
    mode: "webcodecs-mp4"
  };
}

/**
 * WebCodecs 非対応環境向けの MediaRecorder（リアルタイム録画）フォールバック経路。
 */
async function encodeWithMediaRecorderFallback(opts) {
  const { width, height, fps, durationSec, channels, sampleRate, renderFrameFn, onProgress } = opts;

  if (typeof MediaRecorder === "undefined") {
    throw new Error("このブラウザは動画書き出し（WebCodecs / MediaRecorder）に対応していません。PC Chrome / Edge / 最新Safari をご利用ください。");
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  const stream = canvas.captureStream(fps);
  let audioCtx = null;

  if (channels && channels[0]?.length && typeof AudioContext !== "undefined") {
    audioCtx = new AudioContext({ sampleRate });
    const buf = audioCtx.createBuffer(channels.length, channels[0].length, sampleRate);
    channels.forEach((chArr, idx) => buf.copyToChannel(chArr, idx));
    const srcNode = audioCtx.createBufferSource();
    srcNode.buffer = buf;
    const dest = audioCtx.createMediaStreamDestination();
    srcNode.connect(dest);
    dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
    srcNode.start();
  }

  const mimeCandidates = ["video/mp4", "video/webm;codecs=vp9,opus", "video/webm"];
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "video/webm";
  const chunks = [];
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_800_000 });

  const donePromise = new Promise((resolve, reject) => {
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    recorder.onerror = (e) => reject(e.error || new Error("MediaRecorder 書き出しに失敗しました"));
    recorder.onstop = () => resolve();
  });

  recorder.start(250);
  const startMs = performance.now();
  while (true) {
    const elapsedSec = (performance.now() - startMs) / 1000;
    if (elapsedSec >= durationSec) break;
    renderFrameFn(ctx, width, height, elapsedSec);
    onProgress?.({
      phase: "fallback",
      ratio: Math.min(0.95, elapsedSec / durationSec),
      message: `互換モードで録画書き出し中 (${elapsedSec.toFixed(1)}s / ${durationSec.toFixed(1)}s)`
    });
    await sleepMs(Math.round(1000 / fps));
  }

  recorder.stop();
  await donePromise;
  if (audioCtx) {
    await audioCtx.close().catch(() => {});
  }

  const isMp4 = mimeType.includes("mp4");
  const blob = new Blob(chunks, { type: mimeType });
  onProgress?.({ phase: "done", ratio: 1, message: "書き出し完了" });

  return {
    blob,
    extension: isMp4 ? "mp4" : "webm",
    mimeType,
    mode: "mediarecorder-fallback"
  };
}

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
