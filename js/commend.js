/* Commendations.

   Achievements are cheap to add and easy to make meaningless: "answered 10
   questions" rewards showing up, which the streak already does. Every one of
   these is instead tied to something that is hard for a reason connected to
   passing the exam - breaking cards you keep failing, taking a chapter solid
   rather than skimming it, covering the whole neuraxis rather than the four
   sites you find easy, holding a boss without a miss.

   They are checked against the profile rather than accumulated as you play, so
   they cannot drift out of sync with it, and importing a profile from another
   browser awards whatever it has already earned. */
(function (NG) {
  'use strict';

  var U = NG.util;
  var C = (NG.commend = {});

  /* `test` gets { profile, stats, items, mastery } and returns either false, or
     a number 0..1 for partial progress, or true. Reporting progress rather
     than a bare yes/no is the point: a locked badge with a bar is a goal, a
     locked badge without one is a mystery. */
  var LIST = [
    {
      id: 'first-rounds',
      name: 'On the ward',
      what: 'Answer 25 questions',
      test: function (c) {
        return U.clamp(c.stats.answered / 25, 0, 1);
      }
    },
    {
      id: 'due-century',
      name: 'Queue keeper',
      what: 'Clear 100 cards the scheduler was waiting on',
      test: function (c) {
        return U.clamp((c.stats.dueCleared || 0) / 100, 0, 1);
      }
    },
    {
      id: 'recovery',
      name: 'Nothing sticks like a miss',
      what: 'Break 10 leeches - cards you had failed five times or more',
      test: function (c) {
        return U.clamp((c.stats.leechesBroken || 0) / 10, 0, 1);
      }
    },
    {
      id: 'localiser',
      name: 'Whole neuraxis',
      what: 'Localise correctly to all 17 sites at least once',
      test: function (c) {
        var sites = c.stats.sites || {};
        var total = NG.neuraxis ? NG.neuraxis.NODES.length : 17;
        var hit = 0;
        for (var k in sites) if (sites[k] > 0) hit++;
        return U.clamp(hit / total, 0, 1);
      }
    },
    {
      id: 'clean-code',
      name: 'Clean code',
      what: 'Clear an emergency without a single wrong answer',
      test: function (c) {
        return (c.stats.cleanBosses || 0) > 0;
      }
    },
    {
      id: 'perfect-triage',
      name: 'No flatlines',
      what: 'Finish a Triage Rush run without losing a case',
      test: function (c) {
        return (c.stats.perfectRuns || 0) > 0;
      }
    },
    {
      id: 'chapter-solid',
      name: 'Chapter solid',
      what: 'Take any one chapter to 80% recall',
      test: function (c) {
        var best = 0;
        for (var d in c.mastery) best = Math.max(best, c.mastery[d].mastery);
        return U.clamp(best / 0.8, 0, 1);
      }
    },
    {
      id: 'six-chapters',
      name: 'Six deep',
      what: 'Take six chapters to 70% recall',
      test: function (c) {
        var n = 0;
        for (var d in c.mastery) if (c.mastery[d].mastery >= 0.7) n++;
        return U.clamp(n / 6, 0, 1);
      }
    },
    {
      id: 'blueprint',
      name: 'Across the blueprint',
      what: 'Reach 70% recall in eight ABPN Dimension-1 areas',
      test: function (c) {
        var byCode = {};
        for (var i = 0; i < c.items.length; i++) {
          var it = c.items[i];
          if (!it.g) continue;
          var codes = String(it.g).split(';');
          for (var j = 0; j < codes.length; j++) {
            var code = codes[j].trim().split(/\s+/)[0];
            if (!code) continue;
            var rec = byCode[code] || (byCode[code] = { sum: 0, n: 0 });
            rec.sum += NG.srs.strength(it.id);
            rec.n++;
          }
        }
        var strong = 0;
        for (var k in byCode) if (byCode[k].n && byCode[k].sum / byCode[k].n >= 0.7) strong++;
        return U.clamp(strong / 8, 0, 1);
      }
    },
    {
      id: 'week',
      name: 'Seven straight',
      what: 'Study seven days in a row',
      test: function (c) {
        return U.clamp((c.profile.streak.count || 0) / 7, 0, 1);
      }
    }
  ];

  C.LIST = LIST;

  function context(items) {
    var profile = NG.store.get();
    return {
      profile: profile,
      stats: profile.stats,
      items: items || (NG.data && NG.data.items) || [],
      mastery: NG.srs.dayMastery(items || (NG.data && NG.data.items) || [])
    };
  }

  /* Every commendation with its current state. */
  C.all = function (items) {
    var c = context(items);
    var earned = NG.store.get().earned || {};
    return LIST.map(function (def) {
      var r;
      try {
        r = def.test(c);
      } catch (err) {
        r = 0;
      }
      var progress = r === true ? 1 : r === false ? 0 : U.clamp(r, 0, 1);
      return {
        id: def.id,
        name: def.name,
        what: def.what,
        progress: progress,
        done: progress >= 1,
        on: earned[def.id] || null
      };
    });
  };

  /* Award anything newly complete and return only those, so a caller can
     announce them. Idempotent: an already-earned commendation is never
     returned twice. */
  C.check = function (items) {
    var profile = NG.store.get();
    if (!profile.earned) profile.earned = {};
    var fresh = [];
    C.all(items).forEach(function (row) {
      if (row.done && !profile.earned[row.id]) {
        profile.earned[row.id] = U.todayStamp();
        fresh.push(row);
      }
    });
    if (fresh.length) NG.store.save(true);
    return fresh;
  };

  C.earnedCount = function () {
    var e = NG.store.get().earned || {};
    var n = 0;
    for (var k in e) n++;
    return n;
  };
})(window.NG || (window.NG = {}));
