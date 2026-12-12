// style-engine.js — 8つの独立したデザイン軸（7,962万通り超）の定義・WCAG AA文字コントラスト自動保証・決定論的DNAコード符号化を担当するスタイルエンジン

/**
 * 軸1：波形エンジン（12種）
 * 声の周波数（低・中・高音）や音量に連動して動きを変える描画スタイルの一覧
 */
export const WAVEFORMS = [
  { id: "symmetric-bars", label: "対称バー", desc: "上下に対称に伸び縮みする王道スタジオバー" },
  { id: "neon-hairline", label: "極細ネオン", desc: "繊細に発光する細い光線の連続波形" },
  { id: "circular-aura", label: "円形オーラ", desc: "立ち絵の周囲をぐるりと取り巻く放射波形" },
  { id: "vinyl-groove", label: "レコード盤", desc: "音に合わせて回転し脈打つ同心円の溝" },
  { id: "liquid-orb", label: "リキッド球体", desc: "声の勢いで有機的に揺らぐガラス状の玉" },
  { id: "ribbon-wave", label: "リボン帯", desc: "絹のリボンが風になびくような多層カーブ" },
  { id: "ecg-pulse", label: "心電図", desc: "声のアクセントで鋭く脈打つドラマティック波形" },
  { id: "particle-dance", label: "粒子ダンス", desc: "音圧に合わせて光の粒が跳ね踊るビジュアライザ" },
  { id: "spectrogram-stack", label: "スペクトログラム", desc: "声の高さと厚みを層で映す分析風ブロック" },
  { id: "lyric-reactive", label: "文字連動", desc: "セリフや名前を囲み強調するパルスフレーム" },
  { id: "dual-ripple", label: "二重波紋", desc: "声の一拍ごとに水面へ広がる二重のリング" },
  { id: "step-bars-3d", label: "3D風ステップバー", desc: "奥行き感と階段状の光沢を持つ立体バー" }
];

/**
 * 軸2：動きの質感（4種）
 * 音量の変化をアニメのコマへ伝えるときの「バネの硬さや滑らかさ」
 */
export const MOTIONS = [
  { id: "sharp", label: "シャープ", smoothing: 0.22, bounce: 0.0, speedMul: 1.35 },
  { id: "smooth", label: "なめらか", smoothing: 0.58, bounce: 0.08, speedMul: 1.0 },
  { id: "bounce", label: "バウンス", smoothing: 0.32, bounce: 0.34, speedMul: 1.2 },
  { id: "breath", label: "ゆったり呼吸", smoothing: 0.78, bounce: 0.05, speedMul: 0.68 }
];

/**
 * 軸3：構図テンプレート（8種）
 * 立ち絵・名前・セリフ・波形の「配置の設計図」
 */
export const LAYOUTS = [
  { id: "center-hero", label: "中央ヒーロー", desc: "中央に立ち絵と波形を堂々と配置する王道構図" },
  { id: "split-vertical", label: "上下2分割", desc: "上にキャラ、下にセリフと波形を整理する構図" },
  { id: "magazine-cover", label: "雑誌表紙", desc: "大きな見出しと縦帯を活かしたファッション誌風" },
  { id: "game-dialogue", label: "ゲームセリフ枠", desc: "ノベルゲーム風の台詞ウィンドウを下部に配置" },
  { id: "vinyl-sleeve", label: "レコードジャケット", desc: "正方形の音楽ジャケ写風に洗練された余白設計" },
  { id: "cinema-letterbox", label: "シネマ枠", desc: "上下の黒帯（レターボックス）で映画予告風に演出" },
  { id: "profile-card", label: "プロフィールカード", desc: "名刺のように左キャラ・右情報の整理された配置" },
  { id: "minimal-full", label: "ミニマル全面", desc: "背景と波形を大きく使い、最小限の文字だけ載せる" }
];

/**
 * 軸4：立ち絵・アイコン枠（8種）
 * キャラクター画像をどんな額縁（フレーム）で飾るか
 */
export const FRAMES = [
  { id: "circle", label: "円形" },
  { id: "rounded", label: "角丸カード" },
  { id: "floating-cutout", label: "透過立ち絵そのまま浮遊" },
  { id: "polaroid", label: "ポラロイド風" },
  { id: "hexagon", label: "六角形エンブレム" },
  { id: "dual-glow-ring", label: "二重発光リング" },
  { id: "film-frame", label: "フィルムコマ枠" },
  { id: "soft-blend", label: "背景溶け込み" }
];

/**
 * 軸5：背景ジェネレーター（10種）
 * 外部画像を使わずにプログラムだけで描き出す10種類の背景表現
 */
