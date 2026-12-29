// VibeCode Lab — Multilingual Professional Controller (Surgery · Builder · Flashcards · Glossary · SRS · Career Ladder)
(function () {
  "use strict";

  const ROUND_SIZE = 10;
  const { domains, terms, richSurgeries, builderMissions } = window.DOJO_DATA;
  const SRS = window.DOJO_SRS;
  const I18N = window.VCL_I18N;
  const ICONS = I18N.ICONS;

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
        context: `Upgrade this vague prompt using the exact ${t.authority} standard`,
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

  const state = {
    mode: "play",            // "play" | "glossary" | "due" | "rank"
    playSubMode: "surgery",  // "surgery" | "builder" | "swipe"
    domainFilter: "all",
    searchQuery: "",

    deck: [],
    index: 0,
    choices: [],
    selectedId: null,
    sessionCorrect: 0,
    sessionTotal: 0,

    builderDeck: [],
    builderIndex: 0,
    builderSlots: [null, null, null],
    builderTiles: [],
    builderSubmitted: false,
    builderResult: null,

    swipeDeck: [],
    swipeIndex: 0,
    swipeFlipped: false,
    swipeGotIt: 0,
    swipeAgain: 0
  };

  function T() {
    return I18N.getPack(save.lang);
  }

  // --- Synthesized Web Audio ---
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
        gain.gain.setValueAtTime(0.075, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.24);
      } else if (type === "fanfare") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.08);
        osc.frequency.setValueAtTime(783.99, now + 0.16);
        gain.gain.setValueAtTime(0.085, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.start(now);
        osc.stop(now + 0.36);
      } else if (type === "wrong") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.linearRampToValueAtTime(170, now + 0.16);
        gain.gain.setValueAtTime(0.075, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        osc.start(now);
        osc.stop(now + 0.2);
      } else {
        osc.type = "sine";
        osc.frequency.setValueAtTime(390, now);
        gain.gain.setValueAtTime(0.03, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        osc.start(now);
        osc.stop(now + 0.05);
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
    const msg = successMsg || T().copied;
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

  // --- Theme & Static Chrome Hydration ---
  function mountStaticIcons() {
    document.getElementById("brand-logo").innerHTML = ICONS.logo;
    document.getElementById("icon-streak").innerHTML = ICONS.flame;
    document.getElementById("icon-xp").innerHTML = ICONS.spark;
    document.getElementById("icon-globe").innerHTML = ICONS.globe;
    document.getElementById("icon-nav-play").innerHTML = ICONS.play;
    document.getElementById("icon-nav-dict").innerHTML = ICONS.book;
    document.getElementById("icon-nav-due").innerHTML = ICONS.target;
    document.getElementById("icon-nav-rank").innerHTML = ICONS.award;
  }

  function applyTheme() {
    const prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const activeTheme = save.theme || (prefersDark ? "dark" : "light");
    document.documentElement.setAttribute("data-theme", activeTheme);

    const themeBtn = document.getElementById("btn-theme");
    if (themeBtn) {
      themeBtn.setAttribute("aria-pressed", String(activeTheme === "dark"));
      document.getElementById("theme-icon").innerHTML = activeTheme === "dark" ? ICONS.sun : ICONS.moon;
    }
    const metaTheme = document.getElementById("meta-theme-color");
    if (metaTheme) {
      metaTheme.setAttribute("content", activeTheme === "dark" ? "#0F1115" : "#F8F6F1");
    }
  }

  function applyLanguageChrome() {
    const t = T();
    document.documentElement.lang = save.lang === "yue" ? "zh-HK" : save.lang;
    document.getElementById("brand-title").textContent = t.brandTitle;
    document.getElementById("brand-sub").textContent = t.brandSub;
    document.getElementById("label-nav-play").textContent = t.navPlay;
    document.getElementById("label-nav-dict").textContent = t.navDict;
    document.getElementById("label-nav-due").textContent = t.navDue;
    document.getElementById("label-nav-rank").textContent = t.navRank;
    document.getElementById("footer-note").textContent = t.footerNote;
    document.getElementById("footer-kbd").textContent = t.kbdHint;

    const sel = document.getElementById("lang-select");
    if (sel && sel.value !== save.lang) sel.value = save.lang;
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
    const tileIds = [...mission.slots.map((s) => s.targetId), ...mission.distractorIds];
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

    const t = T();
    const prevLevel = SRS.getLevelInfo(save.xp, t.levelNames).current.id;
    SRS.recordTermReview(save, current.answerId, isCorrect);
    SRS.persistSave(save);

    const newLevel = SRS.getLevelInfo(save.xp, t.levelNames).current;
    if (newLevel.id !== prevLevel) {
      playTone("fanfare");
      showToast(t.levelUp(newLevel.code, newLevel.displayName));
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
    if (state.builderSubmitted || state.builderSlots.includes(termId)) return;
    const emptyIdx = state.builderSlots.indexOf(null);
    if (emptyIdx === -1) return;
    state.builderSlots[emptyIdx] = termId;
    playTone("click");
    renderAll();
  }

  function clearBuilderSlot(slotIdx) {
    if (state.builderSubmitted || state.builderSlots[slotIdx] === null) return;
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

  // --- Shared UI Builders ---
  function renderHud() {
    document.getElementById("hud-streak").textContent = String(save.streak);
    document.getElementById("hud-xp").textContent = String(save.xp);

    const soundBtn = document.getElementById("btn-sound");
    soundBtn.setAttribute("aria-pressed", String(save.soundOn));
    document.getElementById("sound-icon").innerHTML = save.soundOn ? ICONS.volumeOn : ICONS.volumeOff;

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
    const t = T();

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
      statusEl.textContent = isCorrect ? `${ans.term}` : `${t.answerPrefix}: ${ans.term}`;
      nextBtn.textContent = state.index + 1 < state.deck.length ? t.nextShort : t.summaryShort;
    }
  }

  function renderPlaySubmodeBar() {
    const t = T();
    const submodes = [
      { id: "surgery", icon: ICONS.surgery, label: t.subSurgery },
      { id: "builder", icon: ICONS.builder, label: t.subBuilder },
      { id: "swipe",   icon: ICONS.swipe,   label: t.subSwipe }
    ];
    return `
      <div class="submode-bar" role="tablist" aria-label="Practice modes">
        ${submodes
          .map(
            (m) => `
          <button type="button" role="tab"
            aria-selected="${state.playSubMode === m.id}"
            class="submode-btn ${state.playSubMode === m.id ? "is-active" : ""}"
            data-submode="${m.id}">
            <span class="svg-slot">${m.icon}</span>
            <span>${escapeHtml(m.label)}</span>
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
    const t = T();
    const domainButtons = [
      { id: "all", label: t.filterAll },
      ...domains.map((d) => ({ id: d.id, label: t.domainShort[d.id] || d.short }))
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
           <input type="search" class="search-input" id="glossary-search"
             placeholder="${escapeHtml(t.searchPlaceholder)}"
             value="${escapeHtml(state.searchQuery)}"
             aria-label="${escapeHtml(t.searchPlaceholder)}" />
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
    const t = T();
    const total = state.deck.length;
    const headerBar = isDueMode ? "" : renderPlaySubmodeBar();

    if (isDueMode && total === 0) {
      stage.innerHTML = `
        <section class="state-card">
          <div class="state-icon-ring">${ICONS.target}</div>
          <h2 class="state-title">${escapeHtml(t.dueEmptyTitle)}</h2>
          <p class="state-sub">${escapeHtml(t.dueEmptySub)}</p>
          <div class="state-actions">
            <button type="button" class="primary-btn" id="btn-go-play">${escapeHtml(t.startRound)}</button>
            <button type="button" class="secondary-btn" id="btn-go-builder">${escapeHtml(t.tryBuilder)}</button>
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
      const lvl = SRS.getLevelInfo(save.xp, t.levelNames).current;
      const masteredCount = terms.filter((tm) => SRS.getTermStatus(save, tm.id) === "mastered").length;
      const dueCount = SRS.getDueTermIds(save, terms).length;

      stage.innerHTML = `
        ${!isDueMode ? `<div class="play-controls">${headerBar}${renderFilterPills(false)}</div>` : ""}
        <section class="state-card">
          <div class="state-icon-ring">${ICONS.check}</div>
          <h2 class="state-title">${escapeHtml(isDueMode ? t.dueComplete : t.roundComplete)}</h2>
          <p class="state-sub">${escapeHtml(t.roundSub(state.sessionCorrect, state.sessionTotal, accuracy))}</p>
          <div class="state-metrics">
            <span class="stat-chip">${escapeHtml(lvl.code)} ${escapeHtml(lvl.displayName)}</span>
            <span class="stat-chip">${save.xp} XP</span>
            <span class="stat-chip">${masteredCount}/100 ${escapeHtml(t.masteredUnit)}</span>
          </div>
          <div class="state-actions">
            <button type="button" class="primary-btn" id="btn-replay">${escapeHtml(t.nextRound)}</button>
            ${dueCount > 0
              ? `<button type="button" class="secondary-btn" id="btn-jump-due">${escapeHtml(t.reviewDueBtn(dueCount))}</button>`
              : `<button type="button" class="secondary-btn" id="btn-jump-rank">${escapeHtml(t.viewProgress)}</button>`}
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
    const answerTerm = termMap[current.answerId];
    const answerCopy = I18N.getTermCopy(answerTerm, save.lang);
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
             <div class="diff-label">${escapeHtml(t.diffBefore)}</div>
             <p class="diff-text">${escapeHtml(current.slopOutput)}</p>
           </div>
           <div class="diff-box is-sharp">
             <div class="diff-label">${escapeHtml(t.diffAfter)}</div>
             <p class="diff-text">${escapeHtml(current.sharpOutput)}</p>
           </div>
         </div>`
      : "";

    const feedbackHtml = answered
      ? `
      <div class="feedback-panel ${isCorrect ? "is-correct" : "is-wrong"}">
        <div class="feedback-head">
          <div class="feedback-verdict" style="display:flex;align-items:center;gap:6px;">
            <span class="svg-slot">${isCorrect ? ICONS.check : ICONS.x}</span>
            <span>${escapeHtml(isCorrect ? t.verdictCorrect : t.verdictWrong)}</span>
          </div>
          <span class="domain-stamp domain-${current.domain}">
            ${isCorrect ? `${escapeHtml(t.boxLabel)} ${(save.srs[current.answerId]?.box || 1)}/5` : `${escapeHtml(t.answerPrefix)}: ${escapeHtml(answerTerm.term)}`}
          </span>
        </div>
        <div class="authority-row">
          <span class="authority-badge">${escapeHtml(answerTerm.authority)}</span>
          <span class="authority-doc">${escapeHtml(answerTerm.sourceDoc)}</span>
        </div>
        <p class="feedback-explain">
          <strong>${escapeHtml(answerTerm.term)}</strong> — ${escapeHtml(answerCopy.def)} ${escapeHtml(answerCopy.why)}
        </p>
        ${diffBlockHtml}
        <div class="upgrade-box">
          <p class="upgrade-code">${escapeHtml(current.fixedPrompt)}</p>
          <button type="button" class="copy-btn" id="btn-copy-fixed">${escapeHtml(t.copy)}</button>
        </div>
        <div class="feedback-actions">
          <button type="button" class="primary-btn" id="btn-next">
            ${escapeHtml(state.index + 1 < total ? t.nextCase : t.seeSummary)}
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
        <span class="progress-label">${escapeHtml(isDueMode ? t.dueLabel : t.roundLabel)} ${state.index + 1} / ${total}</span>
      </div>

      <section class="card">
        <div class="card-head">
          <span class="domain-stamp domain-${current.domain}">${escapeHtml(t.domainLabel[current.domain])}</span>
          <span class="scenario-tag">${escapeHtml(current.context)}</span>
        </div>

        <div class="prompt-board">“${promptBoardHtml}”</div>
        <p class="prompt-question">${escapeHtml(t.surgeryQuestion)}</p>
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

  // --- VIEW 2: PROMPT BUILDER ---
  function renderBuilderStage() {
    const stage = document.getElementById("stage");
    const t = T();
    const mission = state.builderDeck[state.builderIndex];
    if (!mission) {
      startBuilderDeck("all");
      return renderBuilderStage();
    }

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
              ? `<span class="slot-value">${escapeHtml(chosenTerm.term)}${!state.builderSubmitted ? " ×" : ""}</span>`
              : `<span class="slot-placeholder">${escapeHtml(t.builderTapBelow)}</span>`}
          </button>`;
      })
      .join("");

    const tilesHtml = state.builderTiles
      .map((tm) => {
        const used = state.builderSlots.includes(tm.id);
        return `
          <button type="button" class="tile-chip ${used ? "is-used" : ""}" data-tile-id="${tm.id}" ${used || state.builderSubmitted ? "disabled" : ""}>
            ${escapeHtml(tm.term)}
          </button>`;
      })
      .join("");

    const rankVerdict = state.builderResult
      ? state.builderResult.rank === "S"
        ? t.builderRankS
        : state.builderResult.rank === "A"
          ? t.builderRankA
          : t.builderRankB
      : "";

    const targetTermsCopy = mission.slots.map((s) => escapeHtml(termMap[s.targetId].term)).join(" + ");
    const missionNote = save.lang === "yue"
      ? mission.cantoInsight
      : mission.slots.map((s) => {
          const tm = termMap[s.targetId];
          return `${tm.term}: ${I18N.getTermCopy(tm, save.lang).why}`;
        }).join(" ");

    const resultHtml = state.builderSubmitted
      ? `
      <div class="feedback-panel ${state.builderResult.rank === "S" ? "is-correct" : state.builderResult.rank === "A" ? "is-neutral" : "is-wrong"}">
        <div class="feedback-head">
          <div class="feedback-verdict" style="display:flex;align-items:center;gap:10px;">
            <span class="rank-stamp rank-${state.builderResult.rank}">${state.builderResult.rank}</span>
            <span>${escapeHtml(rankVerdict)} (+${state.builderResult.xpAward} XP)</span>
          </div>
          <span class="domain-stamp domain-${mission.domain}">${escapeHtml(t.builderMatched(state.builderResult.setMatches))}</span>
        </div>
        <p class="feedback-explain">
          <strong>${escapeHtml(t.builderTarget)}</strong> ${targetTermsCopy}<br/>
          ${escapeHtml(missionNote)}
        </p>
        <div class="diff-grid">
          <div class="diff-box is-slop">
            <div class="diff-label">${escapeHtml(t.builderDiffBefore)}</div>
            <p class="diff-text">${escapeHtml(mission.slopOutput)}</p>
          </div>
          <div class="diff-box is-sharp">
            <div class="diff-label">${escapeHtml(t.builderDiffAfter)}</div>
            <p class="diff-text">${escapeHtml(mission.proOutput)}</p>
          </div>
        </div>
        <div class="upgrade-box">
          <p class="upgrade-code">${escapeHtml(mission.assembledPrompt)}</p>
          <button type="button" class="copy-btn" id="btn-copy-builder">${escapeHtml(t.copy)}</button>
        </div>
        <div class="feedback-actions">
          <button type="button" class="secondary-btn" id="btn-retry-builder">${escapeHtml(t.builderRetry)}</button>
          <button type="button" class="primary-btn" id="btn-next-builder">${escapeHtml(t.builderNext)}</button>
        </div>
      </div>`
      : `
      <div class="feedback-actions">
        <button type="button" class="secondary-btn" id="btn-clear-slots" ${filledCount === 0 ? "disabled" : ""}>${escapeHtml(t.builderClear)}</button>
        <button type="button" class="primary-btn" id="btn-run-builder" ${filledCount < 3 ? "disabled" : ""}>${escapeHtml(t.builderRun)}</button>
      </div>`;

    stage.innerHTML = `
      <div class="play-controls">${renderPlaySubmodeBar()}${renderFilterPills(false)}</div>
      <div class="progress-wrap">
        <div class="progress-track">
          <div class="progress-fill" style="width:${Math.round(((state.builderIndex + 1) / state.builderDeck.length) * 100)}%"></div>
        </div>
        <span class="progress-label">${escapeHtml(t.missionLabel)} ${state.builderIndex + 1} / ${state.builderDeck.length}</span>
      </div>

      <section class="card">
        <div class="card-head">
          <span class="domain-stamp domain-${mission.domain}">${escapeHtml(t.domainLabel[mission.domain])}</span>
          ${bestSaved ? `<span class="mastery-pill mastery-mastered">${escapeHtml(t.builderBest(bestSaved))}</span>` : `<span class="scenario-tag">${escapeHtml(t.builderHint)}</span>`}
        </div>

        <h2 class="builder-title">${escapeHtml(mission.title)}</h2>
        <p class="builder-brief">${escapeHtml(mission.brief)}</p>

        <div class="strength-row">
          <span class="strength-label">${escapeHtml(t.builderStrength)}: ${strengthPct}%</span>
          <div class="strength-track">
            <div class="strength-fill ${strengthPct === 100 ? "is-max" : ""}" style="width:${strengthPct}%"></div>
          </div>
        </div>

        <div class="slots-list">${slotsHtml}</div>
        <p class="prompt-question">${escapeHtml(t.builderPrompt)}</p>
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

  // --- VIEW 3: SWIPE FLASHCARDS ---
  function renderSwipeStage() {
    const stage = document.getElementById("stage");
    const t = T();
    const total = state.swipeDeck.length;

    if (state.swipeIndex >= total) {
      stage.innerHTML = `
        <div class="play-controls">${renderPlaySubmodeBar()}${renderFilterPills(false)}</div>
        <section class="state-card">
          <div class="state-icon-ring">${ICONS.swipe}</div>
          <h2 class="state-title">${escapeHtml(t.swipeDoneTitle)}</h2>
          <p class="state-sub">${escapeHtml(t.swipeDoneSub(state.swipeGotIt, state.swipeAgain))}</p>
          <div class="state-actions">
            <button type="button" class="primary-btn" id="btn-swipe-again">${escapeHtml(t.swipeDeal)}</button>
            <button type="button" class="secondary-btn" id="btn-swipe-surgery">${escapeHtml(t.swipeToSurgery)}</button>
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
    const copy = I18N.getTermCopy(term, save.lang);
    const pct = Math.round(((state.swipeIndex + 1) / total) * 100);

    stage.innerHTML = `
      <div class="play-controls">${renderPlaySubmodeBar()}${renderFilterPills(false)}</div>
      <div class="progress-wrap">
        <div class="progress-track">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
        <span class="progress-label">${escapeHtml(t.cardLabel)} ${state.swipeIndex + 1} / ${total}</span>
      </div>

      <div class="swipe-wrap">
        <div class="swipe-arena">
          <div class="swipe-card ${state.swipeFlipped ? "is-flipped" : ""}" id="swipe-card">
            <span class="swipe-stamp is-right" id="stamp-right">${escapeHtml(t.swipeStampRight)}</span>
            <span class="swipe-stamp is-left" id="stamp-left">${escapeHtml(t.swipeStampLeft)}</span>
            <div class="swipe-inner">
              <div class="swipe-face swipe-front">
                <div class="term-card-top">
                  <span class="domain-stamp domain-${term.domain}">${escapeHtml(t.domainLabel[term.domain])}</span>
                  <span class="authority-badge">${escapeHtml(term.authority)}</span>
                </div>
                <h2 class="swipe-term-hero">${escapeHtml(term.term)}</h2>
                <div class="swipe-replaces-box">
                  ${escapeHtml(t.swipeReplaces)}
                  <span>“${escapeHtml(term.replaces)}”</span>
                </div>
                <div class="swipe-tap-hint">${escapeHtml(t.swipeHint)}</div>
              </div>

              <div class="swipe-face swipe-back">
                <div>
                  <div class="authority-row">
                    <span class="authority-badge">${escapeHtml(term.authority)}</span>
                    <span class="authority-doc">${escapeHtml(term.sourceDoc)}</span>
                  </div>
                  <p class="term-def">${escapeHtml(copy.def)}</p>
                </div>
                <p class="term-why">${escapeHtml(t.whyLabel)}${escapeHtml(copy.why)}</p>
                <div class="term-template">
                  <code>${escapeHtml(term.template)}</code>
                  <button type="button" class="copy-btn" id="btn-swipe-copy">${escapeHtml(t.copy)}</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="swipe-controls">
          <button type="button" class="swipe-btn swipe-btn-again" id="btn-swipe-left" style="display:inline-flex;align-items:center;justify-content:center;gap:6px;">
            <span class="svg-slot">${ICONS.x}</span><span>${escapeHtml(t.swipeAgain)}</span>
          </button>
          <button type="button" class="swipe-btn swipe-btn-flip" id="btn-swipe-flip" style="display:inline-flex;align-items:center;justify-content:center;gap:6px;">
            <span class="svg-slot">${ICONS.flip}</span><span>${escapeHtml(t.swipeFlip)}</span>
          </button>
          <button type="button" class="swipe-btn swipe-btn-gotit" id="btn-swipe-right" style="display:inline-flex;align-items:center;justify-content:center;gap:6px;">
            <span class="svg-slot">${ICONS.check}</span><span>${escapeHtml(t.swipeKnown)}</span>
          </button>
        </div>
      </div>`;

    bindPlaySubmodeBar();
    bindFilterPills();

    const cardEl = document.getElementById("swipe-card");
    const stampRight = document.getElementById("stamp-right");
    const stampLeft = document.getElementById("stamp-left");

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

  // --- VIEW 4: 100-WORD MULTILINGUAL GLOSSARY ---
  function buildGlossaryCardsHtml() {
    const q = state.searchQuery.trim().toLowerCase();
    const t = T();
    const zhMap = window.DOJO_ZH || {};

    const filtered = terms.filter((tm) => {
      if (state.domainFilter !== "all" && tm.domain !== state.domainFilter) return false;
      if (!q) return true;
      const zh = zhMap[tm.id] || {};
      return (
        tm.term.toLowerCase().includes(q) ||
        tm.authority.toLowerCase().includes(q) ||
        tm.sourceDoc.toLowerCase().includes(q) ||
        tm.definition.toLowerCase().includes(q) ||
        tm.cantoDef.toLowerCase().includes(q) ||
        (zh.htDef && zh.htDef.toLowerCase().includes(q)) ||
        (zh.hsDef && zh.hsDef.toLowerCase().includes(q)) ||
        tm.replaces.toLowerCase().includes(q) ||
        tm.template.toLowerCase().includes(q)
      );
    });

    if (!filtered.length) {
      return `<section class="state-card">
           <div class="state-icon-ring">${ICONS.search}</div>
           <h2 class="state-title">${escapeHtml(t.noMatchTitle)}</h2>
           <p class="state-sub">${escapeHtml(t.noMatchSub)}</p>
           <button type="button" class="secondary-btn" id="btn-clear-search">${escapeHtml(t.clearSearch)}</button>
         </section>`;
    }

    const cards = filtered
      .map((tm) => {
        const status = SRS.getTermStatus(save, tm.id);
        const copy = I18N.getTermCopy(tm, save.lang);
        return `
          <article class="term-card">
            <div class="term-card-top">
              <span class="domain-stamp domain-${tm.domain}">${escapeHtml(t.domainShort[tm.domain])}</span>
              <span class="mastery-pill mastery-${status}">${escapeHtml(t.status[status])}</span>
            </div>
            <h2 class="term-name">${escapeHtml(tm.term)}</h2>
            <div class="authority-row">
              <span class="authority-badge">${escapeHtml(tm.authority)}</span>
              <span class="authority-doc">${escapeHtml(tm.sourceDoc)}</span>
            </div>
            <p class="term-replaces">${escapeHtml(t.replacesLabel)}: <span>“${escapeHtml(tm.replaces)}”</span></p>
            <p class="term-def">${escapeHtml(copy.def)}</p>
            <p class="term-why">${escapeHtml(t.whyLabel)}${escapeHtml(copy.why)}</p>
            <div class="term-template">
              <code>${escapeHtml(tm.template)}</code>
              <button type="button" class="copy-btn" data-copy="${escapeHtml(tm.template)}">${escapeHtml(t.copy)}</button>
            </div>
          </article>`;
      })
      .join("");

    return `<div class="dict-count">${escapeHtml(t.showingCount(filtered.length, terms.length))}</div><div class="glossary-grid">${cards}</div>`;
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

  // --- VIEW 5: ENGINEERING CAREER LEVEL & SRS ANALYTICS ---
  function renderRankStage() {
    const stage = document.getElementById("stage");
    const t = T();
    const lvlInfo = SRS.getLevelInfo(save.xp, t.levelNames);
    const analytics = SRS.getDomainAnalytics(save, terms, domains);
    const totalMastered = analytics.reduce((acc, a) => acc + a.mastered, 0);
    const dueCount = SRS.getDueTermIds(save, terms).length;
    const weakest = SRS.getWeakestTerms(save, terms, 5);
    const last7 = SRS.getLast7Days(save);
    const maxDay = Math.max(1, ...last7.map((d) => d.count));
    const shareText = SRS.buildShareCardText(save, terms, domains, builderMissions.length, t);
    const buildersDone = Object.keys(save.completedBuilders || {}).length;

    const domainBarsHtml = analytics
      .map(
        (a) => `
        <div class="domain-bar-item">
          <div class="domain-bar-meta">
            <span>${escapeHtml(t.domainLabel[a.domain.id])}</span>
            <span>${a.mastered}/${a.total} ${escapeHtml(t.masteredUnit)}${a.accuracy !== null ? ` · ${a.accuracy}%` : ""}</span>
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
          <div class="day-col" title="${d.key}: ${d.count}">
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
              <span class="authority-doc">${escapeHtml(t.boxLabel)} ${w.entry.box}/5 · ${w.acc}%</span>
            </div>`
          )
          .join("")}</div>
         <div style="margin-top:12px;">
           <button type="button" class="primary-btn" id="btn-drill-weakest">${escapeHtml(t.drillWeakest(weakest.length))}</button>
         </div>`
      : `<p class="scenario-tag" style="margin:0;">${escapeHtml(t.weakestEmpty)}</p>`;

    stage.innerHTML = `
      <section class="belt-card">
        <div class="belt-header">
          <div class="belt-identity">
            <span class="belt-badge-lg" style="background:${lvlInfo.current.bg};color:${lvlInfo.current.fg};">
              ${escapeHtml(lvlInfo.current.code)}
            </span>
            <div>
              <h2 class="belt-title">${escapeHtml(lvlInfo.current.displayName)}</h2>
              <p class="belt-sub">
                ${escapeHtml(lvlInfo.next ? t.xpToNext(lvlInfo.xpToNext, `${lvlInfo.next.code} ${lvlInfo.next.displayName}`) : t.maxLevel)}
              </p>
            </div>
          </div>
          <div class="state-metrics" style="margin:0;">
            <span class="stat-chip">${save.xp} XP</span>
            <span class="stat-chip">${escapeHtml(t.bestStreak)}: ${save.bestStreak}</span>
            <span class="stat-chip">${totalMastered}/100 ${escapeHtml(t.masteredUnit)}</span>
          </div>
        </div>
        <div class="progress-wrap">
          <div class="progress-track">
            <div class="progress-fill" style="width:${lvlInfo.pct}%"></div>
          </div>
          <span class="progress-label">${lvlInfo.pct}%</span>
        </div>
        <div class="state-metrics" style="justify-content:flex-start;margin:0;">
          <span class="domain-stamp domain-ai">${escapeHtml(t.buildersProgress)}: ${buildersDone}/${builderMissions.length}</span>
          <span class="domain-stamp domain-ui">${escapeHtml(t.dueMetric)}: ${dueCount}</span>
        </div>
      </section>

      <div class="rank-grid">
        <section class="card">
          <h3 class="section-heading">${escapeHtml(t.domainMastery)}</h3>
          <div class="domain-bar-list">${domainBarsHtml}</div>
        </section>

        <section class="card">
          <h3 class="section-heading"><span>${escapeHtml(t.activity7d)}</span><span class="authority-doc">${escapeHtml(t.dailyReps)}</span></h3>
          <div class="activity-7d">${daysHtml}</div>
        </section>
      </div>

      <div class="rank-grid">
        <section class="card">
          <h3 class="section-heading"><span>${escapeHtml(t.weakestTitle)}</span></h3>
          ${weakestHtml}
        </section>

        <section class="card">
          <h3 class="section-heading"><span>${escapeHtml(t.shareTitle)}</span></h3>
          <pre class="share-preview">${escapeHtml(shareText)}</pre>
          <div class="feedback-actions" style="justify-content:space-between;">
            <button type="button" class="text-btn" id="btn-rank-reset">${escapeHtml(t.resetAll)}</button>
            <button type="button" class="primary-btn" id="btn-copy-share">${escapeHtml(t.copyShare)}</button>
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
      copyText(shareText, t.shareCopied);
    });

    document.getElementById("btn-rank-reset").addEventListener("click", () => {
      if (!window.confirm(t.resetConfirm)) return;
      const keepLang = save.lang;
      const keepTheme = save.theme;
      save = SRS.createDefaultSave();
      save.lang = keepLang;
      save.theme = keepTheme;
      SRS.persistSave(save);
      startSurgeryDeck("all");
      state.mode = "play";
      state.playSubMode = "surgery";
      renderAll();
      showToast(t.resetDone);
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
    applyLanguageChrome();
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

  document.getElementById("lang-select").addEventListener("change", (e) => {
    save.lang = e.target.value;
    SRS.persistSave(save);
    playTone("click");
    renderAll();
    const found = I18N.LANGUAGES.find((l) => l.id === save.lang);
    showToast(found ? found.label : save.lang);
  });

  document.getElementById("btn-theme").addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") || "light";
    save.theme = current === "dark" ? "light" : "dark";
    SRS.persistSave(save);
    applyTheme();
    playTone("click");
    showToast(save.theme === "dark" ? T().themeDarkOn : T().themeLightOn);
  });

  document.getElementById("btn-sound").addEventListener("click", () => {
    save.soundOn = !save.soundOn;
    SRS.persistSave(save);
    renderHud();
    if (save.soundOn) playTone("click");
    showToast(save.soundOn ? T().soundOn : T().soundOff);
  });

  document.getElementById("btn-mobile-next").addEventListener("click", nextSurgeryCard);

  const topBtn = document.getElementById("btn-scroll-top");
  window.addEventListener(
    "scroll",
    () => {
      topBtn.hidden = window.scrollY < 420;
    },
    { passive: true }
  );
  topBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

  document.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT")) return;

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
  mountStaticIcons();
  applyTheme();
  startSurgeryDeck("all");
  renderAll();
})();
