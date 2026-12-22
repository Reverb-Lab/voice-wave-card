// wave-card.test.mjs — voice-wave-card の7,962万通り組合せ・WCAG AA文字コントラスト保証・DNAコード往復・音声＆透過画像解析・mp4-muxer動作を検証する自動テスト

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  ASPECT_RATIOS,
  BACKGROUNDS,
  FONTS,
  FRAMES,
  LAYOUTS,
  MOTIONS,
  OVERLAYS,
  PALETTES,
  WAVEFORMS,
  contrastRatio,
  createStyleConfig,
  decodeStyleDNA,
  encodeStyleDNA,
  ensureReadablePalette,
  generateRandomStyle,
  getCombinationCount,
  recommendThreeStyles,
  resolveStyle
} from "../js/core/style-engine.js";
import {
  analyzeAudioChannels,
  extractDominantColorsFromPixels,
  generateDemoRgbaPixels,
  generateDemoVoice
} from "../js/core/media-analyzer.js";
import { ArrayBufferTarget, Muxer } from "../js/vendor/mp4-muxer.mjs";

test("8軸の組み合わせ総数が厳密に 79,626,240 通りである", () => {
  assert.equal(WAVEFORMS.length, 12);
  assert.equal(MOTIONS.length, 4);
  assert.equal(LAYOUTS.length, 8);
  assert.equal(FRAMES.length, 8);
  assert.equal(BACKGROUNDS.length, 10);
  assert.equal(PALETTES.length, 54);
  assert.equal(FONTS.length, 6);
  assert.equal(OVERLAYS.length, 8);

  const count = getCombinationCount();
  assert.equal(count, 79626240);

  // アスペクト比3種の解像度が要件どおりであること
  assert.deepEqual(ASPECT_RATIOS["1:1"], { id: "1:1", label: "1:1 正方形 (X/Instagram)", width: 1080, height: 1080 });
  assert.deepEqual(ASPECT_RATIOS["9:16"], { id: "9:16", label: "9:16 縦長 (ショート/Reels)", width: 1080, height: 1920 });
  assert.deepEqual(ASPECT_RATIOS["16:9"], { id: "16:9", label: "16:9 横長 (YouTube/Xワイド)", width: 1280, height: 720 });
});

test("ランダム200通りおよび全54配色の WCAG コントラスト比がすべて 4.5 以上である", () => {
  let seed = 13579;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // 全54配色を直接チェック
  for (let p = 0; p < PALETTES.length; p += 1) {
    const resolved = resolveStyle(createStyleConfig({ paletteIndex: p }));
    const pal = resolved.palette;
    assert.ok(pal.minContrast >= 4.5, `配色#${p} minContrast不足: ${pal.minContrast}`);
    assert.ok(contrastRatio(pal.textPrimary, pal.bgPrimary) >= 4.5);
    assert.ok(contrastRatio(pal.textPrimary, pal.bgSecondary) >= 4.5);
    assert.ok(contrastRatio(pal.textPrimary, pal.cardBg) >= 4.5);
    assert.ok(contrastRatio(pal.textSecondary, pal.cardBg) >= 4.5);
    assert.ok(contrastRatio(pal.badgeText, pal.badgeBg) >= 4.5);
  }

  // ランダム200通りのスタイル（立ち絵カラー上書きあり/なし混在）をチェック
  for (let i = 0; i < 200; i += 1) {
    const cfg = generateRandomStyle({
      aspectRatio: ["1:1", "9:16", "16:9"][i % 3],
      extractedHue: Math.floor(rng() * 360),
      useImagePalette: i % 2 === 0
    }, rng);
    const resolved = resolveStyle(cfg);
    const pal = resolved.palette;
    assert.ok(pal.minContrast >= 4.5, `ランダム#${i} コントラスト不足: ${pal.minContrast}`);
    assert.ok(contrastRatio(pal.textPrimary, pal.bgPrimary) >= 4.5);
    assert.ok(contrastRatio(pal.textPrimary, pal.cardBg) >= 4.5);
    assert.ok(contrastRatio(pal.textSecondary, pal.cardBg) >= 4.5);
    assert.ok(contrastRatio(pal.badgeText, pal.badgeBg) >= 4.5);
  }

  // 極端に読みにくい生パレットを渡しても ensureReadablePalette() が 4.5以上に救済すること
  const broken = ensureReadablePalette({
    bgPrimary: "#8899aa",
    bgSecondary: "#778899",
    cardBg: "#808080",
    textPrimary: "#8a8a8a",
    textSecondary: "#999999",
    badgeBg: "#aaaaaa",
    badgeText: "#bbbbbb"
  });
  assert.ok(broken.minContrast >= 4.5, `自動救済後の比率不足: ${broken.minContrast}`);
});