export const BACKGROUNDS = [
  { id: "auto-gradient", label: "自動グラデ" },
  { id: "moving-mesh", label: "動くメッシュ" },
  { id: "studio-bokeh", label: "スタジオぼかし" },
  { id: "micro-grid", label: "微細グリッド" },
  { id: "paper-grain", label: "紙質感" },
  { id: "frosted-glass", label: "すりガラス" },
  { id: "stardust", label: "星屑" },
  { id: "raindrop", label: "雨粒" },
  { id: "light-rays", label: "光線" },
  { id: "solid-minimal", label: "単色ミニマル" }
];

/**
 * 軸6（構成要素A）：9つの配色基調（ベースとなる色味と雰囲気）
 * ここに立ち絵から抽出した色相（Hue）を差し替えることもできる
 */
export const PALETTE_BASES = [
  { id: "ice-azure", label: "アイスブルー", hue: 214, sat: 82, darkPrefer: false },
  { id: "reverb-mint", label: "エメラルドミント", hue: 160, sat: 74, darkPrefer: false },
  { id: "sunset-coral", label: "サンセットコーラル", hue: 14, sat: 84, darkPrefer: false },
  { id: "royal-violet", label: "ロイヤルバイオレット", hue: 264, sat: 76, darkPrefer: true },
  { id: "amber-gold", label: "ゴールデンアンバー", hue: 38, sat: 88, darkPrefer: true },
  { id: "rose-sakura", label: "ローズピンク", hue: 336, sat: 78, darkPrefer: false },
  { id: "midnight-navy", label: "ナイトネイビー", hue: 228, sat: 72, darkPrefer: true },
  { id: "forest-sage", label: "フォレストセージ", hue: 142, sat: 52, darkPrefer: true },
  { id: "silver-mono", label: "モノクロシルバー", hue: 215, sat: 14, darkPrefer: true }
];

/**
 * 軸6（構成要素B）：6つの色彩調和理論（色相環での組み合わせ法則）
 * 9基調 × 6理論 ＝ 54通りの配色パターンを形成する
 */
export const PALETTE_THEORIES = [
  { id: "complementary", label: "補色コントラスト", hueShift: 180, mode: "vivid" },
  { id: "analogous", label: "類似グラデ調和", hueShift: 32, mode: "soft" },
  { id: "triadic", label: "トライアド3色", hueShift: 120, mode: "balanced" },
  { id: "monochrome", label: "単色ワントーン", hueShift: 0, mode: "mono" },
  { id: "split-comp", label: "スプリット補色", hueShift: 150, mode: "rich" },
  { id: "neon-invert", label: "ネオンダーク発光", hueShift: 195, mode: "neon" }
];

/**
 * 9基調 × 6理論を掛け合わせた 54種の離散配色カタログ
 */
export const PALETTES = (() => {
  const list = [];
  for (let b = 0; b < PALETTE_BASES.length; b += 1) {
    for (let t = 0; t < PALETTE_THEORIES.length; t += 1) {
      const base = PALETTE_BASES[b];
      const theory = PALETTE_THEORIES[t];
      list.push({
        id: `${base.id}__${theory.id}`,
        label: `${base.label} × ${theory.label}`,
        baseIndex: b,
        theoryIndex: t,
        base,
        theory
      });
    }
  }
  return list;
})();

/**
 * 軸7：フォント雰囲気（6種）
 * 外部CDN通信ゼロ（connect-src 'none'）を守るため、端末内蔵フォントと安全フォントスタックで構成
 */
export const FONTS = [
  {
    id: "modern-gothic",
    label: "モダンゴシック",
    family: '"Hiragino Kaku Gothic ProN", "Hiragino Sans", "Yu Gothic UI", "Meiryo", sans-serif',
    weightTitle: "800",
    letterSpacing: "0.02em"
  },
  {
    id: "elegant-mincho",
    label: "上品明朝",
    family: '"Hiragino Mincho ProN", "Yu Mincho", "MS PMincho", Georgia, serif',
    weightTitle: "700",
    letterSpacing: "0.06em"
  },
  {
    id: "rounded-pop",
    label: "丸ポップ",
    family: '"Hiragino Maru Gothic ProN", "Rounded Mplus 1c", "Yu Gothic UI", sans-serif',
    weightTitle: "800",
    letterSpacing: "0.03em"
  },
  {
    id: "pixel-retro",
    label: "ドット・ゲーム風",
    family: 'ui-monospace, "SF Mono", "Osaka-Mono", Menlo, Consolas, monospace',
    weightTitle: "800",
    letterSpacing: "0.08em"
  },
  {
    id: "handwritten-soft",
    label: "手書き・やわらか",
    family: '"Klee One", "YuKyokasho", "Hiragino Maru Gothic ProN", "Hiragino Mincho ProN", cursive, sans-serif',
    weightTitle: "600",
    letterSpacing: "0.04em"
  },
  {
    id: "cool-display",
    label: "クール英字見出し",
    family: '"Avenir Next", "Helvetica Neue", "Hiragino Sans", Arial, sans-serif',
    weightTitle: "900",
    letterSpacing: "0.1em"
  }
];

