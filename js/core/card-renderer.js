// card-renderer.js — 8つのデザイン軸と音声特徴量を受け取り、Canvas 2D（ブラウザ内の2次元画用紙）へ1フレームずつ描画するレンダラー

import { parseColorRgb } from "./style-engine.js";

/**
 * 音声解析フレーム配列から、指定時刻（timeSec）の音圧・帯域エネルギーを「動きの質感」付きで計算する。
 * audioAnalysis: 音声解析結果, timeSec: 現在秒, motion: 動き設定, sensitivity: 反応感度 → 戻り値: { rms, low, mid, high, peak, progress }
 */
export function sampleAudioFrameAt(audioAnalysis, timeSec, motion, sensitivity = 1.15) {
  const frames = audioAnalysis?.envelopeFrames;
  const duration = Math.max(0.1, audioAnalysis?.durationSec || 5.4);
  const loopTime = ((timeSec % duration) + duration) % duration;
  const progress = Math.max(0, Math.min(1, loopTime / duration));

  if (!frames || frames.length === 0) {
    const idle = 0.25 + 0.12 * Math.sin(timeSec * 2.4);
    return { rms: idle, low: idle * 0.9, mid: idle, high: idle * 0.8, peak: idle, progress };
  }

  const fps = audioAnalysis.fps || 30;
  const exactIdx = loopTime * fps;
  const i0 = Math.min(frames.length - 1, Math.max(0, Math.floor(exactIdx)));
  const i1 = Math.min(frames.length - 1, i0 + 1);
  const frac = exactIdx - Math.floor(exactIdx);

  // 動きの質感（なめらか・バウンス等）に応じて前後のフレームをブレンドする
  const prevIdx = Math.max(0, i0 - Math.round(motion.smoothing * 4));
  const fPrev = frames[prevIdx];
  const f0 = frames[i0];
  const f1 = frames[i1];

  const lerp = (a, b, t) => a + (b - a) * t;
  const rawRms = lerp(f0.rms, f1.rms, frac);
  const rawLow = lerp(f0.low, f1.low, frac);
  const rawMid = lerp(f0.mid, f1.mid, frac);
  const rawHigh = lerp(f0.high, f1.high, frac);

  const smoothMix = motion.smoothing * 0.55;
  let rms = lerp(rawRms, fPrev.rms, smoothMix) * sensitivity;
  let low = lerp(rawLow, fPrev.low, smoothMix) * sensitivity;
  let mid = lerp(rawMid, fPrev.mid, smoothMix) * sensitivity;
  let high = lerp(rawHigh, fPrev.high, smoothMix) * sensitivity;

  // バウンス質感なら立ち上がりの瞬間だけ跳ねるように強調する
  if (motion.bounce > 0) {
    const attack = Math.max(0, rawRms - fPrev.rms);
    const springBoost = 1 + attack * motion.bounce * 3.2;
    rms *= springBoost;
    mid *= springBoost;
  }

  return {
    rms: Math.min(1.15, Math.max(0.05, rms)),
    low: Math.min(1.15, Math.max(0.04, low)),
    mid: Math.min(1.15, Math.max(0.04, mid)),
    high: Math.min(1.15, Math.max(0.04, high)),
    peak: Math.min(1.15, Math.max(0.05, lerp(f0.peak, f1.peak, frac) * sensitivity)),
    progress
  };
}

/**
 * 指定された時刻・デザイン設定・立ち絵・セリフで、動画の1コマ分を Canvas 2D に描き出す。
 * プレビュー小画面（360px等）と書き出し高解像度（1080px等）が同じ比率で描かれるよう unit 倍率で比例縮小拡大する。
 * ctx: CanvasRenderingContext2D, width: 幅px, height: 高さpx, params: 描画パラメータ一式
 */
export function renderCardFrame(ctx, width, height, params) {
  const {
    timeSec = 0,
    style,
    audioAnalysis = null,
    avatarImage = null,
    artistName = "立花 律",
    roleTitle = "声優 / ナレーター",
    quoteText = "「静かに、だが力強く響く音色は、人の心を大海原へと誘う船のよう。」"
  } = params;

  const palette = style.palette;
  const motion = style.motion;
  const unit = Math.min(width, height) / 1080;
  const sample = sampleAudioFrameAt(audioAnalysis, timeSec, motion, style.sensitivity);
  const animTime = timeSec * motion.speedMul;

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // 1. 背景ジェネレーター（10種）を描く
  drawBackground(ctx, width, height, unit, style.background.id, palette, animTime, sample);

  // 2. 構図テンプレート（8種）に従って、重なりのない立ち絵・文字・波形の配置枠を決める
  const zones = computeLayoutZones(style.layout.id, width, height, unit, style.aspect.id);

  // 構図に応じた補助パネル（カード背景・シネマ黒帯・セリフ枠など）を敷く
  drawLayoutChrome(ctx, width, height, unit, style.layout.id, zones, palette, sample);

  // 3. 波形がキャラの後ろにある構図では、先に波形を描く
  if (zones.waveBehindAvatar) {
    drawWaveform(ctx, zones.waveRect, unit, style.waveform.id, palette, animTime, sample, quoteText);
  }

  // 4. 立ち絵・アイコン枠（8種）を描画する
  if (zones.avatarRect) {
    drawFramedAvatar(ctx, zones.avatarRect, unit, style.frame.id, avatarImage, palette, animTime, sample);
  }

  // 5. 波形が前面に配置される構図では、立ち絵のあとに波形を描く
  if (!zones.waveBehindAvatar && zones.waveRect) {
    drawWaveform(ctx, zones.waveRect, unit, style.waveform.id, palette, animTime, sample, quoteText);
  }

  // 6. 活動名・肩書き・セリフ1文テロップ（WCAG準拠の高コントラスト文字）を描く
  drawTypography(ctx, zones, unit, style.font, palette, artistName, roleTitle, quoteText, sample, animTime);

  // 7. 再生進捗バーを隅に添える
  drawProgressFooter(ctx, width, height, unit, zones, palette, sample.progress);

  // 8. 演出オーバーレイ（8種）を最前面へ重ねる
  drawOverlay(ctx, width, height, unit, style.overlay.id, palette, animTime, sample);

  ctx.restore();
}

