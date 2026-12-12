// media-analyzer.js — 音声のエネルギー重心・ダイナミクス・テンポ解析、立ち絵画像の主要色抽出、3秒体験用デモ音声＆透明立ち絵の合成を担当するモジュール

import { hexToHsl, hslToHex } from "./style-engine.js";

/**
 * 音声配列（モノラルまたはステレオ）から波形アニメーション用の特徴量と声質の傾向を解析する。
 * channels: Float32Arrayの配列, sampleRate: サンプルレート(Hz), fps: 解析フレーム粒度 → 戻り値: 解析結果オブジェクト
 */
export function analyzeAudioChannels(channels, sampleRate = 48000, fps = 30) {
  if (!channels || !channels.length || !channels[0]?.length) {
    throw new Error("音声データが空です。");
  }

  // 複数チャンネル（ステレオ等）がある場合は平均を取って1本の配列へまとめる
  const numFrames = channels[0].length;
  const mono = new Float32Array(numFrames);
  const numCh = channels.length;
  for (let i = 0; i < numFrames; i += 1) {
    let sum = 0;
    for (let ch = 0; ch < numCh; ch += 1) {
      sum += channels[ch][i] || 0;
    }
    mono[i] = sum / numCh;
  }

  const durationSec = numFrames / sampleRate;
  const stepSamples = Math.max(128, Math.round(sampleRate / fps));
  const envelopeFrames = [];

  // 簡易的な低域・中域・高域の分離用フィルタ状態（1次IIR：計算がとても速い音のふるい）
  let lowState = 0;
  let midPrevIn = 0;
  let midState = 0;
  const alphaLow = 1 - Math.exp((-2 * Math.PI * 320) / sampleRate);
  const alphaHighCut = 1 - Math.exp((-2 * Math.PI * 2600) / sampleRate);

  let totalSq = 0;
  let globalPeak = 0;
  let zeroCrossings = 0;
  let prevSign = mono[0] >= 0;
  const activeRmsDbList = [];

  // 動画1コマ分（約1/30秒）ごとに音量と低・中・高音のバランスを測る
  for (let start = 0; start < numFrames; start += stepSamples) {
    const end = Math.min(numFrames, start + stepSamples);
    const count = end - start;
    let sumSq = 0;
    let lowSq = 0;
    let midSq = 0;
    let highSq = 0;
    let framePeak = 0;

    for (let i = start; i < end; i += 1) {
      const x = mono[i];
      const absX = Math.abs(x);
      if (absX > framePeak) framePeak = absX;
      if (absX > globalPeak) globalPeak = absX;
      sumSq += x * x;
      totalSq += x * x;

      const sign = x >= 0;
      if (sign !== prevSign) {
        zeroCrossings += 1;
        prevSign = sign;
      }

      // 3帯域へ振り分け：低音（声の胴鳴り）、中音（言葉の芯）、高音（息やキラキラ感）
      lowState += alphaLow * (x - lowState);
      midState += alphaHighCut * (x - midState);
      const lowBand = lowState;
      const midBand = midState - lowState;
      const highBand = x - midState + 0.08 * (x - midPrevIn);
      midPrevIn = x;

      lowSq += lowBand * lowBand;
      midSq += midBand * midBand;
      highSq += highBand * highBand;
    }

    const rms = Math.sqrt(sumSq / count);
    const rmsDb = rms > 1e-6 ? 20 * Math.log10(rms) : -96;
    if (rmsDb > -48) activeRmsDbList.push(rmsDb);

    envelopeFrames.push({
      rms: Math.min(1, rms * 2.4),
      low: Math.min(1, Math.sqrt(lowSq / count) * 3.1),
      mid: Math.min(1, Math.sqrt(midSq / count) * 2.7),
      high: Math.min(1, Math.sqrt(highSq / count) * 4.2),
      peak: Math.min(1, framePeak)
    });
  }

  const globalRms = Math.sqrt(totalSq / numFrames);
  const rmsDb = Number((globalRms > 1e-6 ? 20 * Math.log10(globalRms) : -96).toFixed(1));
  const peakDb = Number((globalPeak > 1e-6 ? 20 * Math.log10(globalPeak) : -96).toFixed(1));

  // ダイナミックレンジ（小さい囁きと大きい張り上げの差）をパーセンタイル差で算出
  let dynamicRangeDb = 12;
  if (activeRmsDbList.length >= 4) {
    const sorted = [...activeRmsDbList].sort((a, b) => a - b);
    const p20 = sorted[Math.floor(sorted.length * 0.2)];
    const p90 = sorted[Math.floor(sorted.length * 0.9)];
    dynamicRangeDb = Number(Math.max(2, p90 - p20).toFixed(1));
  }

  // エネルギー重心（声の明るさ・高域寄りの指標 0.0〜1.0）をゼロ交差率と高/低域比から計算
  const zcrRate = zeroCrossings / Math.max(0.01, durationSec);
  const zcrNorm = Math.min(1, Math.max(0, (zcrRate - 280) / 2400));
  let avgHigh = 0;
  let avgLow = 0;
  for (const f of envelopeFrames) {
    avgHigh += f.high;
    avgLow += f.low;
  }
  const bandRatio = (avgHigh + 0.01) / (avgHigh + avgLow + 0.02);
  const energyCentroidNorm = Number(Math.min(1, Math.max(0, 0.55 * bandRatio + 0.45 * zcrNorm)).toFixed(3));

  // 発話のテンポ（音節の立ち上がり回数から推定BPMを計算）
  let onsets = 0;
  for (let i = 1; i < envelopeFrames.length; i += 1) {
    const jump = envelopeFrames[i].rms - envelopeFrames[i - 1].rms;
    if (jump > 0.075 && envelopeFrames[i].rms > 0.14) {
      onsets += 1;
    }
  }
  const syllableRateHz = Number((onsets / Math.max(0.5, durationSec)).toFixed(2));
  const tempoBpm = Math.round(Math.max(68, Math.min(168, 72 + syllableRateHz * 26)));

  let voiceCategory = "warm-narrator";
  let voiceCategoryLabel = "温かみ・ナレーション調";
  if (energyCentroidNorm >= 0.52 && dynamicRangeDb >= 14) {
    voiceCategory = "bright-energetic";
    voiceCategoryLabel = "明るく華やか・表情豊か";
  } else if (dynamicRangeDb >= 16) {
    voiceCategory = "dramatic-dynamic";
    voiceCategoryLabel = "抑揚たっぷり・ドラマティック";
  } else if (energyCentroidNorm < 0.38 && rmsDb < -22) {
    voiceCategory = "soft-whisper";
    voiceCategoryLabel = "透明感・ささやき系";
  }

  return {
    durationSec: Number(durationSec.toFixed(2)),
    sampleRate,
    rmsDb,
    peakDb,
    dynamicRangeDb,
    energyCentroidNorm,
    syllableRateHz,
    tempoBpm,
    voiceCategory,
    voiceCategoryLabel,
    envelopeFrames,
    fps
  };
}

