// app.js — voice-wave-card の素材解析・Cover Flow 3案生成・7,962万通りガチャ・8軸カスタム・DNA共有・MP4書き出しを統括するメインモジュール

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
  createStyleConfig,
  decodeStyleDNA,
  encodeStyleDNA,
  generateRandomStyle,
  getCombinationCount,
  recommendThreeStyles,
  resolveStyle
} from "./core/style-engine.js";
import {
  analyzeAudioChannels,
  extractDominantColorsFromPixels
} from "./core/media-analyzer.js";
import { renderCardFrame } from "./core/card-renderer.js";
import { checkVideoExportSupport, exportCardVideo } from "./core/video-exporter.js";
import {
  initElasticSliders,
  initInfoTooltips,
  initMagneticButtons,
  initSpringSegmented,
  showToast,
  updateCoverFlowPositions
} from "./ui/interactions.js";

/** アップロードの安全上限（メモリパンク防止） */
const MAX_AUDIO_BYTES = 30 * 1024 * 1024; // 30MB
const MAX_AUDIO_DURATION_SEC = 90;        // 90秒
const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15MB
const ALLOWED_AUDIO_EXT_RE = /\.(wav|wave|mp3|m4a|aac|ogg|flac)$/i;
const ALLOWED_IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif)$/i;

/** アプリ全体で共有する状態オブジェクト */
const state = {
  audioName: "",
  sampleRate: 48000,
  audioChannels: null,
  durationSec: 13.35,
  audioAnalysis: null,
  imageName: "",
  avatarDrawable: null,
  imageColors: null,
  candidates: [],      // Cover Flow に並べる3案 [{ slotTitle, slotTag, config }]
  activeSlot: 0,       // 現在選択中のスロット（0..2）
  artistName: "立花 律",
  roleTitle: "声優 / ナレーター",
  quoteText: "「静かに、だが力強く響く音色は、人の心を大海原へと誘う船のよう。」",
  isPlaying: false,
  playOffsetSec: 0,
  playStartedAtCtx: 0,
  audioCtx: null,
  activeSource: null,
  activeGain: null,
  volume: 0.88,
  animRafId: 0,
  lastAnimMs: 0,
  idleTimeSec: 0.45,
  exportUrl: null,
  isExporting: false
};

let aspectSegmentedCtrl = null;
const cardDomRefs = [];

/**
 * ページ読み込み完了時にUI初期化・対応状況チェック・URLパラメータ（?demo=1 / #dna=...）を実行する。
 */
document.addEventListener("DOMContentLoaded", async () => {
  initTheme();
  initInfoTooltips();
  initElasticSliders(document);
  initMagneticButtons(document);
  populateAxisSelectors();
  bindAspectControl();
  bindMediaUploadAndDemo();
  bindCoverFlowControls();
  bindCustomizeControls();
  bindPlayerControls();
  bindDockNavigation();
  bindExportButton();

  // 厳密な総組み合わせ数（79,626,240通り）を画面表示へ反映する
  const badge = document.getElementById("combo-count-badge");
  if (badge) {
    badge.textContent = `${getCombinationCount().toLocaleString("ja-JP")}通り`;
  }

  // ブラウザの WebCodecs 対応状況を検査して上部案内バーを更新する
  refreshBrowserCompatBanner();

  // URL に #dna=... または ?demo=1 がある場合は自動起動する
  const initialDna = extractDnaFromHash();
  const qs = new URLSearchParams(window.location.search);
  if (initialDna || qs.get("demo") === "1") {
    loadDemoExperience(false, initialDna);
  }

  window.addEventListener("hashchange", () => {
    const nextDna = extractDnaFromHash();
    if (nextDna) applyDnaFromString(nextDna, true);
  });
});

/**
 * ライト（Liquid Glass）とダーク（Obsidian）のテーマ切り替えを初期化する。
 */
function initTheme() {
  const root = document.documentElement;
  const qs = new URLSearchParams(window.location.search);
  const qsTheme = qs.get("theme");
  let saved = "light";
  try {
    const s = window.localStorage.getItem("vwc_theme_mode");
    if (s === "dark" || s === "light") saved = s;
  } catch {
    // ストレージ制限時も通常通り動作する
  }
  const initial = qsTheme === "dark" || qsTheme === "light" ? qsTheme : saved;
  applyTheme(initial);

  const btn = document.getElementById("btn-theme-switch");
  if (btn) {
    btn.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
      try {
        window.localStorage.setItem("vwc_theme_mode", next);
      } catch {
        // 無視
      }
      showToast(next === "dark" ? "ダークモード（Obsidian）へ切り替えました" : "ライトモード（Liquid Glass）へ切り替えました");
    });
  }
}

function applyTheme(mode) {
  document.documentElement.setAttribute("data-theme", mode);
  const label = document.getElementById("theme-switch-label");
  const orb = document.getElementById("theme-switch-orb");
  if (label) label.textContent = mode === "dark" ? "Dark" : "Light";
  if (orb) orb.textContent = mode === "dark" ? "☾" : "☀";
}

let cachedDemoAudio = null;
let cachedDemoAvatar = null;