/**
 * 背景ジェネレーター10種を描き分ける。
 */
function drawBackground(ctx, w, h, unit, bgId, palette, t, sample) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, palette.bgPrimary);
  grad.addColorStop(1, palette.bgSecondary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const accRgb = parseColorRgb(palette.accent);
  const altRgb = parseColorRgb(palette.accentAlt);
  const pulse = 0.75 + sample.rms * 0.45;

  if (bgId === "solid-minimal") return;

  if (bgId === "auto-gradient") {
    const rg = ctx.createRadialGradient(w * 0.25, h * 0.22, w * 0.04, w * 0.3, h * 0.3, w * 0.78);
    rg.addColorStop(0, rgbaStr(accRgb, 0.26 * pulse));
    rg.addColorStop(1, rgbaStr(accRgb, 0));
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (bgId === "moving-mesh") {
    for (let i = 0; i < 3; i += 1) {
      const cx = w * (0.28 + 0.22 * i + 0.14 * Math.sin(t * 0.7 + i * 2.1));
      const cy = h * (0.3 + 0.18 * (i % 2) + 0.14 * Math.cos(t * 0.6 + i * 1.7));
      const r = Math.min(w, h) * (0.38 + 0.08 * sample.low);
      const col = i % 2 === 0 ? accRgb : altRgb;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, rgbaStr(col, 0.34));
      g.addColorStop(1, rgbaStr(col, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    return;
  }

  if (bgId === "studio-bokeh") {
    for (let i = 0; i < 14; i += 1) {
      const bx = (Math.sin(i * 12.98 + t * 0.12) * 0.5 + 0.5) * w;
      const by = (Math.cos(i * 78.23 + t * 0.1) * 0.5 + 0.5) * h;
      const br = Math.min(w, h) * (0.04 + (i % 4) * 0.028) * (0.9 + sample.mid * 0.25);
      const col = i % 2 === 0 ? accRgb : altRgb;
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, br);
      g.addColorStop(0, rgbaStr(col, 0.24));
      g.addColorStop(0.7, rgbaStr(col, 0.08));
      g.addColorStop(1, rgbaStr(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (bgId === "micro-grid") {
    const step = Math.max(18, Math.round(Math.min(w, h) / 14));
    const ink = parseColorRgb(palette.textPrimary);
    ctx.strokeStyle = rgbaStr(ink, palette.isDarkSurface ? 0.08 : 0.06);
    ctx.lineWidth = Math.max(1, 1.5 * unit);
    ctx.beginPath();
    for (let x = 0; x <= w; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = 0; y <= h; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
    return;
  }

  if (bgId === "paper-grain") {
    const ink = parseColorRgb(palette.textPrimary);
    ctx.fillStyle = rgbaStr(ink, 0.035);
    const sz = Math.max(1.5, 3 * unit);
    for (let i = 0; i < 380; i += 1) {
      const px = pseudoRand(i * 31 + 7) * w;
      const py = pseudoRand(i * 57 + 13) * h;
      ctx.fillRect(px, py, sz, sz);
    }
    return;
  }

  if (bgId === "frosted-glass") {
    const cRgb = parseColorRgb(palette.cardBg);
    for (let i = 0; i < 4; i += 1) {
      const rx = w * (0.1 + i * 0.22);
      const ry = h * (0.15 + ((i * 0.27) % 0.6));
      ctx.fillStyle = rgbaStr(cRgb, 0.28);
      drawRoundRect(ctx, rx, ry, w * 0.34, h * 0.26, 28 * unit);
      ctx.fill();
      ctx.strokeStyle = rgbaStr(parseColorRgb(palette.textPrimary), 0.1);
      ctx.lineWidth = Math.max(1, 2 * unit);
      ctx.stroke();
    }
    return;
  }

  if (bgId === "stardust") {
    const ink = parseColorRgb(palette.textPrimary);
    for (let i = 0; i < 90; i += 1) {
      const sx = pseudoRand(i * 19 + 3) * w;
      const sy = (pseudoRand(i * 41 + 9) * h + t * 18 * unit) % h;
      const twinkle = 0.25 + 0.65 * Math.abs(Math.sin(t * 2.2 + i));
      ctx.fillStyle = rgbaStr(i % 4 === 0 ? accRgb : ink, twinkle * 0.55);
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1, (1.5 + (i % 3) * 1.4) * unit), 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (bgId === "raindrop") {
    ctx.strokeStyle = rgbaStr(accRgb, 0.24);
    ctx.lineWidth = Math.max(1, 2 * unit);
    for (let i = 0; i < 42; i += 1) {
      const rx = pseudoRand(i * 23 + 5) * w;
      const ry = ((pseudoRand(i * 61 + 11) * h + t * 240 * unit) % (h + 60 * unit)) - 30 * unit;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 8 * unit, ry + (28 + (i % 14)) * unit);
      ctx.stroke();
    }
    return;
  }

  if (bgId === "light-rays") {
    ctx.save();
    for (let i = 0; i < 5; i += 1) {
      const angle = -0.35 + i * 0.16 + Math.sin(t * 0.5 + i) * 0.04;
      ctx.save();
      ctx.translate(w * 0.5, -h * 0.15);
      ctx.rotate(angle);
      const rg = ctx.createLinearGradient(0, 0, 0, h * 1.4);
      rg.addColorStop(0, rgbaStr(accRgb, 0.26 * pulse));
      rg.addColorStop(1, rgbaStr(accRgb, 0));
      ctx.fillStyle = rg;
      ctx.fillRect(-w * 0.08, 0, w * 0.16, h * 1.4);
      ctx.restore();
    }
    ctx.restore();
  }
}

/**
 * 構図テンプレート8種 × アスペクト比3種に応じた、文字や波形が一切重ならない配置矩形を計算する。
 */
function computeLayoutZones(layoutId, w, h, unit, aspectId) {
  const minWH = Math.min(w, h);
  const pad = Math.round(minWH * 0.06);
  const isLandscape = aspectId === "16:9";

  // 横長（16:9）またはプロフィールカード構図：左にキャラ・右にテキスト＆波形を並べる
  if (layoutId === "profile-card" || (isLandscape && layoutId !== "cinema-letterbox" && layoutId !== "minimal-full")) {
    const avatarSize = Math.round(Math.min(w * 0.31, h * 0.54));
    const rightX = pad + avatarSize + Math.round(w * 0.055);
    const rightW = w - rightX - pad - Math.round(w * 0.02);
    return {
      layoutId,
      waveBehindAvatar: false,
      avatarRect: { x: pad + Math.round(w * 0.025), y: Math.round((h - avatarSize) / 2), w: avatarSize, h: avatarSize },
      textAnchor: { x: rightX, y: Math.round(h * 0.15), maxW: rightW, align: "left" },
      quoteY: Math.round(h * 0.43),
      waveRect: { x: rightX, y: Math.round(h * 0.65), w: rightW, h: Math.round(h * 0.21) },
      cardPanel: { x: pad, y: pad, w: w - pad * 2, h: h - pad * 2 }
    };
  }

  if (layoutId === "split-vertical") {
    const avatarSize = Math.round(minWH * 0.34);
    return {
      layoutId,
      waveBehindAvatar: false,
      avatarRect: { x: Math.round((w - avatarSize) / 2), y: Math.round(h * 0.06), w: avatarSize, h: avatarSize },
      textAnchor: { x: w * 0.5, y: Math.round(h * 0.43), maxW: w - pad * 2.2, align: "center" },
      quoteY: Math.round(h * 0.58),
      waveRect: { x: pad * 1.15, y: Math.round(h * 0.74), w: w - pad * 2.3, h: Math.round(h * 0.17) },
      cardPanel: null
    };
  }

  if (layoutId === "magazine-cover") {
    const avatarSize = Math.round(minWH * 0.35);
    return {
      layoutId,
      waveBehindAvatar: true,
      avatarRect: { x: Math.round((w - avatarSize) / 2), y: Math.round(h * 0.21), w: avatarSize, h: avatarSize },
      textAnchor: { x: pad * 1.15, y: Math.round(h * 0.055), maxW: w - pad * 2.3, align: "left" },
      waveRect: { x: pad * 1.15, y: Math.round(h * 0.59), w: w - pad * 2.3, h: Math.round(h * 0.15) },
      quoteY: Math.round(h * 0.77),
      cardPanel: null
    };
  }

  if (layoutId === "game-dialogue") {
    const avatarSize = Math.round(minWH * 0.38);
    return {
      layoutId,
      waveBehindAvatar: true,
      avatarRect: { x: Math.round((w - avatarSize) / 2), y: Math.round(h * 0.06), w: avatarSize, h: avatarSize },
      dialogueBox: { x: pad, y: Math.round(h * 0.48), w: w - pad * 2, h: Math.round(h * 0.44) },
      textAnchor: { x: pad * 1.45, y: Math.round(h * 0.51), maxW: w - pad * 2.9, align: "left" },
      quoteY: Math.round(h * 0.66),
      waveRect: { x: pad * 1.45, y: Math.round(h * 0.80), w: w - pad * 2.9, h: Math.round(h * 0.095) }
    };
  }

  if (layoutId === "vinyl-sleeve") {
    const avatarSize = Math.round(minWH * 0.33);
    return {
      layoutId,
      waveBehindAvatar: false,
      avatarRect: { x: Math.round((w - avatarSize) / 2), y: Math.round(h * 0.095), w: avatarSize, h: avatarSize },
      textAnchor: { x: w * 0.5, y: Math.round(h * 0.46), maxW: w - pad * 2.6, align: "center" },
      quoteY: Math.round(h * 0.61),
      waveRect: { x: pad * 1.4, y: Math.round(h * 0.75), w: w - pad * 2.8, h: Math.round(h * 0.14) },
      cardPanel: { x: pad, y: pad, w: w - pad * 2, h: h - pad * 2 }
    };
  }

  if (layoutId === "cinema-letterbox") {
    const barH = Math.round(h * 0.095);
    const avatarSize = Math.round(minWH * 0.31);
    return {
      layoutId,
      waveBehindAvatar: false,
      letterboxH: barH,
      avatarRect: { x: Math.round((w - avatarSize) / 2), y: barH + Math.round(h * 0.03), w: avatarSize, h: avatarSize },
      textAnchor: { x: w * 0.5, y: Math.round(h * 0.46), maxW: w - pad * 2.4, align: "center" },
      quoteY: Math.round(h * 0.61),
      waveRect: { x: pad * 1.4, y: Math.round(h * 0.75), w: w - pad * 2.8, h: Math.round(h * 0.12) }
    };
  }

  if (layoutId === "minimal-full") {
    const avatarSize = Math.round(minWH * 0.24);
    return {
      layoutId,
      waveBehindAvatar: true,
      avatarRect: { x: Math.round((w - avatarSize) / 2), y: Math.round(h * 0.085), w: avatarSize, h: avatarSize },
      textAnchor: { x: w * 0.5, y: Math.round(h * 0.36), maxW: w - pad * 2.4, align: "center" },
      waveRect: { x: pad, y: Math.round(h * 0.52), w: w - pad * 2, h: Math.round(h * 0.23) },
      quoteY: Math.round(h * 0.78)
    };
  }

  // デフォルト：center-hero（中央ヒーロー構図）
  const avatarSize = Math.round(minWH * 0.34);
  return {
    layoutId: "center-hero",
    waveBehindAvatar: false,
    avatarRect: { x: Math.round((w - avatarSize) / 2), y: Math.round(h * 0.075), w: avatarSize, h: avatarSize },
    textAnchor: { x: w * 0.5, y: Math.round(h * 0.44), maxW: w - pad * 2.2, align: "center" },
    quoteY: Math.round(h * 0.59),
    waveRect: { x: pad * 1.15, y: Math.round(h * 0.74), w: w - pad * 2.3, h: Math.round(h * 0.17) }
  };
}

/**
 * 構図専用の装飾パネル（カード下地・ゲーム風セリフ枠・シネマ上下黒帯）を描く。
 */
function drawLayoutChrome(ctx, w, h, unit, layoutId, zones, palette, sample) {
  const cardRgb = parseColorRgb(palette.cardBg);
  const accRgb = parseColorRgb(palette.accent);

  if (zones.cardPanel) {
    const p = zones.cardPanel;
    ctx.save();
    ctx.fillStyle = rgbaStr(cardRgb, palette.isDarkSurface ? 0.68 : 0.72);
    drawRoundRect(ctx, p.x, p.y, p.w, p.h, 36 * unit);
    ctx.fill();
    ctx.strokeStyle = rgbaStr(accRgb, 0.35 + sample.rms * 0.25);
    ctx.lineWidth = Math.max(1.5, 3 * unit);
    ctx.stroke();
    ctx.restore();
  }

  if (zones.dialogueBox) {
    const d = zones.dialogueBox;
    ctx.save();
    ctx.fillStyle = rgbaStr(cardRgb, 0.9);
    drawRoundRect(ctx, d.x, d.y, d.w, d.h, 24 * unit);
    ctx.fill();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = Math.max(1.5, 3.5 * unit);
    ctx.stroke();
    ctx.restore();
  }

  if (layoutId === "cinema-letterbox" && zones.letterboxH) {
    const bh = zones.letterboxH;
    ctx.fillStyle = palette.isDarkSurface ? "#050507" : "#0F172A";
    ctx.fillRect(0, 0, w, bh);
    ctx.fillRect(0, h - bh, w, bh);
  }
}

/**
 * 立ち絵・アイコン枠8種に従って画像（または代替アバター）を描き込む。
 */
function drawFramedAvatar(ctx, rect, unit, frameId, avatarImage, palette, t, sample) {
  const { x, y, w, h } = rect;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const r = Math.min(w, h) / 2;
  const accRgb = parseColorRgb(palette.accent);
  const altRgb = parseColorRgb(palette.accentAlt);
  const floatOffset = frameId === "floating-cutout" ? (Math.sin(t * 2.1) * 10 - sample.rms * 8) * unit : 0;

  ctx.save();

  if (frameId === "dual-glow-ring") {
    ctx.strokeStyle = rgbaStr(accRgb, 0.45 + sample.rms * 0.45);
    ctx.lineWidth = Math.max(2, 6 * unit);
    ctx.beginPath();
    ctx.arc(cx, cy, r + (14 + sample.rms * 8) * unit, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = rgbaStr(altRgb, 0.72);
    ctx.lineWidth = Math.max(1.5, 3 * unit);
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4 * unit, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (frameId === "polaroid") {
    ctx.fillStyle = "#FFFFFF";
    drawRoundRect(ctx, x - 16 * unit, y - 16 * unit, w + 32 * unit, h + 54 * unit, 12 * unit);
    ctx.fill();
    ctx.strokeStyle = "rgba(15,23,42,0.14)";
    ctx.lineWidth = Math.max(1, 2 * unit);
    ctx.stroke();
  } else if (frameId === "film-frame") {
    ctx.fillStyle = "#111827";
    drawRoundRect(ctx, x - 20 * unit, y - 14 * unit, w + 40 * unit, h + 28 * unit, 14 * unit);
    ctx.fill();
    ctx.fillStyle = "#F8FAFC";
    const holeW = Math.max(3, 8 * unit);
    for (let i = 0; i < 6; i += 1) {
      const py = y + 8 * unit + (i * (h - 16 * unit)) / 5;
      ctx.fillRect(x - 14 * unit, py - holeW / 2, holeW, holeW);
      ctx.fillRect(x + w + 6 * unit, py - holeW / 2, holeW, holeW);
    }
  }

  // 枠形状でのクリッピング（切り抜き窓）を定義
  ctx.save();
  if (frameId === "circle" || frameId === "dual-glow-ring" || frameId === "soft-blend") {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
  } else if (frameId === "rounded") {
    drawRoundRect(ctx, x, y, w, h, Math.round(r * 0.34));
    ctx.clip();
  } else if (frameId === "hexagon") {
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const ang = (Math.PI / 3) * i - Math.PI / 6;
      const hx = cx + r * Math.cos(ang);
      const hy = cy + r * Math.sin(ang);
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.clip();
  } else if (frameId === "polaroid" || frameId === "film-frame") {
    drawRoundRect(ctx, x, y, w, h, 8 * unit);
    ctx.clip();
  }

  if (frameId !== "floating-cutout" && frameId !== "soft-blend") {
    ctx.fillStyle = rgbaStr(parseColorRgb(palette.cardBg), 0.72);
    ctx.fillRect(x, y, w, h);
  }

  if (avatarImage) {
    const iw = avatarImage.naturalWidth || avatarImage.width || w;
    const ih = avatarImage.naturalHeight || avatarImage.height || h;
    const scale = frameId === "floating-cutout"
      ? Math.min(w / iw, h / ih)
      : Math.max(w / iw, h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    // 縦長の公式立ち絵を切り抜き枠へ収める際は、顔や目が中央より上に配置されるため少し上基準（16%）に寄せる
    const offsetY = frameId !== "floating-cutout" && dh > h
      ? y - (dh - h) * 0.16
      : cy - dh / 2;
    ctx.drawImage(avatarImage, cx - dw / 2, offsetY + floatOffset, dw, dh);
  } else {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, palette.accent);
    g.addColorStop(1, palette.accentAlt);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `800 ${Math.round(r * 0.72)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("♪", cx, cy);
  }

  if (frameId === "soft-blend") {
    const maskGrad = ctx.createRadialGradient(cx, cy, r * 0.45, cx, cy, r);
    maskGrad.addColorStop(0, rgbaStr(parseColorRgb(palette.bgPrimary), 0));
    maskGrad.addColorStop(1, rgbaStr(parseColorRgb(palette.bgPrimary), 0.85));
    ctx.fillStyle = maskGrad;
    ctx.fillRect(x, y, w, h);
  }

  ctx.restore();

  if (frameId === "circle" || frameId === "rounded" || frameId === "hexagon") {
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = Math.max(2, 5 * unit);
    if (frameId === "circle") {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (frameId === "rounded") {
      drawRoundRect(ctx, x, y, w, h, Math.round(r * 0.34));
      ctx.stroke();
    } else if (frameId === "hexagon") {
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const ang = (Math.PI / 3) * i - Math.PI / 6;
        const hx = cx + r * Math.cos(ang);
        const hy = cy + r * Math.sin(ang);
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  ctx.restore();
}

/**
 * 12種類の波形エンジンをそれぞれ独立したビジュアルアルゴリズムで描画する。
 */
function drawWaveform(ctx, rect, unit, waveId, palette, t, sample, quoteText) {
  if (!rect) return;
  const { x, y, w, h } = rect;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, palette.wavePrimary);
  grad.addColorStop(1, palette.waveSecondary);

  ctx.save();
  ctx.fillStyle = grad;
  ctx.strokeStyle = grad;

  if (waveId === "symmetric-bars") {
    const bars = 40;
    const gap = w / bars;
    const bw = Math.max(2, gap * 0.56);
    for (let i = 0; i < bars; i += 1) {
      const norm = i / (bars - 1);
      const band = norm < 0.33 ? sample.low : norm < 0.66 ? sample.mid : sample.high;
      const waveShape = 0.35 + 0.65 * Math.abs(Math.sin(t * 5.2 + i * 0.42));
      const bh = Math.max(4 * unit, h * 0.92 * Math.min(1, band * waveShape));
      const bx = x + i * gap + (gap - bw) / 2;
      drawRoundRect(ctx, bx, cy - bh / 2, bw, bh, bw / 2);
      ctx.fill();
    }
  } else if (waveId === "neon-hairline") {
    ctx.lineWidth = Math.max(1.5, 3.5 * unit);
    ctx.shadowColor = palette.wavePrimary;
    ctx.shadowBlur = 14 * unit;
    for (let layer = 0; layer < 2; layer += 1) {
      ctx.beginPath();
      const amp = h * (0.42 - layer * 0.14) * sample.rms;
      for (let i = 0; i <= 90; i += 1) {
        const px = x + (w * i) / 90;
        const env = Math.sin((i / 90) * Math.PI);
        const py = cy + Math.sin(i * 0.28 + t * (6 + layer * 2)) * amp * env;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  } else if (waveId === "circular-aura") {
    const rBase = Math.min(w, h) * 0.35;
    const spokes = 48;
    ctx.lineWidth = Math.max(1.5, 4.5 * unit);
    ctx.lineCap = "round";
    for (let i = 0; i < spokes; i += 1) {
      const ang = (i / spokes) * Math.PI * 2 + t * 0.4;
      const len = 4 * unit + rBase * 0.72 * sample.rms * (0.4 + 0.6 * Math.abs(Math.sin(i * 0.7 + t * 4)));
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * rBase, cy + Math.sin(ang) * rBase);
      ctx.lineTo(cx + Math.cos(ang) * (rBase + len), cy + Math.sin(ang) * (rBase + len));
      ctx.stroke();
    }
  } else if (waveId === "vinyl-groove") {
    const rMax = Math.min(w, h) * 0.46;
    ctx.lineWidth = Math.max(1.5, 3 * unit);
    for (let ring = 1; ring <= 6; ring += 1) {
      const rr = (rMax * ring) / 6 + Math.sin(t * 5 + ring) * sample.rms * 6 * unit;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(3, rr), t * (ring % 2 === 0 ? 1 : -1), t * (ring % 2 === 0 ? 1 : -1) + Math.PI * 1.65);
      ctx.stroke();
    }
  } else if (waveId === "liquid-orb") {
    const rBase = Math.min(w, h) * 0.40;
    ctx.beginPath();
    const pts = 40;
    for (let i = 0; i <= pts; i += 1) {
      const ang = (i / pts) * Math.PI * 2;
      const wobble = 1 + 0.24 * sample.rms * Math.sin(ang * 4 + t * 4.5) + 0.12 * sample.high * Math.cos(ang * 7 - t * 3);
      const px = cx + Math.cos(ang) * rBase * wobble;
      const py = cy + Math.sin(ang) * rBase * wobble;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.globalAlpha = 0.85;
    ctx.fill();
  } else if (waveId === "ribbon-wave") {
    for (let band = 0; band < 3; band += 1) {
      ctx.globalAlpha = 0.8 - band * 0.22;
      ctx.lineWidth = Math.max(1.5, (7 - band * 1.8) * unit);
      ctx.beginPath();
      for (let i = 0; i <= 64; i += 1) {
        const px = x + (w * i) / 64;
        const env = Math.sin((i / 64) * Math.PI);
        const py = cy + Math.sin(i * 0.2 + t * 4 + band * 1.1) * (h * 0.38 * sample.mid) * env;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  } else if (waveId === "ecg-pulse") {
    ctx.lineWidth = Math.max(1.5, 4 * unit);
    ctx.beginPath();
    const pts = 80;
    for (let i = 0; i <= pts; i += 1) {
      const px = x + (w * i) / pts;
      const phase = ((i / pts) * 3 - (t * 1.2) % 1 + 1) % 1;
      let spike = 0;
      if (phase > 0.42 && phase < 0.58) {
        spike = Math.sin(((phase - 0.42) / 0.16) * Math.PI * 3) * sample.peak * h * 0.46;
      }
      const py = cy - spike;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  } else if (waveId === "particle-dance") {
    const count = 34;
    for (let i = 0; i < count; i += 1) {
      const px = x + ((i + 0.5) * w) / count;
      const bounce = Math.abs(Math.sin(t * 4.5 + i * 0.8)) * h * 0.42 * sample.rms;
      const py = cy + (i % 2 === 0 ? -bounce : bounce);
      const pr = Math.max(2, (3.5 + 6 * sample.high * ((i % 3) * 0.4 + 0.5)) * unit);
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (waveId === "spectrogram-stack") {
    const cols = 22;
    const rows = 7;
    const cw = w / cols;
    const rh = h / rows;
    const gapPx = Math.max(1, 3 * unit);
    for (let c = 0; c < cols; c += 1) {
      const energy = Math.min(1, sample.rms * (0.4 + 0.65 * Math.abs(Math.sin(t * 5 + c * 0.5))));
      const activeRows = Math.max(1, Math.round(energy * rows));
      for (let r = 0; r < activeRows; r += 1) {
        ctx.globalAlpha = 0.45 + (r / rows) * 0.55;
        drawRoundRect(ctx, x + c * cw + gapPx / 2, y + h - (r + 1) * rh + gapPx / 2, Math.max(2, cw - gapPx), Math.max(2, rh - gapPx), 3 * unit);
        ctx.fill();
      }
    }
  } else if (waveId === "lyric-reactive") {
    ctx.lineWidth = Math.max(1.5, 3.5 * unit);
    const pulseW = w * (0.76 + sample.rms * 0.16);
    const pulseH = h * (0.62 + sample.mid * 0.24);
    drawRoundRect(ctx, cx - pulseW / 2, cy - pulseH / 2, pulseW, pulseH, 18 * unit);
    ctx.stroke();
    ctx.globalAlpha = 0.16;
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.font = `700 ${Math.max(10, Math.round(h * 0.24))}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const previewWord = (quoteText || "VOICE").slice(0, 12);
    ctx.fillText(previewWord, cx, cy);
  } else if (waveId === "dual-ripple") {
    for (let k = 0; k < 4; k += 1) {
      const prog = (t * 0.75 + k * 0.25) % 1;
      const rx = w * 0.44 * prog * (0.8 + sample.rms * 0.35);
      const ry = h * 0.44 * prog * (0.8 + sample.rms * 0.35);
      ctx.globalAlpha = Math.max(0.1, (1 - prog) * 0.9);
      ctx.lineWidth = Math.max(1.5, 3.5 * unit);
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(4, rx), Math.max(4, ry), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (waveId === "step-bars-3d") {
    const cols = 20;
    const stepW = w / cols;
    const bw = Math.max(3, stepW * 0.62);
    const depth = Math.max(2, 6 * unit);
    for (let i = 0; i < cols; i += 1) {
      const amp = Math.min(1, sample.rms * (0.45 + 0.6 * Math.abs(Math.sin(t * 4.8 + i * 0.55))));
      const bh = Math.max(6 * unit, h * 0.84 * amp);
      const bx = x + i * stepW + (stepW - bw) / 2;
      const by = y + h - bh;
      ctx.fillStyle = palette.waveSecondary;
      ctx.fillRect(bx + depth, by - depth, bw, bh);
      ctx.fillStyle = palette.wavePrimary;
      ctx.fillRect(bx, by, bw, bh);
    }
  }

  ctx.restore();
}

/**
 * 活動名・肩書き・セリフ1文テロップを6種のフォント雰囲気と比例スケールで描画する。
 */
function drawTypography(ctx, zones, unit, fontSpec, palette, artistName, roleTitle, quoteText, sample, t) {
  const anchor = zones.textAnchor;
  if (!anchor) return;
  const align = anchor.align || "center";
  const maxW = anchor.maxW;

  ctx.save();
  ctx.textBaseline = "top";

  const roleSize = Math.max(9, Math.round(25 * unit));
  const titleSize = Math.max(14, Math.round(50 * unit));
  const quoteSize = Math.max(10, Math.round(28 * unit));

  // 1. 肩書きピルバッジ
  const roleLabel = (roleTitle || "VOICE SAMPLE").trim();
  ctx.font = `700 ${roleSize}px ${fontSpec.family}`;
  const badgePadX = Math.round(28 * unit);
  const badgePadY = Math.round(14 * unit);
  const badgeH = roleSize + badgePadY;
  const roleW = Math.min(maxW, ctx.measureText(roleLabel).width + badgePadX);
  const badgeX = align === "center" ? anchor.x - roleW / 2 : anchor.x;
  ctx.fillStyle = palette.badgeBg;
  drawRoundRect(ctx, badgeX, anchor.y, roleW, badgeH, 999);
  ctx.fill();

  ctx.fillStyle = palette.badgeText;
  ctx.textAlign = "center";
  ctx.fillText(roleLabel, badgeX + roleW / 2, anchor.y + badgePadY / 2, roleW - 12 * unit);

  // 2. 活動名（主見出し）
  ctx.textAlign = align;
  ctx.fillStyle = palette.textPrimary;
  ctx.font = `${fontSpec.weightTitle} ${titleSize}px ${fontSpec.family}`;
  const nameBounce = sample.rms > 0.55 ? Math.sin(t * 8) * 2 * unit : 0;
  const titleY = anchor.y + badgeH + Math.round(14 * unit) + nameBounce;
  ctx.fillText((artistName || "立花 律").trim(), anchor.x, titleY, maxW);

  // 3. セリフ1文テロップ（必ず活動名より下に安全に配置し、2行までに折り返す）
  const quote = (quoteText || "").trim();
  if (quote) {
    ctx.font = `600 ${quoteSize}px ${fontSpec.family}`;
    const lines = wrapText(ctx, quote, maxW * 0.92).slice(0, 2);
    const lineH = quoteSize * 1.38;
    const padX = Math.round(24 * unit);
    const padY = Math.round(14 * unit);
    const textMaxW = Math.max(...lines.map((ln) => ctx.measureText(ln).width));
    const boxW = Math.min(maxW, textMaxW + padX * 2);
    const boxH = lines.length * lineH + padY;
    const boxX = align === "center" ? anchor.x - boxW / 2 : anchor.x;
    const minQuoteY = titleY + titleSize + Math.round(12 * unit);
    const qy = Math.max(zones.quoteY, minQuoteY);

    if (zones.layoutId !== "game-dialogue") {
      ctx.fillStyle = rgbaStr(parseColorRgb(palette.cardBg), 0.82);
      drawRoundRect(ctx, boxX, qy - padY * 0.4, boxW, boxH, 16 * unit);
      ctx.fill();
    }

    ctx.fillStyle = palette.textPrimary;
    lines.forEach((line, idx) => {
      const tx = align === "center" ? anchor.x : boxX + padX * 0.65;
      ctx.fillText(line, tx, qy + idx * lineH, maxW - padX);
    });
  }

  ctx.restore();
}

/**
 * 画面最下部に再生プログレスラインを描画する。
 */
function drawProgressFooter(ctx, w, h, unit, zones, palette, progress) {
  const y = zones.letterboxH ? h - zones.letterboxH - 12 * unit : h - 22 * unit;
  const pad = Math.round(w * 0.08);
  const barW = w - pad * 2;
  const barH = Math.max(2, 5 * unit);

  ctx.save();
  ctx.fillStyle = rgbaStr(parseColorRgb(palette.textPrimary), 0.18);
  drawRoundRect(ctx, pad, y, barW, barH, barH / 2);
  ctx.fill();

  ctx.fillStyle = palette.accent;
  drawRoundRect(ctx, pad, y, Math.max(barH * 2, barW * progress), barH, barH / 2);
  ctx.fill();
  ctx.restore();
}

/**
 * 演出オーバーレイ8種（光粒・花びら・火花・スキャンライン等）を最前面へ重ねる。
 */
function drawOverlay(ctx, w, h, unit, overlayId, palette, t, sample) {
  if (overlayId === "none") return;
  const accRgb = parseColorRgb(palette.accent);
  const altRgb = parseColorRgb(palette.accentAlt);

  ctx.save();
  if (overlayId === "light-motes" || overlayId === "sparkles") {
    const count = overlayId === "sparkles" ? 22 : 16;
    for (let i = 0; i < count; i += 1) {
      const px = pseudoRand(i * 17 + 2) * w;
      const py = ((pseudoRand(i * 37 + 9) * h - t * 28 * unit) % h + h) % h;
      const r = Math.max(1.5, (overlayId === "sparkles" ? 4.5 : 8) * unit * (0.7 + sample.high * 0.6));
      ctx.fillStyle = rgbaStr(i % 2 === 0 ? accRgb : altRgb, 0.35 + 0.3 * Math.sin(t * 3 + i));
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (overlayId === "petals") {
    for (let i = 0; i < 14; i += 1) {
      const px = ((pseudoRand(i * 29 + 1) * w + Math.sin(t + i) * 36 * unit) % w + w) % w;
      const py = (pseudoRand(i * 43 + 7) * h + t * 44 * unit) % h;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(t * 0.8 + i);
      ctx.fillStyle = rgbaStr(altRgb, 0.42);
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(3, 10 * unit), Math.max(1.5, 5 * unit), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (overlayId === "sparks") {
    for (let i = 0; i < 18; i += 1) {
      const px = ((pseudoRand(i * 13 + 4) * w + Math.cos(t * 2 + i) * 18 * unit) % w + w) % w;
      const py = ((pseudoRand(i * 53 + 3) * h - t * 95 * unit) % h + h) % h;
      ctx.strokeStyle = rgbaStr(accRgb, 0.55);
      ctx.lineWidth = Math.max(1, 2.5 * unit);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + 4 * unit, py + 12 * unit);
      ctx.stroke();
    }
  } else if (overlayId === "scanlines") {
    ctx.fillStyle = "rgba(0, 0, 0, 0.08)";
    const step = Math.max(3, Math.round(6 * unit));
    const lineH = Math.max(1, Math.round(2 * unit));
    for (let y = 0; y < h; y += step) {
      ctx.fillRect(0, y, w, lineH);
    }
  } else if (overlayId === "film-grain") {
    const ink = parseColorRgb(palette.textPrimary);
    ctx.fillStyle = rgbaStr(ink, 0.045);
    const seedShift = Math.floor(t * 15);
    const sz = Math.max(1.5, 2.5 * unit);
    for (let i = 0; i < 240; i += 1) {
      const gx = pseudoRand(i * 11 + seedShift) * w;
      const gy = pseudoRand(i * 29 + seedShift * 3) * h;
      ctx.fillRect(gx, gy, sz, sz);
    }
  } else if (overlayId === "vignette") {
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.72);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.42)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

function wrapText(ctx, text, maxW) {
  const lines = [];
  let current = "";
  for (const ch of text) {
    const next = current + ch;
    if (ctx.measureText(next).width > maxW && current.length > 0) {
      lines.push(current);
      current = ch;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawRoundRect(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function rgbaStr(rgb, alpha) {
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function pseudoRand(n) {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}