/**
 * 画像のRGBAピクセル配列（赤・緑・青・透明度の並び）から、透過背景を除外して主要カラーを抽出する。
 * rgbaData: Uint8ClampedArray/Uint8Array, width: 幅px, height: 高さpx → 戻り値: ドミナントカラー解析結果
 */
export function extractDominantColorsFromPixels(rgbaData, width, height) {
  const totalPixels = Math.max(1, width * height);
  // 処理が重くなりすぎないよう、大きな画像は均等に間引いてサンプリングする
  const stride = Math.max(1, Math.floor(totalPixels / 12000));

  let opaqueCount = 0;
  let transparentCount = 0;
  let lumSum = 0;

  // 色相（0〜359）を24個のバケツ（15度刻み）に分けて最も面積が大きい色を探す
  const hueBuckets = Array.from({ length: 24 }, () => ({
    weight: 0,
    rSum: 0,
    gSum: 0,
    bSum: 0
  }));
  let fallbackRSum = 0;
  let fallbackGSum = 0;
  let fallbackBSum = 0;

  for (let p = 0; p < totalPixels; p += stride) {
    const idx = p * 4;
    const r = rgbaData[idx];
    const g = rgbaData[idx + 1];
    const b = rgbaData[idx + 2];
    const a = rgbaData[idx + 3];

    if (a < 64) {
      transparentCount += 1;
      continue;
    }

    opaqueCount += 1;
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    lumSum += lum;
    fallbackRSum += r;
    fallbackGSum += g;
    fallbackBSum += b;

    const hex = rgbToHex(r, g, b);
    const hsl = hexToHsl(hex);
    // 肌色や無彩色ばかりのときも自然なアクセントが取れるよう、彩度の高さで重み付けする
    if (hsl.s >= 14 && hsl.l >= 10 && hsl.l <= 92) {
      const bucketIdx = Math.floor(((hsl.h % 360) + 360) % 360 / 15) % 24;
      const weight = 0.4 + (hsl.s / 100) * 1.6;
      hueBuckets[bucketIdx].weight += weight;
      hueBuckets[bucketIdx].rSum += r * weight;
      hueBuckets[bucketIdx].gSum += g * weight;
      hueBuckets[bucketIdx].bSum += b * weight;
    }
  }

  const sampledTotal = opaqueCount + transparentCount;
  const hasTransparency = sampledTotal > 0 && transparentCount / sampledTotal >= 0.05;
  const averageLuminance = opaqueCount > 0 ? Number((lumSum / opaqueCount).toFixed(3)) : 0.5;

  // 最も重みが大きい色バケツと、その次に色が離れたアクセントバケツを選ぶ
  const ranked = hueBuckets
    .map((bkt, index) => ({ ...bkt, index }))
    .filter((bkt) => bkt.weight > 0)
    .sort((a, b) => b.weight - a.weight);

  let dominantHex = "#3B82F6";
  let accentHex = "#10B981";
  const paletteHexes = [];

  if (ranked.length > 0) {
    const top = ranked[0];
    dominantHex = rgbToHex(top.rSum / top.weight, top.gSum / top.weight, top.bSum / top.weight);
    paletteHexes.push(dominantHex);

    const second = ranked.find((item) => {
      const diff = Math.abs(item.index - top.index);
      const circular = Math.min(diff, 24 - diff);
      return circular >= 3;
    }) || ranked[1];

    if (second) {
      accentHex = rgbToHex(second.rSum / second.weight, second.gSum / second.weight, second.bSum / second.weight);
      paletteHexes.push(accentHex);
    } else {
      const topHsl = hexToHsl(dominantHex);
      accentHex = hslToHex((topHsl.h + 150) % 360, Math.max(55, topHsl.s), 56);
      paletteHexes.push(accentHex);
    }

    for (const item of ranked.slice(0, 4)) {
      const hex = rgbToHex(item.rSum / item.weight, item.gSum / item.weight, item.bSum / item.weight);
      if (!paletteHexes.includes(hex)) paletteHexes.push(hex);
    }
  } else if (opaqueCount > 0) {
    dominantHex = rgbToHex(fallbackRSum / opaqueCount, fallbackGSum / opaqueCount, fallbackBSum / opaqueCount);
    accentHex = "#60A5FA";
    paletteHexes.push(dominantHex, accentHex);
  } else {
    paletteHexes.push(dominantHex, accentHex);
  }

  const dominantHue = hexToHsl(dominantHex).h;

  return {
    dominantHex,
    accentHex,
    paletteHexes,
    dominantHue,
    hasTransparency,
    averageLuminance
  };
}