/**
 * 同梱の立花律スタジオ収録実声（./assets/demo-voice.mp3）を読み込んでデコードする。
 * 引数なし → 戻り値: Promise<{ sampleRate, channels, durationSec, fileName }>
 */
async function loadDemoVoiceAsset() {
  if (cachedDemoAudio) return cachedDemoAudio;
  const res = await fetch("./assets/demo-voice.mp3");
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const ab = await res.arrayBuffer();
  const ctx = ensureAudioContext();
  const decoded = await ctx.decodeAudioData(ab.slice(0));
  const channels = [];
  for (let ch = 0; ch < decoded.numberOfChannels; ch += 1) {
    channels.push(new Float32Array(decoded.getChannelData(ch)));
  }
  cachedDemoAudio = {
    sampleRate: decoded.sampleRate,
    channels,
    durationSec: decoded.duration,
    fileName: "tachibana_narration_sample.mp3"
  };
  return cachedDemoAudio;
}

/**
 * 同梱の公式透過立花律アバター（./assets/demo-avatar.png）を読み込み、主要カラーも抽出する。
 * 引数なし → 戻り値: Promise<{ img, imageColors, fileName }>
 */
async function loadDemoAvatarAsset() {
  if (cachedDemoAvatar) return cachedDemoAvatar;
  const img = await loadImageElement("./assets/demo-avatar.png");
  const sampleSize = 180;
  const tempCanvas = document.createElement("canvas");
  tempCanvas.width = sampleSize;
  tempCanvas.height = sampleSize;
  const tCtx = tempCanvas.getContext("2d");
  tCtx.clearRect(0, 0, sampleSize, sampleSize);
  const scale = Math.min(sampleSize / img.naturalWidth, sampleSize / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  tCtx.drawImage(img, (sampleSize - dw) / 2, (sampleSize - dh) / 2, dw, dh);
  const pxData = tCtx.getImageData(0, 0, sampleSize, sampleSize);
  const imageColors = extractDominantColorsFromPixels(pxData.data, sampleSize, sampleSize);
  cachedDemoAvatar = {
    img,
    imageColors,
    fileName: "ritsu_official_avatar.png"
  };
  return cachedDemoAvatar;
}

/**
 * Step 4 横の動画エンジン対応状況チップ（WebCodecs / MediaRecorder）を更新する。
 */
async function refreshBrowserCompatBanner() {
  const chip = document.getElementById("compat-status-chip");
  if (!chip) return;

  const activeCfg = getActiveConfig();
  const dims = ASPECT_RATIOS[activeCfg?.aspectRatio || "1:1"];
  const probe = await checkVideoExportSupport(dims.width, dims.height);

  chip.textContent = probe.supported ? "WebCodecs 対応" : "互換出力モード";
  chip.className = `signal-chip ${probe.supported ? "signal-chip--ok" : "signal-chip--warn"}`;
}

/**
 * 8つのこだわりカスタムプルダウン（select）へ各選択肢を安全な DOM API で流し込む。
 */
function populateAxisSelectors() {
  const fillSelect = (id, list) => {
    const sel = document.getElementById(id);
    if (!sel) return;
    sel.textContent = "";
    list.forEach((item, index) => {
      const opt = document.createElement("option");
      opt.value = String(index);
      opt.textContent = `${index + 1}. ${item.label}`;
      sel.appendChild(opt);
    });
  };

  fillSelect("sel-waveform", WAVEFORMS);
  fillSelect("sel-motion", MOTIONS);
  fillSelect("sel-layout", LAYOUTS);
  fillSelect("sel-frame", FRAMES);
  fillSelect("sel-background", BACKGROUNDS);
  fillSelect("sel-palette", PALETTES);
  fillSelect("sel-font", FONTS);
  fillSelect("sel-overlay", OVERLAYS);
}

/**
 * アスペクト比タブ（1:1 / 9:16 / 16:9）のバネ動きを接続する。
 */
function bindAspectControl() {
  const el = document.getElementById("aspect-segmented");
  aspectSegmentedCtrl = initSpringSegmented(el, (ratio) => {
    if (!ASPECT_RATIOS[ratio]) return;
    updateActiveConfig({ aspectRatio: ratio });
    refreshBrowserCompatBanner();
    showToast(`動画サイズを ${ASPECT_RATIOS[ratio].label} に変更しました`);
  });
}

/**
 * 音声・立ち絵ドロップゾーンと「デモ声×立ち絵で3秒体験」ボタンを接続する。
 */
function bindMediaUploadAndDemo() {
  const demoBtn = document.getElementById("btn-demo-launch");
  if (demoBtn) {
    demoBtn.addEventListener("click", () => loadDemoExperience(true));
  }

  wireDropzone("audio-dropzone", "audio-file-input", handleAudioFile);
  wireDropzone("image-dropzone", "image-file-input", handleImageFile);
}

function wireDropzone(zoneId, inputId, onFile) {
  const zone = document.getElementById(zoneId);
  const input = document.getElementById(inputId);
  if (!zone || !input) return;

  zone.addEventListener("click", () => input.click());
  zone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      input.click();
    }
  });
  zone.addEventListener("dragover", (e) => {
    e.preventDefault();
    zone.classList.add("is-dragover");
  });
  zone.addEventListener("dragleave", () => zone.classList.remove("is-dragover"));
  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    zone.classList.remove("is-dragover");
    const file = e.dataTransfer?.files?.[0];
    if (file) onFile(file);
  });
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (file) onFile(file);
    input.value = "";
  });
}

