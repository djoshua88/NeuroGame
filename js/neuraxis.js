/* The clickable neuraxis, in three dimensions.

   Still a schematic rather than an anatomical model: you have to find a target
   in a few seconds while a timer drains, so the structures are stylised
   ellipsoids and tapered tubes, and the hit areas are generous spheres.
   Legibility beats realism.

   It is a wireframe, and that is load-bearing rather than a style choice. Half
   the sites a neurologist localises to - basal ganglia, internal capsule,
   thalamus - are *inside* the brain. A shaded solid would hide them and the
   mode would have to cheat by painting them on top, which is what the flat
   version did. Through a wireframe they are simply deep, which is the truth.

   No renderer library: a few hundred lines of projection and painter's-order
   drawing on the same 2D canvas as everything else, so the game stays one file
   with no dependencies.

   Two rules keep the 3D from making the game harder in ways that have nothing
   to do with neurology:

     1. **The view is dead still while you are answering.** A moving target is
        a dexterity test, not a localisation test. It only turns during the
        verdict, when there is nothing to click.
     2. **Every question starts from the same view.** Whatever you rotated it
        to, it eases home before the next finding appears, so no two questions
        are asked from different angles. */
(function (NG) {
  'use strict';

  var U = NG.util;
  var FX = NG.fx;
  var N = (NG.neuraxis = {});

  var MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace';

  /* World space, roughly in millimetres, centred on the brain:
       x  anterior (-)  ->  posterior (+)
       y  superior (-)  ->  inferior  (+)
       z  left     (-)  ->  right     (+), right being toward the viewer */

  var HOME = { yaw: -0.62, pitch: 0.2 };
  /* A pinhole at CAM_DIST in front of the model. The first version divided by
     FOCAL + CAM_DIST + z, which carries an extra focal length and halves the
     model at the centre of the view - the whole neuraxis came out a sixth of
     the canvas no matter what the fit said. */
  var CAM_DIST = 820;
  var FOCAL = 820;

  /* `frame` is the part of the stage the model may occupy, in fractions of the
     stage. It is the whole thing while you are answering, and shrinks to
     whatever the explanation leaves once a verdict is up. */
  var FULL = { x: 0, y: 0, w: 1, h: 1 };
  var cam = {
    yaw: HOME.yaw, pitch: HOME.pitch, spin: 0,
    frame: { x: 0, y: 0, w: 1, h: 1 },
    frameTo: { x: 0, y: 0, w: 1, h: 1 }
  };

  /* Sites keep the identity the item generator uses; what is new is `p`, the
     anatomical point in world space, and `rw`, the hit radius around it. */
  var NODES = [
    { id: 'frontal', short: 'FR', label: 'Frontal lobe', disp: 'Frontal', p: [-56, -30, 26], rw: 20, g: 'cortex' },
    { id: 'parietal', short: 'PA', label: 'Parietal lobe', disp: 'Parietal', p: [30, -50, 24], rw: 19, g: 'cortex' },
    { id: 'occipital', short: 'OC', label: 'Occipital lobe', disp: 'Occipital', p: [74, -12, 16], rw: 18, g: 'cortex' },
    { id: 'temporal', short: 'TE', label: 'Temporal lobe', disp: 'Temporal', p: [-16, 44, 54], rw: 18, g: 'cortex' },
    /* The deep trio sit closer together in a real brain than this. They are
       spread and shrunk because three overlapping discs are three things you
       cannot tell apart, and the point of drawing them at all is that you can
       pick one - the ordering (ganglia anterior, capsule between, thalamus
       posterior) is what carries the anatomy here. */
    { id: 'basal-ganglia', short: 'BG', label: 'Basal ganglia', disp: 'Basal ganglia', p: [-30, 2, 22], rw: 10, g: 'deep' },
    { id: 'white-matter', short: 'IC', label: 'White matter / internal capsule', disp: 'Internal capsule', p: [2, -2, 14], rw: 10, g: 'deep' },
    { id: 'thalamus', short: 'TH', label: 'Thalamus', disp: 'Thalamus', p: [32, 8, 4], rw: 10, g: 'deep' },
    { id: 'optic', short: 'CN2', label: 'Visual pathway', disp: 'Visual pathway', p: [-104, 22, 22], rw: 15, g: 'special' },
    { id: 'midbrain', short: 'MB', label: 'Midbrain', disp: 'Midbrain', p: [22, 36, 0], rw: 12, g: 'stem' },
    { id: 'pons', short: 'PO', label: 'Pons', disp: 'Pons', p: [24, 66, 0], rw: 13, g: 'stem' },
    { id: 'medulla', short: 'MD', label: 'Medulla', disp: 'Medulla', p: [26, 96, 0], rw: 12, g: 'stem' },
    { id: 'cerebellum', short: 'CB', label: 'Cerebellum', disp: 'Cerebellum', p: [86, 58, 36], rw: 17, g: 'special' },
    { id: 'spinal-cord', short: 'SC', label: 'Spinal cord', disp: 'Spinal cord', p: [30, 150, 0], rw: 14, g: 'cord' },
    /* The peripheral chain is stretched sideways rather than downward. It has
       to separate into four clickable links, and the stage is far wider than
       it is tall, so sideways is where the room is. */
    { id: 'nerve', short: 'PN', label: 'Root / plexus / peripheral nerve', disp: 'Nerve · plexus', p: [94, 194, 46], rw: 13, g: 'periph' },
    { id: 'nmj', short: 'NMJ', label: 'Neuromuscular junction', disp: 'NMJ', p: [148, 218, 66], rw: 11, g: 'periph' },
    { id: 'muscle', short: 'MU', label: 'Muscle', disp: 'Muscle', p: [198, 240, 82], rw: 12, g: 'periph' },
    /* Not a place, so it does not sit on the anatomy: it floats clear of the
       neuraxis and is drawn dashed, which is how the flat version said the
       same thing. */
    { id: 'diffuse', short: 'DIF', label: 'Diffuse / multifocal', disp: 'Diffuse', p: [-118, 150, 40], rw: 19, g: 'diffuse' }
  ];

  /* One warm family, separated by value rather than by hue: an anatomical
     plate printed in copper inks, not a set of neon category colours. */
  var GROUP_COLOR = {
    cortex: '#ffcf72',
    deep: '#e09a1f',
    stem: '#ffb326',
    special: '#3ef080',
    cord: '#ffc451',
    periph: '#ff8b82',
    diffuse: '#72a893'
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

  // ---- geometry ---------------------------------------------------------

  /* A parametric ellipsoid as a set of world-space polylines: rings of
     constant latitude plus meridians. Rings alone read as a stack of hoops;
     meridians alone read as a cage. Both together read as a surface. */
  function ellipsoid(c, r, lat, lon, seg) {
    var lines = [];
    var i, j, u, v, ring;
    for (i = 1; i < lat; i++) {
      v = (i / lat) * Math.PI;
      ring = [];
      for (j = 0; j <= seg; j++) {
        u = (j / seg) * Math.PI * 2;
        ring.push([
          c[0] + r[0] * Math.sin(v) * Math.cos(u),
          c[1] + r[1] * Math.cos(v),
          c[2] + r[2] * Math.sin(v) * Math.sin(u)
        ]);
      }
      lines.push(ring);
    }
    for (j = 0; j < lon; j++) {
      u = (j / lon) * Math.PI * 2;
      ring = [];
      for (i = 0; i <= seg; i++) {
        v = (i / seg) * Math.PI;
        ring.push([
          c[0] + r[0] * Math.sin(v) * Math.cos(u),
          c[1] + r[1] * Math.cos(v),
          c[2] + r[2] * Math.sin(v) * Math.sin(u)
        ]);
      }
      lines.push(ring);
    }
    return lines;
  }

  /* A tapering tube down a spine of [point, radius] waypoints: the brainstem
     and cord in one primitive. */
  function tube(spine, seg, ribs) {
    var lines = [];
    var i, j, a, ring;
    var rails = [];
    for (j = 0; j < seg; j++) rails.push([]);
    for (i = 0; i < spine.length; i++) {
      var p = spine[i][0];
      var rr = spine[i][1];
      ring = [];
      for (j = 0; j <= seg; j++) {
        a = (j / seg) * Math.PI * 2;
        var pt = [p[0] + Math.cos(a) * rr, p[1], p[2] + Math.sin(a) * rr];
        ring.push(pt);
        if (j < seg) rails[j].push(pt);
      }
      if (ribs || i === 0 || i === spine.length - 1 || i % 2 === 0) lines.push(ring);
    }
    for (j = 0; j < seg; j++) lines.push(rails[j]);
    return lines;
  }

  function polyline(pts) {
    return [pts];
  }

  /* The whole neuraxis, built once. Each part carries its own ink so the
     structures stay distinguishable when the wireframes overlap. */
  var PARTS = [
    { c: '62,240,128', a: 0.42, lines: ellipsoid([4, -26, 0], [86, 60, 70], 5, 8, 26) },   // cerebrum
    { c: '62,240,128', a: 0.34, lines: ellipsoid([-14, 40, 0], [62, 24, 62], 3, 6, 20) },  // temporal lobes
    { c: '38,240,240', a: 0.4, lines: ellipsoid([84, 58, 0], [46, 28, 58], 4, 7, 20) },    // cerebellum
    {
      c: '255,179,38', a: 0.46,
      lines: tube(
        [
          [[16, 16, 0], 24], [[20, 44, 0], 26], [[23, 72, 0], 22],
          [[25, 100, 0], 17], [[28, 128, 0], 14]
        ], 10, true
      )
    },
    {
      c: '255,196,81', a: 0.36,
      lines: tube([[[28, 128, 0], 14], [[30, 172, 0], 12], [[32, 216, 0], 11]], 8, true)
    },
    // the visual pathway: globe, nerve, chiasm, radiation to the occipital pole
    {
      c: '62,240,128', a: 0.42,
      lines: ellipsoid([-132, 24, 24], [16, 16, 16], 3, 4, 14)
        .concat(polyline([[-117, 24, 22], [-76, 24, 12], [-46, 26, 0]]))
        .concat(polyline([[-46, 26, 0], [-76, 24, -12], [-117, 24, -22]]))
        .concat(polyline([[-46, 26, 0], [0, 14, 16], [40, 0, 22], [70, -10, 18]]))
    },
    // the peripheral chain, running out of the cord toward the muscle
    {
      c: '255,139,130', a: 0.44,
      lines: polyline([[32, 168, 6], [94, 194, 46], [148, 218, 66], [198, 240, 82]])
    }
  ];

  // ---- camera -----------------------------------------------------------

  function rotate(p) {
    // about the model's own centre, so turning it does not also swing it
    // across the screen
    var px = p[0] - CENTRE[0];
    var py = p[1] - CENTRE[1];
    var pz = p[2] - CENTRE[2];
    var cy = Math.cos(cam.yaw);
    var sy = Math.sin(cam.yaw);
    var x1 = px * cy + pz * sy;
    var z1 = -px * sy + pz * cy;
    var cp = Math.cos(cam.pitch);
    var sp = Math.sin(cam.pitch);
    return [x1, py * cp - z1 * sp, py * sp + z1 * cp];
  }

  /* Drag to look around. The mode suppresses the click that would otherwise
     follow, so orbiting never locks in an answer by accident. */
  N.orbit = function (dx, dy) {
    cam.yaw += dx * 0.008;
    cam.pitch = U.clamp(cam.pitch + dy * 0.006, -0.85, 0.95);
  };

  /* Turn slowly. Used only while a verdict is up. */
  N.spin = function (on) {
    cam.spin = on ? 0.34 : 0;
  };

  /* Snap back to the view every question is asked from.

     Deliberately instant rather than eased. An eased return looked better and
     was quietly unfair: it took the best part of a second, the question timer
     was already running, and for that second the targets were sliding. A cut
     costs a little polish and buys a guarantee - by the time a finding is on
     screen, nothing on the model is moving. The smoke test asserts it. */
  N.home = function () {
    cam.yaw = HOME.yaw;
    cam.pitch = HOME.pitch;
    cam.frame = { x: FULL.x, y: FULL.y, w: FULL.w, h: FULL.h };
    cam.frameTo = { x: FULL.x, y: FULL.y, w: FULL.w, h: FULL.h };
    cam.spin = 0;
  };

  /* Get out from under the verdict panel, which is told how much room it has
     left. This has to shrink the model, not just slide it up: a complete
     explanation is tall - measured, about two thirds of the stage - and no
     amount of translation fits a full neuraxis into the third that is left.
     The first version raised it by a fixed twelve percent and six of the
     seventeen sites, the whole peripheral chain among them, stayed behind the
     panel, so the reveal named a region you could not see lit.

     Fair to ease, because by the time a panel exists there is nothing left to
     click. */
  N.frame = function (rect) {
    var r = rect || FULL;
    cam.frameTo = {
      x: U.clamp(r.x, 0, 0.78),
      y: U.clamp(r.y, 0, 0.78),
      w: U.clamp(r.w, 0.22, 1),
      h: U.clamp(r.h, 0.22, 1)
    };
  };

  function tick(dt) {
    var k = Math.min(1, dt * 5);
    cam.frame.x += (cam.frameTo.x - cam.frame.x) * k;
    cam.frame.y += (cam.frameTo.y - cam.frame.y) * k;
    cam.frame.w += (cam.frameTo.w - cam.frame.w) * k;
    cam.frame.h += (cam.frameTo.h - cam.frame.h) * k;
    if (cam.spin) {
      cam.yaw += cam.spin * dt;
    }
  }

  /* Every point in the model, gathered once so the view can be fitted to what
     is actually there. A first version fitted a hand-written world size and
     the brain came out a sixth of the canvas: the peripheral chain reaches far
     further than the brain does, so anything but a measured box gets it
     wrong. */
  var POINTS = (function () {
    var out = [];
    var i, j, k;
    for (i = 0; i < PARTS.length; i++) {
      for (j = 0; j < PARTS[i].lines.length; j++) {
        for (k = 0; k < PARTS[i].lines[j].length; k++) out.push(PARTS[i].lines[j][k]);
      }
    }
    // sites are spheres, so push their poles too
    for (i = 0; i < NODES.length; i++) {
      var n = NODES[i];
      out.push([n.p[0] - n.rw, n.p[1] - n.rw, n.p[2]]);
      out.push([n.p[0] + n.rw, n.p[1] + n.rw, n.p[2]]);
    }
    return out;
  })();

  var CENTRE = (function () {
    var lo = [Infinity, Infinity, Infinity];
    var hi = [-Infinity, -Infinity, -Infinity];
    for (var i = 0; i < POINTS.length; i++) {
      for (var k = 0; k < 3; k++) {
        if (POINTS[i][k] < lo[k]) lo[k] = POINTS[i][k];
        if (POINTS[i][k] > hi[k]) hi[k] = POINTS[i][k];
      }
    }
    return [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  })();

  /* The projected half-extents at the view every question is asked from.
     Fitting the home view rather than a rotation-proof box is deliberate: home
     is the only angle that matters for aiming, and a box big enough for every
     possible rotation leaves the model swimming in empty canvas. The margin
     covers the turn during a verdict. */
  var FIT = (function () {
    var maxX = 0;
    var maxY = 0;
    for (var i = 0; i < POINTS.length; i++) {
      var r = rotate(POINTS[i]);
      var d = FOCAL / (CAM_DIST + r[2]);
      maxX = Math.max(maxX, Math.abs(r[0] * d));
      maxY = Math.max(maxY, Math.abs(r[1] * d));
    }
    return { w: maxX * 1.08, h: maxY * 1.08 };
  })();

  /* Build the projector for this frame and pre-project every site, so
     hit-testing and the effect anchors are a lookup rather than a re-rotation
     of the whole model. */
  N.layout = function (stage, pad) {
    var p = pad == null ? 24 : pad;
    var box = {
      x: cam.frame.x * stage.w,
      y: cam.frame.y * stage.h,
      w: cam.frame.w * stage.w,
      h: cam.frame.h * stage.h
    };
    var scale = Math.min((box.w - p * 2) / (FIT.w * 2), (box.h - p * 2) / (FIT.h * 2));
    var cx = box.x + box.w / 2;
    var cy = box.y + box.h / 2;

    var L = {
      scale: scale,
      box: box,
      project: function (world) {
        var r = rotate(world);
        var d = FOCAL / (CAM_DIST + r[2]);
        return { x: cx + r[0] * d * scale, y: cy + r[1] * d * scale, z: r[2], s: d * scale };
      },
      sites: {}
    };
    for (var i = 0; i < NODES.length; i++) {
      var n = NODES[i];
      var pr = L.project(n.p);
      pr.r = n.rw * pr.s;
      L.sites[n.id] = pr;
    }
    return L;
  };

  /* Nearest site under the pointer, nearest to the camera first when two
     overlap on screen - which is what "the one you can see" means. */
  N.hitTest = function (L, px, py) {
    if (!L || !L.sites) return null;
    var best = null;
    var bestZ = Infinity;
    for (var i = 0; i < NODES.length; i++) {
      var n = NODES[i];
      var s = L.sites[n.id];
      if (!s) continue;
      var dx = px - s.x;
      var dy = py - s.y;
      if (dx * dx + dy * dy <= s.r * s.r && s.z < bestZ) {
        bestZ = s.z;
        best = n;
      }
    }
    return best;
  };

  N.center = function (L, id) {
    var s = L && L.sites ? L.sites[id] : null;
    if (!s) return { x: 0, y: 0 };
    return { x: s.x, y: s.y };
  };

  // ---- drawing ----------------------------------------------------------

  /* Depth cue. Far geometry is dimmer, which is the only thing telling the eye
     that a wireframe has a front and a back. */
  function nearness(z) {
    return U.clamp(0.62 - z / 420, 0.14, 1);
  }

  function drawParts(ctx, L) {
    for (var i = 0; i < PARTS.length; i++) {
      var part = PARTS[i];
      for (var j = 0; j < part.lines.length; j++) {
        var line = part.lines[j];
        var k;
        // Split at the horizon so a ring that wraps around the back fades
        // across its own length instead of all at once.
        for (k = 0; k < line.length - 1; k++) {
          var a = L.project(line[k]);
          var b = L.project(line[k + 1]);
          var n = nearness((a.z + b.z) / 2);
          ctx.strokeStyle = 'rgba(' + part.c + ',' + (part.a * n).toFixed(3) + ')';
          ctx.lineWidth = Math.max(0.5, 1.5 * L.scale * (0.5 + n * 0.8));
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }
  }

  /* Labels in two columns, the way an anatomical plate does it.

     Seventeen names on a model you can turn will collide at some angle no
     matter where they are authored, and dropping the ones that do not fit is
     not an option: you cannot pick "internal capsule" if the game never tells
     you which sphere that is.

     The obvious answer - let each name search outward from its own site for a
     free gap - was the first one here, and it was measurably bad. Eight of the
     seventeen ended up nearer some *other* site than their own, so the drawing
     confidently mislabelled itself: "Frontal" sat against the parietal disc,
     "Pons" against the cerebellum. A leader line is not enough to undo that,
     because the eye reads proximity first.

     So the names do not compete for gaps in the model at all. They go in a
     column down each side, clear of the anatomy, ordered by height and joined
     to their sites by leaders. Ambiguity is then impossible by construction -
     no label is ever beside a disc it does not belong to - and it costs
     nothing, because the stage is a wide frame around a narrow column of
     anatomy and those gutters were empty canvas. */
  function placeColumns(ctx, jobs, size, cx, bounds, model) {
    var padX = size * 0.42;
    var padY = size * 0.28;
    var h = size + padY * 2;
    var gap = size * 0.42;
    var lead = size * 1.1;
    var i, j;

    var meas = jobs.map(function (job) {
      return { job: job, w: ctx.measureText(job.text).width + padX * 2 };
    });
    var widest = 0;
    for (i = 0; i < meas.length; i++) widest = Math.max(widest, meas[i].w);

    // Room for a gutter either side of the model, or this is not the strategy.
    var gutterL = model.x - bounds.x - lead;
    var gutterR = bounds.x + bounds.w - (model.x + model.w) - lead;
    if (widest > gutterL || widest > gutterR) return null;

    var capacity = Math.floor((bounds.h + gap) / (h + gap));
    if (capacity < 1) return null;

    var side = { l: [], r: [] };
    for (i = 0; i < meas.length; i++) {
      (meas[i].job.x < cx ? side.l : side.r).push(meas[i]);
    }
    /* A lopsided model can overfill one column. Move the entries closest to
       the midline across, since those are the ones whose leader crosses least
       by going the other way. */
    ['l', 'r'].forEach(function (from) {
      var to = from === 'l' ? 'r' : 'l';
      while (side[from].length > capacity && side[to].length < capacity) {
        side[from].sort(function (a, b) {
          return Math.abs(a.job.x - cx) - Math.abs(b.job.x - cx);
        });
        side[to].push(side[from].shift());
      }
    });
    if (side.l.length > capacity || side.r.length > capacity) return null;

    var out = [];
    ['l', 'r'].forEach(function (which) {
      var col = side[which];
      if (!col.length) return;
      // Height order, so the leaders run roughly parallel and do not cross.
      col.sort(function (a, b) {
        return a.job.y - b.job.y;
      });
      // Ideal position is level with the site; push apart, then settle back
      // inside the frame from the bottom up.
      for (i = 0; i < col.length; i++) col[i].y = col[i].job.y - h / 2;
      for (i = 0; i < col.length; i++) {
        if (i === 0) col[i].y = Math.max(col[i].y, bounds.y);
        else col[i].y = Math.max(col[i].y, col[i - 1].y + h + gap);
      }
      for (i = col.length - 1; i >= 0; i--) {
        var limit = i === col.length - 1
          ? bounds.y + bounds.h - h
          : col[i + 1].y - h - gap;
        col[i].y = Math.min(col[i].y, limit);
      }
      for (j = 0; j < col.length; j++) {
        var e = col[j];
        // Left column is right-aligned to the gutter, right column left-aligned,
        // so each set of names lines up against the model.
        var x = which === 'l'
          ? model.x - lead - e.w
          : model.x + model.w + lead;
        out.push({
          job: e.job,
          box: { x: x, y: Math.max(bounds.y, e.y), w: e.w, h: h, ring: 1 },
          padX: padX,
          padY: padY,
          lead: true,
          side: which
        });
      }
    });
    return out;
  }

  /* The fallback for stages too narrow for gutters - a phone held upright.
     Each name searches outward from its own site and takes the first free box.
     Worse, for the reason above, but it always finds room. */
  function placeLabels(ctx, jobs, size, discs, cx, cy, bounds) {
    var padX = size * 0.42;
    var padY = size * 0.28;
    var placed = discs.slice();
    var out = [];
    var order = jobs.slice().sort(function (a, b) {
      if (a.force !== b.force) return a.force ? -1 : 1;
      return Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy);
    });

    function free(box) {
      /* Inside the canvas first. A label that runs off the top is worse than a
         label that had to travel: it names nothing at all. */
      if (box.x < bounds.x || box.y < bounds.y ||
          box.x + box.w > bounds.x + bounds.w ||
          box.y + box.h > bounds.y + bounds.h) return false;
      for (var q = 0; q < placed.length; q++) {
        var o = placed[q];
        if (box.x < o.x + o.w && box.x + box.w > o.x &&
            box.y < o.y + o.h && box.y + box.h > o.y) return false;
      }
      return true;
    }

    for (var i = 0; i < order.length; i++) {
      var job = order[i];
      var w = ctx.measureText(job.text).width + padX * 2;
      var h = size + padY * 2;
      /* Straight out from the middle of the model, so labels fan outward -
         except that the stage is far wider than the neuraxis is, so sideways
         is where the room actually is. Flattening the angle spends the empty
         canvas either side instead of pushing labels into the top edge. */
      var away = Math.atan2((job.y - cy) * 0.55, job.x - cx);
      var chosen = null;
      var dist;
      for (var ring = 0; ring < 6 && !chosen; ring++) {
        dist = job.r + size * 0.45 + ring * size * 2.2;
        for (var step = 0; step < 10 && !chosen; step++) {
          // walk outward-first, alternating to either side
          var turn = (Math.ceil(step / 2) * (step % 2 ? 1 : -1)) * (Math.PI / 5);
          var a = away + turn;
          var ax = job.x + Math.cos(a) * (dist + w / 2);
          var ay = job.y + Math.sin(a) * (dist + h / 2);
          var box = { x: ax - w / 2, y: ay - h / 2, w: w, h: h, ring: ring };
          if (free(box)) chosen = box;
        }
      }
      if (!chosen) {
        // last resort: put it under the site and shove it back inside the frame
        chosen = { x: job.x - w / 2, y: job.y + job.r + size * 0.45, w: w, h: h, ring: 9 };
        chosen.x = U.clamp(chosen.x, bounds.x, bounds.x + bounds.w - w);
        chosen.y = U.clamp(chosen.y, bounds.y, bounds.y + bounds.h - h);
      }
      placed.push(chosen);
      out.push({ job: job, box: chosen, padX: padX, padY: padY, lead: chosen.ring > 0 });
    }
    return out;
  }

  /* opts: {hover, correct, wrong, reveal, dim, showLabels, spin, dt} */
  N.draw = function (ctx, stage, L, opts) {
    var o = opts || {};
    var t = stage.time;
    tick(o.dt == null ? 0.016 : o.dt);

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    drawParts(ctx, L);

    /* Sites, painted far to near so a nearer one overlaps a further one the
       way a solid would. */
    var ordered = NODES.slice().sort(function (a, b) {
      return L.sites[b.id].z - L.sites[a.id].z;
    });
    var labelJobs = [];
    for (var i = 0; i < ordered.length; i++) {
      var n = ordered[i];
      var s = L.sites[n.id];
      var base = GROUP_COLOR[n.g] || '#26f0f0';

      var isHover = o.hover === n.id;
      var isCorrect = o.correct === n.id;
      var isWrong = o.wrong === n.id;
      var isReveal = o.reveal === n.id;
      var hot = isCorrect || isWrong || isReveal;
      var near = nearness(s.z);

      var fill = 'rgba(3,8,7,0.82)';
      var stroke = base;
      var width = 2;

      if (isCorrect || isReveal) {
        fill = 'rgba(255,179,38,0.26)';
        stroke = FX.PALETTE.trace;
        width = 3.4;
      } else if (isWrong) {
        fill = 'rgba(255,56,56,0.28)';
        stroke = FX.PALETTE.bad;
        width = 3.4;
      } else if (isHover) {
        fill = 'rgba(209,247,224,0.16)';
        width = 3;
      }

      // Depth dims a site, but never so far that a deep structure becomes
      // unclickable-looking: the interior ones are the whole point.
      ctx.globalAlpha = (o.dim && !hot ? 0.45 : 1) * (hot || isHover ? 1 : 0.5 + near * 0.5);

      if (isReveal || isCorrect) {
        var pulse = 0.5 + 0.5 * Math.sin(t * 7);
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * (1.1 + pulse * 0.2), 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,179,38,' + (0.18 + pulse * 0.34) + ')';
        ctx.lineWidth = Math.max(1, 2 * L.scale);
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      if (n.g === 'diffuse') ctx.setLineDash([7 * L.scale, 5 * L.scale]);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = Math.max(1.2, width * L.scale);
      ctx.stroke();
      ctx.setLineDash([]);

      var codeSize = Math.max(8.5, s.r * 0.62);
      ctx.fillStyle = hot ? stroke : base;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 ' + codeSize.toFixed(1) + 'px ' + MONO;
      ctx.fillText(n.short, s.x, s.y);
      ctx.globalAlpha = 1;

      /* 'hot' names only the two sites the verdict is about. The panel beside
         it has already said which in words, so repeating all seventeen would
         only crowd the reveal - and with the columns gone the model can be
         drawn at full size next to the explanation instead of shrunk above
         it. */
      if (o.showLabels && (o.showLabels !== 'hot' || hot || isHover)) {
        labelJobs.push({
          text: n.disp || n.label,
          x: s.x,
          y: s.y,
          r: s.r,
          z: s.z,
          out: s.x - stage.w / 2,
          force: hot || isHover,
          hot: hot || isHover,
          color: hot ? stroke : null,
          near: near
        });
      }
    }

    if (o.showLabels) {
      var labelSize = Math.max(8.5, 13 * L.scale);
      ctx.font = '600 ' + labelSize.toFixed(1) + 'px ' + MONO;
      var discs = [];
      var lo = Infinity;
      var hi = -Infinity;
      for (var d = 0; d < NODES.length; d++) {
        var ds = L.sites[NODES[d].id];
        discs.push({ x: ds.x - ds.r, y: ds.y - ds.r, w: ds.r * 2, h: ds.r * 2 });
        lo = Math.min(lo, ds.x - ds.r);
        hi = Math.max(hi, ds.x + ds.r);
      }
      var margin = labelSize * 0.5;
      var bounds = {
        x: L.box.x + margin,
        y: L.box.y + margin,
        w: L.box.w - margin * 2,
        h: L.box.h - margin * 2
      };
      /* Columns are for the full set. A handful of names has room right beside
         its own discs, and putting those out at the edge would be a longer
         journey for no reason. */
      var laid =
        (labelJobs.length > 4 &&
          placeColumns(ctx, labelJobs, labelSize, (lo + hi) / 2, bounds, { x: lo, w: hi - lo })) ||
        placeLabels(
          ctx, labelJobs, labelSize, discs,
          L.box.x + L.box.w / 2, L.box.y + L.box.h / 2, bounds
        );
      /* Kept so the test can assert what the placement actually did - that no
         name ran off the canvas, and that every site still has one. Seventeen
         labels on a model you can turn is the kind of thing that looks fine in
         one screenshot and breaks in the next. */
      N.lastLabels = laid;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      for (var j = 0; j < laid.length; j++) {
        var it = laid[j];
        ctx.globalAlpha = it.job.hot ? 1 : 0.45 + it.job.near * 0.55;
        if (it.lead) {
          /* A leader from the site to the box it had to travel to, with a tick
             at the site end. Faint hairlines were worse than no leader at all:
             the label looked like it belonged to whatever disc it happened to
             land beside. */
          var bx = U.clamp(it.job.x, it.box.x, it.box.x + it.box.w);
          var by = U.clamp(it.job.y, it.box.y, it.box.y + it.box.h);
          var ang = Math.atan2(by - it.job.y, bx - it.job.x);
          var sx = it.job.x + Math.cos(ang) * it.job.r;
          var sy = it.job.y + Math.sin(ang) * it.job.r;
          ctx.strokeStyle = it.job.color || 'rgba(160,214,184,0.62)';
          ctx.lineWidth = Math.max(1, L.scale * 1.1);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(bx, by);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(1.4, L.scale * 1.6), 0, Math.PI * 2);
          ctx.fillStyle = it.job.color || 'rgba(160,214,184,0.62)';
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(3,8,7,0.85)';
        FX.roundRect(ctx, it.box.x, it.box.y, it.box.w, it.box.h, labelSize * 0.3);
        ctx.fill();
        ctx.fillStyle = it.job.color || (it.job.hot ? FX.PALETTE.ink : 'rgba(209,247,224,0.78)');
        ctx.fillText(it.job.text, it.box.x + it.padX, it.box.y + it.padY);
      }
      ctx.globalAlpha = 1;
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
