// Prompt Craft Dojo — Pure Spaced Repetition (SRS), Belt Progression & Analytics Domain Module
// Zero DOM dependencies: cleanly testable in both browser and Node.js.

(function (global) {
  "use strict";

  const STORAGE_KEY = "prompt_craft_dojo_v5";
  const LEGACY_KEY_V4 = "prompt_craft_dojo_v4";

  // SM-2 inspired Leitner box intervals (in hours)
  const BOX_INTERVAL_HOURS = [0, 4, 24, 72, 168, 360];

  const BELTS = [
    { id: "white",  name: "White Belt",  kanji: "白帯", minXp: 0,    color: "#F5F5F4", text: "#1C1917" },
    { id: "yellow", name: "Yellow Belt", kanji: "黄帯", minXp: 150,  color: "#FEF08A", text: "#713F12" },
    { id: "orange", name: "Orange Belt", kanji: "橙帯", minXp: 400,  color: "#FDBA74", text: "#7C2D12" },
    { id: "green",  name: "Green Belt",  kanji: "緑帯", minXp: 750,  color: "#86EFAC", text: "#14532D" },
    { id: "blue",   name: "Blue Belt",   kanji: "青帯", minXp: 1200, color: "#93C5FD", text: "#1E3A8A" },
    { id: "brown",  name: "Brown Belt",  kanji: "茶帯", minXp: 1800, color: "#D6A87C", text: "#451A03" },
    { id: "black",  name: "Black Belt",  kanji: "黒帯", minXp: 2600, color: "#1C1917", text: "#FAF7F0" }
  ];

  function todayKey(nowMs) {
    const d = new Date(nowMs || Date.now());
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function createDefaultSave() {
    return {
      xp: 0,
      streak: 0,
      bestStreak: 0,
      soundOn: true,
      theme: null,          // "light" | "dark" | null (auto-detect prefers-color-scheme)
      dictLang: "zh-en",
      srs: {},              // termId -> { box: 0..5, dueAt: ms, reviews: n, correct: n, lapses: n }
      completedBuilders: {}, // missionId -> bestRank ("S"|"A"|"B")
      dailyLog: {}          // "YYYY-MM-DD" -> actions count
    };
  }

  function migrateFromV3(rawV3) {
    const fresh = createDefaultSave();
    if (!rawV3 || typeof rawV3 !== "object") return fresh;
    fresh.xp = Number(rawV3.xp) || 0;
    fresh.streak = Number(rawV3.streak) || 0;
    fresh.bestStreak = Number(rawV3.bestStreak) || 0;
    if (typeof rawV3.soundOn === "boolean") fresh.soundOn = rawV3.soundOn;
    if (rawV3.dictLang === "en" || rawV3.dictLang === "zh-en") fresh.dictLang = rawV3.dictLang;

    const now = Date.now();
    const counts = rawV3.correctCounts || {};
    Object.keys(counts).forEach((termId) => {
      const c = Number(counts[termId]) || 0;
      if (c > 0) {
        const box = Math.min(5, c >= 2 ? 3 : 1);
        fresh.srs[termId] = {
          box,
          dueAt: now + BOX_INTERVAL_HOURS[box] * 3600 * 1000,
          reviews: c,
          correct: c,
          lapses: 0
        };
      }
    });
    return fresh;
  }

  function loadSave() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ...createDefaultSave(),
          ...parsed,
          srs: parsed.srs || {},
          completedBuilders: parsed.completedBuilders || {},
          dailyLog: parsed.dailyLog || {}
        };
      }
      const legacy = global.localStorage.getItem(LEGACY_KEY_V4);
      if (legacy) {
        const parsed = JSON.parse(legacy);
        const migrated = {
          ...createDefaultSave(),
          ...parsed,
          srs: parsed.srs || {},
          completedBuilders: parsed.completedBuilders || {},
          dailyLog: parsed.dailyLog || {}
        };
        persistSave(migrated);
        return migrated;
      }
      return createDefaultSave();
    } catch {
      return createDefaultSave();
    }
  }

  function persistSave(save) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch {
      // Ignore private browsing / quota errors
    }
  }

  function recordTermReview(save, termId, isCorrect, nowMs) {
    const now = nowMs || Date.now();
    const prev = save.srs[termId] || { box: 0, dueAt: 0, reviews: 0, correct: 0, lapses: 0 };
    const next = { ...prev, reviews: prev.reviews + 1 };

    let xpGain = 0;
    if (isCorrect) {
      next.correct += 1;
      next.box = Math.min(5, Math.max(1, prev.box + 1));
      next.dueAt = now + BOX_INTERVAL_HOURS[next.box] * 3600 * 1000;
      save.streak += 1;
      save.bestStreak = Math.max(save.bestStreak, save.streak);
      const comboBonus = save.streak >= 5 ? 10 : save.streak >= 3 ? 5 : 0;
      xpGain = 15 + comboBonus;
      save.xp += xpGain;
    } else {
      next.lapses += 1;
      next.box = 0;
      next.dueAt = now; // Immediately due for SRS review
      save.streak = 0;
    }

    save.srs[termId] = next;
    const day = todayKey(now);
    save.dailyLog[day] = (save.dailyLog[day] || 0) + 1;
    return { xpGain, entry: next };
  }

  function recordBuilderCompletion(save, missionId, rank, xpAward, nowMs) {
    const now = nowMs || Date.now();
    const order = { B: 1, A: 2, S: 3 };
    const prev = save.completedBuilders[missionId];
    if (!prev || order[rank] > order[prev]) {
      save.completedBuilders[missionId] = rank;
    }
    save.xp += xpAward;
    const day = todayKey(now);
    save.dailyLog[day] = (save.dailyLog[day] || 0) + 1;
  }

  function getTermStatus(save, termId, nowMs) {
    const now = nowMs || Date.now();
    const entry = save.srs[termId];
    if (!entry || entry.reviews === 0) return "new";
    if (entry.box === 0) return "missed";
    if (entry.dueAt <= now) return "due";
    if (entry.box >= 3) return "mastered";
    return "learning";
  }

  function isTermDue(save, termId, nowMs) {
    const now = nowMs || Date.now();
    const entry = save.srs[termId];
    if (!entry || entry.reviews === 0) return false;
    return entry.box === 0 || entry.dueAt <= now;
  }

  function getDueTermIds(save, terms, nowMs) {
    const now = nowMs || Date.now();
    return terms
      .filter((t) => isTermDue(save, t.id, now))
      .sort((a, b) => {
        const ea = save.srs[a.id];
        const eb = save.srs[b.id];
        // Box 0 (missed) first, then oldest dueAt
        if (ea.box !== eb.box) return ea.box - eb.box;
        return ea.dueAt - eb.dueAt;
      })
      .map((t) => t.id);
  }

  function getBeltInfo(xp) {
    let current = BELTS[0];
    let next = BELTS[1];
    for (let i = 0; i < BELTS.length; i++) {
      if (xp >= BELTS[i].minXp) {
        current = BELTS[i];
        next = BELTS[i + 1] || null;
      }
    }
    const pct = next
      ? Math.min(100, Math.round(((xp - current.minXp) / (next.minXp - current.minXp)) * 100))
      : 100;
    const xpToNext = next ? Math.max(0, next.minXp - xp) : 0;
    return { current, next, pct, xpToNext };
  }

  function getDomainAnalytics(save, terms, domains, nowMs) {
    const now = nowMs || Date.now();
    return domains.map((dom) => {
      const domTerms = terms.filter((t) => t.domain === dom.id);
      let mastered = 0;
      let learning = 0;
      let due = 0;
      let totalReviews = 0;
      let totalCorrect = 0;

      domTerms.forEach((t) => {
        const status = getTermStatus(save, t.id, now);
        if (status === "mastered") mastered += 1;
        else if (status === "learning") learning += 1;
        else if (status === "missed" || status === "due") due += 1;

        const e = save.srs[t.id];
        if (e) {
          totalReviews += e.reviews;
          totalCorrect += e.correct;
        }
      });

      const pct = domTerms.length ? Math.round((mastered / domTerms.length) * 100) : 0;
      const accuracy = totalReviews > 0 ? Math.round((totalCorrect / totalReviews) * 100) : null;
      return {
        domain: dom,
        total: domTerms.length,
        mastered,
        learning,
        due,
        pct,
        accuracy
      };
    });
  }

  function getWeakestTerms(save, terms, limit) {
    const cap = limit || 5;
    const reviewed = terms
      .filter((t) => save.srs[t.id] && save.srs[t.id].reviews > 0)
      .map((t) => {
        const e = save.srs[t.id];
        const acc = e.reviews > 0 ? e.correct / e.reviews : 0;
        const weaknessScore = e.lapses * 3 + (5 - e.box) + (1 - acc) * 2;
        return { term: t, entry: e, acc: Math.round(acc * 100), weaknessScore };
      })
      .sort((a, b) => b.weaknessScore - a.weaknessScore);
    return reviewed.slice(0, cap);
  }

  function getLast7Days(save, nowMs) {
    const now = nowMs || Date.now();
    const out = [];
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now - i * 86400000);
      const key = todayKey(d.getTime());
      out.push({
        key,
        label: dayNames[d.getDay()],
        count: save.dailyLog[key] || 0,
        isToday: i === 0
      });
    }
    return out;
  }

  function buildShareCardText(save, terms, domains, builderCount) {
    const belt = getBeltInfo(save.xp);
    const analytics = getDomainAnalytics(save, terms, domains);
    const totalMastered = analytics.reduce((acc, a) => acc + a.mastered, 0);
    const buildersDone = Object.keys(save.completedBuilders || {}).length;
    const lines = [
      `🥋 Vibe Code Dojo — ${belt.current.name} (${belt.current.kanji})`,
      `★ ${save.xp} XP | 🔥 Best Streak: ${save.bestStreak} | Mastered: ${totalMastered}/${terms.length}`,
      `🧩 Prompt Builder Missions: ${buildersDone}/${builderCount}`,
      ...analytics.map(
        (a) => `• ${a.domain.short}: ${a.mastered}/${a.total} (${a.pct}%${a.accuracy !== null ? `, ${a.accuracy}% acc` : ""})`
      ),
      `Play live: https://jasonckh1215-sys.github.io/prompt-craft-dojo/`
    ];
    return lines.join("\n");
  }

  global.DOJO_SRS = {
    STORAGE_KEY,
    BELTS,
    BOX_INTERVAL_HOURS,
    createDefaultSave,
    loadSave,
    persistSave,
    recordTermReview,
    recordBuilderCompletion,
    getTermStatus,
    isTermDue,
    getDueTermIds,
    getBeltInfo,
    getDomainAnalytics,
    getWeakestTerms,
    getLast7Days,
    buildShareCardText
  };
})(typeof window !== "undefined" ? window : globalThis);
