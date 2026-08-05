/* The clickable neuraxis: geometry, drawing and hit-testing.

   Deliberately a schematic rather than an anatomical drawing. The player has
   to find a target in under three seconds while a timer drains, so the shapes
   are stylised and the hit areas are generous discs - legibility beats
   realism. Layout is authored in a fixed 1200x760 space and scaled to fit
   whatever canvas it is handed. */
(function (NG) {
  'use strict';

  var U = NG.util;
  var FX = NG.fx;
  var N = (NG.neuraxis = {});

  var MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace';
  var SANS = 'system-ui, -apple-system, Segoe UI, sans-serif';

  var VW = 1200;
  var VH = 760;

  /* Positions are hand-tuned so no two hit discs overlap and no two labels
     collide: `lo` moves a label above or left of its disc instead of below it
     (the brainstem segments stack vertically, so their labels have to go to
     the side), and `disp` is a short label that fits (the full `label` is what
     the verdict text says). */
  var NODES = [
    { id: 'frontal', short: 'FR', label: 'Frontal lobe', disp: 'Frontal', x: 285, y: 160, r: 58, g: 'cortex' },
    { id: 'parietal', short: 'PA', label: 'Parietal lobe', disp: 'Parietal', x: 470, y: 105, r: 52, g: 'cortex', lo: 'above' },
    { id: 'occipital', short: 'OC', label: 'Occipital lobe', disp: 'Occipital', x: 700, y: 150, r: 52, g: 'cortex', lo: 'above' },
    { id: 'temporal', short: 'TE', label: 'Temporal lobe', disp: 'Temporal', x: 330, y: 355, r: 50, g: 'cortex' },
    { id: 'basal-ganglia', short: 'BG', label: 'Basal ganglia', disp: 'Basal ganglia', x: 388, y: 258, r: 34, g: 'deep', lo: 'left' },
    { id: 'white-matter', short: 'IC', label: 'White matter / internal capsule', disp: 'Internal capsule', x: 486, y: 232, r: 34, g: 'deep', lo: 'above' },
    { id: 'thalamus', short: 'TH', label: 'Thalamus', disp: 'Thalamus', x: 578, y: 262, r: 34, g: 'deep', lo: 'above' },
    { id: 'optic', short: 'CN2', label: 'Visual pathway', disp: 'Visual pathway', x: 152, y: 300, r: 42, g: 'special' },
    { id: 'midbrain', short: 'MB', label: 'Midbrain', disp: 'Midbrain', x: 665, y: 310, r: 36, g: 'stem', lo: 'left' },
    { id: 'pons', short: 'PO', label: 'Pons', disp: 'Pons', x: 666, y: 388, r: 38, g: 'stem', lo: 'left' },
    { id: 'medulla', short: 'MD', label: 'Medulla', disp: 'Medulla', x: 676, y: 466, r: 36, g: 'stem', lo: 'left' },
    { id: 'cerebellum', short: 'CB', label: 'Cerebellum', disp: 'Cerebellum', x: 835, y: 372, r: 54, g: 'special' },
    { id: 'spinal-cord', short: 'SC', label: 'Spinal cord', disp: 'Spinal cord', x: 690, y: 570, r: 46, g: 'cord', lo: 'left' },
    { id: 'nerve', short: 'PN', label: 'Root / plexus / peripheral nerve', disp: 'Root · plexus · nerve', x: 852, y: 610, r: 46, g: 'periph' },
    { id: 'nmj', short: 'NMJ', label: 'Neuromuscular junction', disp: 'NMJ', x: 985, y: 645, r: 38, g: 'periph' },
    { id: 'muscle', short: 'MU', label: 'Muscle', disp: 'Muscle', x: 1085, y: 655, r: 40, g: 'periph' },
    { id: 'diffuse', short: 'DIF', label: 'Diffuse / multifocal', disp: 'Diffuse · multifocal', x: 180, y: 570, r: 54, g: 'diffuse' }
  ];

  /* One warm family, separated by value rather than by hue: an anatomical
     plate printed in copper inks, not a set of neon category colours. */
  var GROUP_COLOR = {
    cortex: '#e8b26a',
    deep: '#c98f5a',
    stem: '#ffab2e',
    special: '#a8b98a',
    cord: '#d9a86a',
    periph: '#c98276',
    diffuse: '#8d8272'
  };

  N.NODES = NODES;
  N.byId = function (id) {
    for (var i = 0; i < NODES.length; i++) if (NODES[i].id === id) return NODES[i];
    return null;
  };
  N.label = function (id) {
    var n = N.byId(id);
    return n ? n.label : id;
  };

  /* Fit the 1200x760 authoring space into the canvas, preserving aspect. */
  N.layout = function (stage, pad) {
    var p = pad == null ? 18 : pad;
    var scale = Math.min((stage.w - p * 2) / VW, (stage.h - p * 2) / VH);
    return {
      scale: scale,
      ox: (stage.w - VW * scale) / 2,
      oy: (stage.h - VH * scale) / 2,
      x: function (vx) {
        return this.ox + vx * this.scale;
      },
      y: function (vy) {
        return this.oy + vy * this.scale;
      },
      r: function (vr) {
        return vr * this.scale;
      }
    };
  };

  N.hitTest = function (layout, px, py) {
    var best = null;
    var bestD = Infinity;
    for (var i = 0; i < NODES.length; i++) {
      var n = NODES[i];
      var dx = px - layout.x(n.x);
      var dy = py - layout.y(n.y);
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d <= layout.r(n.r) && d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  };

  N.center = function (layout, id) {
    var n = N.byId(id);
    if (!n) return { x: layout.x(VW / 2), y: layout.y(VH / 2) };
    return { x: layout.x(n.x), y: layout.y(n.y) };
  };

  // ---- silhouette ------------------------------------------------------

  /* Ellipses rather than hand-tuned beziers: predictable, and guaranteed to
     actually contain the nodes they are supposed to sit behind. */
  function ellipse(ctx, L, cx, cy, rx, ry, rot) {
    ctx.beginPath();
    ctx.ellipse(L.x(cx), L.y(cy), L.r(rx), L.r(ry), rot || 0, 0, Math.PI * 2);
  }

  function brainstemPath(ctx, L) {
    var x = function (v) {
      return L.x(v);
    };
    var y = function (v) {
      return L.y(v);
    };
    // Tapering column from under the thalamus to the cervical cord.
    ctx.beginPath();
    ctx.moveTo(x(612), y(280));
    ctx.bezierCurveTo(x(690), y(286), x(700), y(330), x(698), y(372));
    ctx.lineTo(x(712), y(500));
    ctx.lineTo(x(716), y(620));
    ctx.lineTo(x(664), y(620));
    ctx.lineTo(x(660), y(500));
    ctx.lineTo(x(628), y(372));
    ctx.bezierCurveTo(x(620), y(330), x(606), y(300), x(612), y(280));
    ctx.closePath();
  }

  /* opts: {hover, correct, wrong, reveal, pulse, dim, showLabels} */
  N.draw = function (ctx, stage, L, opts) {
    var o = opts || {};
    var t = stage.time;

    ctx.save();
    ctx.lineJoin = 'round';

    // ---- cerebrum
    ctx.fillStyle = 'rgba(237,227,206,0.045)';
    ctx.strokeStyle = 'rgba(192,130,74,0.5)';
    ctx.lineWidth = Math.max(1, L.r(2.4));
    ellipse(ctx, L, 480, 195, 320, 150);
    ctx.fill();
    ctx.stroke();

    // temporal lobe, slung under the sylvian fissure
    ellipse(ctx, L, 340, 350, 130, 68, -0.18);
    ctx.fill();
    ctx.stroke();

    // central sulcus: the frontal/parietal boundary
    ctx.strokeStyle = 'rgba(192,130,74,0.32)';
    ctx.lineWidth = Math.max(1, L.r(1.8));
    ctx.beginPath();
    ctx.moveTo(L.x(392), L.y(58));
    ctx.lineTo(L.x(352), L.y(232));
    ctx.stroke();

    // ---- brainstem
    ctx.fillStyle = 'rgba(255,171,46,0.07)';
    ctx.strokeStyle = 'rgba(255,171,46,0.42)';
    ctx.lineWidth = Math.max(1, L.r(2.2));
    brainstemPath(ctx, L);
    ctx.fill();
    ctx.stroke();

    // ---- cerebellum
    ctx.fillStyle = 'rgba(168,185,138,0.07)';
    ctx.strokeStyle = 'rgba(168,185,138,0.4)';
    ellipse(ctx, L, 838, 372, 92, 66);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(168,185,138,0.24)';
    ctx.lineWidth = Math.max(1, L.r(1.1));
    for (var f = 0; f < 5; f++) {
      ctx.beginPath();
      ctx.moveTo(L.x(762 + f * 4), L.y(332 + f * 21));
      ctx.lineTo(L.x(914 - f * 4), L.y(338 + f * 21));
      ctx.stroke();
    }

    // ---- cord segments below the medulla
    ctx.strokeStyle = 'rgba(217,168,106,0.32)';
    ctx.lineWidth = Math.max(1, L.r(1.5));
    for (var s = 0; s < 6; s++) {
      var sy = 512 + s * 22;
      ctx.beginPath();
      ctx.moveTo(L.x(664), L.y(sy));
      ctx.lineTo(L.x(714), L.y(sy));
      ctx.stroke();
    }

    // ---- visual pathway: eye -> chiasm -> back toward the occipital lobe
    ctx.strokeStyle = 'rgba(168,185,138,0.38)';
    ctx.lineWidth = Math.max(1, L.r(2));
    ctx.beginPath();
    ctx.arc(L.x(96), L.y(286), L.r(19), 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(L.x(114), L.y(292));
    ctx.lineTo(L.x(196), L.y(304));
    ctx.moveTo(L.x(194), L.y(300));
    ctx.bezierCurveTo(L.x(320), L.y(300), L.x(520), L.y(250), L.x(652), L.y(178));
    ctx.stroke();

    // ---- peripheral chain: cord -> nerve -> NMJ -> muscle
    ctx.strokeStyle = 'rgba(201,130,118,0.4)';
    ctx.lineWidth = Math.max(1, L.r(2.4));
    ctx.beginPath();
    ctx.moveTo(L.x(730), L.y(582));
    ctx.lineTo(L.x(808), L.y(600));
    ctx.moveTo(L.x(896), L.y(622));
    ctx.lineTo(L.x(948), L.y(636));
    ctx.moveTo(L.x(1022), L.y(650));
    ctx.lineTo(L.x(1046), L.y(653));
    ctx.stroke();

    // ---- nodes (discs first, every label afterwards so nothing covers text)
    var labelJobs = [];
    for (var i = 0; i < NODES.length; i++) {
      var n = NODES[i];
      var cx = L.x(n.x);
      var cy = L.y(n.y);
      var r = L.r(n.r);
      var base = GROUP_COLOR[n.g] || '#8aa0b8';

      var isHover = o.hover === n.id;
      var isCorrect = o.correct === n.id;
      var isWrong = o.wrong === n.id;
      var isReveal = o.reveal === n.id;
      var hot = isCorrect || isWrong || isReveal;

      var fill = 'rgba(16,25,23,0.9)';
      var stroke = base;
      var width = 2;

      if (isCorrect || isReveal) {
        fill = 'rgba(255,171,46,0.26)';
        stroke = FX.PALETTE.trace;
        width = 3.4;
      } else if (isWrong) {
        fill = 'rgba(214,59,49,0.28)';
        stroke = FX.PALETTE.bad;
        width = 3.4;
      } else if (isHover) {
        fill = 'rgba(237,227,206,0.14)';
        width = 3;
      }

      ctx.globalAlpha = o.dim && !hot ? 0.45 : 1;

      if (isReveal || isCorrect) {
        var pulse = 0.5 + 0.5 * Math.sin(t * 7);
        ctx.beginPath();
        ctx.arc(cx, cy, r * (1.08 + pulse * 0.18), 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,171,46,' + (0.18 + pulse * 0.34) + ')';
        ctx.lineWidth = Math.max(1, L.r(2));
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      if (n.g === 'diffuse') ctx.setLineDash([L.r(7), L.r(5)]);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = Math.max(1.2, L.r(width));
      ctx.stroke();
      ctx.setLineDash([]);

      var codeSize = Math.max(9, L.r(18));
      ctx.fillStyle = hot ? stroke : base;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 ' + codeSize + 'px ' + MONO;
      ctx.fillText(n.short, cx, cy);
      ctx.globalAlpha = 1;

      if (o.showLabels) {
        labelJobs.push({
          text: n.disp || n.label,
          x: n.lo === 'left' ? cx - r - L.r(9) : cx,
          y: n.lo === 'above' ? cy - r - L.r(9) : n.lo === 'left' ? cy : cy + r + L.r(9),
          place: n.lo || 'below',
          hot: hot || isHover,
          color: hot ? stroke : null
        });
      }
    }

    // ---- labels
    var labelSize = Math.max(8.5, L.r(13));
    ctx.font = '600 ' + labelSize + 'px ' + SANS;
    var padX = labelSize * 0.42;
    var padY = labelSize * 0.28;
    for (var j = 0; j < labelJobs.length; j++) {
      var job = labelJobs[j];
      var wpx = ctx.measureText(job.text).width;
      var boxX, boxY;
      if (job.place === 'left') {
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        boxX = job.x - wpx - padX;
        boxY = job.y - labelSize / 2 - padY;
      } else if (job.place === 'above') {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        boxX = job.x - wpx / 2 - padX;
        boxY = job.y - labelSize - padY;
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        boxX = job.x - wpx / 2 - padX;
        boxY = job.y - padY;
      }
      // A dark plate keeps the label readable wherever it lands.
      ctx.fillStyle = 'rgba(16,25,23,0.82)';
      FX.roundRect(ctx, boxX, boxY, wpx + padX * 2, labelSize + padY * 2, labelSize * 0.3);
      ctx.fill();
      ctx.fillStyle = job.color || (job.hot ? FX.PALETTE.ink : 'rgba(237,227,206,0.76)');
      ctx.fillText(job.text, job.x, job.y);
    }

    ctx.restore();
  };

  /* Which nodes actually have items, so a run never asks for an empty target. */
  N.activeNodes = function (items) {
    var seen = {};
    for (var i = 0; i < items.length; i++) if (items[i].node) seen[items[i].node] = true;
    return NODES.filter(function (n) {
      return seen[n.id];
    });
  };
})(window.NG || (window.NG = {}));