/**
 * 軸8：演出オーバーレイ（8種）
 * 映像の最前面に重ねて空気感を作る粒子やレンズ質感
 */
export const OVERLAYS = [
  { id: "light-motes", label: "光粒" },
  { id: "petals", label: "花びら" },
  { id: "sparks", label: "火花" },
  { id: "scanlines", label: "スキャンライン" },
  { id: "film-grain", label: "フィルム粒子" },
  { id: "vignette", label: "ビネット" },
  { id: "sparkles", label: "きらめき" },
  { id: "none", label: "なし" }
];

/**
 * 出力動画の縦横比（アスペクト比）3種
 * X / Threads / TikTok / YouTube で標準的な解像度を採用している
 */
export const ASPECT_RATIOS = {
  "1:1": { id: "1:1", label: "1:1 正方形 (X/Instagram)", width: 1080, height: 1080 },
  "9:16": { id: "9:16", label: "9:16 縦長 (ショート/Reels)", width: 1080, height: 1920 },
  "16:9": { id: "16:9", label: "16:9 横長 (YouTube/Xワイド)", width: 1280, height: 720 }
};

export const ASPECT_RATIO_KEYS = ["1:1", "9:16", "16:9"];

const BASE36_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/**
 * 8つの独立したデザイン軸を掛け合わせた厳密な総組み合わせ数を返す。
 * 引数: なし → 戻り値: 79,626,240（12 × 4 × 8 × 8 × 10 × 54 × 6 × 8）
 */
export function getCombinationCount() {
  return (
    WAVEFORMS.length *
    MOTIONS.length *
    LAYOUTS.length *
    FRAMES.length *
    BACKGROUNDS.length *
    PALETTES.length *
    FONTS.length *
    OVERLAYS.length
  );
}

/**
 * HSL（色相0〜360・彩度0〜100・明度0〜100）を #RRGGBB の16進カラー文字列へ変換する。
 * h: 色相, s: 彩度(%), l: 明度(%) → 戻り値: '#rrggbb'形式の文字列
 */
export function hslToHex(h, s, l) {
  const hue = ((Number(h) % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, Number(s))) / 100;
  const lig = Math.max(0, Math.min(100, Number(l))) / 100;

  // 色の濃さ（c）と色相の位置（x）から赤・緑・青の成分を求める
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) { r = c; g = x; }
  else if (hue < 120) { r = x; g = c; }
  else if (hue < 180) { g = c; b = x; }
  else if (hue < 240) { g = x; b = c; }
  else if (hue < 300) { r = x; b = c; }
  else { r = c; b = x; }

  const toHex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * #RRGGBB または rgb(...) 形式の色文字列を { r, g, b } の数値へ分解する。
 * colorStr: 色文字列 → 戻り値: { r, g, b }（各 0〜255）
 */
export function parseColorRgb(colorStr) {
  if (typeof colorStr !== "string") return { r: 0, g: 0, b: 0 };
  const trimmed = colorStr.trim();
  if (trimmed.startsWith("#")) {
    let hex = trimmed.slice(1);
    if (hex.length === 3) {
      hex = hex.split("").map((ch) => ch + ch).join("");
    }
    if (hex.length >= 6) {
      return {
        r: parseInt(hex.slice(0, 2), 16) || 0,
        g: parseInt(hex.slice(2, 4), 16) || 0,
        b: parseInt(hex.slice(4, 6), 16) || 0
      };
    }
  }
  const match = trimmed.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (match) {
    return {
      r: Math.max(0, Math.min(255, Math.round(Number(match[1])))),
      g: Math.max(0, Math.min(255, Math.round(Number(match[2])))),
      b: Math.max(0, Math.min(255, Math.round(Number(match[3])))),
    };
  }
  return { r: 0, g: 0, b: 0 };
}

/**
 * RGB（赤・緑・青）から WCAG 2.1（国際的な文字の見やすさ基準）の相対輝度を計算する。
 * colorStr: 色文字列 → 戻り値: 0.0（完全な黒）〜 1.0（完全な白）
 */
