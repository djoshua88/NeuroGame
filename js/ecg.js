/* The vitals strip along the bottom of the cabinet.

   It runs on every screen, not just in a game, because the fiction is that the
   machine is always monitoring something - and a dead strip at the bottom of a
   CRT reads as broken hardware rather than as an idle menu.

   The trace is drawn as a persistent sweep: the beam advances a few pixels a
   frame and erases just ahead of itself, which is how a real monitor behaves
   and is also far cheaper than redrawing a full waveform every frame. */
(function (NG) {
  'use strict';

  var E = (NG.ecg = {});

  var canvas = null;
  var ctx = null;
  var dpr = 1;
  var x = 0;
  var raf = null;
  var last = 0;

  /* One PQRST cycle as offsets from the baseline, in units of half the strip
     height. Sampled by position within the beat rather than by time, so the
     trace stretches and squashes with the rate instead of losing its shape. */
  function beat(u) {
    if (u < 0.08) return 0.16 * Math.sin((u / 0.08) * Math.PI);        // P
    if (u < 0.12) return 0;
    if (u < 0.15) return -0.22 * ((u - 0.12) / 0.03);                  // Q
    if (u < 0.19) return -0.22 + 1.22 * ((u - 0.15) / 0.04);           // R up
    if (u < 0.24) return 1.0 - 1.42 * ((u - 0.19) / 0.05);             // S down
    if (u < 0.3) return -0.42 + 0.42 * ((u - 0.24) / 0.06);            // back
    if (u < 0.52) return 0.3 * Math.sin(((u - 0.3) / 0.22) * Math.PI); // T
    return 0;
  }

  var rate = 1;          // beats per strip-second, scaled by the caller
  var amp = 1;           // 0 flatlines the trace
  var colour = '#3ef080';

  /* Modes push the patient's state here: Code Neuro drives it from the boss's
     vitals, Triage Rush speeds it up with the wave. */
  E.set = function (opts) {
    if (!opts) return;
    if (opts.rate != null) rate = Math.max(0.2, opts.rate);
    if (opts.amp != null) amp = Math.max(0, opts.amp);
    if (opts.colour) colour = opts.colour;
  };

  E.reset = function () {
    rate = 1;
    amp = 1;
    colour = '#3ef080';
  };

  function size() {
    var rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    x = 0;
  }

  function frame(now) {
    var dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    var w = canvas.width / dpr;
    var h = canvas.height / dpr;
    var mid = h / 2;
    var speed = 215 * rate;
    var prevX = x;
    x += speed * dt;

    // erase the slice about to be drawn, plus a lead-in gap so the beam has a
    // visible head rather than closing the loop on itself
    ctx.clearRect(prevX, 0, x - prevX + 14, h);

    ctx.strokeStyle = colour;
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.shadowColor = colour;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    var beatPx = 240 / rate;
    for (var px = prevX; px <= x; px += 1) {
      var u = (px % beatPx) / beatPx;
      var y = mid - beat(u) * (h * 0.34) * amp;
      if (px === prevX) ctx.moveTo(px, y);
      else ctx.lineTo(px, y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    if (x >= w) {
      ctx.clearRect(0, 0, w, h);
      x = 0;
    }
    raf = requestAnimationFrame(frame);
  }

  E.start = function () {
    canvas = document.getElementById('ecg-canvas');
    if (!canvas || raf) return;
    ctx = canvas.getContext('2d');
    size();
    last = performance.now();
    NG.util.on(window, 'resize', size);
    raf = requestAnimationFrame(frame);
  };
})(window.NG || (window.NG = {}));
