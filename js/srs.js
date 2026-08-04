/* Spaced repetition over the 1,387 generated items.

   This is the part that turns an arcade score into actual retention. It is an
   SM-2 variant with two game-specific changes:

   1. The grade blends accuracy with *speed*. Recalling a fact in 1.5 s and
      dredging it up in 9 s are not the same memory, and only the first should
      earn a long interval.
   2. Items that keep lapsing become "leeches" and get pulled forward into the
      next session instead of drifting to the back of a long queue.

   Intervals are in days; the arcade modes also use the same state to bias which
   items appear, so playing for score and studying for retention are the same
   action. */
(function (NG) {
  'use strict';

  var U = NG.util;
  var S = NG.store;
  var R = (NG.srs = {});

  var DAY_MS = 86400000;
  var LEECH_AT = 5;

  function nowDays() {
    return Math.floor(Date.now() / DAY_MS);
  }

  R.nowDays = nowDays;

  function blankCard() {
    return { n: 0, ef: 2.5, ivl: 0, due: 0, seen: 0, right: 0, wrong: 0, lapse: 0, last: 0 };
  }

  R.card = function (id) {
    var cards = S.get().cards;
    return cards[id] || blankCard();
  };

  R.has = function (id) {
    return !!S.get().cards[id];
  };

  /* Grade 0-5 from correctness and how long the answer took relative to the
     time the mode allowed. */
  R.grade = function (correct, elapsedMs, budgetMs) {
    if (!correct) return 0;
    var frac = budgetMs > 0 ? elapsedMs / budgetMs : 0.5;
    if (frac <= 0.3) return 5;
    if (frac <= 0.55) return 4;
    return 3;
  };

  /* Record one answer and reschedule. Returns the updated card. */
  R.review = function (item, correct, elapsedMs, budgetMs) {
    var profile = S.get();
    var id = item.id;
    var card = profile.cards[id] || blankCard();
    var grade = R.grade(correct, elapsedMs, budgetMs);
    var today = nowDays();

    card.seen++;
    if (correct) card.right++;
    else card.wrong++;
    card.last = today;

    if (grade < 3) {
      card.n = 0;
      card.ivl = 0; // relearn in this same session
      card.due = today;
      card.lapse++;
    } else {
      card.n++;
      if (card.n === 1) card.ivl = 1;
      else if (card.n === 2) card.ivl = 3;
      else card.ivl = Math.round(card.ivl * card.ef);
      card.ivl = U.clamp(card.ivl, 1, 180);
      card.due = today + card.ivl;
    }

    card.ef = U.clamp(
      card.ef + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02)),
      1.3,
      2.8
    );

    profile.cards[id] = card;

    var dayRec = profile.days[item.d] || { seen: 0, right: 0, best: 0 };
    dayRec.seen++;
    if (correct) dayRec.right++;
    profile.days[item.d] = dayRec;

    profile.stats.answered++;
    if (correct) profile.stats.right++;

    S.save();
    return card;
  };

  /* 0..1 confidence that this fact is currently retrievable. */
  R.strength = function (id) {
    var card = S.get().cards[id];
    if (!card || !card.seen) return 0;
    var base = U.clamp(card.ivl / 21, 0, 1);
    var accuracy = card.right / Math.max(1, card.seen);
    var overdue = Math.max(0, nowDays() - card.due);
    var decay = card.ivl > 0 ? U.clamp(1 - overdue / (card.ivl * 2), 0.25, 1) : 0.4;
    return U.clamp(base * 0.55 + accuracy * 0.45, 0, 1) * decay;
  };

  R.isLeech = function (id) {
    var card = S.get().cards[id];
    return !!card && card.lapse >= LEECH_AT;
  };

  R.isDue = function (id) {
    var card = S.get().cards[id];
    if (!card || !card.seen) return true; // never studied = always eligible
    return card.due <= nowDays();
  };

  /* Selection priority: high = show this soon. Drives every mode's draw so the
     arcade naturally serves the material you are worst at. */
  R.priority = function (item) {
    var card = S.get().cards[item.id];
    if (!card || !card.seen) return 1.0; // new material
    var overdue = nowDays() - card.due;
    var p = 0.35;
    if (overdue >= 0) p = 0.75 + U.clamp(overdue / 14, 0, 0.6);
    else p = 0.35 * (1 - U.clamp(-overdue / Math.max(1, card.ivl), 0, 1));
    if (card.lapse >= LEECH_AT) p += 0.8;
    var accuracy = card.right / Math.max(1, card.seen);
    p += (1 - accuracy) * 0.5;
    return p;
  };

  /* Mastery per study-guide day: mean strength over that day's items, so
     unseen material correctly reads as zero rather than being ignored. */
  R.dayMastery = function (items) {
    var byDay = {};
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var rec = byDay[it.d] || (byDay[it.d] = { total: 0, sum: 0, seen: 0 });
      rec.total++;
      rec.sum += R.strength(it.id);
      if (R.has(it.id)) rec.seen++;
    }
    var out = {};
    for (var d in byDay) {
      out[d] = {
        mastery: byDay[d].total ? byDay[d].sum / byDay[d].total : 0,
        seen: byDay[d].seen,
        total: byDay[d].total
      };
    }
    return out;
  };

  R.dueCount = function (items) {
    var due = 0;
    var fresh = 0;
    for (var i = 0; i < items.length; i++) {
      var card = S.get().cards[items[i].id];
      if (!card || !card.seen) fresh++;
      else if (card.due <= nowDays()) due++;
    }
    return { due: due, fresh: fresh };
  };

  R.overallMastery = function (items) {
    if (!items.length) return 0;
    var sum = 0;
    for (var i = 0; i < items.length; i++) sum += R.strength(items[i].id);
    return sum / items.length;
  };

  /* Recall across the cards actually studied so far, plus how much of the
     guide has been touched. Reporting only the whole-guide figure tells a
     first-time player they are at 1%, which is true and useless. */
  R.coverage = function (items) {
    var studied = 0;
    var sum = 0;
    for (var i = 0; i < items.length; i++) {
      if (R.has(items[i].id)) {
        studied++;
        sum += R.strength(items[i].id);
      }
    }
    return {
      studied: studied,
      total: items.length,
      seenFraction: items.length ? studied / items.length : 0,
      studiedMastery: studied ? sum / studied : 0,
      overallMastery: items.length ? sum / items.length : 0
    };
  };
})(window.NG || (window.NG = {}));
