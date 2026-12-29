// VibeCode Lab — Pure Spaced Repetition (SRS), Engineering Career Levels & Analytics Module
// Zero DOM dependencies: cleanly testable in both browser and Node.js.

(function (global) {
  "use strict";

  const STORAGE_KEY = "vibecode_lab_v6";
  const LEGACY_KEYS = ["prompt_craft_dojo_v5", "prompt_craft_dojo_v4"];

  // SM-2 inspired Leitner box intervals (in hours)
  const BOX_INTERVAL_HOURS = [0, 4, 24, 72, 168, 360];

  // Professional Software Engineering Career Ladder (L1 -> L7)
  const LEVELS = [
    { id: "l1", code: "L1", name: "Junior",       minXp: 0,    bg: "#F4F4F5", fg: "#27272A" },
    { id: "l2", code: "L2", name: "Mid-Level",    minXp: 150,  bg: "#E0F2FE", fg: "#0369A1" },
    { id: "l3", code: "L3", name: "Senior",       minXp: 400,  bg: "#CCFBF1", fg: "#0F766E" },
    { id: "l4", code: "L4", name: "Lead",         minXp: 750,  bg: "#DBEAFE", fg: "#1D4ED8" },
    { id: "l5", code: "L5", name: "Staff",        minXp: 1200, bg: "#FEF3C7", fg: "#B45309" },
    { id: "l6", code: "L6", name: "Senior Staff", minXp: 1800, bg: "#FFEDD5", fg: "#C2410C" },
    { id: "l7", code: "L7", name: "Principal",    minXp: 2600, bg: "#18181B", fg: "#FAFAFA" }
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
      theme: null,          // "light" | "dark" | null (auto-detect OS)
      lang: "en",           // "en" | "yue" | "zh-Hant" | "zh-Hans"
      srs: {},              // termId -> { box: 0..5, dueAt: ms, reviews: n, correct: n, lapses: n }
      completedBuilders: {},
      dailyLog: {}
    };
  }

  function normalizeLang(val) {
    if (val === "en" || val === "yue" || val === "zh-Hant" || val === "zh-Hans") return val;
    if (val === "zh-en") return "yue";
    return "en";
  }

  function loadSave() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ...createDefaultSave(),
          ...parsed,
          lang: normalizeLang(parsed.lang || parsed.dictLang),
          srs: parsed.srs || {},
          completedBuilders: parsed.completedBuilders || {},
          dailyLog: parsed.dailyLog || {}
        };
      }
      for (const key of LEGACY_KEYS) {
        const legacy = global.localStorage.getItem(key);
        if (legacy) {
          const parsed = JSON.parse(legacy);
          const migrated = {
            ...createDefaultSave(),
            xp: Number(parsed.xp) || 0,
            streak: Number(parsed.streak) || 0,
            bestStreak: Number(parsed.bestStreak) || 0,
            soundOn: typeof parsed.soundOn === "boolean" ? parsed.soundOn : true,
            theme: parsed.theme || null,
            lang: normalizeLang(parsed.lang || parsed.dictLang),
            srs: parsed.srs || {},
            completedBuilders: parsed.completedBuilders || {},
            dailyLog: parsed.dailyLog || {}
          };
          persistSave(migrated);
          return migrated;
        }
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
      next.dueAt = now;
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
        if (ea.box !== eb.box) return ea.box - eb.box;
        return ea.dueAt - eb.dueAt;
      })
      .map((t) => t.id);
  }

  function getLevelInfo(xp, localizedNames) {
    let idx = 0;
    for (let i = 0; i < LEVELS.length; i++) {
      if (xp >= LEVELS[i].minXp) idx = i;
    }
    const base = LEVELS[idx];
    const nextBase = LEVELS[idx + 1] || null;
    const current = {
      ...base,
      displayName: localizedNames && localizedNames[idx] ? localizedNames[idx] : base.name
    };
    const next = nextBase
      ? {
          ...nextBase,
          displayName: localizedNames && localizedNames[idx + 1] ? localizedNames[idx + 1] : nextBase.name
        }
      : null;
    const pct = next
      ? Math.min(100, Math.round(((xp - base.minXp) / (nextBase.minXp - base.minXp)) * 100))
      : 100;
    const xpToNext = next ? Math.max(0, nextBase.minXp - xp) : 0;
    return { current, next, pct, xpToNext, index: idx };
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
      return { domain: dom, total: domTerms.length, mastered, learning, due, pct, accuracy };
    });
  }

  function getWeakestTerms(save, terms, limit) {
    const cap = limit || 5;
    return terms
      .filter((t) => save.srs[t.id] && save.srs[t.id].reviews > 0)
      .map((t) => {
        const e = save.srs[t.id];
        const acc = e.reviews > 0 ? e.correct / e.reviews : 0;
        const weaknessScore = e.lapses * 3 + (5 - e.box) + (1 - acc) * 2;
        return { term: t, entry: e, acc: Math.round(acc * 100), weaknessScore };
      })
      .sort((a, b) => b.weaknessScore - a.weaknessScore)
      .slice(0, cap);
  }

  function getLast7Days(save, nowMs) {
    const now = nowMs || Date.now();
    const out = [];
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now - i * 86400000);
      const key = todayKey(d.getTime());
      out.push({ key, label: dayNames[d.getDay()], count: save.dailyLog[key] || 0, isToday: i === 0 });
    }
    return out;
  }

  function buildShareCardText(save, terms, domains, builderCount, pack) {
    const lvl = getLevelInfo(save.xp, pack && pack.levelNames);
    const analytics = getDomainAnalytics(save, terms, domains);
    const totalMastered = analytics.reduce((acc, a) => acc + a.mastered, 0);
    const buildersDone = Object.keys(save.completedBuilders || {}).length;
    const lines = [
      `VibeCode Lab — ${lvl.current.code} ${lvl.current.displayName}`,
      `XP: ${save.xp} | Best Streak: ${save.bestStreak} | Mastered: ${totalMastered}/${terms.length}`,
      `Prompt Builder: ${buildersDone}/${builderCount}`,
      ...analytics.map((a) => {
        const shortName = pack && pack.domainShort ? pack.domainShort[a.domain.id] : a.domain.short;
        return `- ${shortName}: ${a.mastered}/${a.total} (${a.pct}%${a.accuracy !== null ? `, ${a.accuracy}% acc` : ""})`;
      }),
      `Live: https://jasonckh1215-sys.github.io/prompt-craft-dojo/`
    ];
    return lines.join("\n");
  }

  global.DOJO_SRS = {
    STORAGE_KEY,
    LEVELS,
    BOX_INTERVAL_HOURS,
    createDefaultSave,
    loadSave,
    persistSave,
    recordTermReview,
    recordBuilderCompletion,
    getTermStatus,
    isTermDue,
    getDueTermIds,
    getLevelInfo,
    getDomainAnalytics,
    getWeakestTerms,
    getLast7Days,
    buildShareCardText
  };
})(typeof window !== "undefined" ? window : globalThis);