test("スタイルDNAコードの符号化・復号が完全一致し、不正コードは弾かれる", () => {
  const samples = [
    createStyleConfig({
      waveformIndex: 0, motionIndex: 0, layoutIndex: 0, frameIndex: 0,
      backgroundIndex: 0, paletteIndex: 0, fontIndex: 0, overlayIndex: 0,
      aspectRatio: "1:1", useImagePalette: false, extractedHue: null, sensitivity: 50
    }),
    createStyleConfig({
      waveformIndex: 11, motionIndex: 3, layoutIndex: 7, frameIndex: 7,
      backgroundIndex: 9, paletteIndex: 53, fontIndex: 5, overlayIndex: 7,
      aspectRatio: "9:16", useImagePalette: true, extractedHue: 359, sensitivity: 200
    }),
    createStyleConfig({
      waveformIndex: 6, motionIndex: 2, layoutIndex: 3, frameIndex: 5,
      backgroundIndex: 4, paletteIndex: 27, fontIndex: 3, overlayIndex: 2,
      aspectRatio: "16:9", useImagePalette: true, extractedHue: 185, sensitivity: 125
    })
  ];

  for (const orig of samples) {
    const dna = encodeStyleDNA(orig);
    assert.match(dna, /^VWC-[0-9A-Z]{6}-[0-9A-Z]{4}-[0-9A-Z]{2}$/);
    const decoded = decodeStyleDNA(dna);
    assert.deepEqual(decoded, orig);

    // URLフラグメント形式（#dna=...）でも完全一致すること
    const fromHash = decodeStyleDNA(`#dna=${dna}`);
    assert.deepEqual(fromHash, orig);
  }

  // 1文字改ざんしたDNAコードはチェックサムで弾かれること
  const valid = encodeStyleDNA(samples[0]);
  const tampered = valid.slice(0, -1) + (valid.endsWith("A") ? "B" : "A");
  assert.equal(decodeStyleDNA(tampered), null);
  assert.equal(decodeStyleDNA("INVALID-CODE"), null);
});

test("デモ音声生成・音声解析・透過画像からのドミナントカラー抽出・3案おすすめ生成が正常動作する", () => {
  const demoVoice = generateDemoVoice(48000);
  assert.equal(demoVoice.sampleRate, 48000);
  assert.equal(demoVoice.channels.length, 1);
  assert.ok(demoVoice.channels[0].length > 48000 * 5);

  const audioAnalysis = analyzeAudioChannels(demoVoice.channels, demoVoice.sampleRate, 30);
  assert.ok(audioAnalysis.durationSec >= 5.0);
  assert.ok(audioAnalysis.energyCentroidNorm >= 0 && audioAnalysis.energyCentroidNorm <= 1);
  assert.ok(audioAnalysis.tempoBpm >= 68 && audioAnalysis.tempoBpm <= 168);
  assert.ok(audioAnalysis.envelopeFrames.length > 100);

  // 透過背景つきのデモ立ち絵ピクセルから青系・ミント系の主要色が抽出され、透過が検出されること
  const rgba = generateDemoRgbaPixels(120, 120);
  const imgColors = extractDominantColorsFromPixels(rgba, 120, 120);
  assert.equal(imgColors.hasTransparency, true);
  assert.ok(imgColors.dominantHue >= 180 && imgColors.dominantHue <= 245, `抽出色相が青系範囲外: ${imgColors.dominantHue}`);
  assert.ok(imgColors.paletteHexes.length >= 2);

  // 3案おすすめが異なる構成で返ること
  const recs = recommendThreeStyles(audioAnalysis, imgColors, "9:16");
  assert.equal(recs.length, 3);
  const dnas = new Set(recs.map((r) => encodeStyleDNA(r.config)));
  assert.equal(dnas.size, 3, "おすすめ3案が重複している");
});

test("同梱された js/vendor/mp4-muxer.mjs が ESM import 可能で MP4 ボックスを出力できる", () => {
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: "avc", width: 1080, height: 1080, frameRate: 30 },
    audio: { codec: "aac", numberOfChannels: 1, sampleRate: 48000 },
    fastStart: "in-memory"
  });

  // ダミーのAVCキーフレームチャンク（最小限のデコーダ構成メタ付き）を投入して finalize 動作を検証する
  muxer.addVideoChunkRaw(
    new Uint8Array([0x00, 0x00, 0x00, 0x02, 0x65, 0x88]),
    "key",
    0,
    33333,
    {
      decoderConfig: {
        codec: "avc1.42001f",
        description: new Uint8Array([1, 66, 0, 31, 255, 225, 0, 4, 103, 66, 0, 31, 1, 0, 2, 104, 206])
      }
    }
  );
  muxer.addAudioChunkRaw(
    new Uint8Array([0x21, 0x10, 0x04, 0x60]),
    "key",
    0,
    21333,
    {
      decoderConfig: {
        codec: "mp4a.40.2",
        numberOfChannels: 1,
        sampleRate: 48000
      }
    }
  );
  muxer.finalize();

  const outBytes = new Uint8Array(target.buffer);
  assert.ok(outBytes.byteLength > 100, "MP4出力サイズが小さすぎる");
  // MP4ヘッダの先頭付近に 'ftyp' シグネチャが存在すること
  const headerTag = String.fromCharCode(outBytes[4], outBytes[5], outBytes[6], outBytes[7]);
  assert.equal(headerTag, "ftyp");
});