/**
 * 音声ファイルを検査してブラウザ内でデコード・解析し、Cover Flow 3案を生成する。
 */
async function handleAudioFile(file) {
  if (!ALLOWED_AUDIO_EXT_RE.test(file.name) && !file.type.startsWith("audio/")) {
    showToast("WAV / MP3 / M4A などの音声ファイルを選択してください");
    return;
  }
  if (file.size > MAX_AUDIO_BYTES) {
    showToast("音声ファイルは 30MB 以下にしてください");
    return;
  }

  stopPlayback();
  toggleRadarScan(true, `音声「${sanitizeFileName(file.name)}」を解析しています…`);

  try {
    const buf = await file.arrayBuffer();
    const ctx = ensureAudioContext();
    const decoded = await ctx.decodeAudioData(buf);

    if (decoded.duration > MAX_AUDIO_DURATION_SEC) {
      toggleRadarScan(false);
      showToast("音声は 90秒以内（推奨15〜60秒）をご利用ください");
      return;
    }

    const channels = [];
    for (let ch = 0; ch < decoded.numberOfChannels; ch += 1) {
      channels.push(new Float32Array(decoded.getChannelData(ch)));
    }

    state.audioName = sanitizeFileName(file.name);
    state.sampleRate = decoded.sampleRate;
    state.audioChannels = channels;
    state.durationSec = decoded.duration;
    state.playOffsetSec = 0;

    // 立ち絵が未アップロードの場合は公式リアルアバターをデフォルト補完する
    if (!state.avatarDrawable) {
      const demoAvatar = await loadDemoAvatarAsset();
      state.avatarDrawable = demoAvatar.img;
      state.imageColors = demoAvatar.imageColors;
      state.imageName = demoAvatar.fileName;
    }

    const audioLabel = document.getElementById("audio-file-label");
    if (audioLabel) audioLabel.textContent = state.audioName;

    setTimeout(() => {
      buildRecommendationsAndReveal();
      toggleRadarScan(false);
      showToast(`「${state.audioName}」からおすすめ3案を生成しました`);
    }, 180);
  } catch {
    toggleRadarScan(false);
    showToast("音声の読み込みに失敗しました。非破損の WAV / MP3 かご確認ください");
  }
}

/**
 * 立ち絵・アイコン画像を検査し、透過領域を除外して主要カラーを自動抽出する。
 */
