/* ==========================================================================
   JADE_DoNa LEARNING MASTERY 360° — Application Logic (Bản V3 Hoàn chỉnh)
   Offline-first SPA | localStorage | Smart Matching | Confetti & Sound | QR
   ========================================================================== */
(function () {
  "use strict";

  const DATA = window.LM360_DATA;
  const DEFAULT_PUBLIC_URL =
    "https://dothibichngan1403-netizen.github.io/jade-dona-learning-mastery-360/";

  const STORAGE_KEYS = {
    prefs: "lm360_v3_prefs",
    active: "lm360_v3_active",
    journeys: "lm360_v3_journeys",
  };

  /* ---------- State ---------- */
  const defaultPrefs = {
    fontScale: 1.0,
    fxEnabled: true,
    soundEnabled: true,
  };

  function createEmptyJourney(overrides) {
    const base = {
      id: "j_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      field: "",
      skill: "",
      timeBudget: "medium",
      methodId: "m1",
      foundationBookId: "b1",
      specialistBook: "",
      problem: "",
      depthMode: "standard7d",
      layers: {},
    };
    for (let i = 1; i <= 7; i++) {
      base.layers[i] = { done: false, note: "" };
    }
    return Object.assign(base, overrides || {});
  }

  let prefs = loadJSON(STORAGE_KEYS.prefs, defaultPrefs);
  let activeJourney = normalizeJourney(loadJSON(STORAGE_KEYS.active, null));
  let journeys = loadJSON(STORAGE_KEYS.journeys, []);
  if (!Array.isArray(journeys)) journeys = [];

  let currentTab = "router";
  let lastRouteResult = null;
  let selectedPresetId = "";
  let selectedTimeBudget = activeJourney.timeBudget || "medium";
  let libMode = "books";
  let libGroup = "ALL";
  let libSearch = "";
  let currentLayerFocus = 1;
  let deferredInstallPrompt = null;
  let audioCtx = null;

  /* ---------- Helpers ---------- */
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (_) {
      return fallback;
    }
  }

  function saveJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (err) {
      showToast("Không thể lưu bộ nhớ trình duyệt (có thể đã đầy).");
    }
  }

  function normalizeJourney(raw) {
    const j = createEmptyJourney(raw || {});
    const normalizedLayers = {};
    for (let i = 1; i <= 7; i++) {
      const src = (raw && raw.layers && raw.layers[i]) || {};
      normalizedLayers[i] = {
        done: Boolean(src.done),
        note: typeof src.note === "string" ? src.note : "",
      };
    }
    j.layers = normalizedLayers;
    if (!getMethod(j.methodId)) j.methodId = "m1";
    if (!getBook(j.foundationBookId)) j.foundationBookId = "b1";
    if (!DATA.DEPTH_MODES.some((d) => d.id === j.depthMode)) {
      j.depthMode = "standard7d";
    }
    if (!DATA.TIME_BUDGETS.some((t) => t.id === j.timeBudget)) {
      j.timeBudget = "medium";
    }
    return j;
  }

  function normalizeText(str) {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/[^a-z0-9\s-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderHelpTip(method) {
    if (!method) return "";
    const tipText = method.tooltip || method.summary || "";
    const tipTitle = `${method.nameEn} — ${method.nameVi}`;
    return `<button type="button" class="help-tip-btn no-print" data-tip-title="${escapeHtml(tipTitle)}" data-tooltip="${escapeHtml(tipText)}" aria-label="Giải thích nhanh ${escapeHtml(method.nameEn)}">?</button>`;
  }

  let activeTipAnchor = null;
  let tipPinned = false;
  let lastTipOpenTs = 0;

  function showTooltip(anchorEl, pinned) {
    const pop = document.getElementById("method-tooltip-popover");
    if (!pop || !anchorEl) return;
    const text = anchorEl.getAttribute("data-tooltip") || "";
    const title = anchorEl.getAttribute("data-tip-title") || "";
    if (!text) return;

    if (activeTipAnchor && activeTipAnchor !== anchorEl) {
      activeTipAnchor.classList.remove("is-pinned");
    }
    activeTipAnchor = anchorEl;
    tipPinned = Boolean(pinned);
    lastTipOpenTs = performance.now();
    anchorEl.classList.toggle("is-pinned", tipPinned);

    pop.innerHTML = `<span class="pop-title">${escapeHtml(title)}</span><span class="pop-body">💡 ${escapeHtml(text)}</span>`;
    pop.setAttribute("aria-hidden", "false");
    pop.style.left = "12px";
    pop.style.top = "12px";
    pop.classList.add("is-visible");

    const rect = anchorEl.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    const margin = 12;
    const maxLeft = Math.max(margin, window.innerWidth - popRect.width - margin);
    let left = rect.left + rect.width / 2 - popRect.width / 2;
    left = Math.min(maxLeft, Math.max(margin, left));

    let top = rect.top - popRect.height - 10;
    if (top < margin) {
      top = rect.bottom + 10;
    }
    if (top + popRect.height > window.innerHeight - margin) {
      top = Math.max(margin, window.innerHeight - popRect.height - margin);
    }

    pop.style.left = Math.round(left) + "px";
    pop.style.top = Math.round(top) + "px";
  }

  function hideTooltip(force) {
    if (tipPinned && !force) return;
    const pop = document.getElementById("method-tooltip-popover");
    if (pop) {
      pop.classList.remove("is-visible");
      pop.setAttribute("aria-hidden", "true");
      pop.style.left = "-9999px";
      pop.style.top = "-9999px";
    }
    if (activeTipAnchor) {
      activeTipAnchor.classList.remove("is-pinned");
      activeTipAnchor = null;
    }
    tipPinned = false;
  }

  function getMethod(id) {
    return DATA.METHODS.find((m) => m.id === id) || null;
  }

  function getBook(id) {
    return DATA.BOOKS.find((b) => b.id === id) || null;
  }

  function getDepthMode(id) {
    return DATA.DEPTH_MODES.find((d) => d.id === id) || DATA.DEPTH_MODES[1];
  }

  function getTimeBudget(id) {
    return DATA.TIME_BUDGETS.find((t) => t.id === id) || DATA.TIME_BUDGETS[1];
  }

  function countCompleted(journey) {
    let n = 0;
    for (let i = 1; i <= 7; i++) {
      if (journey.layers && journey.layers[i] && journey.layers[i].done) n++;
    }
    return n;
  }

  function formatDateVi(iso) {
    try {
      const d = new Date(iso);
      return d.toLocaleString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch (_) {
      return "";
    }
  }

  function fillTemplate(str, vars) {
    return String(str || "")
      .replace(/\{book\}/g, vars.book)
      .replace(/\{problem\}/g, vars.problem)
      .replace(/\{method\}/g, vars.method)
      .replace(/\{field\}/g, vars.field);
  }

  function showToast(msg) {
    const box = document.getElementById("toast-container");
    if (!box) return;
    box.innerHTML = "";
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => {
      if (!el.isConnected) return;
      el.style.opacity = "0";
      el.style.transform = "translateY(6px)";
      el.style.transition = "opacity 0.22s ease, transform 0.22s ease";
      setTimeout(() => el.remove(), 250);
    }, 2400);
  }

  function safeFilename(name) {
    const base = normalizeText(name).replace(/\s+/g, "-").slice(0, 48);
    return base || "hanh-trinh-hoc-tap";
  }

  function downloadBlob(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  /* ---------- Gentle Web Audio Chime ---------- */
  function ensureAudio() {
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playChime(type) {
    if (!prefs.soundEnabled) return;
    try {
      const ctx = ensureAudio();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes =
        type === "grand"
          ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
          : type === "step"
          ? [523.25, 659.25, 783.99]
          : [587.33, 880.0];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.08 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.45);
      });
    } catch (_) {
      // Bỏ qua nếu trình duyệt chặn autoplay âm thanh
    }
  }

  /* ---------- Pastel Confetti (~1.8s auto-stop) ---------- */
  const confettiCanvas = document.getElementById("confetti-canvas");
  let confettiParticles = [];
  let confettiRafId = null;
  let confettiEndTime = 0;

  const PASTEL_COLORS = [
    "#7CCBB0", // bạc hà pastel
    "#F0C978", // vàng bơ
    "#B99AD9", // oải hương
    "#EB9FB9", // hồng phấn
    "#63B2AC", // xanh ngọc dịu
    "#F6DFAC", // kem vàng
  ];

  function resizeConfettiCanvas() {
    if (!confettiCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    confettiCanvas.width = Math.floor(window.innerWidth * dpr);
    confettiCanvas.height = Math.floor(window.innerHeight * dpr);
    const ctx = confettiCanvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function triggerConfetti(intensity) {
    if (!prefs.fxEnabled || !confettiCanvas) return;
    resizeConfettiCanvas();
    const w = window.innerWidth;
    const h = window.innerHeight;
    const count = intensity === "grand" ? 130 : intensity === "medium" ? 72 : 42;
    const duration = intensity === "grand" ? 2100 : 1750;
    const now = performance.now();
    confettiEndTime = Math.max(confettiEndTime, now + duration);

    const origins =
      intensity === "grand"
        ? [
            { x: w * 0.2, y: h * 0.35 },
            { x: w * 0.5, y: h * 0.26 },
            { x: w * 0.8, y: h * 0.35 },
          ]
        : [
            { x: w * 0.3, y: h * 0.32 },
            { x: w * 0.7, y: h * 0.32 },
          ];

    for (let i = 0; i < count; i++) {
      const origin = origins[i % origins.length];
      const angle = Math.random() * Math.PI * 2;
      const speed = (intensity === "grand" ? 3.8 : 2.8) + Math.random() * 5.2;
      confettiParticles.push({
        x: origin.x + (Math.random() - 0.5) * 40,
        y: origin.y + (Math.random() - 0.5) * 20,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3.6 - Math.random() * 2.2,
        w: 6 + Math.random() * 6,
        h: 4 + Math.random() * 5,
        rot: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 0.25,
        color: PASTEL_COLORS[Math.floor(Math.random() * PASTEL_COLORS.length)],
        shape: Math.random() > 0.3 ? "rect" : "circle",
        alpha: 1,
      });
    }

    if (!confettiRafId) {
      confettiRafId = requestAnimationFrame(stepConfetti);
    }
  }

  function stepConfetti(ts) {
    if (!confettiCanvas) return;
    const ctx = confettiCanvas.getContext("2d");
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    const remaining = confettiEndTime - ts;
    const fadeFactor = remaining < 500 ? Math.max(0, remaining / 500) : 1;

    confettiParticles = confettiParticles.filter((p) => p.y < h + 40 && p.alpha > 0.02);
    for (let i = 0; i < confettiParticles.length; i++) {
      const p = confettiParticles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.14; // trọng lực nhẹ
      p.vx *= 0.992;
      p.rot += p.vRot;
      p.alpha = fadeFactor;

      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === "rect") {
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.w * 0.36, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (ts < confettiEndTime && confettiParticles.length > 0) {
      confettiRafId = requestAnimationFrame(stepConfetti);
    } else {
      ctx.clearRect(0, 0, w, h);
      confettiParticles = [];
      confettiRafId = null;
    }
  }

  /* ---------- Smart Matching Engine (Tab 1) ---------- */
  function routeLearningMethod(fieldRaw, skillRaw, timeBudgetId) {
    const fieldNorm = normalizeText(fieldRaw);
    const skillNorm = normalizeText(skillRaw);
    const combined = (fieldNorm + " " + skillNorm).trim();
    const tokens = combined.split(" ").filter((t) => t.length >= 2);
    const budget = getTimeBudget(timeBudgetId);

    // Chấm điểm 12 phương pháp
    const methodScores = DATA.METHODS.map((method) => {
      let score = 0;
      const hits = [];

      method.keywords.forEach((kw) => {
        const kwNorm = normalizeText(kw);
        if (!kwNorm) return;
        if (skillNorm.includes(kwNorm)) {
          score += kwNorm.includes(" ") ? 14 : 9;
          hits.push(kw);
        } else if (fieldNorm.includes(kwNorm)) {
          score += kwNorm.includes(" ") ? 10 : 6;
          hits.push(kw);
        } else if (tokens.includes(kwNorm)) {
          score += 5;
          hits.push(kw);
        }
      });

      // Điều chỉnh nhẹ theo quỹ thời gian
      if (budget.id === "short" && ["m1", "m2", "m3"].includes(method.id)) score += 3;
      if (budget.id === "medium" && ["m4", "m5", "m6", "m11", "m12"].includes(method.id)) score += 2;
      if (budget.id === "deep" && ["m7", "m8", "m9", "m11"].includes(method.id)) score += 3;

      return { method, score, hits: Array.from(new Set(hits)).slice(0, 4) };
    });

    methodScores.sort((a, b) => b.score - a.score || a.method.number - b.method.number);
    const bestMethodEntry = methodScores[0];
    const bestMethod = bestMethodEntry.method;

    // Chấm điểm 30 sách nền tảng (ưu tiên sách gắn phương pháp thắng + hợp từ khóa & quỹ thời gian)
    const bookScores = DATA.BOOKS.map((book) => {
      let score = 0;
      if (book.linkedMethodId === bestMethod.id) score += 22;
      if (book.id === bestMethod.primaryBookId) score += 10;
      if (budget.preferredBooks.includes(book.id)) score += 6;

      book.keywords.forEach((kw) => {
        const kwNorm = normalizeText(kw);
        if (!kwNorm) return;
        if (skillNorm.includes(kwNorm)) score += kwNorm.includes(" ") ? 9 : 6;
        else if (fieldNorm.includes(kwNorm)) score += kwNorm.includes(" ") ? 7 : 4;
      });

      return { book, score };
    });

    bookScores.sort((a, b) => b.score - a.score || a.book.number - b.book.number);
    const bestBook = bookScores[0].book;

    const fieldDisplay = fieldRaw.trim() || "lĩnh vực của bạn";
    const skillDisplay = skillRaw.trim() || "kỹ năng mục tiêu";
    const reasonParts = [
      `Với mục tiêu <strong>"${escapeHtml(skillDisplay)}"</strong> trong <strong>${escapeHtml(fieldDisplay)}</strong> và quỹ thời gian <strong>${escapeHtml(budget.label)}</strong>,`,
      `<strong>${escapeHtml(bestMethod.nameEn)} (${escapeHtml(bestMethod.nameVi)})</strong> là "cần câu" sát thực tế nhất vì: ${escapeHtml(bestMethod.bestFor[0])}`,
      `Quyển sách gốc <strong><em>${escapeHtml(bestBook.titleEn)}</em> (${escapeHtml(bestBook.titleVi)})</strong> của <strong>${escapeHtml(bestBook.author)}</strong> giúp bạn làm chủ thẳng trọng tâm <strong>“${escapeHtml(bestBook.focus)}”</strong> trước khi bước sang sách chuyên ngành.`,
    ];

    return {
      field: fieldRaw.trim(),
      skill: skillRaw.trim(),
      timeBudget: budget.id,
      method: bestMethod,
      book: bestBook,
      score: bestMethodEntry.score,
      matchedKeywords: bestMethodEntry.hits,
      rationaleHtml: reasonParts.join(" "),
    };
  }

  /* ---------- Preferences (Font scale, FX, Sound) ---------- */
  function applyPrefs() {
    const scale = Math.min(1.35, Math.max(0.9, Number(prefs.fontScale) || 1));
    prefs.fontScale = Number(scale.toFixed(2));
    document.documentElement.style.setProperty("--font-scale", String(prefs.fontScale));
    const label = document.getElementById("font-scale-label");
    if (label) label.textContent = Math.round(prefs.fontScale * 100) + "%";

    const fxBtn = document.getElementById("btn-toggle-fx");
    if (fxBtn) {
      fxBtn.classList.toggle("is-active", prefs.fxEnabled);
      fxBtn.classList.toggle("is-off", !prefs.fxEnabled);
      fxBtn.setAttribute("aria-pressed", String(prefs.fxEnabled));
      fxBtn.textContent = prefs.fxEnabled ? "✨ Pháo hoa" : "✨ Tắt pháo";
    }

    const sBtn = document.getElementById("btn-toggle-sound");
    if (sBtn) {
      sBtn.classList.toggle("is-active", prefs.soundEnabled);
      sBtn.classList.toggle("is-off", !prefs.soundEnabled);
      sBtn.setAttribute("aria-pressed", String(prefs.soundEnabled));
      sBtn.textContent = prefs.soundEnabled ? "🔔 Âm thanh" : "🔕 Tắt âm";
    }
    saveJSON(STORAGE_KEYS.prefs, prefs);
  }

  /* ---------- Tab Switching ---------- */
  function switchTab(tabId, opts) {
    currentTab = tabId;
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      const selected = btn.dataset.tab === tabId;
      btn.setAttribute("aria-selected", String(selected));
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("is-active", panel.id === "panel-" + tabId);
    });
    if (tabId === "studio") renderStudio();
    if (tabId === "library") renderLibrary();
    if (tabId === "journeys") renderJourneys();
    if (!(opts && opts.noScroll)) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  /* ---------- Tab 1 Rendering ---------- */
  function renderPresetsAndTimes() {
    const presetList = document.getElementById("preset-list");
    if (presetList) {
      presetList.innerHTML = DATA.DOMAIN_PRESETS.map(
        (p) =>
          `<button type="button" class="preset-chip ${selectedPresetId === p.id ? "is-selected" : ""}" data-preset-id="${p.id}">${escapeHtml(p.label)}</button>`
      ).join("");
    }

    const timeOptions = document.getElementById("time-options");
    if (timeOptions) {
      timeOptions.innerHTML = DATA.TIME_BUDGETS.map(
        (t) => `
        <label class="radio-card ${selectedTimeBudget === t.id ? "is-selected" : ""}">
          <input type="radio" name="timeBudget" value="${t.id}" ${selectedTimeBudget === t.id ? "checked" : ""} />
          <strong>${escapeHtml(t.label)}</strong>
          <span>${escapeHtml(t.hint)}</span>
        </label>`
      ).join("");
    }
  }

  function renderRouteResult(res) {
    const area = document.getElementById("router-result-area");
    if (!area || !res) return;

    const stepsHtml = res.method.howToApply
      .map((s) => `<li>${escapeHtml(s)}</li>`)
      .join("");

    area.innerHTML = `
      <div class="result-card">
        <div class="result-banner">
          <span class="result-badge">✓ Đã định tuyến đúng "Cần câu tri thức" cho bạn</span>
          <span class="inline-note">1 Phương pháp tối ưu nhất + 1 Sách gốc chuẩn nhất</span>
        </div>

        <div class="result-split">
          <div class="duo-box duo-box--method">
            <span class="duo-label">1 · Phương pháp học tối ưu</span>
            <div class="duo-title-row">
              <h3>${escapeHtml(res.method.nameEn)}</h3>
              ${renderHelpTip(res.method)}
            </div>
            <p class="duo-sub">${escapeHtml(res.method.nameVi)}</p>
            <p class="duo-desc">${escapeHtml(res.method.summary)}</p>
            <p class="method-tip-inline">💡 ${escapeHtml(res.method.tooltip || res.method.summary)}</p>
          </div>

          <div class="duo-box duo-box--book">
            <span class="duo-label">2 · Quyển sách gốc (#${res.book.number} · Nhóm ${res.book.group})</span>
            <h3>${escapeHtml(res.book.titleEn)}</h3>
            <p class="duo-sub">${escapeHtml(res.book.titleVi)} — ${escapeHtml(res.book.author)}</p>
            <p class="duo-desc"><strong>Trọng tâm:</strong> ${escapeHtml(res.book.focus)}</p>
          </div>
        </div>

        <div class="reason-box">
          <strong>Vì sao đây là cặp "Cần câu" khớp nhất?</strong><br />
          ${res.rationaleHtml}
        </div>

        <div class="steps-box">
          <h4>4 bước luyện nhanh phương pháp ${escapeHtml(res.method.nameEn)} trước khi đọc sách chuyên ngành:</h4>
          <ol class="steps-list">${stepsHtml}</ol>
        </div>

        <div class="starter-box">
          <strong>Bài tập khởi động 15 phút từ sách <em>${escapeHtml(res.book.titleEn)}</em>:</strong>
          ${escapeHtml(res.book.starterExercise)}
        </div>

        <div class="btn-row">
          <button type="button" class="btn btn-primary" id="btn-send-to-studio">
            🚀 Mang Cần câu này sang Xưởng 7 tầng →
          </button>
          <button type="button" class="btn btn-outline" id="btn-view-book-detail">
            Xem đúc kết sách gốc
          </button>
        </div>
      </div>
    `;

    const sendBtn = document.getElementById("btn-send-to-studio");
    if (sendBtn) {
      sendBtn.addEventListener("click", () => {
        activeJourney.field = res.field || activeJourney.field;
        activeJourney.skill = res.skill || activeJourney.skill;
        activeJourney.timeBudget = res.timeBudget;
        activeJourney.methodId = res.method.id;
        activeJourney.foundationBookId = res.book.id;
        activeJourney.updatedAt = new Date().toISOString();
        saveActive();
        playChime("step");
        triggerConfetti("medium");
        switchTab("studio");
        showToast("Đã chuyển Cần câu sang Xưởng đào sâu 7 tầng!");
      });
    }

    const detailBtn = document.getElementById("btn-view-book-detail");
    if (detailBtn) {
      detailBtn.addEventListener("click", () => openBookModal(res.book.id));
    }
  }

  /* ---------- Tab 2: Studio ---------- */
  function saveActive() {
    activeJourney.updatedAt = new Date().toISOString();
    saveJSON(STORAGE_KEYS.active, activeJourney);
  }

  function renderStudio() {
    const method = getMethod(activeJourney.methodId) || DATA.METHODS[0];
    const book = getBook(activeJourney.foundationBookId) || DATA.BOOKS[0];

    const anchorMethodEl = document.getElementById("anchor-method-name");
    if (anchorMethodEl) {
      anchorMethodEl.innerHTML = `${escapeHtml(method.nameEn)} — ${escapeHtml(method.nameVi)} ${renderHelpTip(method)}`;
    }
    const anchorTipEl = document.getElementById("anchor-method-tip");
    if (anchorTipEl) {
      anchorTipEl.textContent = `💡 ${method.tooltip || method.summary}`;
    }
    document.getElementById("anchor-book-name").textContent =
      `${book.titleEn} (${book.titleVi})`;

    const bookInput = document.getElementById("studio-book-title");
    const problemInput = document.getElementById("studio-problem");
    if (bookInput && bookInput.value !== activeJourney.specialistBook) {
      bookInput.value = activeJourney.specialistBook || "";
    }
    if (problemInput && problemInput.value !== activeJourney.problem) {
      problemInput.value = activeJourney.problem || "";
    }

    const depthGrid = document.getElementById("depth-grid");
    if (depthGrid) {
      depthGrid.innerHTML = DATA.DEPTH_MODES.map(
        (d) => `
        <button type="button" class="depth-btn ${activeJourney.depthMode === d.id ? "is-active" : ""}" data-depth="${d.id}">
          <span class="depth-badge">${escapeHtml(d.badge)}</span>
          <strong>${escapeHtml(d.label)}</strong>
          <span>${escapeHtml(d.desc)}</span>
          <span style="margin-top:0.2rem;font-weight:700;">⏱ ${escapeHtml(d.totalTime)}</span>
        </button>`
      ).join("");
    }

    renderStudioLayers();
    updateProgressUI();
  }

  function renderStudioLayers() {
    const stack = document.getElementById("layers-stack");
    if (!stack) return;

    const method = getMethod(activeJourney.methodId) || DATA.METHODS[0];
    const depth = activeJourney.depthMode || "standard7d";
    const vars = {
      book: activeJourney.specialistBook.trim() || "quyển sách chuyên ngành của bạn",
      problem: activeJourney.problem.trim() || "vấn đề thực tế trong công việc",
      method: method.nameEn,
      field: activeJourney.field.trim() || "lĩnh vực của bạn",
    };

    stack.innerHTML = DATA.LAYERS.map((layer) => {
      const state = activeJourney.layers[layer.level] || { done: false, note: "" };
      const methodGuide = method.layerGuides[layer.level] || "";
      const exercise = fillTemplate(layer.exercises[depth], vars);
      const timeLabel = layer.timeByDepth[depth] || "";
      const qsHtml = layer.questions
        .map((q) => {
          const filled = fillTemplate(q, vars);
          return `
            <div class="question-item">
              <span>• ${escapeHtml(filled)}</span>
              <button type="button" class="insert-q-btn" data-insert-level="${layer.level}" data-q-text="${escapeHtml(filled)}">＋ Chèn</button>
            </div>`;
        })
        .join("");

      const nextBtn =
        layer.level < 7
          ? `<button type="button" class="btn btn-mint btn-sm" data-complete-next="${layer.level}">Hoàn thành &amp; Sang Tầng ${layer.level + 1} →</button>`
          : `<button type="button" class="btn btn-butter btn-sm" data-complete-next="7">🎉 Hoàn tất Tầng 7 — Chốt hành trình</button>`;

      return `
        <article class="layer-card ${state.done ? "is-done" : ""}" id="layer-card-${layer.level}" data-level="${layer.level}" data-tone="${layer.pastelTone}">
          <div class="layer-header">
            <div class="layer-head-left">
              <input type="checkbox" class="layer-check" id="layer-done-${layer.level}" data-layer-check="${layer.level}" ${state.done ? "checked" : ""} aria-label="Đánh dấu hoàn thành Tầng ${layer.level}: ${escapeHtml(layer.name)}" />
              <span class="layer-num-pill">${layer.level}</span>
              <div class="layer-title-wrap">
                <h3>Tầng ${layer.level}: ${escapeHtml(layer.name)}</h3>
                <div class="layer-meta">Hoạt động: <strong>${escapeHtml(layer.activity)}</strong> → Kết quả: <strong>${escapeHtml(layer.outcome)}</strong></div>
              </div>
            </div>
            <span class="layer-time-pill">⏱ ${escapeHtml(timeLabel)}</span>
          </div>

          <div class="layer-body">
            <div class="layer-guide-grid">
              <div class="guide-block guide-block--method">
                <strong class="guide-block-head"><span>Cách dùng ${escapeHtml(method.nameEn)} ở tầng này</span>${renderHelpTip(method)}</strong>
                ${escapeHtml(methodGuide)}
              </div>
              <div class="guide-block guide-block--exercise">
                <strong>Bài tập thực hành (${escapeHtml(getDepthMode(depth).label)})</strong>
                ${escapeHtml(exercise)}
              </div>
            </div>

            <div class="questions-box">
              <h4>3 câu hỏi soi sâu (chạm "＋ Chèn" để đưa thẳng vào ô ghi chú):</h4>
              ${qsHtml}
            </div>

            <div>
              <div class="layer-note-label">
                <label for="layer-note-${layer.level}">Không gian ghi chú &amp; chuyển hóa của bạn (Tầng ${layer.level})</label>
                <span class="save-hint" id="save-hint-${layer.level}">Tự động lưu trên máy</span>
              </div>
              <textarea id="layer-note-${layer.level}" data-layer-note="${layer.level}" placeholder="Ghi lại ý chính, câu trả lời và hành động thực tế bạn rút ra ở Tầng ${layer.level}...">${escapeHtml(state.note)}</textarea>
            </div>

            <div class="layer-actions no-print">
              <span class="inline-note">${state.done ? "✅ Đã hoàn thành tầng này" : "Chưa đánh dấu hoàn thành"}</span>
              ${nextBtn}
            </div>
          </div>
        </article>`;
    }).join("");
  }

  function updateProgressUI() {
    const done = countCompleted(activeJourney);
    const pct = Math.round((done / 7) * 100);

    const status = document.getElementById("progress-status-text");
    const pctEl = document.getElementById("progress-percent-text");
    const fill = document.getElementById("progress-fill");
    const bar = document.getElementById("progress-bar");
    if (status) status.textContent = `Tiến độ hoàn thành: ${done} / 7 tầng`;
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (fill) fill.style.width = `${pct}%`;
    if (bar) bar.setAttribute("aria-valuenow", String(pct));

    const nav = document.getElementById("step-nav");
    if (nav) {
      nav.innerHTML = DATA.LAYERS.map((l) => {
        const isDone = Boolean(activeJourney.layers[l.level]?.done);
        const isCur = currentLayerFocus === l.level;
        return `
          <button type="button" class="step-dot ${isDone ? "is-done" : ""} ${isCur ? "is-current" : ""}" data-jump-layer="${l.level}">
            <strong>${isDone ? "✓" : l.level}</strong>
            <span>${escapeHtml(l.name)}</span>
          </button>`;
      }).join("");
    }

    const bannerArea = document.getElementById("complete-banner-area");
    if (bannerArea) {
      if (done === 7) {
        bannerArea.innerHTML = `
          <div class="complete-banner">
            <h3>🎉 Chúc mừng! Bạn đã hoàn tất 7/7 tầng chuyển hóa!</h3>
            <p class="inline-note" style="margin:0.2rem 0 0.9rem;">
              Từ tri thức sách chuyên ngành, bạn đã đi trọn vẹn từ <strong>Tiếp nhận</strong> đến <strong>Kiến tạo giá trị mới</strong>. Hãy lưu hồ sơ và xuất bản Markdown/PDF làm tài sản cá nhân nhé!
            </p>
            <div class="btn-row" style="justify-content:center;margin-top:0;">
              <button type="button" class="btn btn-primary btn-sm" id="btn-grand-save">💾 Lưu vào Hồ sơ</button>
              <button type="button" class="btn btn-butter btn-sm" id="btn-grand-md">📄 Xuất Markdown (.md)</button>
            </div>
          </div>`;
        document.getElementById("btn-grand-save")?.addEventListener("click", saveJourneyToHistory);
        document.getElementById("btn-grand-md")?.addEventListener("click", () => exportJourneyMarkdown(activeJourney));
      } else {
        bannerArea.innerHTML = "";
      }
    }
  }

  function setLayerDone(level, isDone, jumpNext) {
    const prevCount = countCompleted(activeJourney);
    activeJourney.layers[level].done = isDone;
    saveActive();

    const card = document.getElementById("layer-card-" + level);
    const chk = document.getElementById("layer-done-" + level);
    if (card) {
      card.classList.toggle("is-done", isDone);
      const hintSpan = card.querySelector(".layer-actions .inline-note");
      if (hintSpan) {
        hintSpan.textContent = isDone
          ? "✅ Đã hoàn thành tầng này"
          : "Chưa đánh dấu hoàn thành";
      }
    }
    if (chk) chk.checked = isDone;

    const newCount = countCompleted(activeJourney);
    if (jumpNext && level < 7) {
      currentLayerFocus = level + 1;
    } else {
      currentLayerFocus = level;
    }
    updateProgressUI();

    if (isDone && newCount === 7 && prevCount < 7) {
      playChime("grand");
      triggerConfetti("grand");
      showToast("🏆 Xuất sắc! Bạn đã hoàn tất 7/7 tầng!");
    } else if (isDone) {
      playChime("step");
      triggerConfetti("small");
      showToast(`Đã hoàn thành Tầng ${level}: ${DATA.LAYERS[level - 1].name}!`);
    }

    if (jumpNext && level < 7) {
      const target = document.getElementById("layer-card-" + (level + 1));
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function saveJourneyToHistory() {
    saveActive();
    const copy = JSON.parse(JSON.stringify(activeJourney));
    copy.updatedAt = new Date().toISOString();
    const idx = journeys.findIndex((j) => j.id === copy.id);
    if (idx >= 0) {
      journeys[idx] = copy;
    } else {
      journeys.unshift(copy);
    }
    saveJSON(STORAGE_KEYS.journeys, journeys);
    updateJourneysBadge();
    playChime("step");
    triggerConfetti("medium");
    showToast("Đã lưu hành trình vào Hồ sơ (Tab 4)!");
  }

  function buildJourneyMarkdown(journey) {
    const method = getMethod(journey.methodId) || DATA.METHODS[0];
    const book = getBook(journey.foundationBookId) || DATA.BOOKS[0];
    const depth = getDepthMode(journey.depthMode);
    const done = countCompleted(journey);
    const pct = Math.round((done / 7) * 100);
    const specTitle = journey.specialistBook.trim() || "(Chưa nhập tên sách chuyên ngành)";
    const problemText = journey.problem.trim() || "(Chưa nhập vấn đề thực tế)";
    const vars = {
      book: specTitle,
      problem: problemText,
      method: method.nameEn,
      field: journey.field.trim() || "Lĩnh vực cá nhân",
    };

    const lines = [
      `# Hành trình Đào sâu Sách 7 Tầng — ${specTitle}`,
      "",
      `- **Hệ thống:** JADE_DoNa LEARNING MASTERY 360°`,
      `- **Cập nhật lúc:** ${formatDateVi(journey.updatedAt)}`,
      `- **Tiến độ:** ${done}/7 tầng (${pct}%)`,
      `- **Mức đào sâu:** ${depth.label} (${depth.totalTime})`,
      `- **Ngành nghề / Lĩnh vực:** ${journey.field || "—"}`,
      `- **Vấn đề thực tế:** ${problemText}`,
      `- **Phương pháp nền tảng (Cần câu):** ${method.nameEn} (${method.nameVi})`,
      `- **Quyển sách gốc dạy cách học:** *${book.titleEn}* (${book.titleVi}) — ${book.author}`,
      "",
      "---",
      "",
    ];

    DATA.LAYERS.forEach((layer) => {
      const st = journey.layers[layer.level] || { done: false, note: "" };
      const check = st.done ? "[x]" : "[ ]";
      lines.push(`## ${check} Tầng ${layer.level}: ${layer.name} — ${layer.outcome}`);
      lines.push(`- **Hoạt động chính:** ${layer.activity}`);
      lines.push(`- **Thời lượng đề xuất:** ${layer.timeByDepth[journey.depthMode]}`);
      lines.push(`- **Cách áp dụng ${method.nameEn}:** ${method.layerGuides[layer.level]}`);
      lines.push(`- **Bài tập thực hành:** ${fillTemplate(layer.exercises[journey.depthMode], vars)}`);
      lines.push(`- **Câu hỏi soi sâu:**`);
      layer.questions.forEach((q) => lines.push(`  - ${fillTemplate(q, vars)}`));
      lines.push("");
      lines.push(`### Ghi chú của bạn (Tầng ${layer.level})`);
      lines.push(st.note.trim() ? st.note.trim() : "_(Chưa có ghi chú)_");
      lines.push("");
      lines.push("---");
      lines.push("");
    });

    return lines.join("\n");
  }

  function exportJourneyMarkdown(journey) {
    const md = buildJourneyMarkdown(journey);
    const fname = `LM360_${safeFilename(journey.specialistBook || "chuyen-nganh")}.md`;
    downloadBlob("\uFEFF" + md, fname, "text/markdown;charset=utf-8");
    showToast(`Đã xuất file ${fname}`);
  }

  /* ---------- Tab 3: Library ---------- */
  function renderLibrary() {
    const filterRow = document.getElementById("lib-filter-row");
    const grid = document.getElementById("lib-grid");
    const summary = document.getElementById("lib-result-summary");
    const anchorBadge = document.getElementById("lib-active-anchor");
    const activeBook = getBook(activeJourney.foundationBookId) || DATA.BOOKS[0];

    document.getElementById("lib-mode-books")?.classList.toggle("is-active", libMode === "books");
    document.getElementById("lib-mode-methods")?.classList.toggle("is-active", libMode === "methods");

    if (anchorBadge) {
      anchorBadge.textContent = `Sách nền tảng hiện tại: ${activeBook.titleEn}`;
    }

    const query = normalizeText(libSearch);

    if (libMode === "books") {
      const groups = ["ALL", "A", "B", "C", "D", "E", "F"];
      if (filterRow) {
        filterRow.style.display = "flex";
        filterRow.innerHTML = groups
          .map((g) => {
            const label = g === "ALL" ? "Tất cả 30 sách" : `Nhóm ${g}`;
            return `<button type="button" class="filter-chip ${libGroup === g ? "is-active" : ""}" data-group="${g}">${label}</button>`;
          })
          .join("");
      }

      const filtered = DATA.BOOKS.filter((b) => {
        if (libGroup !== "ALL" && b.group !== libGroup) return false;
        if (!query) return true;
        const m = getMethod(b.linkedMethodId);
        const hay = normalizeText(
          `${b.number} ${b.titleEn} ${b.titleVi} ${b.author} ${b.focus} ${b.groupName} ${m ? m.nameEn + " " + m.nameVi : ""} ${b.keywords.join(" ")}`
        );
        return hay.includes(query);
      });

      if (summary) {
        summary.textContent = `Đang hiển thị ${filtered.length} / 30 quyển sách nền tảng`;
      }

      const groupColor = {
        A: "mint",
        B: "teal",
        C: "butter",
        D: "lavender",
        E: "rose",
        F: "mint",
      };

      if (grid) {
        if (!filtered.length) {
          grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">Không tìm thấy quyển sách phù hợp với từ khóa "<strong>${escapeHtml(libSearch)}</strong>". Thử xóa bộ lọc nhé!</div>`;
          return;
        }
        grid.innerHTML = filtered
          .map((b) => {
            const tone = groupColor[b.group] || "teal";
            const isSelected = b.id === activeJourney.foundationBookId;
            const lm = getMethod(b.linkedMethodId);
            return `
              <article class="item-card">
                <div class="item-head">
                  <span class="pill pill-${tone === "lavender" ? "lav" : tone}">Nhóm ${b.group} · #${b.number}</span>
                  ${isSelected ? `<span class="pill pill-butter">★ Đang chọn</span>` : ""}
                </div>
                <h3>${escapeHtml(b.titleEn)}</h3>
                <p class="item-sub">${escapeHtml(b.titleVi)}</p>
                <p class="item-meta">Tác giả: ${escapeHtml(b.author)}</p>
                <p class="item-focus"><strong>Trọng tâm:</strong> ${escapeHtml(b.focus)}</p>
                ${lm ? `<p class="item-meta item-method-row"><span><strong>PP đi kèm:</strong> ${escapeHtml(lm.nameEn)}</span>${renderHelpTip(lm)}</p>` : ""}
                <div class="item-actions">
                  <button type="button" class="btn btn-outline btn-sm" data-view-book="${b.id}">Xem nhanh</button>
                  <button type="button" class="btn btn-mint btn-sm" data-use-book="${b.id}">Gán làm sách nền tảng</button>
                </div>
              </article>`;
          })
          .join("");
      }
    } else {
      if (filterRow) filterRow.style.display = "none";

      const filtered = DATA.METHODS.filter((m) => {
        if (!query) return true;
        const b = getBook(m.primaryBookId);
        const hay = normalizeText(
          `${m.number} ${m.nameEn} ${m.nameVi} ${m.summary} ${m.tooltip || ""} ${m.bestFor.join(" ")} ${b ? b.titleEn + " " + b.titleVi : ""} ${m.keywords.join(" ")}`
        );
        return hay.includes(query);
      });

      if (summary) {
        summary.textContent = `Đang hiển thị ${filtered.length} / 12 phương pháp học tập`;
      }

      if (grid) {
        if (!filtered.length) {
          grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">Không tìm thấy phương pháp phù hợp với từ khóa "<strong>${escapeHtml(libSearch)}</strong>".</div>`;
          return;
        }
        grid.innerHTML = filtered
          .map((m) => {
            const b = getBook(m.primaryBookId);
            const pillTone = m.pastelTheme === "lavender" ? "lav" : m.pastelTheme;
            const isSelected = m.id === activeJourney.methodId;
            return `
              <article class="item-card">
                <div class="item-head">
                  <span class="pill pill-${pillTone}">Phương pháp #${m.number}</span>
                  ${isSelected ? `<span class="pill pill-butter">★ Đang dùng</span>` : ""}
                </div>
                <div class="duo-title-row">
                  <h3>${escapeHtml(m.nameEn)}</h3>
                  ${renderHelpTip(m)}
                </div>
                <p class="item-sub">${escapeHtml(m.nameVi)}</p>
                <p class="item-focus">${escapeHtml(m.summary)}</p>
                <p class="method-tip-inline" style="margin-top:0;">💡 ${escapeHtml(m.tooltip || m.summary)}</p>
                <p class="item-meta"><strong>Sách gốc gợi ý:</strong> ${b ? escapeHtml(b.titleEn) : "—"}</p>
                <div class="item-actions">
                  <button type="button" class="btn btn-outline btn-sm" data-view-method="${m.id}">Xem nhanh</button>
                  <button type="button" class="btn btn-lav btn-sm" data-use-method="${m.id}">Dùng phương pháp này</button>
                </div>
              </article>`;
          })
          .join("");
      }
    }
  }

  /* ---------- Tab 4: Journeys ---------- */
  function updateJourneysBadge() {
    const badge = document.getElementById("journeys-count-badge");
    if (badge) badge.textContent = String(journeys.length);
  }

  function renderJourneys() {
    updateJourneysBadge();
    const statsEl = document.getElementById("journeys-stats");
    const listEl = document.getElementById("journey-list");

    const total = journeys.length;
    const completedJourneys = journeys.filter((j) => countCompleted(j) === 7).length;
    const totalLayersDone = journeys.reduce((acc, j) => acc + countCompleted(j), 0);

    if (statsEl) {
      statsEl.innerHTML = `
        <div class="stat-card stat-card--mint">
          <div class="stat-num">${total}</div>
          <div class="stat-label">Hành trình đã lưu</div>
        </div>
        <div class="stat-card stat-card--butter">
          <div class="stat-num">${totalLayersDone}</div>
          <div class="stat-label">Tầng đã hoàn thành</div>
        </div>
        <div class="stat-card stat-card--lav">
          <div class="stat-num">${completedJourneys}</div>
          <div class="stat-label">Sách xong đủ 7/7 tầng</div>
        </div>`;
    }

    if (!listEl) return;
    if (!journeys.length) {
      listEl.innerHTML = `
        <div class="empty-state">
          <p style="margin:0 0 0.7rem;font-size:1.05rem;"><strong>Chưa có hành trình nào được lưu.</strong></p>
          <p style="margin:0 0 1rem;">Hãy bắt đầu ở Tab 1 để chọn đúng "cần câu", sau đó vào Tab 2 đào sâu sách chuyên ngành và bấm <strong>Lưu hành trình vào Hồ sơ</strong>.</p>
          <button type="button" class="btn btn-primary btn-sm" id="btn-empty-go-router">🧭 Đi tới Tab 1 — Định tuyến ngay</button>
        </div>`;
      document.getElementById("btn-empty-go-router")?.addEventListener("click", () => switchTab("router"));
      return;
    }

    listEl.innerHTML = journeys
      .map((j) => {
        const method = getMethod(j.methodId) || DATA.METHODS[0];
        const book = getBook(j.foundationBookId) || DATA.BOOKS[0];
        const depth = getDepthMode(j.depthMode);
        const done = countCompleted(j);
        const pct = Math.round((done / 7) * 100);
        const title = j.specialistBook.trim() || "(Hành trình chưa đặt tên sách chuyên ngành)";
        return `
          <article class="journey-card">
            <div class="journey-top">
              <div>
                <h3>${escapeHtml(title)}</h3>
                <p class="journey-sub">
                  Cần câu: <strong>${escapeHtml(method.nameEn)}</strong> · Sách gốc: <em>${escapeHtml(book.titleEn)}</em> · ${escapeHtml(depth.label)}
                </p>
                ${j.problem ? `<p class="journey-sub">Vấn đề: ${escapeHtml(j.problem)}</p>` : ""}
                <p class="journey-sub" style="font-size:0.78rem;">Cập nhật: ${escapeHtml(formatDateVi(j.updatedAt))}</p>
              </div>
              <span class="pill ${done === 7 ? "pill-mint" : "pill-butter"}">${done}/7 tầng (${pct}%)</span>
            </div>

            <div class="progress-bar" style="height:10px;margin-bottom:0.85rem;">
              <div class="progress-fill" style="width:${pct}%;"></div>
            </div>

            <div class="item-actions">
              <button type="button" class="btn btn-primary btn-sm" data-j-resume="${escapeHtml(j.id)}">Tiếp tục điền</button>
              <button type="button" class="btn btn-outline btn-sm" data-j-view="${escapeHtml(j.id)}">Xem tóm tắt</button>
              <button type="button" class="btn btn-mint btn-sm" data-j-md="${escapeHtml(j.id)}">Xuất .md</button>
              <button type="button" class="btn btn-butter btn-sm" data-j-print="${escapeHtml(j.id)}">In PDF</button>
              <button type="button" class="btn btn-rose btn-sm" data-j-delete="${escapeHtml(j.id)}">Xóa</button>
            </div>
          </article>`;
      })
      .join("");
  }

  /* ---------- Modals ---------- */
  function openModal(id) {
    const m = document.getElementById(id);
    if (m) m.classList.add("is-open");
  }

  function closeModal(id) {
    const m = document.getElementById(id);
    if (m) m.classList.remove("is-open");
  }

  function openBookModal(bookId) {
    const b = getBook(bookId);
    if (!b) return;
    const m = getMethod(b.linkedMethodId);
    document.getElementById("modal-detail-title").textContent =
      `#${b.number} · ${b.titleEn}`;
    document.getElementById("modal-detail-body").innerHTML = `
      <p style="margin-top:0;"><span class="pill pill-mint">${escapeHtml(b.groupName)}</span></p>
      <p><strong>Tên tiếng Việt:</strong> ${escapeHtml(b.titleVi)}</p>
      <p><strong>Tác giả:</strong> ${escapeHtml(b.author)}</p>
      <p><strong>Trọng tâm cốt lõi:</strong> ${escapeHtml(b.focus)}</p>
      <div class="reason-box" style="margin:0.8rem 0;">
        <strong>Đúc kết 1 câu:</strong><br />${escapeHtml(b.keyTakeaway)}
      </div>
      <div class="starter-box" style="margin:0.8rem 0;">
        <strong>Bài tập khởi động 15 phút:</strong><br />${escapeHtml(b.starterExercise)}
      </div>
      ${m ? `<p class="inline-note">Phương pháp gắn kèm: <strong>${escapeHtml(m.nameEn)} (${escapeHtml(m.nameVi)})</strong></p>` : ""}
      <div class="btn-row">
        <button type="button" class="btn btn-primary btn-sm" id="modal-assign-book">🚀 Gán làm sách nền tảng &amp; Sang Xưởng 7 tầng</button>
      </div>`;
    openModal("modal-detail");
    document.getElementById("modal-assign-book")?.addEventListener("click", () => {
      assignFoundationBook(b.id);
      closeModal("modal-detail");
    });
  }

  function openMethodModal(methodId) {
    const m = getMethod(methodId);
    if (!m) return;
    const b = getBook(m.primaryBookId);
    document.getElementById("modal-detail-title").textContent =
      `Phương pháp #${m.number} · ${m.nameEn}`;
    document.getElementById("modal-detail-body").innerHTML = `
      <p style="margin-top:0;"><strong>${escapeHtml(m.nameVi)}</strong> — ${escapeHtml(m.summary)}</p>
      <div class="method-tip-inline method-tip-inline--modal">💡 ${escapeHtml(m.tooltip || m.summary)}</div>
      <div class="reason-box" style="margin:0.75rem 0;">
        <strong>Phù hợp nhất khi:</strong>
        <ul style="margin:0.35rem 0 0;padding-left:1.2rem;">
          ${m.bestFor.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}
        </ul>
      </div>
      <div class="steps-box">
        <h4>4 bước áp dụng chuẩn:</h4>
        <ol class="steps-list">${m.howToApply.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>
      </div>
      ${b ? `<p class="inline-note">Sách gốc khuyến nghị: <strong>${escapeHtml(b.titleEn)} (${escapeHtml(b.titleVi)})</strong></p>` : ""}
      <div class="btn-row">
        <button type="button" class="btn btn-primary btn-sm" id="modal-assign-method">🚀 Dùng phương pháp này &amp; Sang Xưởng 7 tầng</button>
      </div>`;
    openModal("modal-detail");
    document.getElementById("modal-assign-method")?.addEventListener("click", () => {
      assignMethod(m.id);
      closeModal("modal-detail");
    });
  }

  function assignFoundationBook(bookId) {
    const b = getBook(bookId);
    if (!b) return;
    activeJourney.foundationBookId = b.id;
    activeJourney.methodId = b.linkedMethodId;
    saveActive();
    playChime("step");
    triggerConfetti("small");
    switchTab("studio");
    showToast(`Đã gán sách nền tảng: ${b.titleEn}`);
  }

  function assignMethod(methodId) {
    const m = getMethod(methodId);
    if (!m) return;
    activeJourney.methodId = m.id;
    activeJourney.foundationBookId = m.primaryBookId;
    saveActive();
    playChime("step");
    triggerConfetti("small");
    switchTab("studio");
    showToast(`Đã chọn phương pháp: ${m.nameEn}`);
  }

  function openSummaryModal(journey) {
    const method = getMethod(journey.methodId) || DATA.METHODS[0];
    const book = getBook(journey.foundationBookId) || DATA.BOOKS[0];
    const done = countCompleted(journey);
    document.getElementById("modal-summary-title").textContent =
      journey.specialistBook.trim() || "Tóm tắt hành trình";
    const layersHtml = DATA.LAYERS.map((l) => {
      const st = journey.layers[l.level] || { done: false, note: "" };
      return `
        <div class="summary-layer">
          <strong>${st.done ? "✅" : "⬜"} Tầng ${l.level}: ${escapeHtml(l.name)}</strong> — <span class="inline-note">${escapeHtml(l.outcome)}</span>
          <pre>${escapeHtml(st.note.trim() || "(Chưa có ghi chú)")}</pre>
        </div>`;
    }).join("");

    document.getElementById("modal-summary-body").innerHTML = `
      <p style="margin-top:0;">
        <strong>Cần câu:</strong> ${escapeHtml(method.nameEn)} (${escapeHtml(method.nameVi)})<br />
        <strong>Sách gốc:</strong> ${escapeHtml(book.titleEn)} (${escapeHtml(book.titleVi)})<br />
        <strong>Vấn đề thực tế:</strong> ${escapeHtml(journey.problem || "—")}<br />
        <strong>Tiến độ:</strong> ${done}/7 tầng (${Math.round((done / 7) * 100)}%)
      </p>
      ${layersHtml}
      <div class="btn-row">
        <button type="button" class="btn btn-mint btn-sm" id="modal-sum-md">📄 Xuất Markdown (.md)</button>
      </div>`;
    openModal("modal-summary");
    document.getElementById("modal-sum-md")?.addEventListener("click", () =>
      exportJourneyMarkdown(journey)
    );
  }

  /* ---------- Share & QR ---------- */
  function getDefaultShareUrl() {
    const { protocol, hostname, href } = window.location;
    if (
      protocol === "https:" &&
      hostname &&
      hostname !== "localhost" &&
      hostname !== "127.0.0.1"
    ) {
      return href.split("#")[0];
    }
    return DEFAULT_PUBLIC_URL;
  }

  function renderQRFromInput() {
    const input = document.getElementById("share-url-input");
    const canvas = document.getElementById("qr-canvas");
    const meta = document.getElementById("qr-meta-text");
    if (!input || !canvas || !window.LM360_QR) return;
    const url = input.value.trim() || DEFAULT_PUBLIC_URL;
    try {
      const qr = window.LM360_QR.renderToCanvas(canvas, url, {
        pixelSize: 256,
        quietZone: 4,
        fg: "#1E4D49",
        bg: "#FFFFFF",
      });
      if (meta) {
        meta.textContent = `QR cục bộ (Version ${qr.version}, EC-${qr.ecLevel}) · Quét bằng camera iPhone / Android`;
      }
    } catch (err) {
      if (meta) meta.textContent = err.message || "Không thể vẽ QR cho chuỗi này.";
    }
  }

  function copyText(text, okMsg) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast(okMsg))
        .catch(() => fallbackCopy(text, okMsg));
    } else {
      fallbackCopy(text, okMsg);
    }
  }

  function fallbackCopy(text, okMsg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(okMsg);
    } catch (_) {
      showToast("Không tự copy được, bạn vui lòng chọn và copy thủ công nhé.");
    }
    ta.remove();
  }

  window.LM360_copyPhone = function () {
    copyText("0902652225", "Đã copy số Zalo / SĐT: 0902652225");
  };

  /* ---------- Download huong-dan.html ---------- */
  function downloadGuideHtml() {
    if (window.location.protocol === "file:") {
      window.open("./huong-dan.html", "_blank", "noopener");
      showToast("Đang mở huong-dan.html — bấm Ctrl+S để lưu bản rời nhé!");
      return;
    }
    fetch("./huong-dan.html")
      .then((res) => {
        if (!res.ok) throw new Error("Không tải được huong-dan.html");
        return res.text();
      })
      .then((html) => {
        downloadBlob(html, "huong-dan-jade-dona-learning-mastery-360.html", "text/html;charset=utf-8");
        showToast("Đã tải file Hướng dẫn sử dụng HTML độc lập!");
      })
      .catch(() => {
        window.open("./huong-dan.html", "_blank", "noopener");
      });
  }

  /* ---------- Service Worker & Install Prompt ---------- */
  function registerPWA() {
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      const btn = document.getElementById("btn-install-pwa");
      if (btn) btn.style.display = "inline-flex";
    });

    const installBtn = document.getElementById("btn-install-pwa");
    if (installBtn) {
      installBtn.addEventListener("click", async () => {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        try {
          await deferredInstallPrompt.userChoice;
        } catch (_) {}
        deferredInstallPrompt = null;
        installBtn.style.display = "none";
      });
    }

    const isLocal =
      location.hostname === "localhost" || location.hostname === "127.0.0.1";
    if ("serviceWorker" in navigator && (location.protocol === "https:" || isLocal)) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  /* ---------- Event Wiring ---------- */
  function bindEvents() {
    // Font A-/A+
    document.getElementById("btn-font-dec")?.addEventListener("click", () => {
      prefs.fontScale = Math.max(0.9, prefs.fontScale - 0.08);
      applyPrefs();
    });
    document.getElementById("btn-font-inc")?.addEventListener("click", () => {
      prefs.fontScale = Math.min(1.35, prefs.fontScale + 0.08);
      applyPrefs();
    });

    // FX & Sound toggles
    document.getElementById("btn-toggle-fx")?.addEventListener("click", () => {
      prefs.fxEnabled = !prefs.fxEnabled;
      applyPrefs();
      if (prefs.fxEnabled) triggerConfetti("small");
    });
    document.getElementById("btn-toggle-sound")?.addEventListener("click", () => {
      prefs.soundEnabled = !prefs.soundEnabled;
      applyPrefs();
      if (prefs.soundEnabled) playChime("small");
    });

    // Download guide
    document.getElementById("btn-download-guide")?.addEventListener("click", downloadGuideHtml);

    // Share & QR
    document.getElementById("btn-open-share")?.addEventListener("click", () => {
      const input = document.getElementById("share-url-input");
      if (input && !input.value) input.value = getDefaultShareUrl();
      renderQRFromInput();
      openModal("modal-share");
    });
    document.getElementById("btn-copy-share-url")?.addEventListener("click", () => {
      const val = document.getElementById("share-url-input")?.value.trim() || DEFAULT_PUBLIC_URL;
      copyText(val, "Đã copy đường dẫn chia sẻ!");
    });
    document.getElementById("btn-refresh-qr")?.addEventListener("click", renderQRFromInput);
    document.getElementById("share-url-input")?.addEventListener("change", renderQRFromInput);
    document.getElementById("btn-download-qr")?.addEventListener("click", () => {
      const canvas = document.getElementById("qr-canvas");
      if (!canvas) return;
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = "QR_JADE_DoNa_LearningMastery360.png";
      a.click();
      showToast("Đã tải ảnh mã QR (.png)!");
    });

    // Close modals
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll(".modal-backdrop").forEach((bd) => {
      bd.addEventListener("click", (e) => {
        if (e.target === bd) bd.classList.remove("is-open");
      });
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        document.querySelectorAll(".modal-backdrop.is-open").forEach((m) => m.classList.remove("is-open"));
      }
    });

    // Tabs
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // Tab 1 presets
    document.getElementById("preset-list")?.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-preset-id]");
      if (!chip) return;
      const preset = DATA.DOMAIN_PRESETS.find((p) => p.id === chip.dataset.presetId);
      if (!preset) return;
      selectedPresetId = preset.id;
      selectedTimeBudget = preset.timeBudget;
      document.getElementById("input-field").value = preset.field;
      document.getElementById("input-skill").value = preset.skill;
      if (!activeJourney.specialistBook) {
        activeJourney.specialistBook = preset.sampleSpecialistBook;
      }
      renderPresetsAndTimes();
      playChime("small");
    });

    // Tab 1 time radio
    document.getElementById("time-options")?.addEventListener("change", (e) => {
      if (e.target.name === "timeBudget") {
        selectedTimeBudget = e.target.value;
        document.querySelectorAll("#time-options .radio-card").forEach((card) => {
          card.classList.toggle("is-selected", card.querySelector("input").checked);
        });
      }
    });

    // Tab 1 submit
    document.getElementById("router-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const field = document.getElementById("input-field").value.trim();
      const skill = document.getElementById("input-skill").value.trim();
      if (!field && !skill) {
        showToast("Bạn vui lòng nhập Ngành nghề hoặc chọn nhanh 1 lĩnh vực mẫu nhé!");
        document.getElementById("input-field").focus();
        return;
      }
      lastRouteResult = routeLearningMethod(field, skill, selectedTimeBudget);
      renderRouteResult(lastRouteResult);
      playChime("step");
      triggerConfetti("medium");
      document.getElementById("router-result-area")?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    });

    document.getElementById("btn-reset-router")?.addEventListener("click", () => {
      selectedPresetId = "";
      selectedTimeBudget = "medium";
      document.getElementById("input-field").value = "";
      document.getElementById("input-skill").value = "";
      document.getElementById("router-result-area").innerHTML = "";
      renderPresetsAndTimes();
    });

    // Tab 2 anchor change
    document.getElementById("btn-change-anchor")?.addEventListener("click", () => {
      switchTab("library");
      showToast("Bạn có thể chọn 1 trong 30 sách hoặc 12 phương pháp làm cần câu mới!");
    });

    // Tab 2 specialist book & problem live save + update dynamic prompts on blur
    document.getElementById("studio-book-title")?.addEventListener("input", (e) => {
      activeJourney.specialistBook = e.target.value;
      saveActive();
    });
    document.getElementById("studio-book-title")?.addEventListener("change", () => {
      renderStudioLayers();
      updateProgressUI();
    });
    document.getElementById("studio-problem")?.addEventListener("input", (e) => {
      activeJourney.problem = e.target.value;
      saveActive();
    });
    document.getElementById("studio-problem")?.addEventListener("change", () => {
      renderStudioLayers();
      updateProgressUI();
    });

    // Tab 2 depth switch
    document.getElementById("depth-grid")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-depth]");
      if (!btn) return;
      const mode = btn.dataset.depth;
      if (mode === activeJourney.depthMode) return;
      activeJourney.depthMode = mode;
      saveActive();
      renderStudio();
      playChime("small");
      triggerConfetti("small");
      showToast(`Đã chuyển sang mức đào sâu: ${getDepthMode(mode).label}`);
    });

    // Tab 2 actions
    document.getElementById("btn-save-journey")?.addEventListener("click", saveJourneyToHistory);
    document.getElementById("btn-export-md")?.addEventListener("click", () => exportJourneyMarkdown(activeJourney));
    document.getElementById("btn-print-pdf")?.addEventListener("click", () => {
      showToast("Đang mở hộp thoại In / Lưu PDF...");
      setTimeout(() => window.print(), 200);
    });
    document.getElementById("btn-new-journey")?.addEventListener("click", () => {
      activeJourney = createEmptyJourney({
        methodId: activeJourney.methodId,
        foundationBookId: activeJourney.foundationBookId,
        timeBudget: activeJourney.timeBudget,
      });
      currentLayerFocus = 1;
      saveActive();
      renderStudio();
      showToast("Đã mở hành trình mới (giữ nguyên cần câu hiện tại).");
    });

    // Tab 2 step nav jump
    document.getElementById("step-nav")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-jump-layer]");
      if (!btn) return;
      const lv = Number(btn.dataset.jumpLayer);
      currentLayerFocus = lv;
      updateProgressUI();
      document.getElementById("layer-card-" + lv)?.scrollIntoView({ behavior: "smooth", block: "start" });
      playChime("small");
    });

    // Tab 2 layer events (delegated)
    const layersStack = document.getElementById("layers-stack");
    layersStack?.addEventListener("change", (e) => {
      const chk = e.target.closest("[data-layer-check]");
      if (chk) {
        setLayerDone(Number(chk.dataset.layerCheck), chk.checked, false);
      }
    });
    layersStack?.addEventListener("input", (e) => {
      const ta = e.target.closest("[data-layer-note]");
      if (!ta) return;
      const lv = Number(ta.dataset.layerNote);
      activeJourney.layers[lv].note = ta.value;
      saveActive();
      const hint = document.getElementById("save-hint-" + lv);
      if (hint) hint.textContent = "✓ Đã tự lưu";
    });
    layersStack?.addEventListener("click", (e) => {
      const qBtn = e.target.closest("[data-insert-level]");
      if (qBtn) {
        const lv = Number(qBtn.dataset.insertLevel);
        const ta = document.getElementById("layer-note-" + lv);
        const text = qBtn.dataset.qText || "";
        if (ta) {
          const prefix = ta.value.trim() ? ta.value.trim() + "\n\n" : "";
          ta.value = `${prefix}❓ ${text}\n→ `;
          activeJourney.layers[lv].note = ta.value;
          saveActive();
          ta.focus();
          ta.setSelectionRange(ta.value.length, ta.value.length);
          showToast(`Đã chèn câu hỏi vào ghi chú Tầng ${lv}`);
        }
        return;
      }
      const nextBtn = e.target.closest("[data-complete-next]");
      if (nextBtn) {
        const lv = Number(nextBtn.dataset.completeNext);
        setLayerDone(lv, true, lv < 7);
      }
    });

    // Tab 3 Library
    document.getElementById("lib-search")?.addEventListener("input", (e) => {
      libSearch = e.target.value;
      renderLibrary();
    });
    document.getElementById("lib-mode-books")?.addEventListener("click", () => {
      libMode = "books";
      renderLibrary();
    });
    document.getElementById("lib-mode-methods")?.addEventListener("click", () => {
      libMode = "methods";
      renderLibrary();
    });
    document.getElementById("lib-filter-row")?.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-group]");
      if (!chip) return;
      libGroup = chip.dataset.group;
      renderLibrary();
    });
    document.getElementById("lib-grid")?.addEventListener("click", (e) => {
      const vb = e.target.closest("[data-view-book]");
      if (vb) return openBookModal(vb.dataset.viewBook);
      const ub = e.target.closest("[data-use-book]");
      if (ub) return assignFoundationBook(ub.dataset.useBook);
      const vm = e.target.closest("[data-view-method]");
      if (vm) return openMethodModal(vm.dataset.viewMethod);
      const um = e.target.closest("[data-use-method]");
      if (um) return assignMethod(um.dataset.useMethod);
    });

    // Tab 4 Journeys
    document.getElementById("journey-list")?.addEventListener("click", (e) => {
      const resume = e.target.closest("[data-j-resume]");
      if (resume) {
        const found = journeys.find((j) => j.id === resume.dataset.jResume);
        if (!found) return;
        activeJourney = normalizeJourney(JSON.parse(JSON.stringify(found)));
        saveActive();
        switchTab("studio");
        playChime("small");
        showToast("Đã nạp lại hành trình để tiếp tục điền!");
        return;
      }
      const view = e.target.closest("[data-j-view]");
      if (view) {
        const found = journeys.find((j) => j.id === view.dataset.jView);
        if (found) openSummaryModal(found);
        return;
      }
      const md = e.target.closest("[data-j-md]");
      if (md) {
        const found = journeys.find((j) => j.id === md.dataset.jMd);
        if (found) exportJourneyMarkdown(found);
        return;
      }
      const pr = e.target.closest("[data-j-print]");
      if (pr) {
        const found = journeys.find((j) => j.id === pr.dataset.jPrint);
        if (!found) return;
        activeJourney = normalizeJourney(JSON.parse(JSON.stringify(found)));
        saveActive();
        switchTab("studio");
        setTimeout(() => window.print(), 280);
        return;
      }
      const del = e.target.closest("[data-j-delete]");
      if (del) {
        if (del.dataset.confirm === "1") {
          const id = del.dataset.jDelete;
          journeys = journeys.filter((j) => j.id !== id);
          saveJSON(STORAGE_KEYS.journeys, journeys);
          renderJourneys();
          showToast("Đã xóa hành trình khỏi hồ sơ.");
        } else {
          del.dataset.confirm = "1";
          del.textContent = "Xác nhận xóa?";
          setTimeout(() => {
            if (del.isConnected && del.dataset.confirm === "1") {
              del.dataset.confirm = "";
              del.textContent = "Xóa";
            }
          }, 4000);
        }
      }
    });

    // Backup & Restore JSON
    document.getElementById("btn-backup-json")?.addEventListener("click", () => {
      const payload = {
        app: "JADE_DoNa LEARNING MASTERY 360°",
        version: "3.0.0",
        exportedAt: new Date().toISOString(),
        activeJourney,
        journeys,
        prefs,
      };
      downloadBlob(
        JSON.stringify(payload, null, 2),
        `LM360_Backup_${new Date().toISOString().slice(0, 10)}.json`,
        "application/json;charset=utf-8"
      );
      showToast("Đã tải file sao lưu JSON!");
    });

    document.getElementById("btn-restore-json")?.addEventListener("click", () => {
      document.getElementById("input-restore-file")?.click();
    });

    document.getElementById("input-restore-file")?.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (Array.isArray(parsed.journeys)) {
            journeys = parsed.journeys.map((j) => normalizeJourney(j));
            saveJSON(STORAGE_KEYS.journeys, journeys);
          }
          if (parsed.activeJourney) {
            activeJourney = normalizeJourney(parsed.activeJourney);
            saveActive();
          }
          renderJourneys();
          showToast(`Đã khôi phục ${journeys.length} hành trình thành công!`);
          playChime("step");
          triggerConfetti("small");
        } catch (_) {
          showToast("File sao lưu không hợp lệ. Vui lòng chọn đúng file .json đã xuất từ app.");
        }
        e.target.value = "";
      };
      reader.readAsText(file, "utf-8");
    });

    // Tooltip ? popover events (hover, focus, click/touch pin, outside click, Escape, scroll)
    document.addEventListener("mouseover", (e) => {
      const btn = e.target.closest(".help-tip-btn");
      if (btn && !tipPinned) showTooltip(btn, false);
    });
    document.addEventListener("mouseout", (e) => {
      const btn = e.target.closest(".help-tip-btn");
      if (btn && !tipPinned) hideTooltip(false);
    });
    document.addEventListener("focusin", (e) => {
      const btn = e.target.closest(".help-tip-btn");
      if (btn && !tipPinned) showTooltip(btn, false);
    });
    document.addEventListener("focusout", (e) => {
      const btn = e.target.closest(".help-tip-btn");
      if (btn && !tipPinned) hideTooltip(false);
    });
    document.addEventListener("click", (e) => {
      const btn = e.target.closest(".help-tip-btn");
      if (btn) {
        e.preventDefault();
        e.stopPropagation();
        if (tipPinned && activeTipAnchor === btn) {
          hideTooltip(true);
        } else {
          showTooltip(btn, true);
        }
        return;
      }
      if (!e.target.closest("#method-tooltip-popover")) {
        hideTooltip(true);
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") hideTooltip(true);
    });
    window.addEventListener("scroll", () => {
      if (performance.now() - lastTipOpenTs < 300) return;
      hideTooltip(true);
    }, { passive: true });

    window.addEventListener("resize", () => {
      hideTooltip(true);
      if (confettiRafId) resizeConfettiCanvas();
    });
  }

  /* ---------- Init ---------- */
  function init() {
    applyPrefs();
    renderPresetsAndTimes();
    renderStudio();
    updateJourneysBadge();
    bindEvents();
    registerPWA();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