/**
 * 1クリック体験用に約5.4秒のクリアな合成デモ音声（声の抑揚・フォルマント倍音つき）を生成する。
 * sampleRate: サンプルレート(Hz) → 戻り値: { sampleRate, channels, fileName }
 */
export function generateDemoVoice(sampleRate = 48000) {
  const durationSec = 5.4;
  const length = Math.round(durationSec * sampleRate);
  const mono = new Float32Array(length);

  // 毎回まったく同じデモ音声になる決定論的な擬似乱数
  let seed = 20261212;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 4294967296) * 2 - 1;
  };

  // 2つのドラマティックなセリフフレーズを滑らかな抑揚つきで合成する
  const phrases = [
    { start: 0.28, end: 2.45, baseHz: 182, endHz: 218, amp: 0.44 },
    { start: 2.78, end: 5.05, baseHz: 208, endHz: 174, amp: 0.48 }
  ];

  for (const p of phrases) {
    const sIdx = Math.round(p.start * sampleRate);
    const eIdx = Math.round(p.end * sampleRate);
    let phase = 0;

    for (let i = sIdx; i < eIdx; i += 1) {
      const progress = (i - sIdx) / (eIdx - sIdx);
      const t = i / sampleRate;
      const vibrato = Math.sin(t * 26) * 3.2;
      const f0 = p.baseHz + (p.endHz - p.baseHz) * Math.sin(progress * Math.PI * 0.85) + vibrato;
      phase += (2 * Math.PI * f0) / sampleRate;

      // 単語ごとの自然な強弱（しゃべりのリズム）を波で作る
      const syllable = Math.pow(0.45 + 0.55 * Math.sin(progress * Math.PI * 8.5), 0.72);
      const fade = Math.min(1, (i - sIdx) / (sampleRate * 0.045)) * Math.min(1, (eIdx - i) / (sampleRate * 0.08));
      const amp = p.amp * syllable * fade;

      const breath = nextRand() * 0.018;
      const voice =
        0.54 * Math.sin(phase) +
        0.31 * Math.sin(phase * 2.02) +
        0.22 * Math.sin(phase * 3.95) +
        0.13 * Math.sin(phase * 7.4) +
        0.06 * Math.sin(phase * 12.1) +
        breath;

      mono[i] += voice * amp;
    }
  }

  return {
    sampleRate,
    channels: [mono],
    fileName: "demo_voice_sample.wav"
  };
}