export function relativeLuminance(colorStr) {
  const { r, g, b } = parseColorRgb(colorStr);
  const toLinear = (channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * 2つの色のコントラスト比（明るさの差の倍率）を計算する。
 * colorA: 前景色, colorB: 背景色 → 戻り値: 1.0 〜 21.0 の数値（AA基準は 4.5 以上）
 */
export function contrastRatio(colorA, colorB) {
  const lumA = relativeLuminance(colorA);
  const lumB = relativeLuminance(colorB);
  const bright = Math.max(lumA, lumB);
  const dark = Math.min(lumA, lumB);
  return (bright + 0.05) / (dark + 0.05);
}

/**
 * #RRGGBB 文字列を HSL（色相・彩度・明度）へ変換する。
 * hex: '#rrggbb'文字列 → 戻り値: { h, s, l }
 */
export function hexToHsl(hex) {
  const { r, g, b } = parseColorRgb(hex);
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

/**
 * 任意の背景色に対して、文字とのコントラスト比が目標値（既定 4.6）以上になる文字色を選ぶ。
 * targetBg: 背景色, preferredLight: 明色候補, preferredDark: 暗色候補 → 戻り値: '#rrggbb'
 */
function pickBestInkForBg(targetBg, preferredLight = "#F8FAFC", preferredDark = "#0F172A") {
  const lightRatio = contrastRatio(preferredLight, targetBg);
  const darkRatio = contrastRatio(preferredDark, targetBg);
  if (lightRatio >= darkRatio) {
    return lightRatio >= 4.6 ? preferredLight : "#FFFFFF";
  }
  return darkRatio >= 4.6 ? preferredDark : "#09090B";
}

/**
 * 背景色と文字色のコントラスト比が目標（4.6:1）未満なら、背景色の明度を少しずつ寄せて必ず達成させる。
 * surfaceHex: 調整対象の面の色, inkHex: 文字色, minRatio: 最低比率 → 戻り値: 調整済みの '#rrggbb'
 */
function adjustSurfaceForInk(surfaceHex, inkHex, minRatio = 4.65) {
  if (contrastRatio(inkHex, surfaceHex) >= minRatio) {
    return surfaceHex;
  }
  const hsl = hexToHsl(surfaceHex);
  const inkIsLight = relativeLuminance(inkHex) > 0.5;
  // 文字が白系なら背景を暗くし、文字が黒系なら背景を明るくする段階調整
  let l = hsl.l;
  for (let step = 0; step < 32; step += 1) {
    l = inkIsLight ? Math.max(4, l - 4) : Math.min(96, l + 4);
    const candidate = hslToHex(hsl.h, Math.min(hsl.s, 72), l);
    if (contrastRatio(inkHex, candidate) >= minRatio) {
      return candidate;
    }
  }
  return inkIsLight ? "#09090B" : "#F8FAFC";
}

/**
 * 配色パレットを受け取り、背景・カード・バッジ上のすべての文字で WCAG AA（4.5:1以上）を自動保証する。
 * palette: 生の配色オブジェクト → 戻り値: コントラスト保証済みの配色オブジェクト（minContrast付）
 */
export function ensureReadablePalette(palette) {
  const safe = { ...palette };

  // 1. 主背景と副背景が明暗の極端な分裂を起こさないよう、主背景の明るさ側へ主文字色を決定
  const bgLum = relativeLuminance(safe.bgPrimary);
  const isDarkTheme = bgLum < 0.34;
  safe.isDarkSurface = isDarkTheme;

  // 主文字色を確定し、主・副背景とカード面で補助文字まで含めて十分読める余裕（6.2:1以上）を確保する
  safe.textPrimary = isDarkTheme ? "#F8FAFC" : "#0F172A";
  safe.bgPrimary = adjustSurfaceForInk(safe.bgPrimary, safe.textPrimary, 6.2);
  safe.bgSecondary = adjustSurfaceForInk(safe.bgSecondary, safe.textPrimary, 6.2);
  safe.cardBg = adjustSurfaceForInk(safe.cardBg, safe.textPrimary, 6.2);

  // 2. 補助文字（肩書きなど）もカード背景・主背景・副背景すべてに対して 4.65:1 以上を保証する
  const secCandidate = safe.textSecondary || (isDarkTheme ? "#CBD5E1" : "#334155");
  if (
    contrastRatio(secCandidate, safe.cardBg) >= 4.65 &&
    contrastRatio(secCandidate, safe.bgPrimary) >= 4.65 &&
    contrastRatio(secCandidate, safe.bgSecondary) >= 4.65
  ) {
    safe.textSecondary = secCandidate;
  } else {
    const secHsl = hexToHsl(secCandidate);
    let fixedSec = null;
    for (let step = 0; step < 32; step += 1) {
      const l = isDarkTheme ? Math.min(99, 72 + step) : Math.max(2, 34 - step);
      const tryHex = hslToHex(secHsl.h, Math.min(secHsl.s, 28), l);
      if (
        contrastRatio(tryHex, safe.cardBg) >= 4.65 &&
        contrastRatio(tryHex, safe.bgPrimary) >= 4.65 &&
        contrastRatio(tryHex, safe.bgSecondary) >= 4.65
      ) {
        fixedSec = tryHex;
        break;
      }
    }
    safe.textSecondary = fixedSec || safe.textPrimary;
  }

  // 3. バッジ背景に対するバッジ文字も確実に 4.6:1 以上を保つ
  safe.badgeBg = safe.badgeBg || safe.accent;
  safe.badgeText = pickBestInkForBg(safe.badgeBg, "#FFFFFF", "#09090B");
  if (contrastRatio(safe.badgeText, safe.badgeBg) < 4.6) {
    safe.badgeBg = adjustSurfaceForInk(safe.badgeBg, safe.badgeText, 4.7);
  }

  // 4. 最終チェックとして全重要ペアの最小コントラスト比を記録する
  const ratios = [
    contrastRatio(safe.textPrimary, safe.bgPrimary),
    contrastRatio(safe.textPrimary, safe.bgSecondary),
    contrastRatio(safe.textPrimary, safe.cardBg),
    contrastRatio(safe.textSecondary, safe.cardBg),
    contrastRatio(safe.textSecondary, safe.bgPrimary),
    contrastRatio(safe.badgeText, safe.badgeBg)
  ];
  safe.minContrast = Number(Math.min(...ratios).toFixed(2));
  return safe;
}

/**
 * 配色インデックス（0〜53）と任意の立ち絵抽出色相（0〜359）から具体的なカラーパレットを生成する。
 * paletteIndex: 0..53, overrideHue: null または 0..359 → 戻り値: WCAG保証済みパレット
 */
export function buildPaletteFromIndex(paletteIndex, overrideHue = null) {
  const clamped = clampInt(paletteIndex, 0, PALETTES.length - 1);
  const entry = PALETTES[clamped];
  const base = entry.base;
  const theory = entry.theory;

  const rootHue = Number.isFinite(overrideHue) ? ((overrideHue % 360) + 360) % 360 : base.hue;
  const sat = base.id === "silver-mono" && !Number.isFinite(overrideHue) ? 14 : base.sat;
  const isNeonDark = theory.mode === "neon" || base.darkPrefer;

  const h2 = (rootHue + theory.hueShift) % 360;
  const h3 = theory.mode === "split-comp"
    ? (rootHue + 210) % 360
    : (rootHue + Math.round(theory.hueShift * 0.5) + 40) % 360;

  let raw;
  if (isNeonDark) {
    // ダーク系（Obsidian / 夜景 / シネマ風の深い土台＋発光の強い波形）
    raw = {
      id: entry.id,
      label: entry.label,
      bgPrimary: hslToHex(rootHue, Math.min(sat, 42), theory.mode === "neon" ? 8 : 11),
      bgSecondary: hslToHex(h2, Math.min(sat, 46), theory.mode === "neon" ? 13 : 16),
      cardBg: hslToHex(rootHue, Math.min(sat, 34), 14),
      textPrimary: "#F8FAFC",
      textSecondary: hslToHex(rootHue, Math.min(sat, 28), 80),
      accent: hslToHex(h2, Math.max(sat, 72), 62),
      accentAlt: hslToHex(h3, Math.max(sat, 74), 66),
      wavePrimary: hslToHex(h2, Math.max(sat, 78), 64),
      waveSecondary: hslToHex(h3, Math.max(sat, 74), 68),
      badgeBg: hslToHex(h2, Math.max(sat, 68), 44),
      badgeText: "#FFFFFF"
    };
  } else {
    // ライト系（Liquid Glass / 爽やかなパール調の明るい土台＋濃いインク文字）
    raw = {
      id: entry.id,
      label: entry.label,
      bgPrimary: hslToHex(rootHue, Math.min(sat, 58), 93),
      bgSecondary: hslToHex(h2, Math.min(sat, 52), 89),
      cardBg: hslToHex(rootHue, Math.min(sat, 42), 95),
      textPrimary: "#0F172A",
      textSecondary: hslToHex(rootHue, Math.min(sat, 36), 28),
      accent: hslToHex(rootHue, Math.max(sat, 64), 46),
      accentAlt: hslToHex(h2, Math.max(sat, 64), 48),
      wavePrimary: hslToHex(rootHue, Math.max(sat, 68), 48),
      waveSecondary: hslToHex(h2, Math.max(sat, 66), 50),
      badgeBg: hslToHex(rootHue, Math.max(sat, 64), 38),
      badgeText: "#FFFFFF"
    };
  }

  return ensureReadablePalette(raw);
}

/**
 * 既定のデザイン設定オブジェクトを生成する。
 * overrides: 上書きしたいキーのオブジェクト → 戻り値: 正規化されたデザイン設定
 */
export function createStyleConfig(overrides = {}) {
  const aspectRatio = ASPECT_RATIOS[overrides.aspectRatio] ? overrides.aspectRatio : "1:1";
  const extractedHue = (overrides.extractedHue === null || overrides.extractedHue === undefined)
    ? null
    : ((Math.round(Number(overrides.extractedHue)) % 360) + 360) % 360;

  return {
    waveformIndex: clampInt(overrides.waveformIndex ?? 0, 0, WAVEFORMS.length - 1),
    motionIndex: clampInt(overrides.motionIndex ?? 1, 0, MOTIONS.length - 1),
    layoutIndex: clampInt(overrides.layoutIndex ?? 0, 0, LAYOUTS.length - 1),
    frameIndex: clampInt(overrides.frameIndex ?? 0, 0, FRAMES.length - 1),
    backgroundIndex: clampInt(overrides.backgroundIndex ?? 0, 0, BACKGROUNDS.length - 1),
    paletteIndex: clampInt(overrides.paletteIndex ?? 0, 0, PALETTES.length - 1),
    fontIndex: clampInt(overrides.fontIndex ?? 0, 0, FONTS.length - 1),
    overlayIndex: clampInt(overrides.overlayIndex ?? 0, 0, OVERLAYS.length - 1),
    aspectRatio,
    useImagePalette: Boolean(overrides.useImagePalette ?? false),
    extractedHue,
    sensitivity: clampInt(overrides.sensitivity ?? 115, 50, 200)
  };
}

/**
 * スタイル設定（インデックス番号の集まり）を、実際に描画で使えるラベル・色・寸法つきオブジェクトへ解決する。
 * config: createStyleConfig()形式の設定, imageColors: 任意の画像解析結果 → 戻り値: 解決済みスタイル
 */
export function resolveStyle(config, imageColors = null) {
  const normalized = createStyleConfig(config);
  const effectiveHue = normalized.useImagePalette
    ? (Number.isFinite(normalized.extractedHue)
      ? normalized.extractedHue
      : (imageColors && Number.isFinite(imageColors.dominantHue) ? imageColors.dominantHue : null))
    : null;

  const palette = buildPaletteFromIndex(normalized.paletteIndex, effectiveHue);
  const ratioInfo = ASPECT_RATIOS[normalized.aspectRatio] || ASPECT_RATIOS["1:1"];

  return {
    config: normalized,
    waveform: WAVEFORMS[normalized.waveformIndex],
    motion: MOTIONS[normalized.motionIndex],
    layout: LAYOUTS[normalized.layoutIndex],
    frame: FRAMES[normalized.frameIndex],
    background: BACKGROUNDS[normalized.backgroundIndex],
    paletteEntry: PALETTES[normalized.paletteIndex],
    palette,
    font: FONTS[normalized.fontIndex],
    overlay: OVERLAYS[normalized.overlayIndex],
    aspect: ratioInfo,
    sensitivity: normalized.sensitivity / 100
  };
}

/**
 * 全デザイン設定を決定論的（毎回同じ入力なら必ず同じ文字列になる）なスタイルDNAコードへ符号化する。
 * config: スタイル設定 → 戻り値: 'VWC-XXXXXX-XXXX-XX' 形式の共有コード
 */
export function encodeStyleDNA(config) {
  const c = createStyleConfig(config);

  // 8軸のインデックス（最大 79,626,239）を混基数（けたごとに進数が違う数え方）で1つの整数にまとめる
  let axisCode = 0;
  const axisSpecs = [
    [c.waveformIndex, WAVEFORMS.length],
    [c.motionIndex, MOTIONS.length],
    [c.layoutIndex, LAYOUTS.length],
    [c.frameIndex, FRAMES.length],
    [c.backgroundIndex, BACKGROUNDS.length],
    [c.paletteIndex, PALETTES.length],
    [c.fontIndex, FONTS.length],
    [c.overlayIndex, OVERLAYS.length]
  ];
  for (const [val, radix] of axisSpecs) {
    axisCode = axisCode * radix + val;
  }

  // アスペクト比・立ち絵連動・抽出色相・感度を2つ目の整数にまとめる
  const aspectIdx = Math.max(0, ASPECT_RATIO_KEYS.indexOf(c.aspectRatio));
  const useImg = c.useImagePalette ? 1 : 0;
  const hueSlot = c.extractedHue === null ? 360 : c.extractedHue; // 0..360（360は未指定）
  const sensSlot = c.sensitivity - 50; // 0..150

  let metaCode = aspectIdx;
  metaCode = metaCode * 2 + useImg;
  metaCode = metaCode * 361 + hueSlot;
  metaCode = metaCode * 151 + sensSlot;

  const partA = toBase36Fixed(axisCode, 6);
  const partB = toBase36Fixed(metaCode, 4);
  const check = computeCheckChars(partA + partB);

  return `VWC-${partA}-${partB}-${check}`;
}

/**
 * スタイルDNAコード（または #dna=VWC-... 文字列）を元の設定オブジェクトへ正確に復元する。
 * dnaInput: DNAコード文字列 → 戻り値: 復元されたデザイン設定（無効な場合は null）
 */
export function decodeStyleDNA(dnaInput) {
  if (typeof dnaInput !== "string") return null;
  let cleaned = dnaInput.trim().toUpperCase();
  if (cleaned.startsWith("#DNA=")) cleaned = cleaned.slice(5);
  else if (cleaned.startsWith("DNA=")) cleaned = cleaned.slice(4);

  const match = cleaned.match(/^VWC-([0-9A-Z]{6})-([0-9A-Z]{4})-([0-9A-Z]{2})$/);
  if (!match) return null;

  const [, partA, partB, check] = match;
  if (computeCheckChars(partA + partB) !== check) return null;

  let axisCode = parseInt(partA, 36);
  let metaCode = parseInt(partB, 36);
  if (!Number.isFinite(axisCode) || !Number.isFinite(metaCode)) return null;
  if (axisCode < 0 || axisCode >= getCombinationCount()) return null;

  // 符号化の逆順で余りを取り出し、8つの軸を復元する
  const radices = [
    OVERLAYS.length,
    FONTS.length,
    PALETTES.length,
    BACKGROUNDS.length,
    FRAMES.length,
    LAYOUTS.length,
    MOTIONS.length,
    WAVEFORMS.length
  ];
  const decodedAxes = [];
  for (const radix of radices) {
    decodedAxes.push(axisCode % radix);
    axisCode = Math.floor(axisCode / radix);
  }
  const [
    overlayIndex,
    fontIndex,
    paletteIndex,
    backgroundIndex,
    frameIndex,
    layoutIndex,
    motionIndex,
    waveformIndex
  ] = decodedAxes;

  const sensSlot = metaCode % 151;
  metaCode = Math.floor(metaCode / 151);
  const hueSlot = metaCode % 361;
  metaCode = Math.floor(metaCode / 361);
  const useImg = metaCode % 2;
  metaCode = Math.floor(metaCode / 2);
  const aspectIdx = metaCode;

  if (aspectIdx < 0 || aspectIdx >= ASPECT_RATIO_KEYS.length) return null;

  return createStyleConfig({
    waveformIndex,
    motionIndex,
    layoutIndex,
    frameIndex,
    backgroundIndex,
    paletteIndex,
    fontIndex,
    overlayIndex,
    aspectRatio: ASPECT_RATIO_KEYS[aspectIdx],
    useImagePalette: useImg === 1,
    extractedHue: hueSlot === 360 ? null : hueSlot,
    sensitivity: sensSlot + 50
  });
}

/**
 * 音声解析結果と立ち絵解析結果から、性格の異なる「おすすめ3案」を自動提案する。
 * audioAnalysis: 音声解析結果, imageAnalysis: 画像解析結果, aspectRatio: 比率 → 戻り値: 3件のスタイル提案配列
 */
export function recommendThreeStyles(audioAnalysis, imageAnalysis, aspectRatio = "1:1") {
  const centroid = audioAnalysis?.energyCentroidNorm ?? 0.45;
  const tempo = audioAnalysis?.tempoBpm ?? 108;
  const dynamicRange = audioAnalysis?.dynamicRangeDb ?? 16;
  const hasAlpha = Boolean(imageAnalysis?.hasTransparency);
  const extractedHue = Number.isFinite(imageAnalysis?.dominantHue) ? imageAnalysis.dominantHue : null;
  const isBrightVoice = centroid >= 0.48;
  const isEnergetic = tempo >= 115 || dynamicRange >= 18;

  // 案1：声質にぴったり寄り添う王道ヒーロー案（立ち絵の色と透明感を最大限活かす）
  const baseIdx1 = isBrightVoice ? 0 : 1; // アイスブルー or エメラルドミント
  const theoryIdx1 = isBrightVoice ? 1 : 2; // 類似 or トライアド
  const planA = createStyleConfig({
    waveformIndex: isBrightVoice ? 0 : 4,      // 対称バー or リキッド球体
    motionIndex: isEnergetic ? 2 : 1,        // バウンス or なめらか
    layoutIndex: 0,                          // 中央ヒーロー
    frameIndex: hasAlpha ? 2 : 5,            // 透過浮遊 or 二重発光リング
    backgroundIndex: isBrightVoice ? 1 : 2,  // 動くメッシュ or スタジオぼかし
    paletteIndex: baseIdx1 * 6 + theoryIdx1,
    fontIndex: isBrightVoice ? 0 : 1,        // モダンゴシック or 上品明朝
    overlayIndex: isBrightVoice ? 6 : 0,     // きらめき or 光粒
    aspectRatio,
    useImagePalette: extractedHue !== null,
    extractedHue,
    sensitivity: 120
  });

  // 案2：物語性・世界観で魅せる雑誌／シネマ情緒案
  const baseIdx2 = isBrightVoice ? 5 : 3; // ローズピンク or ロイヤルバイオレット
  const theoryIdx2 = 4;                   // スプリット補色
  const planB = createStyleConfig({
    waveformIndex: isEnergetic ? 6 : 5,     // 心電図 or リボン帯
    motionIndex: 3,                         // ゆったり呼吸
    layoutIndex: isBrightVoice ? 2 : 5,     // 雑誌表紙 or シネマ枠
    frameIndex: hasAlpha ? 7 : 3,           // 背景溶け込み or ポラロイド
    backgroundIndex: isBrightVoice ? 4 : 6, // 紙質感 or 星屑
    paletteIndex: baseIdx2 * 6 + theoryIdx2,
    fontIndex: 1,                           // 上品明朝
    overlayIndex: isBrightVoice ? 1 : 5,    // 花びら or ビネット
    aspectRatio,
    useImagePalette: false,
    extractedHue,
    sensitivity: 112
  });

  // 案3：X・Threadsタイムラインで指が止まるネオン・SNS映え案
  const baseIdx3 = isEnergetic ? 2 : 6; // サンセットコーラル or ナイトネイビー
  const theoryIdx3 = 5;                 // ネオンダーク発光
  const planC = createStyleConfig({
    waveformIndex: isEnergetic ? 11 : 2, // 3D風ステップバー or 円形オーラ
    motionIndex: 0,                      // シャープ
    layoutIndex: isEnergetic ? 3 : 4,    // ゲームセリフ枠 or レコードジャケット
    frameIndex: hasAlpha ? 5 : 4,        // 二重発光リング or 六角形
    backgroundIndex: 3,                  // グリッド
    paletteIndex: baseIdx3 * 6 + theoryIdx3,
    fontIndex: isEnergetic ? 5 : 3,      // クール英字見出し or ドット風
    overlayIndex: isEnergetic ? 2 : 3,   // 火花 or スキャンライン
    aspectRatio,
    useImagePalette: extractedHue !== null,
    extractedHue,
    sensitivity: 132
  });

  return [
    {
      slotTitle: "王道マッチ",
      slotTag: isBrightVoice ? "透明感・清涼" : "深み・安定感",
      config: planA
    },
    {
      slotTitle: "世界観ストーリー",
      slotTag: "朗読・演技派",
      config: planB
    },
    {
      slotTitle: "SNS映えビート",
      slotTag: "X・Threads注目",
      config: planC
    }
  ];
}

/**
 * 7,962万通りの中から新しいデザイン1案をランダムに生成する（ガチャ機能用）。
 * options: 維持したい比率や色設定, rng: テスト可能な乱数関数(0..1) → 戻り値: スタイル設定
 */
export function generateRandomStyle(options = {}, rng = Math.random) {
  const pick = (len) => Math.min(len - 1, Math.floor(rng() * len));
  return createStyleConfig({
    waveformIndex: pick(WAVEFORMS.length),
    motionIndex: pick(MOTIONS.length),
    layoutIndex: pick(LAYOUTS.length),
    frameIndex: pick(FRAMES.length),
    backgroundIndex: pick(BACKGROUNDS.length),
    paletteIndex: pick(PALETTES.length),
    fontIndex: pick(FONTS.length),
    overlayIndex: pick(OVERLAYS.length),
    aspectRatio: options.aspectRatio || "1:1",
    useImagePalette: options.useImagePalette ?? (rng() > 0.5 && Number.isFinite(options.extractedHue)),
    extractedHue: options.extractedHue ?? null,
    sensitivity: options.sensitivity ?? 115
  });
}

function clampInt(val, min, max) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function toBase36Fixed(num, len) {
  return Math.max(0, Math.floor(num)).toString(36).toUpperCase().padStart(len, "0");
}

function computeCheckChars(str) {
  // 文字コードを使った軽い検証和（入力ミス1文字を弾くチェック機構）
  let hash = 17;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 37 + BASE36_CHARS.indexOf(str[i]) + 11) % 1296;
  }
  return toBase36Fixed(hash, 2);
}
