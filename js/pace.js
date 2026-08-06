/* How long a question is worth.

   The first cut of the game used a flat time budget per tier, which was wrong
   twice over: a six-word lookup and a four-line case vignette got comparable
   windows, and in Triage Rush the clock started when a case *spawned* rather
   than when it became the one you could actually read. With several cases
   queued you routinely got the tail end of a descent to read a whole vignette.

   So time is derived from reading load, and every mode asks this module rather
   than inventing its own number. The invariant the modes must preserve: a
   question cannot cost you anything until you have had its full window. */
(function (NG) {
  'use strict';

  var U = NG.util;
  var P = (NG.pace = {});

  // Fixed seconds to orient and decide, before any reading.
  var THINK_BASE = 3.2;
  // Characters per second while scanning dense clinical text under pressure.
  var CHARS_PER_SEC = 24;
  // Options get skimmed, not read word for word.
  var OPTION_WEIGHT = 0.65;
  /* Seconds of overhead per line of wrapped text, on top of the characters.
     Ending a line and finding the start of the next one costs a return sweep
     and a re-fixation, and that cost is per *line*, not per character - which
     is why counting characters alone silently penalises a narrow screen. The
     same 130-character stem is one line on a desktop and five on a phone: same
     characters, five times the sweeps. */
  var LINE_COST = 0.2;

  var MIN_SECONDS = 5;
  /* The ceiling has to clear the worst real case rather than a round number: a
     full vignette wrapped into a phone-width column is genuinely a lot of
     reading, and capping it lower would reintroduce the bug on exactly the
     questions that need the room most. */
  var MAX_SECONDS = 34;

  P.MODES = [
    { id: 'relaxed', name: 'Relaxed', mult: 1.5, hint: 'Half again as long to read and think' },
    { id: 'standard', name: 'Standard', mult: 1.0, hint: 'Enough time to read the case and decide' },
    { id: 'brisk', name: 'Brisk', mult: 0.72, hint: 'For material you already know cold' }
  ];

  P.get = function () {
    var id = NG.store.settings().pace || 'standard';
    for (var i = 0; i < P.MODES.length; i++) if (P.MODES[i].id === id) return P.MODES[i];
    return P.MODES[1];
  };

  P.set = function (id) {
    NG.store.settings().pace = id;
    NG.store.save(true);
    return P.get();
  };

  /* Effective characters the player has to get through. */
  P.load = function (prepared) {
    var chars = (prepared.stem || '').length;
    var opts = prepared.options || [];
    for (var i = 0; i < opts.length; i++) chars += opts[i].length * OPTION_WEIGHT;
    return chars;
  };

  /* How wide the question actually renders, and how wide a character is in it.

     Measured off the live panel rather than guessed from the viewport, because
     the thing that matters is the column the text ends up in - which depends on
     the panel's padding, the option grid collapsing to one column, and the
     clamped font size, not on the window. Re-measured whenever that column
     changes width, so a rotation or a resize is picked up on the next
     question. */
  var METRIC_SAMPLE =
    'abcdefghijklmnopqrstuvwxyz ABCDEFGHIJKLMNOPQRSTUVWXYZ , . - / 0123456789';
  var cache = null;

  function widthOf(sel, fallback) {
    var el = document.querySelector(sel);
    var w = el ? el.clientWidth : 0;
    return w > 20 ? w : fallback;
  }

  function metrics() {
    // Before any panel exists, approximate the column one will get.
    var guess = Math.min((window.innerWidth || 900) * 0.86, 900);
    var stemW = widthOf('.qpanel-stem', guess);
    var optW = widthOf('.qopt-text', stemW);
    if (cache && Math.abs(cache.stemW - stemW) < 2 && Math.abs(cache.optW - optW) < 2) {
      return cache;
    }
    var probe = document.querySelector('.qpanel-stem');
    var ctx = (cache && cache.ctx) || document.createElement('canvas').getContext('2d');
    if (probe) {
      var cs = window.getComputedStyle(probe);
      ctx.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    }
    var charW = ctx.measureText(METRIC_SAMPLE).width / METRIC_SAMPLE.length || 8;
    cache = { stemW: stemW, optW: optW, charW: charW, ctx: ctx };
    return cache;
  }

  /* Lines a string wraps to in a column of the given width. Words do not
     split, so a line runs about 92% full on average. */
  P.lines = function (text, width, charW) {
    if (!text) return 0;
    var perLine = Math.max(8, (width / charW) * 0.92);
    return Math.max(1, Math.ceil(text.length / perLine));
  };

  /* Total wrapped lines the player has to sweep through for this question. */
  P.lineCount = function (prepared) {
    var m = metrics();
    var lines = P.lines(prepared.stem, m.stemW, m.charW);
    var opts = prepared.options || [];
    for (var i = 0; i < opts.length; i++) {
      lines += P.lines(opts[i], m.optW, m.charW);
    }
    return lines;
  };

  /* Seconds this question deserves, before any mode-specific scaling. */
  P.readSeconds = function (prepared) {
    var seconds =
      THINK_BASE + P.load(prepared) / CHARS_PER_SEC + P.lineCount(prepared) * LINE_COST;
    return U.clamp(seconds, MIN_SECONDS, MAX_SECONDS);
  };

  /* The window a mode should actually give, in milliseconds.
     `scale` lets a mode be tighter or looser than baseline; `floor` keeps
     wave/streak pressure from ever squeezing below something readable. */
  P.budgetMs = function (prepared, scale, floor) {
    var seconds = P.readSeconds(prepared) * P.get().mult * (scale == null ? 1 : scale);
    return Math.max(floor == null ? MIN_SECONDS : floor, seconds) * 1000;
  };
})(window.NG || (window.NG = {}));