/**
 * Node.jsテスト環境でも動作する、透過背景つきのデモ立ち絵風RGBAピクセル配列を生成する。
 * width: 幅px, height: 高さpx → 戻り値: Uint8ClampedArray
 */
export function generateDemoRgbaPixels(width = 160, height = 160) {
  const data = new Uint8ClampedArray(width * height * 4);
  const cx = width * 0.5;
  const cy = height * 0.45;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const dx = (x - cx) / (width * 0.36);
      const dy = (y - cy) / (height * 0.42);
      const dist = dx * dx + dy * dy;

      if (dist <= 0.75) {
        // 透明感あるアイスブルーの髪・衣装イメージ
        data[idx] = 68;
        data[idx + 1] = 152;
        data[idx + 2] = 246;
        data[idx + 3] = 255;
      } else if (y > height * 0.65 && Math.abs(x - cx) < width * 0.3) {
        // エメラルドのアクセントリボン領域
        data[idx] = 20;
        data[idx + 1] = 196;
        data[idx + 2] = 148;
        data[idx + 3] = 255;
      } else {
        // 外側は完全透明（透過PNG立ち絵を模擬）
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
      }
    }
  }
  return data;
}

/**
 * ブラウザ上で手元に立ち絵がなくても即映える、透明背景つきアバターイラストをCanvasへ描き出して返す。
 * width: 幅px, height: 高さpx → 戻り値: { canvas, imageColors, fileName }
 */
