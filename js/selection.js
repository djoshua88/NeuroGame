/* Which chapters are in play.

   The guide is a dated 36-day plan, so "everything" is rarely what someone
   actually wants to be drilled on: they are revising this week's chapters, or
   the six they are worst at, or the block they never got to. This module owns
   that set, persists it, and every mode draws through it.

   Code Neuro is deliberately exempt. Each emergency is defined by its own
   chapters, and silently intersecting a boss with a chapter filter would
   either empty it or quietly change what the encounter is. */
(function (NG) {
  'use strict';

  var U = NG.util;
  var S = (NG.selection = {});

  function allDays() {
    return (NG.data.days || []).map(function (d) {
      return d.d;
    });
  }

  /* Where the 36-day calendar says today is, and how long until the exam.
     Lives here rather than in the UI because the presets need it too. */
  S.schedule = function () {
    var meta = (NG.data && NG.data.meta) || {};
    var days = (NG.data && NG.data.days) || [];
    var today = new Date();
    today.setHours(0, 0, 0, 0);

    var todayDay = null;
    if (days.length) {
      var start = U.parseGuideDate(days[0].date);
      if (start) {
        var offset = U.daysBetween(start, today);
        if (offset < 0) todayDay = days[0].d;
        else if (offset >= days.length) todayDay = days[days.length - 1].d;
        else todayDay = days[offset].d;
      }
    }

    var examIn = null;
    if (meta.examDate) {
      examIn = U.daysBetween(today, new Date(meta.examDate + 'T00:00:00'));
    }
    return { todayDay: todayDay, examIn: examIn, meta: meta };
  };

  /* Stored shape: `days === null` means "the whole guide" (and is the default
     for a fresh profile); an array is an explicit choice, including the empty
     array for "nothing selected yet". Those two must stay distinct - collapsing
     them onto `[]` makes Clear indistinguishable from Select-all. */
  function stored() {
    var profile = NG.store.get();
    if (!profile.selection || typeof profile.selection !== 'object') {
      profile.selection = { days: null };
    }
    var days = profile.selection.days;
    if (days !== null && !Array.isArray(days)) profile.selection.days = null;
    return profile.selection;
  }

  /* The selected chapters, always sorted. */
  S.get = function () {
    var days = stored().days;
    if (days === null) return allDays();
    var valid = {};
    allDays().forEach(function (d) {
      valid[d] = true;
    });
    return days
      .filter(function (d) {
        return valid[d];
      })
      .sort(function (a, b) {
        return a - b;
      });
  };

  S.isAll = function () {
    return S.get().length === allDays().length;
  };

  S.has = function (day) {
    return S.get().indexOf(day) !== -1;
  };

  S.count = function () {
    return S.get().length;
  };

  S.set = function (days) {
    var unique = {};
    (days || []).forEach(function (d) {
      unique[d] = true;
    });
    var next = Object.keys(unique)
      .map(Number)
      .sort(function (a, b) {
        return a - b;
      });
    // Storing the full set as null keeps "all" stable if the guide ever grows.
    stored().days = next.length === allDays().length ? null : next;
    NG.store.save(true);
    return S.get();
  };

  S.toggle = function (day) {
    var days = S.get();
    var at = days.indexOf(day);
    if (at === -1) days.push(day);
    else days.splice(at, 1);
    return S.set(days);
  };

  /* null when everything is selected, so deck.pool skips filtering entirely. */
  S.daysOrNull = function () {
    return S.isAll() ? null : S.get();
  };

  // ---- presets ---------------------------------------------------------

  S.PRESETS = [
    { id: 'all', name: 'All 36', hint: 'The whole guide' },
    { id: 'today', name: 'Today', hint: "The chapter you are scheduled for" },
    { id: 'week', name: 'This week', hint: 'Today and the six days around it' },
    { id: 'weak', name: 'Weakest 6', hint: 'Lowest recall right now' },
    { id: 'unseen', name: 'Never seen', hint: 'Chapters you have not touched' }
  ];

  /* Pure: works out a preset's chapters without touching stored state, so
     activePreset() can compare against them without writing anything. */
  function presetDays(id) {
    var days = allDays();
    var sch = S.schedule();

    if (id === 'today') return [sch.todayDay || days[0]];

    if (id === 'week') {
      var centre = sch.todayDay || days[0];
      var window = days.filter(function (d) {
        return Math.abs(d - centre) <= 3;
      });
      return window.length ? window : [centre];
    }

    if (id === 'weak') {
      var weak = NG.deck.weakDays(6).map(function (row) {
        return row.day;
      });
      return weak.length ? weak : days;
    }

    if (id === 'unseen') {
      var mastery = NG.srs.dayMastery(NG.deck.all());
      var fresh = days.filter(function (d) {
        var rec = mastery[d];
        return !rec || !rec.seen;
      });
      // Everything studied already: fall back to the whole guide rather than
      // handing back an empty set.
      return fresh.length ? fresh : days;
    }

    return days; // 'all' and anything unrecognised
  }

  S.applyPreset = function (id) {
    return S.set(presetDays(id));
  };

  /* Which preset, if any, the current selection exactly matches - so the
     picker can show what you are on without storing a separate mode flag.
     'weak' and 'unseen' are recomputed from live progress, so they are not
     stable identities and are left out. */
  S.activePreset = function () {
    var current = S.get().join(',');
    for (var i = 0; i < S.PRESETS.length; i++) {
      var id = S.PRESETS[i].id;
      if (id === 'weak' || id === 'unseen') continue;
      var probe = presetDays(id)
        .slice()
        .sort(function (a, b) {
          return a - b;
        })
        .join(',');
      if (probe === current) return id;
    }
    return null;
  };

  // ---- what the selection actually contains ----------------------------

  S.stats = function () {
    var days = S.daysOrNull();
    var items = NG.deck.pool({ days: days });
    var mappable = NG.deck.pool({ days: days, node: true });
    return {
      chapters: S.count(),
      total: allDays().length,
      items: items.length,
      mappable: mappable.length
    };
  };

  S.label = function () {
    var days = S.get();
    if (S.isAll()) return 'All 36 chapters';
    if (!days.length) return 'No chapters selected';
    if (days.length === 1) return 'Day ' + U.pad2(days[0]) + ' only';
    // Contiguous runs read better than a list of numbers.
    var runs = [];
    var start = days[0];
    var prev = days[0];
    for (var i = 1; i <= days.length; i++) {
      if (i < days.length && days[i] === prev + 1) {
        prev = days[i];
        continue;
      }
      runs.push(start === prev ? U.pad2(start) : U.pad2(start) + '-' + U.pad2(prev));
      start = days[i];
      prev = days[i];
    }
    var text = 'Days ' + runs.slice(0, 4).join(', ');
    if (runs.length > 4) text += ' +' + (runs.length - 4) + ' more';
    return text;
  };
})(window.NG || (window.NG = {}));
