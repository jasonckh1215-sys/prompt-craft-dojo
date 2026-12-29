// Prompt Craft Dojo (100-Word Authority Edition) — Mobile-First Engine
(function () {
  "use strict";

  const STORAGE_KEY = "prompt_craft_dojo_v3";
  const ROUND_SIZE = 10; // Bite-sized 10-card phone rounds across all 100 terms
  const { domains, terms, richSurgeries } = window.DOJO_DATA;

  const domainMap = Object.fromEntries(domains.map((d) => [d.id, d]));
  const termMap = Object.fromEntries(terms.map((t) => [t.id, t]));
  const richByAnswerId = Object.fromEntries(richSurgeries.map((s) => [s.answerId, s]));

  // --- Helpers ---
  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Build unified playable case for EVERY ONE of the 100 terms
  function buildAllCases() {
    const byDomain = { ai: [], ui: [], copy: [] };
    terms.forEach((t) => {
      if (byDomain[t.domain]) byDomain[t.domain].push(t.id);
    });

    return terms.map((t) => {
      if (richByAnswerId[t.id]) {
        return { ...richByAnswerId[t.id], hasDiff: true };
      }
      // Pick 3 deterministic-pool same-domain distractors
      const sameDomainOthers = byDomain[t.domain].filter((id) => id !== t.id);
      const distractors = shuffle(sameDomainOthers).slice(0, 3);
      return {
        id: `case-${t.id}`,
        domain: t.domain,
        context: `Upgrade this vague prompt using the exact ${t.authority} term`,
        beforePrefix: "Replace this vague ask: ",
        slopPhrase: t.replaces,
        beforeSuffix: ".",
        answerId: t.id,
        distractorIds: distractors,
        fixedPrompt: t.template,
        hasDiff: false
      };
    });
  }

  const allCases = buildAllCases();
  const caseById = Object.fromEntries(allCases.map((c) => [c.id, c]));
  const caseByAnswerId = Object.fromEntries(allCases.map((c) => [c.answerId, c]));

  // --- Persistence ---
  function defaultSave() {
    return {
      xp: 0,
      streak: 0,
      bestStreak: 0,
      soundOn: true,
      dictLang: "zh-en", // 80% HK Cantonese + 20% English pro terms
      correctCounts: {}, // termId -> integer (>= 2 means Mastered)
      mistakeQueue: []   // array of case IDs
    };
  }

  function loadSave() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultSave();
      const parsed = JSON.parse(raw);
      return {
        ...defaultSave(),
        ...parsed,
        correctCounts: parsed.correctCounts || {},
        mistakeQueue: Array.isArray(parsed.mistakeQueue)
          ? parsed.mistakeQueue.filter((id) => Boolean(caseById[id]))
          : []
      };
    } catch {
      return defaultSave();
    }
  }

  function persistSave() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch {
      // Ignore storage quota / private-mode errors
    }
  }

  let save = loadSave();

  // --- UI / Session State ---
  const state = {
    mode: "surgery",     // "surgery" | "glossary" | "review"
    domainFilter: "all", // "all" | "ai" | "ui" | "copy"
    searchQuery: "",
    deck: [],
    index: 0,
    choices: [],
    selectedId: null,
    sessionCorrect: 0,
    sessionTotal: 0
  };

  // --- Subtle Synthesized Tactile Web Audio ---
  let audioCtx = null;
  function playTone(type) {
    if (!save.soundOn) return;
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        audioCtx = new Ctx();
      }
      if (audioCtx.state === "suspended") audioCtx.resume();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (type === "correct") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.08);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.start(now);
        osc.stop(now + 0.25);
      } else if (type === "wrong") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.linearRampToValueAtTime(175, now + 0.16);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.21);
      } else {
        osc.type = "sine";
        osc.frequency.setValueAtTime(380, now);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.start(now);
        osc.stop(now + 0.06);
      }
    } catch {
      // Ignore audio errors
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-visible"), 1800);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast("Copied to clipboard"),
        () => fallbackCopy(text)
      );
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast("Copied to clipboard");
    } catch {
      showToast("Copy unavailable");
    }
    document.body.removeChild(ta);
  }

  function highlightTermInFixedPrompt(fixedPrompt, termText) {
    const escapedPrompt = escapeHtml(fixedPrompt);
    const escapedTerm = escapeHtml(termText);
    const regex = new RegExp(`(${escapedTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "i");
    if (regex.test(escapedPrompt)) {
      return escapedPrompt.replace(regex, '<span class="fixed-chip">$1</span>');
    }
    return `${escapedPrompt} <span class="fixed-chip">${escapedTerm}</span>`;
  }

  function getMasteryStatus(termId) {
    const c = caseByAnswerId[termId];
    if (c && save.mistakeQueue.includes(c.id)) return "missed";
    const count = save.correctCounts[termId] || 0;
    if (count >= 2) return "mastered";
    if (count === 1) return "learning";
    return "new";
  }

  function countMastered() {
    return terms.filter((t) => (save.correctCounts[t.id] || 0) >= 2).length;
  }

  // --- Deck Builders (10-card bite-sized rounds across all 100 terms) ---
  function startSurgeryDeck(domainFilter) {
    state.domainFilter = domainFilter;
    const pool = domainFilter === "all"
      ? allCases
      : allCases.filter((c) => c.domain === domainFilter);

    // Prioritize unmastered terms, blending rich Before/After cases and Trigger cases
    const unmasteredRich = shuffle(pool.filter((c) => c.hasDiff && (save.correctCounts[c.answerId] || 0) < 2));
    const unmasteredStd = shuffle(pool.filter((c) => !c.hasDiff && (save.correctCounts[c.answerId] || 0) < 2));
    const mastered = shuffle(pool.filter((c) => (save.correctCounts[c.answerId] || 0) >= 2));

    const blended = [];
    let r = 0;
    let s = 0;
    while (blended.length < ROUND_SIZE && (r < unmasteredRich.length || s < unmasteredStd.length)) {
      if (r < unmasteredRich.length) blended.push(unmasteredRich[r++]);
      if (blended.length < ROUND_SIZE && s < unmasteredStd.length) blended.push(unmasteredStd[s++]);
    }
    let m = 0;
    while (blended.length < ROUND_SIZE && m < mastered.length) {
      blended.push(mastered[m++]);
    }

    state.deck = shuffle(blended);
    state.index = 0;
    state.sessionCorrect = 0;
    state.sessionTotal = 0;
    prepareCard();
  }

  function startReviewDeck() {
    const pool = save.mistakeQueue.map((id) => caseById[id]).filter(Boolean);
    state.deck = shuffle(pool);
    state.index = 0;
    state.sessionCorrect = 0;
    state.sessionTotal = 0;
    prepareCard();
  }

  function prepareCard() {
    state.selectedId = null;
    const current = state.deck[state.index];
    if (!current) {
      state.choices = [];
      return;
    }
    // Re-shuffle fresh same-domain distractors for non-rich cases so replays feel varied
    let distractorIds = current.distractorIds;
    if (!current.hasDiff) {
      const others = terms
        .filter((t) => t.domain === current.domain && t.id !== current.answerId)
        .map((t) => t.id);
      distractorIds = shuffle(others).slice(0, 3);
    }
    const ids = [current.answerId, ...distractorIds];
    state.choices = shuffle(ids.map((id) => termMap[id]).filter(Boolean));
  }

  // --- Answer Handling ---
  function submitAnswer(termId) {
    const current = state.deck[state.index];
    if (!current || state.selectedId !== null) return;

    state.selectedId = termId;
    state.sessionTotal += 1;
    const isCorrect = termId === current.answerId;

    if (isCorrect) {
      state.sessionCorrect += 1;
      save.streak += 1;
      save.bestStreak = Math.max(save.bestStreak, save.streak);
      const bonus = save.streak >= 3 ? 5 : 0;
      save.xp += 15 + bonus;
      save.correctCounts[current.answerId] = (save.correctCounts[current.answerId] || 0) + 1;
      save.mistakeQueue = save.mistakeQueue.filter((id) => id !== current.id);
      playTone("correct");
    } else {
      save.streak = 0;
      if (!save.mistakeQueue.includes(current.id)) {
        save.mistakeQueue.push(current.id);
      }
      playTone("wrong");
    }

    persistSave();
    renderAll();
  }

  function nextCard() {
    if (state.index < state.deck.length) {
      state.index += 1;
      prepareCard();
      playTone("click");
      renderAll();
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }

  // --- Rendering ---
  function renderHud() {
    document.getElementById("hud-streak").textContent = String(save.streak);
    document.getElementById("hud-xp").textContent = String(save.xp);
    document.getElementById("hud-mastered").textContent = `${countMastered()}/${terms.length}`;

    const soundBtn = document.getElementById("btn-sound");
    soundBtn.setAttribute("aria-pressed", String(save.soundOn));
    document.getElementById("sound-icon").textContent = save.soundOn ? "🔊" : "🔇";

    const reviewBadge = document.getElementById("tab-review-badge");
    reviewBadge.textContent = String(save.mistakeQueue.length);
    reviewBadge.classList.toggle("is-zero", save.mistakeQueue.length === 0);

    document.querySelectorAll(".mode-tab").forEach((btn) => {
      const active = btn.dataset.mode === state.mode;
      btn.classList.toggle("is-active", active);
      if (active) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });
  }

  function syncMobileStickyBar() {
    const bar = document.getElementById("mobile-sticky-bar");
    const shell = document.querySelector(".app-shell");
    const statusEl = document.getElementById("mobile-sticky-status");
    const nextBtn = document.getElementById("btn-mobile-next");

    const isQuiz = state.mode === "surgery" || state.mode === "review";
    const current = isQuiz ? state.deck[state.index] : null;
    const show = Boolean(current && state.selectedId !== null);

    bar.hidden = !show;
    shell.classList.toggle("has-sticky-next", show);

    if (show) {
      const isCorrect = state.selectedId === current.answerId;
      const ans = termMap[current.answerId];
      statusEl.textContent = isCorrect
        ? `✓ +${save.streak >= 3 ? 20 : 15} XP · ${ans.term}`
        : `✗ Ans: ${ans.term}`;
      nextBtn.textContent = state.index + 1 < state.deck.length ? "Next →" : "Summary →";
    }
  }

  function renderFilterPills(showSearch) {
    const domainButtons = [
      { id: "all", label: `All (${terms.length})` },
      ...domains.map((d) => ({ id: d.id, label: d.short }))
    ]
      .map(
        (item) => `
        <button type="button"
          class="filter-pill ${state.domainFilter === item.id ? "is-active" : ""}"
          data-domain="${item.id}">
          ${escapeHtml(item.label)}
        </button>`
      )
      .join("");

    const searchHtml = showSearch
      ? `<div class="dict-controls">
           <div class="lang-switch" role="group" aria-label="Dictionary explanation language">
             <button type="button" class="lang-btn ${save.dictLang === "zh-en" ? "is-active" : ""}" data-lang="zh-en">粵英 80/20</button>
             <button type="button" class="lang-btn ${save.dictLang === "en" ? "is-active" : ""}" data-lang="en">Pure EN</button>
           </div>
           <input type="search" class="search-input" id="glossary-search"
             placeholder="Search 100 terms, W3C / NN/g / Anthropic, 或中文..."
             value="${escapeHtml(state.searchQuery)}"
             aria-label="Search 100 dictionary terms or authorities" />
         </div>`
      : "";

    return `<div class="filter-row"><div class="filter-pills">${domainButtons}</div>${searchHtml}</div>`;
  }

  function renderSurgeryStage(isReviewMode) {
    const stage = document.getElementById("stage");
    const total = state.deck.length;

    if (isReviewMode && total === 0) {
      stage.innerHTML = `
        <section class="state-card">
          <div class="state-emoji" aria-hidden="true">🎯</div>
          <h2 class="state-title">Mistake Deck is Clear</h2>
          <p class="state-sub">
            Zero missed terms waiting. Play a quick 10-card round to keep mastering all 100 authoritative terms — any slip lands here automatically.
          </p>
          <div class="state-actions">
            <button type="button" class="primary-btn" id="btn-go-surgery">Start 10-Card Round</button>
            <button type="button" class="secondary-btn" id="btn-go-glossary">Open 100-Word Dict</button>
          </div>
        </section>`;
      document.getElementById("btn-go-surgery").addEventListener("click", () => switchMode("surgery"));
      document.getElementById("btn-go-glossary").addEventListener("click", () => switchMode("glossary"));
      return;
    }

    if (state.index >= total) {
      const accuracy = state.sessionTotal > 0
        ? Math.round((state.sessionCorrect / state.sessionTotal) * 100)
        : 100;
      stage.innerHTML = `
        ${!isReviewMode ? renderFilterPills(false) : ""}
        <section class="state-card">
          <div class="state-emoji" aria-hidden="true">${accuracy >= 80 ? "🏆" : "💪"}</div>
          <h2 class="state-title">${isReviewMode ? "Review Deck Cleared!" : "10-Card Round Complete"}</h2>
          <p class="state-sub">
            You nailed ${state.sessionCorrect} of ${state.sessionTotal} prompts (${accuracy}% accuracy).
            ${save.mistakeQueue.length > 0 ? `${save.mistakeQueue.length} missed term(s) queued in Mistakes.` : "Zero open mistakes."}
          </p>
          <div class="state-metrics">
            <span class="stat-pill stat-xp">★ ${save.xp} XP</span>
            <span class="stat-pill stat-streak">🔥 Best: ${save.bestStreak}</span>
            <span class="stat-pill stat-mastered">${countMastered()}/${terms.length} Mastered</span>
          </div>
          <div class="state-actions">
            <button type="button" class="primary-btn" id="btn-replay">Next 10-Card Round</button>
            ${save.mistakeQueue.length > 0
              ? `<button type="button" class="secondary-btn" id="btn-jump-review">Review ${save.mistakeQueue.length} Mistake(s)</button>`
              : `<button type="button" class="secondary-btn" id="btn-jump-glossary">Browse 100-Word Dict</button>`}
          </div>
        </section>`;
      bindFilterPills();
      document.getElementById("btn-replay").addEventListener("click", () => {
        if (isReviewMode) startReviewDeck();
        else startSurgeryDeck(state.domainFilter);
        renderAll();
      });
      const reviewJump = document.getElementById("btn-jump-review");
      if (reviewJump) reviewJump.addEventListener("click", () => switchMode("review"));
      const glossJump = document.getElementById("btn-jump-glossary");
      if (glossJump) glossJump.addEventListener("click", () => switchMode("glossary"));
      return;
    }

    const current = state.deck[state.index];
    const dom = domainMap[current.domain];
    const answerTerm = termMap[current.answerId];
    const answered = state.selectedId !== null;
    const isCorrect = state.selectedId === current.answerId;
    const pct = Math.round(((state.index + (answered ? 1 : 0)) / total) * 100);

    const promptBoardHtml = answered
      ? highlightTermInFixedPrompt(current.fixedPrompt, answerTerm.term)
      : `${escapeHtml(current.beforePrefix)}<span class="slop-chip">${escapeHtml(current.slopPhrase)}</span>${escapeHtml(current.beforeSuffix)}`;

    const choicesHtml = state.choices
      .map((choice, idx) => {
        let cls = "choice-btn";
        if (answered) {
          if (choice.id === current.answerId) cls += " is-correct";
          else if (choice.id === state.selectedId) cls += " is-wrong";
          else cls += " is-dimmed";
        }
        return `
          <button type="button" class="${cls}" data-term-id="${choice.id}" ${answered ? "disabled" : ""}>
            <span class="choice-key">${idx + 1}</span>
            <span class="choice-term">${escapeHtml(choice.term)}</span>
          </button>`;
      })
      .join("");

    const diffBlockHtml = current.hasDiff
      ? `<div class="diff-grid">
           <div class="diff-box is-slop">
             <div class="diff-label">Before · Vague Prompt Result</div>
             <p class="diff-text">${escapeHtml(current.slopOutput)}</p>
           </div>
           <div class="diff-box is-sharp">
             <div class="diff-label">After · Authority Term Result</div>
             <p class="diff-text">${escapeHtml(current.sharpOutput)}</p>
           </div>
         </div>`
      : "";

    const feedbackHtml = answered
      ? `
      <div class="feedback-panel ${isCorrect ? "is-correct" : "is-wrong"}">
        <div class="feedback-head">
          <div class="feedback-verdict">
            <span>${isCorrect ? "✓ Sharp Upgrade!" : "✗ Missed — Saved to Mistakes"}</span>
          </div>
          <span class="domain-stamp domain-${current.domain}">
            ${isCorrect ? `+${save.streak >= 3 ? 20 : 15} XP` : `Answer: ${escapeHtml(answerTerm.term)}`}
          </span>
        </div>
        <div class="authority-row">
          <span class="authority-badge">${escapeHtml(answerTerm.authority)}</span>
          <span class="authority-doc">${escapeHtml(answerTerm.sourceDoc)}</span>
        </div>
        <p class="feedback-explain">
          <strong>${escapeHtml(answerTerm.term)}</strong>：${escapeHtml(
            save.dictLang === "zh-en"
              ? `${answerTerm.cantoDef} ${answerTerm.cantoWhy}`
              : `${answerTerm.definition} ${answerTerm.whyItWorks}`
          )}
        </p>
        ${diffBlockHtml}
        <div class="upgrade-box">
          <p class="upgrade-code">${escapeHtml(current.fixedPrompt)}</p>
          <button type="button" class="copy-btn" id="btn-copy-fixed">Copy</button>
        </div>
        <div class="feedback-actions">
          <button type="button" class="primary-btn" id="btn-next">
            ${state.index + 1 < total ? "Next Case →" : "See Round Summary →"}
          </button>
        </div>
      </div>`
      : "";

    stage.innerHTML = `
      ${!isReviewMode ? renderFilterPills(false) : ""}
      <div class="progress-wrap">
        <div class="progress-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
        <span class="progress-label">${isReviewMode ? "Review" : "Round"} ${state.index + 1} / ${total}</span>
      </div>

      <section class="card">
        <div class="card-head">
          <span class="domain-stamp domain-${current.domain}">${escapeHtml(dom.label)}</span>
          <span class="scenario-tag">${escapeHtml(current.context)}</span>
        </div>

        <div class="prompt-board">
          “${promptBoardHtml}”
        </div>

        <p class="prompt-question">Pick the authoritative term that replaces the struck-out vague phrase:</p>

        <div class="choices-grid">${choicesHtml}</div>
        ${feedbackHtml}
      </section>
    `;

    bindFilterPills();

    stage.querySelectorAll(".choice-btn").forEach((btn) => {
      btn.addEventListener("click", () => submitAnswer(btn.dataset.termId));
    });

    const nextBtn = document.getElementById("btn-next");
    if (nextBtn) nextBtn.addEventListener("click", nextCard);

    const copyBtn = document.getElementById("btn-copy-fixed");
    if (copyBtn) copyBtn.addEventListener("click", () => copyText(current.fixedPrompt));
  }

  function buildGlossaryCardsHtml() {
    const q = state.searchQuery.trim().toLowerCase();
    const isCanto = save.dictLang === "zh-en";

    const filtered = terms.filter((t) => {
      if (state.domainFilter !== "all" && t.domain !== state.domainFilter) return false;
      if (!q) return true;
      return (
        t.term.toLowerCase().includes(q) ||
        t.authority.toLowerCase().includes(q) ||
        t.sourceDoc.toLowerCase().includes(q) ||
        t.definition.toLowerCase().includes(q) ||
        t.cantoDef.toLowerCase().includes(q) ||
        t.cantoWhy.toLowerCase().includes(q) ||
        t.replaces.toLowerCase().includes(q) ||
        t.template.toLowerCase().includes(q)
      );
    });

    if (!filtered.length) {
      return `<section class="state-card">
           <div class="state-emoji" aria-hidden="true">🔍</div>
           <h2 class="state-title">No matching terms</h2>
           <p class="state-sub">Try searching an authority (Anthropic, W3C, NN/g, Baymard, Apple HIG, OWASP, Zinsser), an English term, or a Cantonese keyword.</p>
           <button type="button" class="secondary-btn" id="btn-clear-search">Clear Search</button>
         </section>`;
    }

    const cards = filtered
      .map((t) => {
        const dom = domainMap[t.domain];
        const status = getMasteryStatus(t.id);
        const statusLabel = {
          new: "New",
          learning: "Learning",
          mastered: "Mastered",
          missed: "Needs Review"
        }[status];
        const mainDef = isCanto ? t.cantoDef : t.definition;
        const whyNote = isCanto ? t.cantoWhy : t.whyItWorks;
        return `
          <article class="term-card">
            <div class="term-card-top">
              <span class="domain-stamp domain-${t.domain}">${escapeHtml(dom.short)}</span>
              <span class="mastery-pill mastery-${status}">${statusLabel}</span>
            </div>
            <h2 class="term-name">${escapeHtml(t.term)}</h2>
            <div class="authority-row">
              <span class="authority-badge">${escapeHtml(t.authority)}</span>
              <span class="authority-doc">${escapeHtml(t.sourceDoc)}</span>
            </div>
            <p class="term-replaces">${isCanto ? "取代懶人講法" : "Replaces"}: <span>“${escapeHtml(t.replaces)}”</span></p>
            <p class="term-def">${escapeHtml(mainDef)}</p>
            <p class="term-why">${isCanto ? "點解有效：" : "Why it works: "}${escapeHtml(whyNote)}</p>
            <div class="term-template">
              <code>${escapeHtml(t.template)}</code>
              <button type="button" class="copy-btn" data-copy="${escapeHtml(t.template)}">Copy</button>
            </div>
          </article>`;
      })
      .join("");

    return `<div class="dict-count">Showing ${filtered.length} / ${terms.length} authoritative terms</div><div class="glossary-grid">${cards}</div>`;
  }

  function bindGlossaryResults() {
    const resultsEl = document.getElementById("glossary-results");
    if (!resultsEl) return;
    const clearBtn = document.getElementById("btn-clear-search");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        state.searchQuery = "";
        state.domainFilter = "all";
        renderAll();
      });
    }
    resultsEl.querySelectorAll(".copy-btn[data-copy]").forEach((btn) => {
      btn.addEventListener("click", () => copyText(btn.dataset.copy));
    });
  }

  function renderGlossaryStage() {
    const stage = document.getElementById("stage");
    stage.innerHTML = `${renderFilterPills(true)}<div id="glossary-results">${buildGlossaryCardsHtml()}</div>`;

    bindFilterPills();
    bindGlossaryResults();

    stage.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        save.dictLang = btn.dataset.lang;
        persistSave();
        playTone("click");
        stage.querySelectorAll(".lang-btn").forEach((b) =>
          b.classList.toggle("is-active", b.dataset.lang === save.dictLang)
        );
        const resultsEl = document.getElementById("glossary-results");
        if (resultsEl) {
          resultsEl.innerHTML = buildGlossaryCardsHtml();
          bindGlossaryResults();
        }
      });
    });

    const searchInput = document.getElementById("glossary-search");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        state.searchQuery = e.target.value;
        const resultsEl = document.getElementById("glossary-results");
        if (resultsEl) {
          resultsEl.innerHTML = buildGlossaryCardsHtml();
          bindGlossaryResults();
        }
      });
    }
  }

  function bindFilterPills() {
    document.querySelectorAll(".filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        const nextDomain = pill.dataset.domain;
        playTone("click");
        if (state.mode === "surgery") {
          startSurgeryDeck(nextDomain);
        } else {
          state.domainFilter = nextDomain;
        }
        renderAll();
      });
    });
  }

  function switchMode(newMode) {
    state.mode = newMode;
    playTone("click");
    if (newMode === "surgery") {
      startSurgeryDeck(state.domainFilter);
    } else if (newMode === "review") {
      startReviewDeck();
    }
    renderAll();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function renderAll() {
    renderHud();
    if (state.mode === "surgery") renderSurgeryStage(false);
    else if (state.mode === "review") renderSurgeryStage(true);
    else renderGlossaryStage();
    syncMobileStickyBar();
  }

  // --- Global Listeners ---
  document.querySelectorAll(".mode-tab").forEach((btn) => {
    btn.addEventListener("click", () => switchMode(btn.dataset.mode));
  });

  document.getElementById("btn-mobile-next").addEventListener("click", nextCard);

  document.getElementById("btn-sound").addEventListener("click", () => {
    save.soundOn = !save.soundOn;
    persistSave();
    renderHud();
    if (save.soundOn) playTone("click");
    showToast(save.soundOn ? "Sound effects on" : "Sound effects muted");
  });

  document.getElementById("btn-reset").addEventListener("click", () => {
    if (!window.confirm("Reset all XP, streaks, mastery (0/100), and mistakes?")) return;
    save = defaultSave();
    persistSave();
    startSurgeryDeck("all");
    state.mode = "surgery";
    renderAll();
    showToast("Progress reset");
  });

  // Floating Back-to-Top button for long 100-word dictionary scroll
  const topBtn = document.getElementById("btn-scroll-top");
  window.addEventListener(
    "scroll",
    () => {
      topBtn.hidden = window.scrollY < 420;
    },
    { passive: true }
  );
  topBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

  // Keyboard shortcuts (1-4 pick answer, Enter advances)
  document.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    if (state.mode !== "surgery" && state.mode !== "review") return;
    const current = state.deck[state.index];
    if (!current) return;

    if (state.selectedId === null && ["1", "2", "3", "4"].includes(e.key)) {
      const idx = Number(e.key) - 1;
      if (state.choices[idx]) {
        e.preventDefault();
        submitAnswer(state.choices[idx].id);
      }
    } else if (state.selectedId !== null && e.key === "Enter") {
      e.preventDefault();
      nextCard();
    }
  });

  // --- Boot ---
  startSurgeryDeck("all");
  renderAll();
})();