export function generateDemoCharacterCanvas(width = 640, height = 640) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  const cx = width * 0.5;
  const cy = height * 0.46;

  // 背景を完全に透明にしておき、透過立ち絵の浮遊フレーム等が活きるようにする
  ctx.clearRect(0, 0, width, height);

  // 1. 後ろ髪のふわりとしたグラデーションシルエット
  const hairBackGrad = ctx.createLinearGradient(cx - 160, cy - 180, cx + 160, cy + 200);
  hairBackGrad.addColorStop(0, "#38BDF8");
  hairBackGrad.addColorStop(0.55, "#6366F1");
  hairBackGrad.addColorStop(1, "#2DD4BF");

  ctx.fillStyle = hairBackGrad;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 16, width * 0.25, height * 0.30, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. 肩・ジャケット（Reverb Labイメージのエメラルド×ホワイトのスタジオ衣装）
  const coatGrad = ctx.createLinearGradient(cx, height * 0.60, cx, height * 0.98);
  coatGrad.addColorStop(0, "#0F172A");
  coatGrad.addColorStop(1, "#1E293B");
  ctx.fillStyle = coatGrad;
  ctx.beginPath();
  ctx.moveTo(cx - width * 0.28, height * 0.96);
  ctx.quadraticCurveTo(cx - width * 0.24, height * 0.65, cx, height * 0.63);
  ctx.quadraticCurveTo(cx + width * 0.24, height * 0.65, cx + width * 0.28, height * 0.96);
  ctx.closePath();
  ctx.fill();

  // 襟元のミント・リボンの差し色
  ctx.fillStyle = "#10B981";
  ctx.beginPath();
  ctx.moveTo(cx - 54, height * 0.66);
  ctx.lineTo(cx, height * 0.78);
  ctx.lineTo(cx + 54, height * 0.66);
  ctx.lineTo(cx, height * 0.71);
  ctx.closePath();
  ctx.fill();

  // 3. 首と顔（清潔感のあるアニメ調セル塗り）
  ctx.fillStyle = "#FDE7D9";
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(cx - 22, height * 0.56, 44, 68, 18) : ctx.rect(cx - 22, height * 0.56, 44, 68);
  ctx.fill();

  ctx.fillStyle = "#FFF1E6";
  ctx.beginPath();
  ctx.ellipse(cx, cy, width * 0.145, height * 0.165, 0, 0, Math.PI * 2);
  ctx.fill();

  // 頬のほのかなチーク
  ctx.fillStyle = "rgba(244, 114, 182, 0.26)";
  ctx.beginPath();
  ctx.ellipse(cx - 46, cy + 28, 18, 9, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 46, cy + 28, 18, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // 4. きらめく瞳（左右）と優しい笑顔
  for (const dir of [-1, 1]) {
    const ex = cx + dir * 36;
    const ey = cy + 6;
    ctx.fillStyle = "#1E293B";
    ctx.beginPath();
    ctx.ellipse(ex, ey, 14, 19, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#38BDF8";
    ctx.beginPath();
    ctx.ellipse(ex, ey + 3, 10, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(ex - 4, ey - 6, 4.5, 0, Math.PI * 2);
    ctx.arc(ex + 4, ey + 6, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = "#E11D48";
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(cx, cy + 42, 16, 0.18 * Math.PI, 0.82 * Math.PI);
  ctx.stroke();

  // 5. 前髪とアホ毛＋スタジオ用ヘッドセットマイク
  const frontHairGrad = ctx.createLinearGradient(cx, cy - 150, cx, cy);
  frontHairGrad.addColorStop(0, "#60A5FA");
  frontHairGrad.addColorStop(1, "#3B82F6");
  ctx.fillStyle = frontHairGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 98, cy - 16);
  ctx.quadraticCurveTo(cx - 95, cy - 142, cx, cy - 138);
  ctx.quadraticCurveTo(cx + 95, cy - 142, cx + 98, cy - 16);
  ctx.quadraticCurveTo(cx + 52, cy - 64, cx + 22, cy - 18);
  ctx.quadraticCurveTo(cx, cy - 58, cx - 22, cy - 16);
  ctx.quadraticCurveTo(cx - 56, cy - 64, cx - 98, cy - 16);
  ctx.closePath();
  ctx.fill();

  // ヘッドセット（声優スタジオのアイコン）
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(cx, cy - 10, width * 0.162, Math.PI * 1.06, Math.PI * 1.94);
  ctx.stroke();

  ctx.fillStyle = "#10B981";
  ctx.beginPath();
  ctx.ellipse(cx - width * 0.16, cy + 4, 14, 26, -0.1, 0, Math.PI * 2);
  ctx.ellipse(cx + width * 0.16, cy + 4, 14, 26, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // 細いマイクアーム
  ctx.strokeStyle = "#94A3B8";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - width * 0.155, cy + 20);
  ctx.quadraticCurveTo(cx - width * 0.12, cy + 56, cx - 26, cy + 54);
  ctx.stroke();

  ctx.fillStyle = "#34D399";
  ctx.beginPath();
  ctx.arc(cx - 24, cy + 54, 6, 0, Math.PI * 2);
  ctx.fill();

  // 描き出したCanvasからピクセルを取り出し、主要カラーを自動抽出する
  const imgData = ctx.getImageData(0, 0, width, height);
  const imageColors = extractDominantColorsFromPixels(imgData.data, width, height);

  return {
    canvas,
    imageColors,
    fileName: "demo_character_stand.png"
  };
}

function rgbToHex(r, g, b) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}