test("セキュリティ制約：XSS危険API（innerHTML / outerHTML / eval）が一切使われていない", () => {
  const rootDir = path.resolve(import.meta.dirname, "..");
  const filesToScan = [
    path.join(rootDir, "index.html"),
    path.join(rootDir, "js/theme-boot.js"),
    path.join(rootDir, "js/app.js"),
    path.join(rootDir, "js/ui/interactions.js"),
    path.join(rootDir, "js/core/style-engine.js"),
    path.join(rootDir, "js/core/media-analyzer.js"),
    path.join(rootDir, "js/core/card-renderer.js"),
    path.join(rootDir, "js/core/video-exporter.js")
  ];

  const forbiddenRe = /\b(innerHTML|outerHTML|insertAdjacentHTML|eval)\b/;
  for (const filePath of filesToScan) {
    const content = fs.readFileSync(filePath, "utf8");
    assert.equal(forbiddenRe.test(content), false, `禁止されたDOM/eval記述が見つかりました: ${filePath}`);
  }

  const html = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(rootDir, "css/interactions.css"), "utf8");
  const readme = fs.readFileSync(path.join(rootDir, "README.md"), "utf8");
  const unifiedNotice = "録音データや音声は外部送信されないので安心して使えます。";

  assert.ok(html.includes("ぼいカード"), "日本語タイトル ぼいカード がありません");
  assert.ok(html.includes("connect-src 'self'"), "CSP connect-src 'self' が設定されていません");

  // CSP の許可ドメインをホワイトリストで厳密検証する（訪問者数計測用の Cloudflare Web Analytics のみ許可）
  const cspMatch = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/);
  assert.ok(cspMatch, "Content-Security-Policy の meta タグが見つかりません");
  const directives = new Map(
    cspMatch[1]
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [name, ...values] = part.split(/\s+/);
        return [name, values];
      })
  );
  assert.deepEqual(directives.get("default-src"), ["'self'"], "default-src が 'self' のみになっていません");
  assert.deepEqual(
    directives.get("script-src"),
    ["'self'", "https://static.cloudflareinsights.com"],
    "script-src に許可外ドメインが含まれています"
  );
  assert.deepEqual(
    directives.get("connect-src"),
    ["'self'", "https://cloudflareinsights.com"],
    "connect-src に許可外ドメインが含まれています"
  );
  assert.deepEqual(directives.get("object-src"), ["'none'"], "object-src が 'none' になっていません");
  assert.deepEqual(directives.get("base-uri"), ["'self'"], "base-uri が 'self' になっていません");
  assert.deepEqual(directives.get("form-action"), ["'none'"], "form-action が 'none' になっていません");

  // 統一表記と360px幅対応クラスの存在を確認し、旧表記の混在を防ぐ
  assert.ok(html.includes(unifiedNotice), "index.html に統一プライバシー表記がありません");
  assert.ok(readme.includes(unifiedNotice), "README.md に統一プライバシー表記がありません");
  assert.equal(html.includes("外部送信ゼロ"), false, "index.html に旧表記『外部送信ゼロ』が残っています");
  assert.equal(html.includes("外部通信ゼロ"), false, "index.html に旧表記『外部通信ゼロ』が残っています");
  assert.ok(css.includes(".privacy-pill-text"), "CSS に .privacy-pill-text の折り返し調整がありません");
});

test("実声デモ音源と公式透過アバター素材が同梱され有効である", () => {
  const rootDir = path.resolve(import.meta.dirname, "..");
  const mp3Path = path.join(rootDir, "assets/demo-voice.mp3");
  const avatarPath = path.join(rootDir, "assets/demo-avatar.png");
  assert.ok(fs.existsSync(mp3Path), "assets/demo-voice.mp3 が見つかりません");
  assert.ok(fs.statSync(mp3Path).size > 100_000, "demo-voice.mp3 が小さすぎます");
  assert.ok(fs.existsSync(avatarPath), "assets/demo-avatar.png が見つかりません");
  assert.ok(fs.statSync(avatarPath).size > 50_000, "demo-avatar.png が小さすぎます");
  // PNG シグネチャ確認 (89 50 4E 47)
  const pngHead = fs.readFileSync(avatarPath).subarray(0, 4);
  assert.deepEqual(Array.from(pngHead), [0x89, 0x50, 0x4e, 0x47], "PNGマジックバイト不一致");
});
