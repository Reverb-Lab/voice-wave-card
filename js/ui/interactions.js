// interactions.js — Spring Segmented・Elastic Slider・Magnetic・Cover Flow 3D制御・Toast通知・ⓘツールチップ等のUI動きを担当するモジュール

/**
 * Spring Segmented（バネで滑る切替タブ）を初期化し、選択時に白いガラスピルを滑らかに移動させる。
 * container: .spring-segmented要素, onChange: 値変更時コールバック(value) → 戻り値: { refresh, selectByValue }
 */
export function initSpringSegmented(container, onChange) {
  if (!container) return { refresh: () => {}, selectByValue: () => {} };
  const thumb = container.querySelector(".spring-segmented-thumb");
  const buttons = Array.from(container.querySelectorAll("button[data-value]"));

  const positionThumb = (activeBtn) => {
    if (!thumb || !activeBtn) return;
    const left = activeBtn.offsetLeft;
    const width = activeBtn.offsetWidth;
    thumb.style.width = `${width}px`;
    thumb.style.transform = `translateX(${left - 4}px)`;
  };

  const selectButton = (btn, emit = false) => {
    buttons.forEach((b) => {
      const active = b === btn;
      b.classList.toggle("is-selected", active);
      b.setAttribute("aria-pressed", active ? "true" : "false");
    });
    positionThumb(btn);
    if (emit && onChange) {
      onChange(btn.dataset.value);
    }
  };

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      selectButton(btn, true);
    });
  });

  // 初期位置や画面リサイズ時にもピルの幅を正しく合わせ直す
  const refresh = () => {
    const current = buttons.find((b) => b.classList.contains("is-selected")) || buttons[0];
    if (current) positionThumb(current);
  };

  requestAnimationFrame(refresh);
  window.addEventListener("resize", refresh);
  return {
    refresh,
    selectByValue: (val) => {
      const match = buttons.find((b) => b.dataset.value === val);
      if (match) selectButton(match, false);
    }
  };
}

/**
 * Elastic Slider（端まで引くとわずかに伸びる弾性スライダー）の動きを取り付ける。
 * root: 親コンテナ要素
 */
export function initElasticSliders(root = document) {
  const ranges = root.querySelectorAll("input[type='range'].studio-range");
  ranges.forEach((range) => {
    const wrap = range.closest(".elastic-range-wrap");
    const updateStretch = () => {
      if (!wrap) return;
      const min = Number(range.min || 0);
      const max = Number(range.max || 100);
      const val = Number(range.value);
      const ratio = max > min ? (val - min) / (max - min) : 0.5;
      wrap.classList.toggle("is-stretching-left", ratio <= 0.02);
      wrap.classList.toggle("is-stretching-right", ratio >= 0.98);
    };

    const clearStretch = () => {
      if (!wrap) return;
      wrap.classList.remove("is-stretching-left", "is-stretching-right");
    };

    range.addEventListener("input", updateStretch);
    range.addEventListener("change", clearStretch);
    range.addEventListener("pointerup", clearStretch);
  });
}

/**
 * Magnetic（カーソルへ吸い寄せられるボタン）を設定する。
 * root: 親コンテナ要素
 */
export function initMagneticButtons(root = document) {
  const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion) return;

  root.querySelectorAll(".btn-magnetic").forEach((btn) => {
    btn.addEventListener("pointermove", (e) => {
      if (btn.disabled) return;
      const rect = btn.getBoundingClientRect();
      const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.14;
      const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.14;
      btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    });
    btn.addEventListener("pointerleave", () => {
      btn.style.transform = "";
    });
  });
}

/**
 * 3D Cover Flow カルーセルのカード並び（左=-1, 中央=0, 右=+1）を更新する。
 * cards: カードDOM配列, activeIndex: 中央にする番号(0..2)
 */
export function updateCoverFlowPositions(cards, activeIndex) {
  const total = cards.length;
  cards.forEach((card, idx) => {
    // 3枚を循環させ、常に選択中が中央(0)、左右に(-1, +1)が来るよう配置する
    let diff = idx - activeIndex;
    if (diff > Math.floor(total / 2)) diff -= total;
    if (diff < -Math.floor(total / 2)) diff += total;

    card.setAttribute("data-offset", String(diff));
    card.classList.toggle("selection-anchor", diff === 0);
    card.setAttribute("aria-selected", diff === 0 ? "true" : "false");
  });
}

/**
 * 画面右上にスプリング通知（Toast）を一時表示する。XSS防止のため textContent のみ使用する。
 * message: 表示したい日本語メッセージ
 */
export function showToast(message) {
  if (!message) return;
  const container = document.getElementById("toast-container");
  if (!container) return;

  const pill = document.createElement("div");
  pill.className = "toast-pill";
  pill.setAttribute("role", "status");
  pill.textContent = message;
  container.appendChild(pill);

  setTimeout(() => {
    pill.style.opacity = "0";
    pill.style.transform = "translateY(-8px) scale(0.95)";
    pill.style.transition = "opacity 0.2s ease, transform 0.2s ease";
    setTimeout(() => pill.remove(), 220);
  }, 2800);
}

/**
 * 専門用語横の「ⓘ」ボタンを押すと例え話解説が出るツールチップ管理を初期化する。
 * textContent だけを使い、画面の端ではみ出さないよう位置を自動補正する。
 */
export function initInfoTooltips() {
  let popover = document.getElementById("vwc-info-popover");
  if (!popover) {
    popover = document.createElement("div");
    popover.id = "vwc-info-popover";
    popover.className = "info-tip-popover is-hidden";
    popover.setAttribute("role", "tooltip");
    document.body.appendChild(popover);
  }

  let activeTrigger = null;
  let pinned = false;
  let lastOpenedMs = 0;

  const hide = () => {
    popover.classList.remove("is-open");
    popover.classList.add("is-hidden");
    activeTrigger = null;
    pinned = false;
  };

  const show = (btn, pin = false) => {
    const text = btn.dataset.tip || "";
    if (!text) return;
    activeTrigger = btn;
    pinned = pin;
    lastOpenedMs = Date.now();
    popover.textContent = text;
    popover.classList.remove("is-hidden");

    const rect = btn.getBoundingClientRect();
    const pRect = popover.getBoundingClientRect();
    const pad = 10;
    let left = rect.left + rect.width / 2 - pRect.width / 2;
    left = Math.max(pad, Math.min(window.innerWidth - pRect.width - pad, left));
    let top = rect.bottom + 8;
    if (top + pRect.height > window.innerHeight - pad) {
      top = Math.max(pad, rect.top - pRect.height - 8);
    }

    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
    popover.classList.add("is-open");
  };

  document.addEventListener("pointerover", (e) => {
    const btn = e.target.closest(".info-tip-btn");
    if (!btn || pinned) return;
    show(btn, false);
  });

  document.addEventListener("pointerout", (e) => {
    const btn = e.target.closest(".info-tip-btn");
    if (!btn || pinned) return;
    hide();
  });

  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".info-tip-btn");
    if (btn) {
      e.stopPropagation();
      if (activeTrigger === btn && pinned && Date.now() - lastOpenedMs > 180) {
        hide();
      } else {
        show(btn, true);
      }
      return;
    }
    if (activeTrigger && !popover.contains(e.target)) {
      hide();
    }
  });

  window.addEventListener("scroll", () => {
    if (activeTrigger) hide();
  }, { passive: true });
}