async function handleImageFile(file) {
  if (!ALLOWED_IMAGE_EXT_RE.test(file.name) && !file.type.startsWith("image/")) {
    showToast("PNG / JPG / WebP などの画像ファイルを選択してください");
    return;
  }
  if (file.size > MAX_IMAGE_BYTES) {
    showToast("画像ファイルは 15MB 以下にしてください");
    return;
  }

  toggleRadarScan(true, `立ち絵「${sanitizeFileName(file.name)}」のカラーを抽出しています…`);
  const url = URL.createObjectURL(file);

  try {
    const img = await loadImageElement(url);
    const sampleSize = 180;
    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = sampleSize;
    tempCanvas.height = sampleSize;
    const tCtx = tempCanvas.getContext("2d");
    tCtx.clearRect(0, 0, sampleSize, sampleSize);
    const scale = Math.min(sampleSize / img.naturalWidth, sampleSize / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    tCtx.drawImage(img, (sampleSize - dw) / 2, (sampleSize - dh) / 2, dw, dh);
    const pxData = tCtx.getImageData(0, 0, sampleSize, sampleSize);

    state.avatarDrawable = img;
    state.imageName = sanitizeFileName(file.name);
    state.imageColors = extractDominantColorsFromPixels(pxData.data, sampleSize, sampleSize);

    const imgLabel = document.getElementById("image-file-label");
    if (imgLabel) imgLabel.textContent = state.imageName;

    // まだ音声が入っていない場合は、同梱の実声サンプルを仮セットして即 Cover Flow を出せるようにする
    if (!state.audioChannels) {
      const demoVoice = await loadDemoVoiceAsset();
      state.audioChannels = demoVoice.channels;
      state.sampleRate = demoVoice.sampleRate;
      state.durationSec = demoVoice.durationSec;
      state.audioName = demoVoice.fileName;
    }

    buildRecommendationsAndReveal();
    toggleRadarScan(false);
    showToast(`立ち絵のメインカラーを配色に反映しました`);
  } catch {
    toggleRadarScan(false);
    showToast("画像の読み込みに失敗しました。PNG / JPG をご確認ください");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * 1クリック「実声×公式アバター 3秒体験」（?demo=1 でも自動起動）を実行する。
 * 同梱の立花律実声（./assets/demo-voice.mp3）と公式透過アバター（./assets/demo-avatar.png）を読み込む。
 */
async function loadDemoExperience(withToast = true, dnaOverride = null) {
  stopPlayback();
  if (withToast) {
    toggleRadarScan(true, "実声と公式アバターを読み込んで解析中…");
  }

  try {
    const [demoVoice, demoAvatar] = await Promise.all([
      loadDemoVoiceAsset(),
      loadDemoAvatarAsset()
    ]);

    state.audioName = demoVoice.fileName;
    state.sampleRate = demoVoice.sampleRate;
    state.audioChannels = demoVoice.channels;
    state.durationSec = demoVoice.durationSec;
    state.playOffsetSec = 0;

    state.avatarDrawable = demoAvatar.img;
    state.imageColors = demoAvatar.imageColors;
    state.imageName = demoAvatar.fileName;

    const audioLabel = document.getElementById("audio-file-label");
    if (audioLabel) audioLabel.textContent = `公式実声 (${demoVoice.durationSec.toFixed(1)}秒)`;
    const imageLabel = document.getElementById("image-file-label");
    if (imageLabel) imageLabel.textContent = "立花律 公式アバター (透過PNG)";

    buildRecommendationsAndReveal(dnaOverride);
    toggleRadarScan(false);

    if (withToast) {
      showToast("実声×公式アバターからおすすめ3案を生成しました");
    }
  } catch {
    toggleRadarScan(false);
    showToast("サンプル素材の読込に失敗しました。ローカルサーバ経由で開くか音声をドロップしてください");
  }
}

/**
 * 音声特徴量と立ち絵色を統合し、Cover Flow 3案と画面各セクションを表示・連動させる。
 */
function buildRecommendationsAndReveal(dnaOverride = null) {
  state.audioAnalysis = analyzeAudioChannels(state.audioChannels, state.sampleRate, 30);

  const currentRatio = getActiveConfig()?.aspectRatio || "1:1";
  state.candidates = recommendThreeStyles(state.audioAnalysis, state.imageColors, currentRatio);
  state.activeSlot = 0;

  if (dnaOverride) {
    const decoded = decodeStyleDNA(dnaOverride);
    if (decoded) {
      state.candidates[0] = {
        slotTitle: "DNA読込デザイン",
        slotTag: "共有コード再現",
        config: decoded
      };
    }
  }

  // 各セクションを表示状態にする
  ["section-coverflow", "section-customize", "section-export", "mini-player-dock"].forEach((id) => {
    document.getElementById(id)?.classList.remove("is-hidden");
  });

  renderAnalysisStrip();
  buildCoverFlowDom();
  syncControlsFromActiveStyle();
  aspectSegmentedCtrl?.refresh();
  refreshBrowserCompatBanner();
  updatePlayerTimeUi();
  startPreviewAnimationLoop();
}

/**
 * 解析結果サマリーと抽出された立ち絵カラーのスウォッチ（丸見本）を安全にDOM描画する。
 */
function renderAnalysisStrip() {
  const strip = document.getElementById("analysis-strip");
  const textEl = document.getElementById("analysis-summary-text");
  const swatchBox = document.getElementById("swatch-container");
  if (!strip || !textEl || !swatchBox || !state.audioAnalysis) return;

  strip.classList.remove("is-hidden");
  const a = state.audioAnalysis;
  const alphaNote = state.imageColors?.hasTransparency ? "透過PNG認識済み" : "背景つき画像";
  textEl.textContent = `声質診断: ${a.voiceCategoryLabel}（尺 ${a.durationSec.toFixed(1)}s / 抑揚 ${a.dynamicRangeDb}dB / テンポ ${a.tempoBpm}BPM）｜ 画像: ${alphaNote}`;

  swatchBox.textContent = "";
  const colors = state.imageColors?.paletteHexes || ["#3B82F6", "#10B981"];
  colors.slice(0, 4).forEach((hex) => {
    const dot = document.createElement("span");
    dot.className = "color-swatch";
    dot.style.backgroundColor = hex;
    dot.title = hex;
    swatchBox.appendChild(dot);
  });
}

/**
 * Cover Flow 3Dカルーセルの3枚のカードDOMを textContent と Canvas だけで構築する。
 */
function buildCoverFlowDom() {
  const track = document.getElementById("coverflow-track");
  if (!track) return;

  track.textContent = "";
  cardDomRefs.length = 0;

  state.candidates.forEach((cand, idx) => {
    const card = document.createElement("article");
    card.className = "coverflow-card";
    card.setAttribute("role", "option");
    card.setAttribute("tabindex", "0");
    card.dataset.slotIndex = String(idx);

    const canvasWrap = document.createElement("div");
    canvasWrap.className = "coverflow-card-canvas-wrap";
    const canvas = document.createElement("canvas");
    canvasWrap.appendChild(canvas);

    const meta = document.createElement("div");
    meta.className = "coverflow-card-meta";

    const titles = document.createElement("div");
    titles.style.minWidth = "0";
    const h3 = document.createElement("h3");
    h3.className = "coverflow-card-title";
    const sub = document.createElement("p");
    sub.className = "coverflow-card-sub";
    titles.appendChild(h3);
    titles.appendChild(sub);

    const chip = document.createElement("span");
    chip.className = "signal-chip signal-chip--ok";

    meta.appendChild(titles);
    meta.appendChild(chip);

    card.appendChild(canvasWrap);
    card.appendChild(meta);

    card.addEventListener("click", () => {
      if (state.activeSlot !== idx) {
        selectCoverFlowSlot(idx);
      } else {
        togglePlayback();
      }
    });
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        selectCoverFlowSlot(idx);
      }
    });

    track.appendChild(card);
    cardDomRefs.push({ card, canvas, titleEl: h3, subEl: sub, chipEl: chip });
  });

  refreshCoverFlowMetaAndPositions();
}

