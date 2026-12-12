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
 * 専門用語横の「ⓘ」ボタンを押す・カーソルを合わせると、ゆとりあるガラス説明カードを表示する。
 * XSS（悪意あるHTML差し込み）を防ぐため textContent のみを使い、PCホバー・スマホボトムシートに対応する。
 */
export function initInfoTooltips() {
  let backdrop = document.getElementById("vwc-info-backdrop");
  if (!backdrop) {
    backdrop = document.createElement("div");
    backdrop.id = "vwc-info-backdrop";
    backdrop.className = "info-card-backdrop is-hidden";
    document.body.appendChild(backdrop);
  }

  let popover = document.getElementById("vwc-info-popover");
  if (!popover) {
    popover = document.createElement("div");
    popover.id = "vwc-info-popover";
    popover.className = "info-tip-popover is-hidden";
    popover.setAttribute("role", "dialog");
    popover.setAttribute("aria-modal", "false");
    document.body.appendChild(popover);
  }

  let activeTrigger = null;
  let pinned = false;
  let lastOpenedMs = 0;
  let hoverCloseTimer = 0;

  const cancelHoverClose = () => {
    if (hoverCloseTimer) {
      clearTimeout(hoverCloseTimer);
      hoverCloseTimer = 0;
    }
  };

  // 表示中のカードを閉じ、ボタンの展開状態やスマホ用背景幕も片付ける
  const hide = () => {
    cancelHoverClose();
    if (activeTrigger) activeTrigger.setAttribute("aria-expanded", "false");
    popover.classList.remove("is-open", "is-mobile-sheet");
    popover.classList.add("is-hidden");
    backdrop.classList.remove("is-open");
    backdrop.classList.add("is-hidden");
    activeTrigger = null;
    pinned = false;
  };

  const scheduleHoverClose = () => {
    if (pinned) return;
    cancelHoverClose();
    hoverCloseTimer = setTimeout(() => {
      if (!pinned) hide();
    }, 160);
  };

  // タグ・タイトル・本文・箇条書きを安全な DOM 操作（textContentのみ）でガラスカードに組み立てる
  const renderCardContent = (btn) => {
    const title = btn.dataset.tipTitle || "";
    const tag = btn.dataset.tipTag || "";
    const body = btn.dataset.tipBody || btn.dataset.tip || "";
    const rawPoints = btn.dataset.tipPoints || "";
    const points = rawPoints ? rawPoints.split("|").map((s) => s.trim()).filter(Boolean) : [];
    if (!title && !body && points.length === 0) return false;

    popover.textContent = "";
    const head = document.createElement("div");
    head.className = "info-card-head";

    const titleGroup = document.createElement("div");
    titleGroup.className = "info-card-title-group";
    if (tag) {
      const tagEl = document.createElement("span");
      tagEl.className = "info-card-tag";
      tagEl.textContent = tag;
      titleGroup.appendChild(tagEl);
    }
    if (title) {
      const titleEl = document.createElement("h4");
      titleEl.className = "info-card-title";
      titleEl.textContent = title;
      titleGroup.appendChild(titleEl);
    }
    head.appendChild(titleGroup);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "info-card-close";
    closeBtn.setAttribute("aria-label", "説明カードを閉じる");
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      hide();
    });
    head.appendChild(closeBtn);
    popover.appendChild(head);

    if (body) {
      const bodyEl = document.createElement("p");
      bodyEl.className = "info-card-body";
      bodyEl.textContent = body;
      popover.appendChild(bodyEl);
    }

    if (points.length > 0) {
      const list = document.createElement("ul");
      list.className = "info-card-points";
      points.forEach((pt) => {
        const li = document.createElement("li");
        li.textContent = pt;
        list.appendChild(li);
      });
      popover.appendChild(list);
    }
    return true;
  };

  // スマホ時は画面下シート、PC時はボタン近傍に画面からはみ出さない位置で表示する
  const show = (btn, pin = false) => {
    cancelHoverClose();
    if (!renderCardContent(btn)) return;
    if (activeTrigger && activeTrigger !== btn) {
      activeTrigger.setAttribute("aria-expanded", "false");
    }

    activeTrigger = btn;
    pinned = pin;
    lastOpenedMs = Date.now();
    btn.setAttribute("aria-expanded", "true");

    const isMobile = window.innerWidth <= 640;
    popover.classList.remove("is-hidden");
    popover.classList.toggle("is-mobile-sheet", isMobile);

    if (isMobile) {
      popover.style.left = "";
      popover.style.top = "";
      backdrop.classList.remove("is-hidden");
      requestAnimationFrame(() => backdrop.classList.add("is-open"));
    } else {
      backdrop.classList.remove("is-open");
      backdrop.classList.add("is-hidden");
      const rect = btn.getBoundingClientRect();
      const pRect = popover.getBoundingClientRect();
      const pad = 12;
      let left = rect.left + rect.width / 2 - pRect.width / 2;
      left = Math.max(pad, Math.min(window.innerWidth - pRect.width - pad, left));
      let top = rect.bottom + 10;
      if (top + pRect.height > window.innerHeight - pad) {
        top = Math.max(pad, rect.top - pRect.height - 10);
      }
      popover.style.left = `${Math.round(left)}px`;
      popover.style.top = `${Math.round(top)}px`;
    }
    requestAnimationFrame(() => popover.classList.add("is-open"));
  };

  popover.addEventListener("pointerenter", cancelHoverClose);
  popover.addEventListener("pointerleave", scheduleHoverClose);
  backdrop.addEventListener("click", hide);

  document.addEventListener("pointerover", (e) => {
    if (e.pointerType === "touch") return;
    const btn = e.target.closest(".info-tip-btn");
    if (!btn || pinned) return;
    show(btn, false);
  });

  document.addEventListener("pointerout", (e) => {
    if (e.pointerType === "touch") return;
    const btn = e.target.closest(".info-tip-btn");
    if (!btn || pinned) return;
    if (popover.contains(e.relatedTarget)) return;
    scheduleHoverClose();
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

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && activeTrigger) hide();
  });

  window.addEventListener("scroll", () => {
    if (activeTrigger && !pinned) hide();
  }, { passive: true });
}
