/* What an answer is worth.

   The first version paid XP as `score / 12`, and score came from speed, combo
   and tier. That is a perfectly good arcade economy and a bad study one: it
   pays most for answering fast, and answering fast is what you do on material
   you already know. The scheduler in srs.js was doing the actual work of
   retention - resurfacing overdue cards, dragging leeches back into the
   session - and none of it was worth anything.

   So the reward is priced off what an answer did to the card, not off how
   quickly it was typed. Clearing something the scheduler had been waiting on
   pays. Getting right a card you have been getting wrong pays most, because
   that is the single most valuable event in spaced repetition. Speed survives
   as a modest multiplier rather than the dominant term.

   A wrong answer still pays a little. That is deliberate: you attempted
   retrieval and then read a complete explanation, which is a real study event,
   and a system that pays nothing for it teaches you to abandon a run you are
   losing - exactly the runs with the most to learn from.

   One call does everything, because the reward depends on the card's state
   *before* the review and the modes were previously free to interleave the two
   in either order. Modes call this instead of NG.srs.review. */
(function (NG) {
  'use strict';

  var U = NG.util;
  var R = (NG.reward = {});

  var LEECH_AT = 5;

  /* Every component, named, so the label can say which one fired and the
     README can quote real numbers rather than adjectives. */
  var XP = {
    correct: 10,
    wrong: 3,
    due: 6, // the scheduler had been waiting for this one
    overdueMax: 10, // and this much more the longer it waited
    firstPass: 8, // new material, answered right first time
    recovered: 14, // right, after having been wrong before
    leechBroken: 22, // right, after having lapsed five times or more
    speedMax: 0.35 // the whole speed term, as a fraction
  };

  R.XP = XP;

  /* A snapshot of what mattered about the card before this answer. */
  function before(item) {
    var card = NG.srs.card(item.id);
    var today = NG.srs.nowDays();
    return {
      seen: card.seen || 0,
      wrong: card.wrong || 0,
      lapse: card.lapse || 0,
      due: card.due || 0,
      overdue: card.seen ? Math.max(0, today - card.due) : 0,
      wasDue: !card.seen || card.due <= today,
      isNew: !card.seen
    };
  }

  /* Price one answer and record it. Returns what was earned and why.

       xp     - added to the profile immediately by the caller
       base   - the arcade score before the mode's own combo/wave multipliers
       tags   - short labels for the float, most significant first
       card   - the card after review, for anything that wants it */
  R.answer = function (item, correct, elapsedMs, budgetMs) {
    var b = before(item);
    var card = NG.srs.review(item, correct, elapsedMs, budgetMs);
    var profile = NG.store.get();
    var tags = [];
    var xp = 0;

    if (correct) {
      xp = XP.correct;

      if (b.isNew) {
        xp += XP.firstPass;
        tags.push('FIRST PASS');
      } else if (b.lapse >= LEECH_AT) {
        xp += XP.leechBroken;
        tags.push('LEECH BROKEN');
        profile.stats.leechesBroken = (profile.stats.leechesBroken || 0) + 1;
      } else if (b.wrong > 0) {
        xp += XP.recovered;
        tags.push('RECOVERED');
      }

      if (b.wasDue && !b.isNew) {
        /* Overdue is capped at a fortnight's worth. Beyond that the card is
           not more valuable, it is just older, and paying without a ceiling
           would reward leaving the queue to rot. */
        xp += XP.due + XP.overdueMax * U.clamp(b.overdue / 14, 0, 1);
        tags.push('DUE CLEARED');
        profile.stats.dueCleared = (profile.stats.dueCleared || 0) + 1;
      }

      // Speed is a garnish on top of the learning value, never the meal.
      var frac = budgetMs > 0 ? U.clamp(1 - elapsedMs / budgetMs, 0, 1) : 0.5;
      xp = xp * (1 + frac * XP.speedMax);
    } else {
      xp = XP.wrong;
      tags.push('LOGGED');
    }

    xp = Math.max(1, Math.round(xp));

    /* The arcade score keeps its own shape - it is the thing that makes a run
       feel like a run - but it is derived from the same event, so a recovery
       is worth points as well as XP and the two economies never disagree
       about what a good answer is. */
    var base = correct ? 60 + xp * 4 + (item.tier || 1) * 20 : 0;

    return { xp: xp, base: Math.round(base), tags: tags, card: card, before: b };
  };

  /* The headline for a float: the most significant thing that happened. */
  R.headline = function (result) {
    return result.tags.length ? result.tags[0] : null;
  };

  /* Bank what was earned and say so, on the spot.

     XP used to be handed over once, on the results screen, as a single number
     derived from the score - so the moment you did something worth rewarding
     and the moment you were told about it were minutes apart, and the reason
     was never given at all. Paying it per answer, labelled, is the whole point
     of pricing it per answer.

     Returns anything worth a bigger noise: a promotion, or the day's objective
     completed. */
  R.bank = function (st, result, stage, x, y) {
    var promotion = NG.store.addXp(result.xp);
    var goalDone = NG.store.creditGoal();
    var FX = NG.fx;

    if (st) {
      st.xp = (st.xp || 0) + result.xp;
      if (promotion) st.promotion = promotion;
      if (goalDone) st.goalDone = goalDone;
    }

    if (stage && FX) {
      var tag = R.headline(result);
      var tone = result.tags[0] === 'LOGGED' ? FX.PALETTE.warn : FX.PALETTE.accent;
      FX.float(stage, x, y - 6, '+' + result.xp + ' XP', tone, 15, 34);
      // Only name the reason when it is one worth naming; every correct answer
      // saying "CORRECT" is noise, "LEECH BROKEN" is not.
      if (tag && tag !== 'LOGGED') {
        FX.float(stage, x, y + 14, tag, FX.PALETTE.cool, 12, 30);
      }
      if (goalDone) {
        FX.float(stage, stage.w / 2, stage.h * 0.3, "TODAY'S ROUNDS DONE", FX.PALETTE.good, 20, 70);
      }
      if (promotion) {
        FX.float(stage, stage.w / 2, stage.h * 0.22, promotion.name.toUpperCase(), FX.PALETTE.accent, 22, 80);
      }
    }
    return { promotion: promotion, goalDone: goalDone };
  };
})(window.NG || (window.NG = {}));
