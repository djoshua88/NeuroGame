/* Persistence: profile, per-item spaced-repetition state, run history.

   Everything lives in one localStorage key so the whole profile can be
   exported as a string and carried to another machine - which is also how the
   "socialness" side works offline (see js/share.js). */
(function (NG) {
  'use strict';

  var KEY = 'neurogame.profile.v1';
  var U = NG.util;

  var RANKS = [
    { xp: 0, name: 'Sub-Intern', tag: 'MS4' },
    { xp: 1200, name: 'Intern', tag: 'PGY-1' },
    { xp: 3200, name: 'Junior Resident', tag: 'PGY-2' },
    { xp: 6400, name: 'Senior Resident', tag: 'PGY-3' },
    { xp: 11000, name: 'Chief Resident', tag: 'PGY-4' },
    { xp: 18000, name: 'Fellow', tag: 'Neuro' },
    { xp: 28000, name: 'Attending', tag: 'Board-ready' },
    { xp: 42000, name: 'Neurologist', tag: 'Certified' }
  ];

  function blank() {
    return {
      v: 1,
      created: U.todayStamp(),
      xp: 0,
      cards: {}, // itemId -> {n, ef, due, ivl, seen, right, wrong, lapse}
      days: {}, // dayNumber -> {seen, right, best}
      runs: [], // recent run summaries
      stats: {
        answered: 0,
        right: 0,
        bestCombo: 0,
        bestTriage: 0,
        bestLesion: 0,
        bossesCleared: {},
        fastest: null,
        dueCleared: 0,
        leechesBroken: 0,
        sites: {}, // lesion site id -> times localised correctly
        cleanBosses: 0,
        perfectRuns: 0
      },
      streak: { count: 0, last: null, days: [] },
      goal: { day: null, target: 0, done: 0, claimed: false },
      earned: {}, // commendation id -> date stamp it was earned

      settings: { sound: true, motion: true, reduced: false, hardcore: false }
    };
  }

  var S = (NG.store = {});
  var data = null;

  S.RANKS = RANKS;

  S.load = function () {
    if (data) return data;
    try {
      var raw = window.localStorage.getItem(KEY);
      data = raw ? JSON.parse(raw) : blank();
    } catch (err) {
      data = blank();
    }
    // Older or hand-edited profiles may be missing newer sections.
    var base = blank();
    for (var k in base) if (!(k in data)) data[k] = base[k];
    for (var s in base.stats) if (!(s in data.stats)) data.stats[s] = base.stats[s];
    for (var g in base.settings)
      if (!(g in data.settings)) data.settings[g] = base.settings[g];
    return data;
  };

  var saveTimer = null;
  S.save = function (immediate) {
    if (!data) return;
    if (saveTimer) clearTimeout(saveTimer);
    var write = function () {
      saveTimer = null;
      try {
        window.localStorage.setItem(KEY, JSON.stringify(data));
      } catch (err) {
        /* private mode or quota: the session still plays, it just won't persist */
      }
    };
    if (immediate) write();
    else saveTimer = setTimeout(write, 400);
  };

  S.reset = function () {
    data = blank();
    S.save(true);
    return data;
  };

  S.get = function () {
    return S.load();
  };

  S.settings = function () {
    return S.load().settings;
  };

  // ---- xp / rank -------------------------------------------------------
  S.addXp = function (amount) {
    var p = S.load();
    var before = S.rank().index;
    p.xp += Math.max(0, Math.round(amount));
    S.save();
    var after = S.rank().index;
    return after > before ? S.rank() : null; // non-null = promotion
  };

  S.rank = function () {
    var xp = S.load().xp;
    var idx = 0;
    for (var i = 0; i < RANKS.length; i++) if (xp >= RANKS[i].xp) idx = i;
    var cur = RANKS[idx];
    var next = RANKS[idx + 1] || null;
    return {
      index: idx,
      name: cur.name,
      tag: cur.tag,
      xp: xp,
      floor: cur.xp,
      ceiling: next ? next.xp : cur.xp,
      next: next ? next.name : null,
      progress: next ? (xp - cur.xp) / (next.xp - cur.xp) : 1
    };
  };

  // ---- daily streak ----------------------------------------------------
  S.touchStreak = function () {
    var p = S.load();
    var today = U.todayStamp();
    if (p.streak.last === today) return p.streak;
    var yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    var yStamp =
      yesterday.getFullYear() +
      '-' +
      U.pad2(yesterday.getMonth() + 1) +
      '-' +
      U.pad2(yesterday.getDate());
    p.streak.count = p.streak.last === yStamp ? p.streak.count + 1 : 1;
    p.streak.last = today;
    if (p.streak.days.indexOf(today) === -1) p.streak.days.push(today);
    if (p.streak.days.length > 400) p.streak.days.shift();
    S.save();
    return p.streak;
  };

  /* ---- the daily objective --------------------------------------------

     A streak that counts days you opened the app measures attendance. The
     objective gives it something to be a streak *of*: a number of cards the
     scheduler says are actually owed today, which is the only study target
     that is neither arbitrary nor infinite. It is set once a day from the
     queue and does not move when the queue does, so finishing is reachable
     rather than receding. */
  S.goal = function (dueToday) {
    var p = S.load();
    var today = U.todayStamp();
    if (p.goal.day !== today) {
      p.goal = {
        day: today,
        // Enough to matter, never more than a sitting; falls back to a plain
        // study target on a day with nothing due.
        target: U.clamp(Math.round(dueToday == null ? 15 : dueToday), 10, 40),
        done: 0,
        claimed: false
      };
      S.save();
    }
    return p.goal;
  };

  /* One answered card counts once, whatever mode it happened in. Returns the
     goal if this answer completed it, so the caller can celebrate exactly
     once. */
  S.creditGoal = function () {
    var p = S.load();
    if (p.goal.day !== U.todayStamp()) return null;
    if (p.goal.claimed) return null;
    p.goal.done++;
    if (p.goal.done >= p.goal.target) {
      p.goal.claimed = true;
      S.save(true);
      return p.goal;
    }
    S.save();
    return null;
  };

  // ---- run history -----------------------------------------------------
  S.recordRun = function (summary) {
    var p = S.load();
    summary.at = Date.now();
    p.runs.unshift(summary);
    if (p.runs.length > 40) p.runs.length = 40;
    var st = p.stats;
    if (summary.combo > st.bestCombo) st.bestCombo = summary.combo;
    if (summary.mode === 'triage' && summary.score > st.bestTriage)
      st.bestTriage = summary.score;
    if (summary.mode === 'lesion' && summary.score > st.bestLesion)
      st.bestLesion = summary.score;
    if (summary.mode === 'boss' && summary.won) st.bossesCleared[summary.bossId] = true;
    S.save();
    return summary;
  };

  S.exportString = function () {
    return btoa(unescape(encodeURIComponent(JSON.stringify(S.load()))));
  };

  S.importString = function (str) {
    var parsed = JSON.parse(decodeURIComponent(escape(atob(str.trim()))));
    if (!parsed || typeof parsed !== 'object' || !parsed.cards) throw new Error('bad profile');
    data = parsed;
    S.load();
    S.save(true);
    return data;
  };
})(window.NG || (window.NG = {}));