function selectCoverFlowSlot(index) {
  state.activeSlot = ((index % 3) + 3) % 3;
  refreshCoverFlowMetaAndPositions();
  syncControlsFromActiveStyle();
  refreshBrowserCompatBanner();
}

function refreshCoverFlowMetaAndPositions() {
  updateCoverFlowPositions(cardDomRefs.map((r) => r.card), state.activeSlot);

  state.candidates.forEach((cand, idx) => {
    const dom = cardDomRefs[idx];
    if (!dom) return;
    const resolved = resolveStyle(cand.config, state.imageColors);
    dom.titleEl.textContent = `${cand.slotTitle}（${resolved.waveform.label}）`;
    dom.subEl.textContent = `${resolved.layout.label} × ${resolved.background.label} × ${resolved.font.label}`;
    dom.chipEl.textContent = cand.slotTag;

    // 選択されたアスペクト比に応じてプレビューCanvasの形を整える
    const previewDims = getPreviewCanvasDims(resolved.aspect.id);
    if (dom.canvas.width !== previewDims.w || dom.canvas.height !== previewDims.h) {
      dom.canvas.width = previewDims.w;
      dom.canvas.height = previewDims.h;
    }
  });

  const indicator = document.getElementById("coverflow-slot-indicator");
  if (indicator) {
    indicator.textContent = `案 ${state.activeSlot + 1} / 3`;
  }
}

function getPreviewCanvasDims(aspectId) {
  if (aspectId === "9:16") return { w: 270, h: 480 };
  if (aspectId === "16:9") return { w: 416, h: 234 };
  return { w: 360, h: 360 };
}

/**
 * Cover Flow 前後切替・無限ランダムガチャ・3案一括引き直しボタンを接続する。
 */
function bindCoverFlowControls() {
  document.getElementById("btn-cf-prev")?.addEventListener("click", () => {
    selectCoverFlowSlot(state.activeSlot - 1);
  });
  document.getElementById("btn-cf-next")?.addEventListener("click", () => {
    selectCoverFlowSlot(state.activeSlot + 1);
  });

  // 🎲 7,962万通りから自動生成（現在の選択スロットに新しいデザイン案を出す）
  document.getElementById("btn-gacha")?.addEventListener("click", () => {
    const active = getActiveConfig();
    const nextConfig = generateRandomStyle({
      aspectRatio: active.aspectRatio,
      extractedHue: state.imageColors?.dominantHue ?? null,
      sensitivity: active.sensitivity
    });
    const resolved = resolveStyle(nextConfig, state.imageColors);
    state.candidates[state.activeSlot] = {
      slotTitle: `ガチャ新案`,
      slotTag: `${resolved.motion.label}・AA ${resolved.palette.minContrast}:1`,
      config: nextConfig
    };

    const dom = cardDomRefs[state.activeSlot];
    if (dom?.titleEl) {
      dom.titleEl.classList.remove("text-reveal");
      void dom.titleEl.offsetWidth;
      dom.titleEl.classList.add("text-reveal");
    }

    refreshCoverFlowMetaAndPositions();
    syncControlsFromActiveStyle();
    showToast(`新しい組み合わせ「${resolved.waveform.label} × ${resolved.layout.label}」を生成しました`);
  });

  // ✨ 3案まとめて引き直す
  document.getElementById("btn-reroll-three")?.addEventListener("click", () => {
    const active = getActiveConfig();
    state.candidates = [0, 1, 2].map((slotIdx) => {
      const cfg = generateRandomStyle({
        aspectRatio: active.aspectRatio,
        extractedHue: state.imageColors?.dominantHue ?? null,
        sensitivity: active.sensitivity
      });
      const res = resolveStyle(cfg, state.imageColors);
      return {
        slotTitle: `ランダム案 ${slotIdx + 1}`,
        slotTag: res.motion.label,
        config: cfg
      };
    });
    refreshCoverFlowMetaAndPositions();
    syncControlsFromActiveStyle();
    showToast("7,962万通りから3案まとめて新しく生成しました");
  });
}

/**
 * 第2層：テキスト入力・感度・8軸プルダウン・DNAコード操作を接続する。
 */
