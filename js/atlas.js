/* THE ATLAS - the living anatomical plate that is the home screen.

   The home screen used to be a hero card, a stat ring and a grid of four equal
   cards - the generic web-app skeleton - and no amount of repainting fixes
   that, because what makes a game look like a game is that somebody drew
   something.

   So: a lateral neuraxis in ink, its lobes named and tinted, tracts that carry
   signal pulses continuously, and regions that light as you learn the chapters
   they belong to. The four modes are numbered callouts on the anatomy, with
   their words in a legend beside the plate.

   Two things here are the residue of failed attempts, and both are load-
   bearing. The cortex is *not* generated: two passes at procedural folding
   read as scribble, and the second one traced the sylvian notch inward and
   split the hemisphere into two blobs. And the anatomy is all one ink, with
   amber reserved for living signal, because giving each structure its own hue
   made the plate look like a toy.

   The static ink is rendered once into an offscreen canvas and blitted; only
   the pulses and the region glow are redrawn per frame. */
(function (NG) {
  'use strict';

  var U = NG.util;
  var A = (NG.atlas = {});

  // ---- the outline ------------------------------------------------------
  /* A lateral hemisphere, authored as cubic segments, clockwise from the
     frontal pole.

     The proportions are the thing to get right and they are unforgiving.
     Length:height is about 1.5. The temporal lobe is nearly two fifths of the
     height - drawn thinner it reads as a sausage stuck on underneath. The
     lateral fissure sits at about three fifths of the height, not lower. And
     the re-entrant near the end, up and *backward* from the temporal pole into
     the anterior sylvian notch, is the single shape that says "brain"; without
     it the silhouette is a bean. */
  var START = [182, 232];
  var OUTLINE = [
    // frontal pole, up over the superior frontal gyrus
    [[176, 140], [252, 64], [388, 50]],
    // vertex, back across the parietal
    [[500, 40], [624, 62], [706, 134]],
    // parieto-occipital shoulder to the occipital pole
    [[766, 182], [796, 236], [782, 296]],
    // preoccipital notch
    [[772, 332], [746, 352], [706, 358]],
    // inferior temporal margin, running forward
    [[668, 402], [584, 442], [470, 450]],
    // rounding the temporal pole
    [[396, 456], [326, 424], [296, 356]],
    /* Up and backward into the anterior sylvian notch. Kept shallow: an
       earlier version cut 70 units deep and the bay it opened made the
       temporal lobe read as a second, separate shape. In a real hemisphere
       this is a slit, not a bay. */
    [[288, 336], [308, 320], [334, 314]],
    // forward again along the orbital surface of the frontal lobe
    [[312, 300], [266, 276], [226, 264]],
    [[198, 258], [176, 250], [182, 232]]
  ];

  function appendCerebrum(ctx, T) {
    ctx.moveTo(T.x(START[0]), T.y(START[1]));
    for (var s = 0; s < OUTLINE.length; s++) {
      var seg = OUTLINE[s];
      ctx.bezierCurveTo(
        T.x(seg[0][0]), T.y(seg[0][1]),
        T.x(seg[1][0]), T.y(seg[1][1]),
        T.x(seg[2][0]), T.y(seg[2][1])
      );
    }
    ctx.closePath();
  }

  /* Emerging behind the temporal lobe below the preoccipital notch: flat on
     top where the tentorium sits, round behind, notched into the pons. */
  var CEREBELLUM = [[618, 412],
    [648, 382], [706, 368], [758, 382],
    [794, 394], [810, 442], [780, 474],
    [744, 504], [662, 498], [628, 458],
    [612, 440], [604, 424], [618, 412]];

  function appendCerebellum(ctx, T) {
    var p = CEREBELLUM;
    ctx.moveTo(T.x(p[0][0]), T.y(p[0][1]));
    for (var i = 1; i + 2 < p.length; i += 3) {
      ctx.bezierCurveTo(
        T.x(p[i][0]), T.y(p[i][1]),
        T.x(p[i + 1][0]), T.y(p[i + 1][1]),
        T.x(p[i + 2][0]), T.y(p[i + 2][1])
      );
    }
    ctx.closePath();
  }

  /* Midbrain out from under the temporal lobe, pontine bulge, medulla, cord -
     a tapering column, not a tube. Runs off the bottom of the plate, because
     the cord does not end anywhere the picture does. */
  function appendStem(ctx, T) {
    ctx.moveTo(T.x(548), T.y(414));
    ctx.bezierCurveTo(T.x(594), T.y(424), T.x(614), T.y(446), T.x(616), T.y(472));
    ctx.bezierCurveTo(T.x(618), T.y(498), T.x(604), T.y(514), T.x(600), T.y(538));
    ctx.bezierCurveTo(T.x(596), T.y(570), T.x(598), T.y(596), T.x(598), T.y(620));
    ctx.lineTo(T.x(566), T.y(620));
    ctx.bezierCurveTo(T.x(566), T.y(596), T.x(568), T.y(570), T.x(564), T.y(538));
    ctx.bezierCurveTo(T.x(560), T.y(514), T.x(548), T.y(498), T.x(550), T.y(472));
    ctx.bezierCurveTo(T.x(552), T.y(446), T.x(532), T.y(430), T.x(548), T.y(414));
    ctx.closePath();
  }

  var SHAPES = {
    cerebrum: appendCerebrum,
    cerebellum: appendCerebellum,
    stem: appendStem
  };

  function shapePath(ctx, T, key) {
    ctx.beginPath();
    SHAPES[key](ctx, T);
  }

  /* Clip to everything *except* the hemisphere. The cerebellum and the upper
     brainstem are behind the temporal lobe, and until their outlines were cut
     where it covers them they read as pasted on top of it - which is the one
     thing a lateral view has to get right, because in a lateral view most of
     the stem genuinely is hidden. The rect is deliberately far oversized: it
     only has to cover whatever canvas this is being drawn into. */
  function clipBehind(ctx, T) {
    ctx.beginPath();
    ctx.rect(T.x(-1000), T.y(-1000), T.r(3000), T.r(3000));
    appendCerebrum(ctx, T);
    ctx.clip('evenodd');
  }

  // ---- the named anatomy ------------------------------------------------
  /* Two earlier passes drew the cortex procedurally - offset contours taken
     from the outline's own normals, plus crossing sulci - and both read as
     scribble. The second one failed structurally: contours faithfully traced
     the sylvian notch inward, drawing a deep false boundary that split the
     hemisphere into two blobs.

     So none of it is generated any more. A brain is recognised by a handful of
     landmarks in the right places, not by carrying the right *amount* of
     folding, and a plate that is frankly schematic cannot be caught being
     subtly wrong the way a near-photographic one can. What is left is the four
     lobes as tinted regions, the sulci that divide them, and their names. */

  function spline(ctx, T, p) {
    ctx.beginPath();
    ctx.moveTo(T.x(p[0][0]), T.y(p[0][1]));
    for (var i = 1; i + 2 < p.length; i += 3) {
      ctx.bezierCurveTo(
        T.x(p[i][0]), T.y(p[i][1]),
        T.x(p[i + 1][0]), T.y(p[i + 1][1]),
        T.x(p[i + 2][0]), T.y(p[i + 2][1])
      );
    }
  }

  /* The landmarks. These are also the lobe boundaries, which is why there are
     so few of them: every line here earns its place by dividing something. */
  var SULCI = [
    /* Lateral (sylvian) fissure, out of the notch, up at the ascending ramus.
       Deliberately lighter than the silhouette: at full weight it read as a
       second outline and cut the temporal lobe off from the hemisphere. */
    { w: 2.2, a: 0.5, p: [[334, 318], [408, 326], [512, 318], [598, 296],
      [614, 290], [626, 274], [630, 252]] },
    // central sulcus - the deepest S on the hemisphere, the motor/sensory line
    { w: 2.4, a: 0.52, p: [[512, 46], [502, 118], [488, 182], [470, 240],
      [462, 262], [456, 274], [444, 288]] },
    // parieto-occipital
    { w: 1.9, a: 0.38, p: [[706, 120], [720, 152], [732, 178], [742, 206]] },
    // superior temporal sulcus, parallel below the lateral fissure
    { w: 1.6, a: 0.26, p: [[318, 354], [412, 374], [518, 368], [598, 342]] }
  ];

  /* The lobes, as regions rather than outlines. Each polygon is generous and
     gets clipped to the structure it belongs to, so only the boundaries that
     matter - the sulci above - have to be accurate.

     Neighbouring lobes must repeat their shared boundary *vertex for vertex*.
     The first version let each polygon approximate its own edges and the
     places where three of them nearly met came out as hard black wedges, which
     no amount of base tint underneath fully hides.

     They carry the mastery bloom too: knowing a chapter colours in the lobe it
     is about, which beats a glowing dot floating over the anatomy. */
  var REGIONS = {
    frontal: {
      clip: 'cerebrum', tint: 0.05, label: 'FRONTAL', at: [236, 204],
      glow: { at: [252, 186], r: 168 },
      poly: [[512, 0], [0, 0], [0, 300], [240, 292], [334, 318], [404, 324],
        [458, 322], [444, 288], [470, 240], [488, 182], [502, 118]]
    },
    parietal: {
      clip: 'cerebrum', tint: 0.036, label: 'PARIETAL', at: [618, 152],
      glow: { at: [606, 150], r: 146 },
      poly: [[512, 0], [712, 0], [706, 120], [728, 172], [742, 206], [706, 358],
        [630, 252], [598, 296], [512, 318], [458, 322], [444, 288], [470, 240],
        [488, 182], [502, 118]]
    },
    occipital: {
      clip: 'cerebrum', tint: 0.032, label: 'OCCIPITAL', at: [806, 158], lead: [[762, 166], [742, 206]],
      glow: { at: [752, 254], r: 98 },
      poly: [[712, 0], [1000, 0], [1000, 420], [760, 410], [706, 358],
        [742, 206], [728, 172], [706, 120]]
    },
    temporal: {
      clip: 'cerebrum', tint: 0.046, label: 'TEMPORAL', at: [474, 416],
      glow: { at: [468, 388], r: 152 },
      poly: [[334, 318], [404, 324], [458, 322], [512, 318], [598, 296],
        [630, 252], [706, 358], [760, 410], [700, 560], [200, 560], [200, 334],
        [262, 324]]
    },
    cerebellum: {
      clip: 'cerebellum', behind: true, tint: 0.05, label: 'CEREBELLUM', at: [734, 482],
      glow: { at: [712, 440], r: 118 },
      poly: null
    },
    stem: {
      clip: 'stem', behind: true, tint: 0.05, label: 'BRAINSTEM', at: [436, 520],
      glow: { at: [584, 468], r: 96 },
      lead: [[492, 520], [556, 516]],
      poly: [[500, 300], [700, 300], [700, 508], [500, 508]]
    },
    cord: {
      clip: 'stem', behind: true, tint: 0.04, label: 'CORD', at: [452, 584],
      glow: { at: [582, 572], r: 86 },
      lead: [[490, 584], [558, 580]],
      poly: [[500, 508], [700, 508], [700, 660], [500, 660]]
    }
  };
  A.REGIONS = REGIONS;

  function regionPath(ctx, T, r) {
    ctx.beginPath();
    if (!r.poly) {
      SHAPES[r.clip](ctx, T);
      return;
    }
    ctx.moveTo(T.x(r.poly[0][0]), T.y(r.poly[0][1]));
    for (var i = 1; i < r.poly.length; i++) {
      ctx.lineTo(T.x(r.poly[i][0]), T.y(r.poly[i][1]));
    }
    ctx.closePath();
  }

  /* Fill one region, clipped to the structure it lies on. */
  function fillRegion(ctx, T, key, style) {
    var r = REGIONS[key];
    ctx.save();
    if (r.behind) clipBehind(ctx, T);
    shapePath(ctx, T, r.clip);
    ctx.clip();
    regionPath(ctx, T, r);
    ctx.fillStyle = style;
    ctx.fill();
    ctx.restore();
  }
  A.clipBehind = clipBehind;
  A.shapePath = shapePath;

  /* Tracts the ambient pulses run along. Each is a polyline in atlas space,
     picked so the motion reads as traffic through real pathways rather than
     decorative sparkle. */
  var TRACTS = [
    // corticospinal: motor strip -> corona radiata -> capsule -> peduncle -> cord
    { pts: [[482, 88], [478, 168], [496, 236], [528, 298], [552, 384], [572, 468], [580, 606]], w: 2.2 },
    // visual: globe -> chiasm -> optic radiation sweeping back -> occipital
    { pts: [[150, 292], [214, 290], [268, 286], [380, 286], [492, 278], [600, 260], [678, 244], [728, 238]], w: 1.6 },
    // arcuate: Wernicke -> Broca, the language loop over the lateral fissure
    { pts: [[578, 300], [524, 260], [456, 236], [386, 242], [344, 276]], w: 1.6 },
    // middle cerebellar peduncle
    { pts: [[606, 430], [640, 444], [674, 454]], w: 1.4 },
    // callosal arc
    { pts: [[318, 256], [376, 208], [466, 192], [556, 210], [614, 256]], w: 1.2 }
  ];

  /* Anchors for the mode callouts, which the DOM overlay positions so a mode
     sits at the place it is about. Deliberately *not* the label positions in
     REGIONS: set to the same points, every lamp landed squarely on top of the
     name it was meant to be pointing at. */
  A.SITES = {
    frontal: { x: 298, y: 122 },
    parietal: { x: 570, y: 84 },
    temporal: { x: 378, y: 398 },
    occipital: { x: 754, y: 208 },
    cerebellum: { x: 754, y: 424 },
    stem: { x: 582, y: 492 },
    cord: { x: 582, y: 588 }
  };

  /* The drawing's actual extent inside the coordinate space - the eye at the
     far left, the cerebellum at the right, the cord running off the bottom.
     Fitting the box rather than the whole 1000x620 grid is what stops the
     plate floating in a lake of empty canvas, and the page sets its aspect
     ratio from it so the canvas never letterboxes either. */
  var BOX = { x: 84, y: 22, w: 800, h: 598 };
  A.BOX = BOX;

  function transform(w, h) {
    var scale = Math.min(w / BOX.w, h / BOX.h);
    var ox = (w - BOX.w * scale) / 2 - BOX.x * scale;
    var oy = (h - BOX.h * scale) / 2 - BOX.y * scale;
    return {
      scale: scale,
      x: function (v) {
        return ox + v * scale;
      },
      y: function (v) {
        return oy + v * scale;
      },
      r: function (v) {
        return v * scale;
      }
    };
  }
  A.transform = transform;

  // ---- static ink -------------------------------------------------------

  /* Folia: far finer and far denser than cortical gyri, which is the whole
     reason a cerebellum is recognisable at a glance. Struck as arcs about the
     peduncle where the whole structure is slung from - parallel horizontals
     made it look like a watermelon. */
  var FOLIA_HUB = [592, 424];

  function drawFolia(ctx, T) {
    ctx.save();
    shapePath(ctx, T, 'cerebellum');
    ctx.clip();
    ctx.strokeStyle = 'rgba(224,214,190,0.2)';
    ctx.lineWidth = Math.max(0.5, T.r(0.8));
    var cx = T.x(FOLIA_HUB[0]);
    var cy = T.y(FOLIA_HUB[1]);
    for (var i = 0; i < 15; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, T.r(32 + i * 14), -0.62, 0.98);
      ctx.stroke();
    }
    // the primary fissure, the one split heavier than the folia
    ctx.strokeStyle = 'rgba(224,214,190,0.42)';
    ctx.lineWidth = Math.max(0.9, T.r(1.8));
    ctx.beginPath();
    ctx.arc(cx, cy, T.r(130), -0.62, 0.98);
    ctx.stroke();
    ctx.restore();
  }

  /* Background filigree: dendritic arbors *behind* the brain, the Cajal-plate
     texture that keeps the field from being empty dark. Clipped to outside the
     anatomy - drawn across the cortex they read as scratches on the plate. */
  function drawArbors(ctx, T, w, h, seed) {
    var rand = U.rng(seed);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    appendCerebrum(ctx, T);
    appendCerebellum(ctx, T);
    appendStem(ctx, T);
    ctx.clip('evenodd');
    ctx.lineCap = 'round';
    for (var n = 0; n < 18; n++) {
      var bx = 30 + rand() * 940;
      var by = 50 + rand() * 520;
      var scale = 0.5 + rand() * 1.1;
      ctx.strokeStyle = 'rgba(192,130,74,' + (0.06 + rand() * 0.07).toFixed(3) + ')';
      ctx.lineWidth = Math.max(0.5, T.r(1.1 * scale));
      var branches = 4 + Math.floor(rand() * 4);
      for (var b = 0; b < branches; b++) {
        var a = (Math.PI * 2 * b) / branches + rand() * 0.8;
        var len = (18 + rand() * 30) * scale;
        var mx = bx + Math.cos(a) * len * 0.6;
        var my = by + Math.sin(a) * len * 0.6;
        var ex = bx + Math.cos(a + (rand() - 0.5) * 0.9) * len;
        var ey = by + Math.sin(a + (rand() - 0.5) * 0.9) * len;
        ctx.beginPath();
        ctx.moveTo(T.x(bx), T.y(by));
        ctx.quadraticCurveTo(T.x(mx), T.y(my), T.x(ex), T.y(ey));
        ctx.stroke();
        // one order of secondary branching, which is what makes it read as
        // a dendritic tree rather than a starburst
        if (rand() > 0.4) {
          var sx = ex + Math.cos(a + 0.9) * len * 0.45;
          var sy = ey + Math.sin(a + 0.9) * len * 0.45;
          ctx.beginPath();
          ctx.moveTo(T.x(ex), T.y(ey));
          ctx.quadraticCurveTo(T.x(ex), T.y(ey), T.x(sx), T.y(sy));
          ctx.stroke();
        }
      }
      ctx.fillStyle = 'rgba(192,130,74,0.11)';
      ctx.beginPath();
      ctx.arc(T.x(bx), T.y(by), T.r(2.4 * scale), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /* The globe and optic nerve, hung off the orbital surface. A bare circle on
     a stick is a lollipop; the heavy cornea arc is what makes it an eye, and
     it also says which way the patient is facing. */
  function drawEye(ctx, T) {
    var ex = 128;
    var ey = 296;
    ctx.strokeStyle = 'rgba(237,227,206,0.46)';
    ctx.lineWidth = Math.max(1, T.r(2));
    ctx.beginPath();
    ctx.arc(T.x(ex), T.y(ey), T.r(20), 0, Math.PI * 2);
    ctx.stroke();
    // the cornea, bulging forward - this is the whole difference between an
    // eye and a lollipop, and it says which way the patient is facing
    ctx.beginPath();
    ctx.arc(T.x(ex - 13), T.y(ey), T.r(14), Math.PI * 0.6, Math.PI * 1.4);
    ctx.stroke();
    ctx.fillStyle = 'rgba(237,227,206,0.4)';
    ctx.beginPath();
    ctx.arc(T.x(ex - 9), T.y(ey), T.r(4), 0, Math.PI * 2);
    ctx.fill();
    // optic nerve back to the chiasm
    ctx.beginPath();
    ctx.moveTo(T.x(ex + 19), T.y(ey - 4));
    ctx.bezierCurveTo(T.x(184), T.y(290), T.x(224), T.y(288), T.x(262), T.y(286));
    ctx.stroke();
    // the chiasm, where the pathway from the other eye joins this one
    ctx.beginPath();
    ctx.arc(T.x(266), T.y(286), T.r(4.5), 0, Math.PI * 2);
    ctx.fill();
  }

  /* The names. This is the move that makes the drawing read correctly: a
     labelled plate is unambiguous where a bare silhouette has to be perfect.
     Set quiet, so they are texture rather than shouting, and letterspaced,
     which is what separates a legend from a caption. */
  function drawLabels(ctx, T) {
    /* Scaled with the drawing and dropped outright once they would be too
       small to read. An earlier floor kept them at 8px on a phone, where the
       plate is a third of the size - the names then swamped the anatomy and
       the widest of them ran off the edge. A legend you cannot read is
       clutter, not a legend. */
    var size = T.r(13);
    if (size < 7.2) return;
    ctx.save();
    ctx.font = '600 ' + size.toFixed(1) + 'px "Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // supported in Chromium and ignored elsewhere, which is the right failure
    try {
      ctx.letterSpacing = (size * 0.19).toFixed(2) + 'px';
    } catch (e) {
      /* older canvas: the labels are simply not tracked out */
    }
    // a soft dark halo, so a label stays readable where it crosses folia
    ctx.shadowColor = 'rgba(10,18,16,0.9)';
    ctx.shadowBlur = T.r(7);
    for (var key in REGIONS) {
      var r = REGIONS[key];
      ctx.fillStyle = 'rgba(237,227,206,0.34)';
      ctx.fillText(r.label, T.x(r.at[0]), T.y(r.at[1]));
      if (r.lead) {
        ctx.strokeStyle = 'rgba(237,227,206,0.3)';
        ctx.lineWidth = Math.max(0.6, T.r(1));
        ctx.beginPath();
        ctx.moveTo(T.x(r.lead[0][0]), T.y(r.lead[0][1]));
        ctx.lineTo(T.x(r.lead[1][0]), T.y(r.lead[1][1]));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* Render everything that never changes into an offscreen canvas. Redrawing
     the clipped regions and folia every frame would cost more than the whole
     rest of the page.

     One ink, one accent: the anatomy is drawn entirely in bone, and amber is
     reserved for the living signal - the pulses and the mastery bloom. An
     earlier pass gave each structure its own hue and the plate looked like a
     toy. A plate you would find in a textbook is monochrome; the only thing
     that glows is what you know. */
  A.renderPlate = function (w, h, dpr) {
    var off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(w * dpr));
    off.height = Math.max(1, Math.round(h * dpr));
    var ctx = off.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    var T = transform(w, h);

    drawArbors(ctx, T, w, h, 20260803);

    /* Brainstem and cord, behind everything - and cut off where the temporal
       lobe covers them, which is most of the midbrain. */
    ctx.save();
    clipBehind(ctx, T);
    ctx.strokeStyle = 'rgba(237,227,206,0.5)';
    ctx.lineWidth = Math.max(1.2, T.r(2.4));
    shapePath(ctx, T, 'stem');
    ctx.stroke();
    ctx.restore();
    fillRegion(ctx, T, 'stem', 'rgba(237,227,206,0.05)');
    fillRegion(ctx, T, 'cord', 'rgba(237,227,206,0.04)');

    // transverse pontine fibres, which is what makes the pons read as a pons
    ctx.save();
    clipBehind(ctx, T);
    shapePath(ctx, T, 'stem');
    ctx.clip();
    ctx.strokeStyle = 'rgba(237,227,206,0.24)';
    ctx.lineWidth = Math.max(0.6, T.r(1.1));
    for (var f = 0; f < 4; f++) {
      var fy = 442 + f * 13;
      ctx.beginPath();
      ctx.moveTo(T.x(540), T.y(fy - 4));
      ctx.quadraticCurveTo(T.x(586), T.y(fy + 5), T.x(628), T.y(fy - 2));
      ctx.stroke();
    }
    ctx.restore();

    // cord segment levels
    ctx.strokeStyle = 'rgba(237,227,206,0.22)';
    ctx.lineWidth = Math.max(0.7, T.r(1.2));
    for (var s = 0; s < 3; s++) {
      var sy = 524 + s * 30;
      ctx.beginPath();
      ctx.moveTo(T.x(570), T.y(sy));
      ctx.lineTo(T.x(594), T.y(sy));
      ctx.stroke();
    }

    // cerebellum, over the stem because it is lateral to it
    fillRegion(ctx, T, 'cerebellum', 'rgba(237,227,206,0.05)');
    ctx.save();
    clipBehind(ctx, T);
    ctx.strokeStyle = 'rgba(237,227,206,0.56)';
    ctx.lineWidth = Math.max(1.2, T.r(2.4));
    shapePath(ctx, T, 'cerebellum');
    ctx.stroke();
    drawFolia(ctx, T);
    ctx.restore();

    /* A base tint over the whole hemisphere before the lobes go on, set to
       match the *dimmest* lobe. The lobe polygons are authored by hand and
       meet along their shared chains only approximately; anywhere they miss,
       this is what shows, and at the dimmest lobe's value a miss is a fraction
       of a percent of alpha rather than a hard black wedge. Widening the
       polygons to overlap instead just moved the artifact: the doubled band
       along every boundary read as a pale line ruled over the drawing. */
    ctx.save();
    shapePath(ctx, T, 'cerebrum');
    ctx.fillStyle = 'rgba(237,227,206,0.032)';
    ctx.fill();
    ctx.restore();

    // the four lobes, then the outline over their edges
    var LOBES = ['frontal', 'parietal', 'occipital', 'temporal'];
    for (var i = 0; i < LOBES.length; i++) {
      var r = REGIONS[LOBES[i]];
      fillRegion(ctx, T, LOBES[i], 'rgba(237,227,206,' + r.tint + ')');
    }

    ctx.strokeStyle = 'rgba(237,227,206,0.88)';
    ctx.lineWidth = Math.max(1.6, T.r(3.4));
    shapePath(ctx, T, 'cerebrum');
    ctx.stroke();

    /* The sulci that divide the lobes, each struck twice: a dark line first,
       offset down the page, then the bone line over it. A fissure is a crease,
       and a single flat stroke of the same ink as the silhouette reads as a
       second outline instead - which is what made the temporal lobe look
       detached in an earlier pass. The shadow is what gives it depth. */
    ctx.save();
    shapePath(ctx, T, 'cerebrum');
    ctx.clip();
    for (var k = 0; k < SULCI.length; k++) {
      ctx.translate(0, T.r(2.2));
      ctx.strokeStyle = 'rgba(9,16,14,0.55)';
      ctx.lineWidth = Math.max(0.9, T.r(SULCI[k].w));
      spline(ctx, T, SULCI[k].p);
      ctx.stroke();
      ctx.translate(0, -T.r(2.2));
      ctx.strokeStyle = 'rgba(237,227,206,' + SULCI[k].a + ')';
      ctx.lineWidth = Math.max(0.9, T.r(SULCI[k].w));
      spline(ctx, T, SULCI[k].p);
      ctx.stroke();
    }
    ctx.restore();

    drawEye(ctx, T);
    drawLabels(ctx, T);

    // faint tract guides under the pulses
    ctx.strokeStyle = 'rgba(255,171,46,0.075)';
    for (var t = 0; t < TRACTS.length; t++) {
      var pts = TRACTS[t].pts;
      ctx.lineWidth = Math.max(0.6, T.r(TRACTS[t].w));
      ctx.beginPath();
      ctx.moveTo(T.x(pts[0][0]), T.y(pts[0][1]));
      for (var p = 1; p < pts.length; p++) ctx.lineTo(T.x(pts[p][0]), T.y(pts[p][1]));
      ctx.stroke();
    }

    return off;
  };

  // ---- animation --------------------------------------------------------

  function tractPoint(pts, u) {
    // total length first, so speed is even along the whole polyline
    var segs = [];
    var total = 0;
    for (var i = 1; i < pts.length; i++) {
      var d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      segs.push(d);
      total += d;
    }
    var want = u * total;
    for (var j = 0; j < segs.length; j++) {
      if (want <= segs[j]) {
        var t = segs[j] ? want / segs[j] : 0;
        return [
          pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t,
          pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t
        ];
      }
      want -= segs[j];
    }
    return pts[pts.length - 1];
  }

  A.makePulses = function (count) {
    var rand = U.rng(4242);
    var out = [];
    for (var i = 0; i < (count || 14); i++) {
      out.push({
        tract: Math.floor(rand() * TRACTS.length),
        u: rand(),
        speed: 0.055 + rand() * 0.1,
        size: 1.6 + rand() * 2.2
      });
    }
    return out;
  };

  A.drawPulses = function (ctx, T, pulses, dt) {
    ctx.save();
    ctx.lineCap = 'round';
    for (var i = 0; i < pulses.length; i++) {
      var p = pulses[i];
      p.u += p.speed * dt;
      if (p.u > 1) p.u -= 1;
      var pts = TRACTS[p.tract].pts;
      var at = tractPoint(pts, p.u);
      var tail = tractPoint(pts, Math.max(0, p.u - 0.05));

      var grad = ctx.createLinearGradient(T.x(tail[0]), T.y(tail[1]), T.x(at[0]), T.y(at[1]));
      grad.addColorStop(0, 'rgba(255,171,46,0)');
      grad.addColorStop(1, 'rgba(255,201,110,0.85)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = T.r(p.size);
      ctx.beginPath();
      ctx.moveTo(T.x(tail[0]), T.y(tail[1]));
      ctx.lineTo(T.x(at[0]), T.y(at[1]));
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,214,140,0.95)';
      ctx.beginPath();
      ctx.arc(T.x(at[0]), T.y(at[1]), T.r(p.size * 0.7), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  /* What you know lights the part of the brain it is about. `levels` maps
     region name -> 0..1. Drawn under the plate, so the ink stays on top and
     the anatomy reads as lit from behind rather than painted over.

     A soft bloom clipped to the *structure* rather than a flat fill of the
     region polygon. Filling the polygons looked exact and rendered badly: the
     lobes meet along hand-authored chains, and at a strong level the places
     where three of them nearly met opened as hard black wedges, while a level
     step across a straight boundary read as a graphics artifact rather than as
     anatomy. The crisp lobe tints on the plate already carry the boundaries;
     the bloom only has to say *where*, and a soft edge says it without
     claiming a precision the polygons do not have. */
  A.drawGlow = function (ctx, T, levels, time) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var i = 0;
    for (var key in A.REGIONS) {
      i++;
      var level = levels[key] || 0;
      if (level <= 0.02) continue;
      var r = A.REGIONS[key];
      var breathe = 0.84 + 0.16 * Math.sin(time * 0.9 + i * 1.7);
      var cx = T.x(r.glow.at[0]);
      var cy = T.y(r.glow.at[1]);
      var rad = T.r(r.glow.r) * breathe;
      var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, 'rgba(255,171,46,' + (0.3 * level).toFixed(3) + ')');
      g.addColorStop(0.5, 'rgba(255,171,46,' + (0.17 * level).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,171,46,0)');
      ctx.save();
      if (r.behind) clipBehind(ctx, T);
      shapePath(ctx, T, r.clip);
      ctx.clip();
      ctx.fillStyle = g;
      ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      ctx.restore();
    }
    ctx.restore();
  };
})(window.NG || (window.NG = {}));
