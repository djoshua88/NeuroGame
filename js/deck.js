/* Item selection.

   Every mode draws through here so two things stay true everywhere:
   the material you are weakest at surfaces most often (spaced repetition
   priority), and the difficulty tracks how you are actually doing right now
   (flow). Options are shuffled at draw time, so replaying the same item never
   means "the answer was second last time". */
(function (NG) {
  'use strict';

  var U = NG.util;
  var D = (NG.deck = {});

  var all = [];
  var byDay = {};
  var byKind = {};
  var byId = {};
  var withNode = [];
  var ready = false;

  D.init = function (data) {
    all = data.items || [];
    byDay = {};
    byKind = {};
    byId = {};
    withNode = [];
    for (var i = 0; i < all.length; i++) {
      var it = all[i];
      (byDay[it.d] || (byDay[it.d] = [])).push(it);
      (byKind[it.k] || (byKind[it.k] = [])).push(it);
      byId[it.id] = it;
      if (it.node) withNode.push(it);
    }
    ready = true;
    return D;
  };

  D.all = function () {
    return all;
  };
  D.ready = function () {
    return ready;
  };
  D.forDay = function (day) {
    return byDay[day] || [];
  };
  D.forKind = function (kind) {
    return byKind[kind] || [];
  };
  D.mappable = function () {
    return withNode;
  };
  /* Indexed, not scanned: the drawer calls this inside its scoring loop for
     every candidate, so a linear search here costs ~10^6 comparisons per
     drawn item and shows up as frame drops mid-run. */
  D.byId = function (id) {
    return byId[id] || null;
  };

  /* Build a candidate pool. `days` null = the whole guide. */
  D.pool = function (opts) {
    var o = opts || {};
    var source = all;
    if (o.node) source = withNode;
    var out = [];
    for (var i = 0; i < source.length; i++) {
      var it = source[i];
      if (o.days && o.days.indexOf(it.d) === -1) continue;
      if (o.kinds && o.kinds.indexOf(it.k) === -1) continue;
      if (o.maxTier && it.tier > o.maxTier) continue;
      if (o.minTier && it.tier < o.minTier) continue;
      if (o.maxOptions && it.o.length > o.maxOptions) continue;
      out.push(it);
    }
    return out;
  };

  /* A Drawer keeps per-run state: what has already been served, and a running
     read on how the player is doing so the tier band can follow them. */
  function Drawer(opts) {
    var o = opts || {};
    this.opts = o;
    this.rand = o.seed ? U.rng(o.seed) : Math.random;
    this.pool = D.pool(o);
    this.used = {};
    this.recent = [];
    this.skill = o.startSkill == null ? 0.5 : o.startSkill; // 0..1
    this.window = [];
    if (!this.pool.length) this.pool = D.pool({ maxOptions: o.maxOptions });
  }

  /* Difficulty band that follows performance. Struggling players get short,
     snap-decision items; players on a tear get the long reasoning ones. */
  Drawer.prototype.band = function () {
    var s = this.skill;
    if (s < 0.35) return { min: 1, max: 2 };
    if (s < 0.55) return { min: 1, max: 3 };
    if (s < 0.75) return { min: 2, max: 3 };
    if (s < 0.9) return { min: 2, max: 4 };
    return { min: 2, max: 5 };
  };

  Drawer.prototype.report = function (correct) {
    this.window.push(correct ? 1 : 0);
    if (this.window.length > 8) this.window.shift();
    var sum = 0;
    for (var i = 0; i < this.window.length; i++) sum += this.window[i];
    var acc = sum / this.window.length;
    // Ease toward observed accuracy rather than snapping, so one unlucky miss
    // does not drop the player two tiers.
    this.skill = U.lerp(this.skill, acc, 0.34);
  };

  Drawer.prototype.remaining = function () {
    return this.pool.length - Object.keys(this.used).length;
  };

  Drawer.prototype.next = function () {
    if (!this.pool.length) return null;
    if (this.remaining() <= 0) this.used = {}; // wrap around rather than stall

    var band = this.band();
    var best = null;
    var bestScore = -Infinity;
    var tries = Math.min(this.pool.length, 48);

    for (var i = 0; i < tries; i++) {
      var cand = this.pool[Math.floor(this.rand() * this.pool.length)];
      if (this.used[cand.id]) continue;
      if (this.recent.indexOf(cand.id) !== -1) continue;

      var score = NG.srs.priority(cand);
      // Tier fit: inside the band is free, outside costs.
      if (cand.tier < band.min) score -= (band.min - cand.tier) * 0.35;
      if (cand.tier > band.max) score -= (cand.tier - band.max) * 0.55;
      // Spread the run across the guide instead of hammering one chapter.
      var dayHits = 0;
      for (var r = 0; r < this.recent.length; r++) {
        var prev = D.byId(this.recent[r]);
        if (prev && prev.d === cand.d) dayHits++;
      }
      score -= dayHits * 0.22;
      score += this.rand() * 0.3;

      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
    }

    if (!best) {
      for (var j = 0; j < this.pool.length; j++) {
        if (!this.used[this.pool[j].id]) {
          best = this.pool[j];
          break;
        }
      }
    }
    if (!best) best = this.pool[Math.floor(this.rand() * this.pool.length)];

    this.used[best.id] = true;
    this.recent.push(best.id);
    if (this.recent.length > 12) this.recent.shift();
    return D.prepare(best, this.rand);
  };

  /* Freeze one playable instance: options shuffled, correct index resolved. */
  D.prepare = function (item, rand) {
    var r = rand || Math.random;
    var pairs = item.o.map(function (text, i) {
      return { text: text, correct: i === item.a };
    });
    var shuffled = U.shuffle(pairs, r);
    var correct = 0;
    for (var i = 0; i < shuffled.length; i++) if (shuffled[i].correct) correct = i;
    return {
      item: item,
      id: item.id,
      kind: item.k,
      day: item.d,
      topic: item.t,
      section: item.s,
      blueprint: item.g,
      lead: item.lead,
      stem: item.q,
      why: item.why,
      tier: item.tier,
      node: item.node || null,
      options: shuffled.map(function (p) {
        return p.text;
      }),
      correct: correct,
      answer: item.o[item.a]
    };
  };

  D.drawer = function (opts) {
    return new Drawer(opts);
  };

  /* Days that most need work: low mastery first, then never-touched. */
  D.weakDays = function (limit) {
    var mastery = NG.srs.dayMastery(all);
    var rows = [];
    for (var d in mastery) rows.push({ day: +d, m: mastery[d].mastery, seen: mastery[d].seen });
    rows.sort(function (a, b) {
      return a.m - b.m || a.seen - b.seen;
    });
    return rows.slice(0, limit || 5);
  };

  D.Drawer = Drawer;
})(window.NG || (window.NG = {}));