function bindCustomizeControls() {
  const bindText = (id, key) => {
    const inp = document.getElementById(id);
    if (!inp) return;
    inp.addEventListener("input", () => {
      state[key] = inp.value;
    });
  };
  bindText("inp-artist-name", "artistName");
  bindText("inp-role-title", "roleTitle");
  bindText("inp-quote-text", "quoteText");

  const sensRange = document.getElementById("rng-sensitivity");
  const sensVal = document.getElementById("rng-sensitivity-val");
  sensRange?.addEventListener("input", () => {
    const val = Number(sensRange.value);
    if (sensVal) sensVal.textContent = `${val}%`;
    updateActiveConfig({ sensitivity: val });
  });

  const imgColorChk = document.getElementById("chk-use-image-palette");
  imgColorChk?.addEventListener("change", () => {
    updateActiveConfig({
      useImagePalette: imgColorChk.checked,
      extractedHue: state.imageColors?.dominantHue ?? null
    });
    showToast(imgColorChk.checked ? "立ち絵の主要色に配色を合わせました" : "配色理論の標準基調へ戻しました");
  });

  const axisBindings = [
    ["sel-waveform", "waveformIndex"],
    ["sel-motion", "motionIndex"],
    ["sel-layout", "layoutIndex"],
    ["sel-frame", "frameIndex"],
    ["sel-background", "backgroundIndex"],
    ["sel-palette", "paletteIndex"],
    ["sel-font", "fontIndex"],
    ["sel-overlay", "overlayIndex"]
  ];

  axisBindings.forEach(([domId, propKey]) => {
    const sel = document.getElementById(domId);
    sel?.addEventListener("change", () => {
      updateActiveConfig({ [propKey]: Number(sel.value) });
    });
  });

  // DNA コード操作（読込・コードコピー・URL共有）
  document.getElementById("btn-apply-dna")?.addEventListener("click", () => {
    const raw = document.getElementById("inp-dna-code")?.value || "";
    applyDnaFromString(raw, true);
  });

  document.getElementById("btn-copy-dna")?.addEventListener("click", async () => {
    const dna = document.getElementById("inp-dna-code")?.value || "";
    if (!dna) return;
    await copyTextSafe(dna, "スタイルDNAコードをコピーしました");
  });

  document.getElementById("btn-copy-dna-url")?.addEventListener("click", async () => {
    const dna = document.getElementById("inp-dna-code")?.value || "";
    if (!dna) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}#dna=${dna}`;
    window.history.replaceState(null, "", `#dna=${dna}`);
    await copyTextSafe(shareUrl, "共有URL（#dna=付き）をコピーしました");
  });
}

function getActiveConfig() {
  return state.candidates[state.activeSlot]?.config || createStyleConfig();
}

function updateActiveConfig(patch) {
  if (!state.candidates.length) return;
  const current = getActiveConfig();
  const next = createStyleConfig({ ...current, ...patch });
  state.candidates[state.activeSlot] = {
    ...state.candidates[state.activeSlot],
    config: next
  };
  refreshCoverFlowMetaAndPositions();
  syncControlsFromActiveStyle();
}

/**
 * 現在選択中のスタイル設定を第2層UI・WCAGバッジ・DNAコード・書き出し仕様欄へ同期する。
 */
function syncControlsFromActiveStyle() {
  const cfg = getActiveConfig();
  const resolved = resolveStyle(cfg, state.imageColors);

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = String(val);
  };
  setVal("sel-waveform", cfg.waveformIndex);
  setVal("sel-motion", cfg.motionIndex);
  setVal("sel-layout", cfg.layoutIndex);
  setVal("sel-frame", cfg.frameIndex);
  setVal("sel-background", cfg.backgroundIndex);
  setVal("sel-palette", cfg.paletteIndex);
  setVal("sel-font", cfg.fontIndex);
  setVal("sel-overlay", cfg.overlayIndex);
  setVal("rng-sensitivity", cfg.sensitivity);

  const sensLabel = document.getElementById("rng-sensitivity-val");
  if (sensLabel) sensLabel.textContent = `${cfg.sensitivity}%`;

  const imgColorChk = document.getElementById("chk-use-image-palette");
  if (imgColorChk) imgColorChk.checked = cfg.useImagePalette;

  aspectSegmentedCtrl?.selectByValue(cfg.aspectRatio);

  const contrastBadge = document.getElementById("wcag-contrast-badge");
  if (contrastBadge) {
    contrastBadge.textContent = `WCAG AA ${resolved.palette.minContrast}:1 保証`;
  }

  const dnaStr = encodeStyleDNA(cfg);
  const dnaInput = document.getElementById("inp-dna-code");
  if (dnaInput) dnaInput.value = dnaStr;

  const specSummary = document.getElementById("export-spec-summary");
  if (specSummary) {
    specSummary.textContent = `出力仕様：${resolved.aspect.width}×${resolved.aspect.height} (${resolved.aspect.id}) / 30fps / 尺 ${state.durationSec.toFixed(1)}秒 / H.264 + AAC (.mp4)`;
  }

  const miniTitle = document.getElementById("mini-player-title");
  if (miniTitle) {
    miniTitle.textContent = `${state.artistName || "ボイスサンプル"} — ${resolved.waveform.label} (${dnaStr})`;
  }
}

function applyDnaFromString(rawStr, notify = true) {
  const decoded = decodeStyleDNA(rawStr);
  if (!decoded) {
    if (notify) showToast("無効なスタイルDNAコードです（例：VWC-XXXXXX-XXXX-XX）");
    return false;
  }
  if (!state.candidates.length) {
    loadDemoExperience(false, rawStr);
    return true;
  }
  state.candidates[state.activeSlot] = {
    slotTitle: "DNA再現スタイル",
    slotTag: "共有コード読込",
    config: decoded
  };
  refreshCoverFlowMetaAndPositions();
  syncControlsFromActiveStyle();
  refreshBrowserCompatBanner();
  if (notify) showToast(`スタイルDNA「${encodeStyleDNA(decoded)}」を再現しました`);
  return true;
}

