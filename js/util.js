/* Small shared helpers. Everything hangs off window.NG so the game runs as
   plain <script> tags from file:// with no bundler and no server. */
(function (NG) {
  'use strict';

  var U = (NG.util = {});

  // ---- DOM -------------------------------------------------------------
  U.el = function (tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };

  U.$ = function (sel, root) {
    return (root || document).querySelector(sel);
  };

  U.clear = function (node) {
    while (node.firstChild) node.removeChild(node.firstChild);
    return node;
  };

  U.on = function (node, evt, fn, opts) {
    node.addEventListener(evt, fn, opts || false);
    return function () {
      node.removeEventListener(evt, fn, opts || false);
    };
  };

  // ---- math ------------------------------------------------------------
  U.clamp = function (v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  };

  U.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  U.easeOut = function (t) {
    return 1 - Math.pow(1 - t, 3);
  };

  U.easeInOut = function (t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };

  // ---- deterministic RNG ----------------------------------------------
  // Seeded so a shared challenge code replays the same run for someone else.
  U.rng = function (seed) {
    var s = seed >>> 0 || 1;
    return function () {
      s ^= s << 13;
      s >>>= 0;
      s ^= s >> 17;
      s ^= s << 5;
      s >>>= 0;
      return s / 4294967296;
    };
  };

  U.hashString = function (str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };

  U.shuffle = function (arr, rand) {
    var r = rand || Math.random;
    var out = arr.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = out[i];
      out[i] = out[j];
      out[j] = t;
    }
    return out;
  };

  U.pick = function (arr, rand) {
    return arr[Math.floor((rand || Math.random)() * arr.length)];
  };

  // ---- formatting ------------------------------------------------------
  U.pad2 = function (n) {
    return (n < 10 ? '0' : '') + n;
  };

  U.commas = function (n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  };

  U.pct = function (n) {
    return Math.round(n * 100) + '%';
  };

  U.plural = function (n, one, many) {
    return n + ' ' + (n === 1 ? one : many || one + 's');
  };

  // Days are stored as "August 3, 2026" in the source guide.
  U.parseGuideDate = function (str) {
    var d = new Date(str + ' 00:00:00');
    return isNaN(d.getTime()) ? null : d;
  };

  U.daysBetween = function (a, b) {
    return Math.round((b - a) / 86400000);
  };

  U.todayStamp = function () {
    var d = new Date();
    return d.getFullYear() + '-' + U.pad2(d.getMonth() + 1) + '-' + U.pad2(d.getDate());
  };
})(window.NG || (window.NG = {}));
