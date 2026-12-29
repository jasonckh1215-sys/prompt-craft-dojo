// Prompt Craft Dojo — Flagship Controller (Surgery · Builder · Swipe · 100 Dict · SRS Due · Rank)
(function () {
  "use strict";

  const ROUND_SIZE = 10;
  const { domains, terms, richSurgeries, builderMissions } = window.DOJO_DATA;
  const SRS = window.DOJO_SRS;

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

  function highlightTermInFixedPrompt(fixedPrompt, termText) {
    const escapedPrompt = escapeHtml(fixedPrompt);
    const escapedTerm = escapeHtml(termText);
    const regex = new RegExp(`(${escapedTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "i");
    if (regex.test(escapedPrompt)) {
      return escapedPrompt.replace(regex, '<span class="fixed-chip">$1</span>');
    }
    return `${escapedPrompt} <span class="fixed-chip">${escapedTerm}</span>`;
  }

  // Unified Surgery Cases for ALL 100 Vibe Coding Terms
  function buildAllCases() {
    const byDomain = { ai: [], code: [], ui: [] };
    terms.forEach((t) => {
      if (byDomain[t.domain]) byDomain[t.domain].push(t.id);
    });

    return terms.map((t) => {
      if (richByAnswerId[t.id]) {
        return { ...richByAnswerId[t.id], hasDiff: true };
      }
      const distractors = shuffle(byDomain[t.domain].filter((id) => id !== t.id)).slice(0, 3);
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
  const caseByAnswerId = Object.fromEntries(allCases.map((c) => [c.answerId, c]));

  let save = SRS.loadSave();

  // --- UI State ---
  const state = {
    mode: "play",          // "play" | "glossary" | "due" | "rank"
    playSubMode: "surgery", // "surgery" | "builder" | "swipe"
    domainFilter: "all",
    searchQuery: "",

    // Surgery / SRS Due round state
    deck: [],
    index: 0,
    choices: [],
    selectedId: null,
    sessionCorrect: 0,
    sessionTotal: 0,

    // Prompt Builder state
    builderDeck: [],
    builderIndex: 0,
    builderSlots: [null, null, null],
    builderTiles: [],
    builderSubmitted: false,
    builderResult: null,

    // Swipe Flashcards state
    swipeDeck: [],
    swipeIndex: 0,
    swipeFlipped: false,
    swipeGotIt: 0,
    swipeAgain: 0
  };

  // --- Subtle Web Audio Synth (Pentatonic Chimes) ---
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
        const boost = Math.min(4, save.streak) * 45;
        osc.type = "triangle";
        osc.frequency.setValueAtTime(523.25 + boost, now);
        osc.frequency.setValueAtTime(659.25 + boost, now + 0.075);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.start(now);
        osc.stop(now + 0.25);
      } else if (type === "fanfare") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.08);
        osc.frequency.setValueAtTime(783.99, now + 0.16);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        osc.start(now);
        osc.stop(now + 0.38);
      } else if (type === "wrong") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.linearRampToValueAtTime(170, now + 0.16);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.21);
      } else {
        osc.type = "sine";
        osc.frequency.setValueAtTime(390, now);
        gain.gain.setValueAtTime(0.035, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        osc.start(now);
        osc.stop(now + 0.055);
      }
    } catch {
      // Ignore Web Audio errors
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-visible"), 1900);
  }

  function copyText(text, successMsg) {
    const msg = successMsg || "Copied to clipboard";
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast(msg),
        () => fallbackCopy(text, msg)
      );
    } else {
      fallbackCopy(text, msg);
    }
  }

  function fallbackCopy(text, msg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(msg);
    } catch {
      showToast("Copy unavailable");
    }
    document.body.removeChild(ta);
  }

  // --- SRS-Prioritized Deck Builders ---
  function startSurgeryDeck(domainFilter, customTermIds) {
    if (domainFilter !== undefined) state.domainFilter = domainFilter;
    let selectedCases;

    if (Array.isArray(customTermIds) && customTermIds.length > 0) {
      selectedCases = customTermIds.map((id) => caseByAnswerId[id]).filter(Boolean);
    } else {
      const pool = state.domainFilter === "all"
        ? allCases
        : allCases.filter((c) => c.domain === state.domainFilter);

      const now = Date.now();
      const due = shuffle(pool.filter((c) => SRS.isTermDue(save, c.answerId, now)));
      const newRich = shuffle(pool.filter((c) => c.hasDiff && SRS.getTermStatus(save, c.answerId, now) === "new"));
      const newStd = shuffle(pool.filter((c) => !c.hasDiff && SRS.getTermStatus(save, c.answerId, now) === "new"));
      const learning = shuffle(pool.filter((c) => SRS.getTermStatus(save, c.answerId, now) === "learning"));
      const mastered = shuffle(pool.filter((c) => SRS.getTermStatus(save, c.answerId, now) === "mastered"));

      const blended = [];
      const pushUnique = (list, cap) => {
        for (const item of list) {
          if (blended.length >= cap) break;
          if (!blended.some((b) => b.id === item.id)) blended.push(item);
        }
      };

      pushUnique(due, ROUND_SIZE);
      // Interleave rich Before/After and Trigger cards for fresh learning variety
      let r = 0;
      let s = 0;
      while (blended.length < ROUND_SIZE && (r < newRich.length || s < newStd.length)) {
        if (r < newRich.length) pushUnique([newRich[r++]], ROUND_SIZE);
        if (s < newStd.length) pushUnique([newStd[s++]], ROUND_SIZE);
      }
      pushUnique(learning, ROUND_SIZE);
      pushUnique(mastered, ROUND_SIZE);
      selectedCases = shuffle(blended);
    }

    state.deck = selectedCases;
    state.index = 0;
    state.sessionCorrect = 0;
    state.sessionTotal = 0;
    prepareSurgeryCard();
  }

  function startDueDeck() {
    const dueIds = SRS.getDueTermIds(save, terms);
    state.deck = dueIds.map((id) => caseByAnswerId[id]).filter(Boolean);
    state.index = 0;
    state.sessionCorrect = 0;
    state.sessionTotal = 0;
    prepareSurgeryCard();
  }

  function prepareSurgeryCard() {
    state.selectedId = null;
    const current = state.deck[state.index];
    if (!current) {
      state.choices = [];
      return;
    }
    let distractorIds = current.distractorIds;
    if (!current.hasDiff) {
      const others = terms
        .filter((t) => t.domain === current.domain && t.id !== current.answerId)
        .map((t) => t.id);
      distractorIds = shuffle(others).slice(0, 3);
    }
    state.choices = shuffle([current.answerId, ...distractorIds].map((id) => termMap[id]).filter(Boolean));
  }

  function startBuilderDeck(domainFilter) {
    if (domainFilter !== undefined) state.domainFilter = domainFilter;
    const pool = state.domainFilter === "all"
      ? builderMissions
      : builderMissions.filter((m) => m.domain === state.domainFilter);
    const unplayed = pool.filter((m) => !save.completedBuilders[m.id]);
    const played = pool.filter((m) => Boolean(save.completedBuilders[m.id]));
    state.builderDeck = [...unplayed, ...played];
    state.builderIndex = 0;
    prepareBuilderMission();
  }

  function prepareBuilderMission() {
    state.builderSlots = [null, null, null];
    state.builderSubmitted = false;
    state.builderResult = null;
    const mission = state.builderDeck[state.builderIndex];
    if (!mission) {
      state.builderTiles = [];
      return;
    }
    const tileIds = [
      ...mission.slots.map((s) => s.targetId),
      ...mission.distractorIds
    ];
    state.builderTiles = shuffle(tileIds.map((id) => termMap[id]).filter(Boolean));
  }

  function startSwipeDeck(domainFilter) {
    if (domainFilter !== undefined) state.domainFilter = domainFilter;
    const pool = state.domainFilter === "all"
      ? terms
      : terms.filter((t) => t.domain === state.domainFilter);
    const now = Date.now();
    const due = shuffle(pool.filter((t) => SRS.isTermDue(save, t.id, now)));
    const fresh = shuffle(pool.filter((t) => SRS.getTermStatus(save, t.id, now) === "new"));
    const rest = shuffle(pool.filter((t) => !SRS.isTermDue(save, t.id, now) && SRS.getTermStatus(save, t.id, now) !== "new"));
    state.swipeDeck = [...due, ...fresh, ...rest].slice(0, ROUND_SIZE);
    state.swipeIndex = 0;
    state.swipeFlipped = false;
    state.swipeGotIt = 0;
    state.swipeAgain = 0;
  }

  // --- Interaction Handlers ---
  function submitSurgeryAnswer(termId) {
    const current = state.deck[state.index];
    if (!current || state.selectedId !== null) return;

    state.selectedId = termId;
    state.sessionTotal += 1;
    const isCorrect = termId === current.answerId;
    if (isCorrect) state.sessionCorrect += 1;

    const prevBelt = SRS.getBeltInfo(save.xp).current.id;
    SRS.recordTermReview(save, current.answerId, isCorrect);
    SRS.persistSave(save);

    const newBelt = SRS.getBeltInfo(save.xp).current;
    if (newBelt.id !== prevBelt) {
      playTone("fanfare");
      showToast(`🥋 Belt Up! ${newBelt.name} (${newBelt.kanji})`);
    } else {
      playTone(isCorrect ? "correct" : "wrong");
    }

    renderAll();

    if (isCorrect && save.streak >= 3) {
      const streakEl = document.querySelector(".stat-streak");
      if (streakEl) {
        streakEl.classList.remove("is-pop");
        void streakEl.offsetWidth;
        streakEl.classList.add("is-pop");
      }
    }
  }

  function nextSurgeryCard() {
    if (state.index < state.deck.length) {
      state.index += 1;
      prepareSurgeryCard();
      playTone("click");
      renderAll();
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }

  function tapBuilderTile(termId) {
    if (state.builderSubmitted) return;
    if (state.builderSlots.includes(termId)) return;
    const emptyIdx = state.builderSlots.indexOf(null);
    if (emptyIdx === -1) return;
    state.builderSlots[emptyIdx] = termId;
    playTone("click");
    renderAll();
  }

  function clearBuilderSlot(slotIdx) {
    if (state.builderSubmitted) return;
    if (state.builderSlots[slotIdx] === null) return;
    state.builderSlots[slotIdx] = null;
    playTone("click");
    renderAll();
  }

  function evaluateBuilderMission() {
    const mission = state.builderDeck[state.builderIndex];
    if (!mission || state.builderSubmitted || state.builderSlots.includes(null)) return;

    const targetIds = mission.slots.map((s) => s.targetId);
    let exactMatches = 0;
    let setMatches = 0;
    const slotStatuses = state.builderSlots.map((chosenId, i) => {
      const isExact = chosenId === targetIds[i];
      const inSet = targetIds.includes(chosenId);
      if (isExact) exactMatches += 1;
      if (inSet) setMatches += 1;
      return isExact ? "exact" : inSet ? "swapped" : "wrong";
    });

    // Credit SRS for all 3 mission terms based on accuracy
    targetIds.forEach((tid, i) => {
      SRS.recordTermReview(save, tid, state.builderSlots[i] === tid || state.builderSlots.includes(tid));
    });

    let rank = "B";
    let xpAward = 10;
    if (exactMatches === 3 || setMatches === 3) {
      rank = exactMatches === 3 ? "S" : "A";
      xpAward = rank === "S" ? 40 : 25;
    } else if (setMatches === 2) {
      rank = "A";
      xpAward = 20;
    }

    SRS.recordBuilderCompletion(save, mission.id, rank, xpAward);
    SRS.persistSave(save);

    state.builderSubmitted = true;
    state.builderResult = { rank, xpAward, exactMatches, setMatches, slotStatuses };
    playTone(rank === "S" ? "fanfare" : rank === "A" ? "correct" : "wrong");
    renderAll();
  }

  function nextBuilderMission() {
    state.builderIndex = (state.builderIndex + 1) % state.builderDeck.length;
    prepareBuilderMission();
    playTone("click");
    renderAll();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function commitSwipe(isGotIt) {
    const term = state.swipeDeck[state.swipeIndex];
    if (!term) return;

    if (isGotIt) state.swipeGotIt += 1;
    else state.swipeAgain += 1;

    SRS.recordTermReview(save, term.id, isGotIt);
    SRS.persistSave(save);
    playTone(isGotIt ? "correct" : "wrong");

    state.swipeIndex += 1;
    state.swipeFlipped = false;
    renderAll();
  }

  function applyTheme() {
    const prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const activeTheme = save.theme || (prefersDark ? "dark" : "light");
    document.documentElement.setAttribute("data-theme", activeTheme);

    const themeBtn = document.getElementById("btn-theme");
    if (themeBtn) {
      themeBtn.setAttribute("aria-pressed", String(activeTheme === "dark"));
      document.getElementById("theme-icon").textContent = activeTheme === "dark" ? "☀️" : "🌙";
    }
    const metaTheme = document.getElementById("meta-theme-color");
    if (metaTheme) {
      metaTheme.setAttribute("content", activeTheme === "dark" ? "#0F1115" : "#F8F6F1");
    }
  }

  // --- Shared UI Builders ---
  function renderHud() {
    document.getElementById("hud-streak").textContent = String(save.streak);
    document.getElementById("hud-xp").textContent = String(save.xp);

    const soundBtn = document.getElementById("btn-sound");
    soundBtn.setAttribute("aria-pressed", String(save.soundOn));
    document.getElementById("sound-icon").textContent = save.soundOn ? "🔊" : "🔇";

    const dueCount = SRS.getDueTermIds(save, terms).length;
    const dueBadge = document.getElementById("tab-due-badge");
    dueBadge.textContent = String(dueCount);
    dueBadge.classList.toggle("is-zero", dueCount === 0);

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

    const isSurgery =
      (state.mode === "play" && state.playSubMode === "surgery") ||
      state.mode === "due";
    const current = isSurgery ? state.deck[state.index] : null;
    const show = Boolean(current && state.selectedId !== null);

    bar.hidden = !show;
    shell.classList.toggle("has-sticky-next", show);

    if (show) {
      const isCorrect = state.selectedId === current.answerId;
      const ans = termMap[current.answerId];
      statusEl.textContent = isCorrect
        ? `✓ ${ans.term}`
        : `✗ Ans: ${ans.term}`;
      nextBtn.textContent = state.index + 1 < state.deck.length ? "Next →" : "Summary →";
    }
  }

  function renderPlaySubmodeBar() {
    const submodes = [
      { id: "surgery", label: "⚡ Surgery" },
      { id: "builder", label: "🧩 Builder (12)" },
      { id: "swipe",   label: "🃏 Swipe" }
    ];
    return `
      <div class="submode-bar" role="tablist" aria-label="Play modes">
        ${submodes
          .map(
            (m) => `
          <button type="button" role="tab"
            aria-selected="${state.playSubMode === m.id}"
            class="submode-btn ${state.playSubMode === m.id ? "is-active" : ""}"
            data-submode="${m.id}">
            ${m.label}
          </button>`
          )
          .join("")}
      </div>`;
  }

  function bindPlaySubmodeBar() {
    document.querySelectorAll(".submode-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextSub = btn.dataset.submode;
        if (nextSub === state.playSubMode) return;
        state.playSubMode = nextSub;
        playTone("click");
        if (nextSub === "surgery") startSurgeryDeck(state.domainFilter);
        else if (nextSub === "builder") startBuilderDeck(state.domainFilter);
        else if (nextSub === "swipe") startSwipeDeck(state.domainFilter);
        renderAll();
      });
    });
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

  function bindFilterPills() {
    document.querySelectorAll(".filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        const nextDomain = pill.dataset.domain;
        playTone("click");
        state.domainFilter = nextDomain;
        if (state.mode === "play") {
          if (state.playSubMode === "surgery") startSurgeryDeck(nextDomain);
          else if (state.playSubMode === "builder") startBuilderDeck(nextDomain);
          else if (state.playSubMode === "swipe") startSwipeDeck(nextDomain);
        }
        renderAll();
      });
    });
  }

  // --- VIEW 1: PROMPT SURGERY & SRS DUE ---
  function renderSurgeryStage(isDueMode) {
    const stage = document.getElementById("stage");
    const total = state.deck.length;
    const headerBar = isDueMode ? "" : renderPlaySubmodeBar();

    if (isDueMode && total === 0) {
      stage.innerHTML = `
        <section class="state-card">
          <div class="state-emoji" aria-hidden="true">🎯</div>
          <h2 class="state-title">SRS Review Queue Clear!</h2>
          <p class="state-sub">
            Zero terms currently due for spaced repetition. Jump into Prompt Surgery, Prompt Builder, or Swipe Deck to learn more of the 100 authoritative terms.
          </p>
          <div class="state-actions">
            <button type="button" class="primary-btn" id="btn-go-play">Start 10-Card Round</button>
            <button type="button" class="secondary-btn" id="btn-go-builder">Try Prompt Builder</button>
          </div>
        </section>`;
      document.getElementById("btn-go-play").addEventListener("click", () => switchMode("play", "surgery"));
      document.getElementById("btn-go-builder").addEventListener("click", () => switchMode("play", "builder"));
      return;
    }

    if (state.index >= total) {
      const accuracy = state.sessionTotal > 0
        ? Math.round((state.sessionCorrect / state.sessionTotal) * 100)
        : 100;
      const belt = SRS.getBeltInfo(save.xp).current;
      const masteredCount = terms.filter((t) => SRS.getTermStatus(save, t.id) === "mastered").length;
      const dueCount = SRS.getDueTermIds(save, terms).length;

      stage.innerHTML = `
        <div class="play-controls">${headerBar}${!isDueMode ? renderFilterPills(false) : ""}</div>
        <section class="state-card">
          <div class="state-emoji" aria-hidden="true">${accuracy >= 80 ? "🏆" : "💪"}</div>
          <h2 class="state-title">${isDueMode ? "SRS Queue Cleared!" : "10-Card Round Complete"}</h2>
          <p class="state-sub">
            You nailed ${state.sessionCorrect} of ${state.sessionTotal} prompts (${accuracy}% accuracy).
            Your Spaced Repetition intervals have been updated automatically.
          </p>
          <div class="state-metrics">
            <span class="stat-chip">${belt.kanji} ${belt.name}</span>
            <span class="stat-chip">★ ${save.xp} XP</span>
            <span class="stat-chip">${masteredCount}/100 Mastered</span>
          </div>
          <div class="state-actions">
            <button type="button" class="primary-btn" id="btn-replay">Next 10-Card Round</button>
            ${dueCount > 0
              ? `<button type="button" class="secondary-btn" id="btn-jump-due">Review ${dueCount} Due</button>`
              : `<button type="button" class="secondary-btn" id="btn-jump-rank">View Dojo Rank</button>`}
          </div>
        </section>`;
      bindPlaySubmodeBar();
      bindFilterPills();
      document.getElementById("btn-replay").addEventListener("click", () => {
        if (isDueMode) startDueDeck();
        else startSurgeryDeck(state.domainFilter);
        renderAll();
      });
      const dueBtn = document.getElementById("btn-jump-due");
      if (dueBtn) dueBtn.addEventListener("click", () => switchMode("due"));
      const rankBtn = document.getElementById("btn-jump-rank");
      if (rankBtn) rankBtn.addEventListener("click", () => switchMode("rank"));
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
            <span>${isCorrect ? "✓ Sharp Upgrade!" : "✗ Missed — Scheduled in SRS Due"}</span>
          </div>
          <span class="domain-stamp domain-${current.domain}">
            ${isCorrect ? `Box ${(save.srs[current.answerId]?.box || 1)}/5` : `Answer: ${escapeHtml(answerTerm.term)}`}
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
      ${!isDueMode ? `<div class="play-controls">${headerBar}${renderFilterPills(false)}</div>` : ""}
      <div class="progress-wrap">
        <div class="progress-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
        <span class="progress-label">${isDueMode ? "SRS Due" : "Round"} ${state.index + 1} / ${total}</span>
      </div>

      <section class="card">
        <div class="card-head">
          <span class="domain-stamp domain-${current.domain}">${escapeHtml(dom.label)}</span>
          <span class="scenario-tag">${escapeHtml(current.context)}</span>
        </div>

        <div class="prompt-board">“${promptBoardHtml}”</div>
        <p class="prompt-question">Pick the authoritative term that replaces the struck-out vague phrase:</p>
        <div class="choices-grid">${choicesHtml}</div>
        ${feedbackHtml}
      </section>`;

    bindPlaySubmodeBar();
    bindFilterPills();

    stage.querySelectorAll(".choice-btn").forEach((btn) => {
      btn.addEventListener("click", () => submitSurgeryAnswer(btn.dataset.termId));
    });
    const nextBtn = document.getElementById("btn-next");
    if (nextBtn) nextBtn.addEventListener("click", nextSurgeryCard);
    const copyBtn = document.getElementById("btn-copy-fixed");
    if (copyBtn) copyBtn.addEventListener("click", () => copyText(current.fixedPrompt));
  }

  // --- VIEW 2: PROMPT BUILDER (12 Multi-Term Missions) ---
  function renderBuilderStage() {
    const stage = document.getElementById("stage");
    const mission = state.builderDeck[state.builderIndex];
    if (!mission) {
      startBuilderDeck("all");
      return renderBuilderStage();
    }

    const dom = domainMap[mission.domain];
    const filledCount = state.builderSlots.filter(Boolean).length;
    const strengthPct = state.builderSubmitted
      ? Math.round((state.builderResult.setMatches / 3) * 100)
      : Math.round((filledCount / 3) * 100);
    const bestSaved = save.completedBuilders[mission.id];

    const slotsHtml = mission.slots
      .map((slot, idx) => {
        const chosenId = state.builderSlots[idx];
        const chosenTerm = chosenId ? termMap[chosenId] : null;
        let cls = "builder-slot";
        if (state.builderSubmitted) {
          const st = state.builderResult.slotStatuses[idx];
          cls += st === "exact" || st === "swapped" ? " is-correct" : " is-wrong";
        } else if (chosenTerm) {
          cls += " is-filled";
        }
        return `
          <button type="button" class="${cls}" data-slot-idx="${idx}" ${state.builderSubmitted ? "disabled" : ""}>
            <span class="slot-purpose">${idx + 1}. ${escapeHtml(slot.label)}</span>
            ${chosenTerm
              ? `<span class="slot-value">${escapeHtml(chosenTerm.term)}${!state.builderSubmitted ? " ✕" : ""}</span>`
              : `<span class="slot-placeholder">Tap a term below</span>`}
          </button>`;
      })
      .join("");

    const tilesHtml = state.builderTiles
      .map((t) => {
        const used = state.builderSlots.includes(t.id);
        return `
          <button type="button" class="tile-chip ${used ? "is-used" : ""}" data-tile-id="${t.id}" ${used || state.builderSubmitted ? "disabled" : ""}>
            ${escapeHtml(t.term)}
          </button>`;
      })
      .join("");

    const resultHtml = state.builderSubmitted
      ? `
      <div class="feedback-panel ${state.builderResult.rank === "S" ? "is-correct" : state.builderResult.rank === "A" ? "is-neutral" : "is-wrong"}">
        <div class="feedback-head">
          <div class="feedback-verdict" style="display:flex;align-items:center;gap:10px;">
            <span class="rank-stamp rank-${state.builderResult.rank}">${state.builderResult.rank}</span>
            <span>${state.builderResult.rank === "S" ? "Perfect 3-Term Combo!" : state.builderResult.rank === "A" ? "Strong Combo!" : "Needs Sharper Terms"} (+${state.builderResult.xpAward} XP)</span>
          </div>
          <span class="domain-stamp domain-${mission.domain}">${state.builderResult.setMatches}/3 matched</span>
        </div>
        <p class="feedback-explain">
          <strong>Target Combo:</strong> ${mission.slots.map((s) => escapeHtml(termMap[s.targetId].term)).join(" + ")}<br/>
          ${escapeHtml(mission.cantoInsight)}
        </p>
        <div class="diff-grid">
          <div class="diff-box is-slop">
            <div class="diff-label">Without Authority Terms</div>
            <p class="diff-text">${escapeHtml(mission.slopOutput)}</p>
          </div>
          <div class="diff-box is-sharp">
            <div class="diff-label">With Assembled Prompt</div>
            <p class="diff-text">${escapeHtml(mission.proOutput)}</p>
          </div>
        </div>
        <div class="upgrade-box">
          <p class="upgrade-code">${escapeHtml(mission.assembledPrompt)}</p>
          <button type="button" class="copy-btn" id="btn-copy-builder">Copy</button>
        </div>
        <div class="feedback-actions">
          <button type="button" class="secondary-btn" id="btn-retry-builder">Retry</button>
          <button type="button" class="primary-btn" id="btn-next-builder">Next Mission →</button>
        </div>
      </div>`
      : `
      <div class="feedback-actions">
        <button type="button" class="secondary-btn" id="btn-clear-slots" ${filledCount === 0 ? "disabled" : ""}>Clear</button>
        <button type="button" class="primary-btn" id="btn-run-builder" ${filledCount < 3 ? "disabled" : ""}>Simulate Prompt →</button>
      </div>`;

    stage.innerHTML = `
      <div class="play-controls">${renderPlaySubmodeBar()}${renderFilterPills(false)}</div>
      <div class="progress-wrap">
        <div class="progress-track">
          <div class="progress-fill" style="width:${Math.round(((state.builderIndex + 1) / state.builderDeck.length) * 100)}%"></div>
        </div>
        <span class="progress-label">Mission ${state.builderIndex + 1} / ${state.builderDeck.length}</span>
      </div>

      <section class="card">
        <div class="card-head">
          <span class="domain-stamp domain-${mission.domain}">${escapeHtml(dom.label)}</span>
          ${bestSaved ? `<span class="mastery-pill mastery-mastered">Best: Rank ${bestSaved}</span>` : `<span class="scenario-tag">Snap 3 authoritative terms</span>`}
        </div>

        <h2 class="builder-title">${escapeHtml(mission.title)}</h2>
        <p class="builder-brief">${escapeHtml(mission.brief)}</p>

        <div class="strength-row">
          <span class="strength-label">Prompt Strength: ${strengthPct}%</span>
          <div class="strength-track">
            <div class="strength-fill ${strengthPct === 100 ? "is-max" : ""}" style="width:${strengthPct}%"></div>
          </div>
        </div>

        <div class="slots-list">${slotsHtml}</div>

        <p class="prompt-question">Available Authority Tiles (pick 3, tap any filled slot to remove):</p>
        <div class="tile-tray">${tilesHtml}</div>

        ${resultHtml}
      </section>`;

    bindPlaySubmodeBar();
    bindFilterPills();

    stage.querySelectorAll(".tile-chip").forEach((btn) => {
      btn.addEventListener("click", () => tapBuilderTile(btn.dataset.tileId));
    });
    stage.querySelectorAll(".builder-slot").forEach((btn) => {
      btn.addEventListener("click", () => clearBuilderSlot(Number(btn.dataset.slotIdx)));
    });
    const runBtn = document.getElementById("btn-run-builder");
    if (runBtn) runBtn.addEventListener("click", evaluateBuilderMission);
    const clearBtn = document.getElementById("btn-clear-slots");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        state.builderSlots = [null, null, null];
        playTone("click");
        renderAll();
      });
    }
    const nextBtn = document.getElementById("btn-next-builder");
    if (nextBtn) nextBtn.addEventListener("click", nextBuilderMission);
    const retryBtn = document.getElementById("btn-retry-builder");
    if (retryBtn) {
      retryBtn.addEventListener("click", () => {
        prepareBuilderMission();
        renderAll();
      });
    }
    const copyBtn = document.getElementById("btn-copy-builder");
    if (copyBtn) copyBtn.addEventListener("click", () => copyText(mission.assembledPrompt));
  }

  // --- VIEW 3: SWIPE FLASHCARD DECK (3D Flip + Real Touch Pointer Drag) ---
  function renderSwipeStage() {
    const stage = document.getElementById("stage");
    const total = state.swipeDeck.length;

    if (state.swipeIndex >= total) {
      stage.innerHTML = `
        <div class="play-controls">${renderPlaySubmodeBar()}${renderFilterPills(false)}</div>
        <section class="state-card">
          <div class="state-emoji" aria-hidden="true">🃏</div>
          <h2 class="state-title">Swipe Deck Complete!</h2>
          <p class="state-sub">
            Got It: ${state.swipeGotIt} · Review Again: ${state.swipeAgain}. Every swipe updated your SRS memory curve.
          </p>
          <div class="state-actions">
            <button type="button" class="primary-btn" id="btn-swipe-again">Deal 10 Fresh Cards</button>
            <button type="button" class="secondary-btn" id="btn-swipe-surgery">Switch to Surgery</button>
          </div>
        </section>`;
      bindPlaySubmodeBar();
      bindFilterPills();
      document.getElementById("btn-swipe-again").addEventListener("click", () => {
        startSwipeDeck(state.domainFilter);
        renderAll();
      });
      document.getElementById("btn-swipe-surgery").addEventListener("click", () => switchMode("play", "surgery"));
      return;
    }

    const term = state.swipeDeck[state.swipeIndex];
    const dom = domainMap[term.domain];
    const isCanto = save.dictLang === "zh-en";
    const pct = Math.round(((state.swipeIndex + 1) / total) * 100);

    stage.innerHTML = `
      <div class="play-controls">${renderPlaySubmodeBar()}${renderFilterPills(false)}</div>
      <div class="progress-wrap">
        <div class="progress-track">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
        <span class="progress-label">Card ${state.swipeIndex + 1} / ${total}</span>
      </div>

      <div class="swipe-wrap">
        <div class="swipe-arena">
          <div class="swipe-card ${state.swipeFlipped ? "is-flipped" : ""}" id="swipe-card">
            <span class="swipe-stamp is-right" id="stamp-right">GOT IT ✓</span>
            <span class="swipe-stamp is-left" id="stamp-left">AGAIN ✕</span>
            <div class="swipe-inner">
              <!-- Front Face -->
              <div class="swipe-face swipe-front">
                <div class="term-card-top">
                  <span class="domain-stamp domain-${term.domain}">${escapeHtml(dom.label)}</span>
                  <span class="authority-badge">${escapeHtml(term.authority)}</span>
                </div>
                <h2 class="swipe-term-hero">${escapeHtml(term.term)}</h2>
                <div class="swipe-replaces-box">
                  Replaces vague ask:
                  <span>“${escapeHtml(term.replaces)}”</span>
                </div>
                <div class="swipe-tap-hint">Tap card to flip · Drag left (Again) or right (Got It)</div>
              </div>

              <!-- Back Face -->
              <div class="swipe-face swipe-back">
                <div>
                  <div class="authority-row">
                    <span class="authority-badge">${escapeHtml(term.authority)}</span>
                    <span class="authority-doc">${escapeHtml(term.sourceDoc)}</span>
                  </div>
                  <p class="term-def">${escapeHtml(isCanto ? term.cantoDef : term.definition)}</p>
                </div>
                <p class="term-why">${isCanto ? "點解有效：" : "Why: "}${escapeHtml(isCanto ? term.cantoWhy : term.whyItWorks)}</p>
                <div class="term-template">
                  <code>${escapeHtml(term.template)}</code>
                  <button type="button" class="copy-btn" id="btn-swipe-copy">Copy</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="swipe-controls">
          <button type="button" class="swipe-btn swipe-btn-again" id="btn-swipe-left">✕ Again</button>
          <button type="button" class="swipe-btn swipe-btn-flip" id="btn-swipe-flip">↻ Flip</button>
          <button type="button" class="swipe-btn swipe-btn-gotit" id="btn-swipe-right">✓ Got It</button>
        </div>
      </div>`;

    bindPlaySubmodeBar();
    bindFilterPills();

    const cardEl = document.getElementById("swipe-card");
    const stampRight = document.getElementById("stamp-right");
    const stampLeft = document.getElementById("stamp-left");

    // Pointer Drag Physics (Works natively on iPhone touch + Desktop mouse)
    let startX = 0;
    let startY = 0;
    let dx = 0;
    let dragging = false;
    let moved = false;

    cardEl.addEventListener("pointerdown", (e) => {
      if (e.target.closest("#btn-swipe-copy")) return;
      startX = e.clientX;
      startY = e.clientY;
      dx = 0;
      dragging = true;
      moved = false;
      cardEl.classList.add("is-dragging");
      try { cardEl.setPointerCapture(e.pointerId); } catch {}
    });

    cardEl.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) moved = true;
      const rot = Math.max(-14, Math.min(14, dx / 18));
      cardEl.style.transform = `translateX(${dx}px) rotate(${rot}deg)`;
      stampRight.style.opacity = dx > 20 ? String(Math.min(1, dx / 95)) : "0";
      stampLeft.style.opacity = dx < -20 ? String(Math.min(1, -dx / 95)) : "0";
    });

    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      cardEl.classList.remove("is-dragging");
      if (dx > 90) {
        cardEl.style.transform = "translateX(360px) rotate(18deg)";
        setTimeout(() => commitSwipe(true), 140);
      } else if (dx < -90) {
        cardEl.style.transform = "translateX(-360px) rotate(-18deg)";
        setTimeout(() => commitSwipe(false), 140);
      } else {
        cardEl.style.transform = "";
        stampRight.style.opacity = "0";
        stampLeft.style.opacity = "0";
        if (!moved) {
          state.swipeFlipped = !state.swipeFlipped;
          cardEl.classList.toggle("is-flipped", state.swipeFlipped);
          playTone("click");
        }
      }
    };

    cardEl.addEventListener("pointerup", endDrag);
    cardEl.addEventListener("pointercancel", endDrag);

    document.getElementById("btn-swipe-left").addEventListener("click", () => commitSwipe(false));
    document.getElementById("btn-swipe-right").addEventListener("click", () => commitSwipe(true));
    document.getElementById("btn-swipe-flip").addEventListener("click", () => {
      state.swipeFlipped = !state.swipeFlipped;
      cardEl.classList.toggle("is-flipped", state.swipeFlipped);
      playTone("click");
    });

    const copyBtn = document.getElementById("btn-swipe-copy");
    if (copyBtn) {
      copyBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        copyText(term.template);
      });
    }
  }

  // --- VIEW 4: 100-WORD AUTHORITY DICTIONARY (粵英 80/20) ---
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

    const statusLabels = {
      new: "New",
      learning: "Learning",
      due: "SRS Due",
      mastered: "Mastered",
      missed: "Needs Review"
    };

    const cards = filtered
      .map((t) => {
        const dom = domainMap[t.domain];
        const status = SRS.getTermStatus(save, t.id);
        const mainDef = isCanto ? t.cantoDef : t.definition;
        const whyNote = isCanto ? t.cantoWhy : t.whyItWorks;
        return `
          <article class="term-card">
            <div class="term-card-top">
              <span class="domain-stamp domain-${t.domain}">${escapeHtml(dom.short)}</span>
              <span class="mastery-pill mastery-${status}">${statusLabels[status]}</span>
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
        SRS.persistSave(save);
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

  // --- VIEW 5: DOJO BELT & SRS ANALYTICS DASHBOARD ---
  function renderRankStage() {
    const stage = document.getElementById("stage");
    const beltInfo = SRS.getBeltInfo(save.xp);
    const analytics = SRS.getDomainAnalytics(save, terms, domains);
    const totalMastered = analytics.reduce((acc, a) => acc + a.mastered, 0);
    const dueCount = SRS.getDueTermIds(save, terms).length;
    const weakest = SRS.getWeakestTerms(save, terms, 5);
    const last7 = SRS.getLast7Days(save);
    const maxDay = Math.max(1, ...last7.map((d) => d.count));
    const shareText = SRS.buildShareCardText(save, terms, domains, builderMissions.length);
    const buildersDone = Object.keys(save.completedBuilders || {}).length;

    const domainBarsHtml = analytics
      .map(
        (a) => `
        <div class="domain-bar-item">
          <div class="domain-bar-meta">
            <span>${escapeHtml(a.domain.label)}</span>
            <span>${a.mastered}/${a.total} mastered${a.accuracy !== null ? ` · ${a.accuracy}% acc` : ""}</span>
          </div>
          <div class="domain-track">
            <div class="domain-fill fill-${a.domain.id}" style="width:${a.pct}%"></div>
          </div>
        </div>`
      )
      .join("");

    const daysHtml = last7
      .map((d) => {
        const h = d.count > 0 ? Math.max(18, Math.round((d.count / maxDay) * 72)) : 6;
        return `
          <div class="day-col" title="${d.key}: ${d.count} actions">
            <div class="day-bar ${d.count > 0 ? "has-activity" : ""} ${d.isToday ? "is-today" : ""}" style="height:${h}px"></div>
            <span class="day-label">${d.label}</span>
          </div>`;
      })
      .join("");

    const weakestHtml = weakest.length
      ? `<div class="weak-list">${weakest
          .map(
            (w) => `
            <div class="weak-item">
              <span><code>${escapeHtml(w.term.term)}</code></span>
              <span class="authority-doc">Box ${w.entry.box}/5 · ${w.acc}% acc</span>
            </div>`
          )
          .join("")}</div>
         <div style="margin-top:12px;">
           <button type="button" class="primary-btn" id="btn-drill-weakest">Drill Weakest ${weakest.length} Terms →</button>
         </div>`
      : `<p class="scenario-tag" style="margin:0;">Complete a few Surgery, Builder, or Swipe cards to unlock personalized weakness tracking.</p>`;

    stage.innerHTML = `
      <section class="belt-card">
        <div class="belt-header">
          <div class="belt-identity">
            <span class="belt-badge-lg" style="background:${beltInfo.current.color};color:${beltInfo.current.text};">
              ${beltInfo.current.kanji}
            </span>
            <div>
              <h2 class="belt-title">${beltInfo.current.name}</h2>
              <p class="belt-sub">
                ${beltInfo.next
                  ? `${beltInfo.xpToNext} XP to ${beltInfo.next.name} (${beltInfo.next.kanji})`
                  : "Maximum Dojo Belt Reached — Master of 100 Authority Terms!"}
              </p>
            </div>
          </div>
          <div class="state-metrics" style="margin:0;">
            <span class="stat-chip">★ ${save.xp} XP</span>
            <span class="stat-chip">🔥 Best ${save.bestStreak}</span>
            <span class="stat-chip">${totalMastered}/100 Mastered</span>
          </div>
        </div>
        <div class="progress-wrap">
          <div class="progress-track">
            <div class="progress-fill" style="width:${beltInfo.pct}%"></div>
          </div>
          <span class="progress-label">${beltInfo.pct}%</span>
        </div>
        <div class="state-metrics" style="justify-content:flex-start;margin:0;">
          <span class="domain-stamp domain-ai">🧩 Builders: ${buildersDone}/${builderMissions.length}</span>
          <span class="domain-stamp domain-ui">🎯 SRS Due: ${dueCount}</span>
        </div>
      </section>

      <div class="rank-grid">
        <section class="card">
          <h3 class="section-heading">3-Domain Mastery</h3>
          <div class="domain-bar-list">${domainBarsHtml}</div>
        </section>

        <section class="card">
          <h3 class="section-heading"><span>7-Day Dojo Activity</span><span class="authority-doc">Daily reps</span></h3>
          <div class="activity-7d">${daysHtml}</div>
        </section>
      </div>

      <div class="rank-grid">
        <section class="card">
          <h3 class="section-heading"><span>Weakest Spots (SRS Focus)</span></h3>
          ${weakestHtml}
        </section>

        <section class="card">
          <h3 class="section-heading"><span>Shareable Rank Card</span></h3>
          <pre class="share-preview">${escapeHtml(shareText)}</pre>
          <div class="feedback-actions" style="justify-content:space-between;">
            <button type="button" class="text-btn" id="btn-rank-reset">Reset All Progress</button>
            <button type="button" class="primary-btn" id="btn-copy-share">Copy Rank Card</button>
          </div>
        </section>
      </div>`;

    const drillBtn = document.getElementById("btn-drill-weakest");
    if (drillBtn) {
      drillBtn.addEventListener("click", () => {
        state.mode = "play";
        state.playSubMode = "surgery";
        startSurgeryDeck("all", weakest.map((w) => w.term.id));
        playTone("click");
        renderAll();
      });
    }

    document.getElementById("btn-copy-share").addEventListener("click", () => {
      copyText(shareText, "Rank Card copied — ready to share!");
    });

    document.getElementById("btn-rank-reset").addEventListener("click", () => {
      if (!window.confirm("Reset all XP, Dojo Belt, SRS history, and Builder ranks?")) return;
      save = SRS.createDefaultSave();
      SRS.persistSave(save);
      startSurgeryDeck("all");
      state.mode = "play";
      state.playSubMode = "surgery";
      renderAll();
      showToast("Progress reset");
    });
  }

  // --- Mode Router ---
  function switchMode(newMode, subMode) {
    state.mode = newMode;
    if (subMode) state.playSubMode = subMode;
    playTone("click");

    if (newMode === "play") {
      if (state.playSubMode === "surgery") startSurgeryDeck(state.domainFilter);
      else if (state.playSubMode === "builder") startBuilderDeck(state.domainFilter);
      else if (state.playSubMode === "swipe") startSwipeDeck(state.domainFilter);
    } else if (newMode === "due") {
      startDueDeck();
    }

    renderAll();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function renderAll() {
    renderHud();
    if (state.mode === "play") {
      if (state.playSubMode === "surgery") renderSurgeryStage(false);
      else if (state.playSubMode === "builder") renderBuilderStage();
      else renderSwipeStage();
    } else if (state.mode === "due") {
      renderSurgeryStage(true);
    } else if (state.mode === "glossary") {
      renderGlossaryStage();
    } else {
      renderRankStage();
    }
    syncMobileStickyBar();
  }

  // --- Global Listeners ---
  document.querySelectorAll(".mode-tab").forEach((btn) => {
    btn.addEventListener("click", () => switchMode(btn.dataset.mode));
  });

  document.getElementById("btn-theme").addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") || "light";
    save.theme = current === "dark" ? "light" : "dark";
    SRS.persistSave(save);
    applyTheme();
    playTone("click");
    showToast(save.theme === "dark" ? "Dark Mode on" : "Light Paper Mode on");
  });

  document.getElementById("btn-mobile-next").addEventListener("click", nextSurgeryCard);

  document.getElementById("btn-sound").addEventListener("click", () => {
    save.soundOn = !save.soundOn;
    SRS.persistSave(save);
    renderHud();
    if (save.soundOn) playTone("click");
    showToast(save.soundOn ? "Sound effects on" : "Sound effects muted");
  });

  const topBtn = document.getElementById("btn-scroll-top");
  window.addEventListener(
    "scroll",
    () => {
      topBtn.hidden = window.scrollY < 420;
    },
    { passive: true }
  );
  topBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

  // Keyboard Shortcuts (1-4 pick Surgery, Enter advances, Arrows/Space in Swipe)
  document.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;

    if (state.mode === "play" && state.playSubMode === "swipe") {
      if (e.key === "ArrowRight") { e.preventDefault(); commitSwipe(true); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); commitSwipe(false); }
      else if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        const cardEl = document.getElementById("swipe-card");
        if (cardEl) {
          state.swipeFlipped = !state.swipeFlipped;
          cardEl.classList.toggle("is-flipped", state.swipeFlipped);
          playTone("click");
        }
      }
      return;
    }

    const isSurgery =
      (state.mode === "play" && state.playSubMode === "surgery") ||
      state.mode === "due";
    if (!isSurgery) return;

    const current = state.deck[state.index];
    if (!current) return;

    if (state.selectedId === null && ["1", "2", "3", "4"].includes(e.key)) {
      const idx = Number(e.key) - 1;
      if (state.choices[idx]) {
        e.preventDefault();
        submitSurgeryAnswer(state.choices[idx].id);
      }
    } else if (state.selectedId !== null && e.key === "Enter") {
      e.preventDefault();
      nextSurgeryCard();
    }
  });

  // --- Boot ---
  applyTheme();
  startSurgeryDeck("all");
  renderAll();
})();