/**
 * Cover Flow 3枚のキャンバスをアニメーションループで滑らかに描画する。
 */
function startPreviewAnimationLoop() {
  if (state.animRafId) cancelAnimationFrame(state.animRafId);
  state.lastAnimMs = performance.now();
  let tick = 0;

  const loop = (nowMs) => {
    const dt = Math.min(0.1, (nowMs - state.lastAnimMs) / 1000);
    state.lastAnimMs = nowMs;

    if (state.isPlaying) {
      state.playOffsetSec = getCurrentPlaybackSec();
      if (state.playOffsetSec >= state.durationSec) {
        stopPlayback(true);
      }
      updatePlayerTimeUi();
    } else {
      state.idleTimeSec += dt;
    }

    const renderTime = state.isPlaying ? state.playOffsetSec : state.idleTimeSec;

    // 選択中の中央カードは毎フレーム、左右の待機カードは負荷軽減のため間引いて更新する
    state.candidates.forEach((cand, idx) => {
      if (idx !== state.activeSlot && tick % 4 !== 0) return;
      const dom = cardDomRefs[idx];
      if (!dom) return;
      const ctx = dom.canvas.getContext("2d");
      const resolved = resolveStyle(cand.config, state.imageColors);
      renderCardFrame(ctx, dom.canvas.width, dom.canvas.height, {
        timeSec: renderTime,
        style: resolved,
        audioAnalysis: state.audioAnalysis,
        avatarImage: state.avatarDrawable,
        artistName: state.artistName,
        roleTitle: state.roleTitle,
        quoteText: state.quoteText
      });
    });

    tick += 1;
    state.animRafId = requestAnimationFrame(loop);
  };

  state.animRafId = requestAnimationFrame(loop);
}

/**
 * 下部 Mini Player の再生・一時停止・音量調整を接続する。
 */
function bindPlayerControls() {
  document.getElementById("btn-play-toggle")?.addEventListener("click", togglePlayback);

  const volRange = document.getElementById("rng-volume");
  const bulgeWrap = document.getElementById("bulge-volume");
  if (volRange) {
    volRange.addEventListener("input", () => {
      state.volume = Number(volRange.value) / 100;
      if (state.activeGain) state.activeGain.gain.value = state.volume;
      bulgeWrap?.classList.add("is-active");
    });
    const releaseBulge = () => bulgeWrap?.classList.remove("is-active");
    volRange.addEventListener("pointerup", releaseBulge);
    volRange.addEventListener("change", releaseBulge);
  }
}

function togglePlayback() {
  if (!state.audioChannels) return;
  if (state.isPlaying) {
    state.playOffsetSec = getCurrentPlaybackSec();
    stopPlayback(false);
  } else {
    if (state.playOffsetSec >= state.durationSec - 0.05) {
      state.playOffsetSec = 0;
    }
    startPlaybackFrom(state.playOffsetSec);
  }
}

function startPlaybackFrom(offsetSec) {
  if (!state.audioChannels) return;
  stopAudioSourceOnly();

  const ctx = ensureAudioContext();
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }

  const buffer = ctx.createBuffer(state.audioChannels.length, state.audioChannels[0].length, state.sampleRate);
  state.audioChannels.forEach((chArr, idx) => buffer.copyToChannel(chArr, idx));

  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const gain = ctx.createGain();
  gain.gain.value = state.volume;

  src.connect(gain);
  gain.connect(ctx.destination);

  const safeOffset = Math.max(0, Math.min(state.durationSec - 0.02, offsetSec));
  src.start(0, safeOffset);

  state.activeSource = src;
  state.activeGain = gain;
  state.playOffsetSec = safeOffset;
  state.playStartedAtCtx = ctx.currentTime;
  state.isPlaying = true;
  syncPlayerUiState();
}

function stopPlayback(resetToZero = false) {
  stopAudioSourceOnly();
  state.isPlaying = false;
  if (resetToZero) state.playOffsetSec = 0;
  syncPlayerUiState();
  updatePlayerTimeUi();
}

function stopAudioSourceOnly() {
  if (state.activeSource) {
    try {
      state.activeSource.stop();
      state.activeSource.disconnect();
    } catch {
      // すでに停止している場合は無視
    }
    state.activeSource = null;
  }
}

function getCurrentPlaybackSec() {
  if (!state.isPlaying || !state.audioCtx) return state.playOffsetSec;
  return Math.min(state.durationSec, state.playOffsetSec + (state.audioCtx.currentTime - state.playStartedAtCtx));
}

function syncPlayerUiState() {
  const btn = document.getElementById("btn-play-toggle");
  const bars = document.getElementById("wave-bars");
  if (btn) btn.textContent = state.isPlaying ? "⏸" : "▶";
  if (bars) bars.classList.toggle("is-playing", state.isPlaying);
}

function updatePlayerTimeUi() {
  const el = document.getElementById("player-time");
  if (!el) return;
  const cur = state.isPlaying ? getCurrentPlaybackSec() : state.playOffsetSec;
  el.textContent = `${formatClock(cur)} / ${formatClock(state.durationSec)}`;
}

