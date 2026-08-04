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

  var MIN_SECONDS = 5;
  var MAX_SECONDS = 26;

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

  /* Seconds this question deserves, before any mode-specific scaling. */
  P.readSeconds = function (prepared) {
    return U.clamp(THINK_BASE + P.load(prepared) / CHARS_PER_SEC, MIN_SECONDS, MAX_SECONDS);
  };

  /* The window a mode should actually give, in milliseconds.
     `scale` lets a mode be tighter or looser than baseline; `floor` keeps
     wave/streak pressure from ever squeezing below something readable. */
  P.budgetMs = function (prepared, scale, floor) {
    var seconds = P.readSeconds(prepared) * P.get().mult * (scale == null ? 1 : scale);
    return Math.max(floor == null ? MIN_SECONDS : floor, seconds) * 1000;
  };
})(window.NG || (window.NG = {}));