/**
 * MP4（または互換WebM）動画書き出しボタンを接続し、進捗と保存リンクを表示する。
 */
function bindExportButton() {
  const btn = document.getElementById("btn-export-mp4");
  if (!btn) return;

  btn.addEventListener("click", async () => {
    if (!state.audioChannels || state.isExporting) return;
    stopPlayback();

    const cfg = getActiveConfig();
    const resolved = resolveStyle(cfg, state.imageColors);
    const { width, height } = resolved.aspect;

    state.isExporting = true;
    btn.disabled = true;

    const progressWrap = document.getElementById("export-progress-wrap");
    const progressText = document.getElementById("export-progress-text");
    const progressPct = document.getElementById("export-progress-pct");
    const progressBar = document.getElementById("export-progress-bar");
    const downloadBox = document.getElementById("export-download-box");
    const downloadLink = document.getElementById("export-download-link");
    const downloadMeta = document.getElementById("export-download-meta");

    progressWrap?.classList.remove("is-hidden");
    downloadBox?.classList.add("is-hidden");

    try {
      const result = await exportCardVideo({
        width,
        height,
        fps: 30,
        durationSec: state.durationSec,
        channels: state.audioChannels,
        sampleRate: state.sampleRate,
        renderFrameFn: (ctx, w, h, t) => {
          renderCardFrame(ctx, w, h, {
            timeSec: t,
            style: resolved,
            audioAnalysis: state.audioAnalysis,
            avatarImage: state.avatarDrawable,
            artistName: state.artistName,
            roleTitle: state.roleTitle,
            quoteText: state.quoteText
          });
        },
        onProgress: ({ ratio, message }) => {
          const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
          if (progressText) progressText.textContent = message;
          if (progressPct) progressPct.textContent = `${pct}%`;
          if (progressBar) progressBar.style.width = `${pct}%`;
        }
      });

      if (state.exportUrl) {
        URL.revokeObjectURL(state.exportUrl);
      }
      state.exportUrl = URL.createObjectURL(result.blob);
      const safeSlug = (state.artistName || "voice_wave_card").replace(/[^\w\u3040-\u30ff\u4e00-\u9faf-]+/g, "_");
      const fileName = `${safeSlug}_${resolved.aspect.id.replace(":", "x")}.${result.extension}`;

      if (downloadLink) {
        downloadLink.href = state.exportUrl;
        downloadLink.download = fileName;
        downloadLink.textContent = `↓ ${result.extension.toUpperCase()} を保存する (${(result.blob.size / 1024 / 1024).toFixed(2)} MB)`;
      }
      if (downloadMeta) {
        const modeText = result.mode === "webcodecs-mp4" ? "WebCodecs MP4 (H.264/AAC)" : "MediaRecorder 互換出力";
        downloadMeta.textContent = `完成: ${fileName} — ${modeText}`;
      }
      downloadBox?.classList.remove("is-hidden");
      showToast(`動画書き出しが完了しました（${fileName}）`);
    } catch (err) {
      if (progressText) progressText.textContent = err?.message || "書き出し中にエラーが発生しました";
      showToast("動画の書き出しに失敗しました。PC Chrome / Edge / 最新Safari でお試しください");
    } finally {
      state.isExporting = false;
      btn.disabled = false;
    }
  });
}

/**
 * 左の浮遊ガラスドックによるセクションジャンプを接続する。
 */
function bindDockNavigation() {
  const buttons = Array.from(document.querySelectorAll(".dock-btn"));
  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.dataset.target;
      const target = document.getElementById(targetId);
      if (!target || target.classList.contains("is-hidden")) {
        showToast("まず STEP 1 で音声を入れるか、3秒体験を押してください");
        return;
      }
      buttons.forEach((b) => b.classList.toggle("is-active", b === btn));
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
}

function toggleRadarScan(visible, message = "") {
  const banner = document.getElementById("radar-banner");
  const text = document.getElementById("radar-status-text");
  if (!banner) return;
  banner.classList.toggle("is-visible", visible);
  if (text && message) text.textContent = message;
}

function ensureAudioContext() {
  if (!state.audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    state.audioCtx = new AudioCtx();
  }
  return state.audioCtx;
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Image decode failed"));
    img.src = src;
  });
}

function extractDnaFromHash() {
  const hash = window.location.hash || "";
  const m = hash.match(/dna=([^&]+)/i);
  return m ? decodeURIComponent(m[1]) : null;
}

async function copyTextSafe(text, toastMsg) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const tmp = document.createElement("textarea");
      tmp.value = text;
      tmp.style.position = "fixed";
      tmp.style.opacity = "0";
      document.body.appendChild(tmp);
      tmp.select();
      document.execCommand("copy");
      tmp.remove();
    }
    showToast(toastMsg);
  } catch {
    showToast("クリップボードへのコピーがブロックされました");
  }
}

function sanitizeFileName(name) {
  return String(name || "media").replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").slice(0, 64);
}

function formatClock(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = (s % 60).toFixed(1).padStart(4, "0");
  return `${mins}:${rem}`;
}
