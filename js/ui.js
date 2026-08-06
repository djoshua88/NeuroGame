/* Screens and routing: ward, map, bosses, progress, results, settings. */
(function (NG) {
  'use strict';

  var U = NG.util;
  var S = NG.store;
  var UI = (NG.ui = {});

  var root = null;
  var activeMode = null;
  var atlasStop = null;
  var current = { name: null, params: null };

  UI.mount = function (node) {
    root = node;
  };

  UI.go = function (name, params) {
    if (activeMode) {
      activeMode.stop();
      activeMode = null;
    }
    if (atlasStop) atlasStop();
    current = { name: name, params: params || {} };
    var fn = SCREENS[name];
    if (!fn) return UI.go('ward');
    document.body.dataset.screen = name;
    U.clear(root);
    fn(root, current.params);
    root.scrollTop = 0;
  };

  UI.reload = function () {
    UI.go(current.name, current.params);
  };

  // ------------------------------------------------------------------
  // shared pieces
  // ------------------------------------------------------------------

  // The 36-day calendar position lives in js/selection.js: the chapter presets
  // need it too, and two copies would drift.
  var schedule = function () {
    return NG.selection.schedule();
  };

  /* Hand-drawn identity rather than a gradient square with initials in it:
     a pyramidal cell whose axon becomes the underline of the wordmark, and
     a stencil-cut logotype. Inline SVG, so it never depends on a font. */
  function svg(markup, cls) {
    var wrap = U.el('span', cls);
    wrap.innerHTML = markup;
    return wrap.firstChild;
  }

  var MARK_SVG =
    '<svg class="brand-mark" viewBox="0 0 40 40" fill="none" aria-hidden="true">' +
    '<circle cx="20" cy="20" r="18.5" fill="#030807" stroke="#26F0F0" stroke-width="1.4"/>' +
    // soma
    '<path d="M20 12.5 L25.5 22 L14.5 22 Z" fill="#FFB326"/>' +
    // apical dendrite and its branches
    '<path d="M20 12.5 V6" stroke="#FFB326" stroke-width="1.6" stroke-linecap="round"/>' +
    '<path d="M20 8.4 L16 5.2 M20 8.4 L24 5.2" stroke="#FFB326" stroke-width="1.2" stroke-linecap="round"/>' +
    // basal dendrites
    '<path d="M14.5 22 L9.5 26 M25.5 22 L30.5 26" stroke="#26F0F0" stroke-width="1.2" stroke-linecap="round"/>' +
    // axon descending to a terminal bouton
    '<path d="M20 22 V30" stroke="#FFB326" stroke-width="1.6" stroke-linecap="round"/>' +
    '<circle cx="20" cy="32.2" r="2.1" fill="#FF3838"/>' +
    '</svg>';

  /* Stencil-cut letterforms, drawn as paths so the wordmark is identical
     everywhere and owes nothing to whatever fonts a machine happens to have. */
  var WORDMARK_SVG =
    '<svg class="brand-wordmark" viewBox="0 0 268 24" fill="#D1F7E0" aria-label="NeuroGame" role="img">' +
    // N
    '<path d="M0 22V2h5l9 12V2h5v20h-5L5 10v12z"/>' +
    // E
    '<path d="M24 22V2h15v4.4H29v3.4h9v4.3h-9v3.5h10V22z"/>' +
    // U (stencil break at the base)
    '<path d="M44 2h5v12.2c0 2 1.2 3.2 3.2 3.2s3.3-1.2 3.3-3.2V2h5v12.6c0 4.8-3.3 7.8-8.3 7.8s-8.2-3-8.2-7.8z"/>' +
    // R
    '<path d="M66 22V2h9.6c4.6 0 7.3 2.5 7.3 6.5 0 2.8-1.4 4.8-3.7 5.7l4.3 7.8h-5.6l-3.6-7h-3.3v7zm5-11.2h4c1.8 0 2.8-.9 2.8-2.4S76.8 6 75 6h-4z"/>' +
    // O
    '<path d="M97.6 22.6c-6 0-10.3-4.4-10.3-10.6S91.6 1.4 97.6 1.4 108 5.8 108 12s-4.3 10.6-10.4 10.6m0-4.6c3 0 5.2-2.4 5.2-6s-2.2-6-5.2-6-5.1 2.4-5.1 6 2.1 6 5.1 6"/>' +
    // G, with the crossbar cut like a stencil
    '<path d="M133 12.4v8.2c-2 1.3-4.8 2-7.7 2-6.4 0-10.9-4.4-10.9-10.6s4.4-10.6 10.7-10.6c3.4 0 6.2 1.2 8 3.3l-3.3 3.2c-1.1-1.3-2.7-2-4.6-2-3.3 0-5.6 2.4-5.6 6.1s2.3 6.2 5.8 6.2c1 0 2-.2 2.8-.6v-2.2h-3.6v-3z"/>' +
    // A
    '<path d="M136.6 22 144.2 2h5.3l7.6 20h-5.4l-1.3-3.8h-7.2l-1.3 3.8zm8.2-8h4.4l-2.2-6.4z"/>' +
    // M
    '<path d="M160 22V2h5.6l5.4 10.6L176.4 2h5.6v20h-4.8V11.2l-4.4 8.4h-2.6l-4.4-8.4V22z"/>' +
    // E
    '<path d="M186 22V2h15v4.4h-10v3.4h9v4.3h-9v3.5h10V22z"/>' +
    '</svg>';

  function topBar(activeName) {
    var bar = U.el('header', 'topbar');
    var brand = U.el('button', 'brand');
    brand.type = 'button';
    brand.setAttribute('aria-label', 'NeuroGame home');
    brand.appendChild(svg(MARK_SVG));
    var brandText = U.el('span', 'brand-text');
    brandText.appendChild(svg(WORDMARK_SVG));
    brandText.appendChild(U.el('span', 'brand-sub', 'ABPN neurology, played'));
    brand.appendChild(brandText);
    brand.addEventListener('click', function () {
      UI.go('ward');
    });
    bar.appendChild(brand);

    var nav = U.el('nav', 'topnav');
    [
      ['ward', 'Ward'],
      ['map', '36 Days'],
      ['bosses', 'Emergencies'],
      ['progress', 'Progress']
    ].forEach(function (pair) {
      var btn = U.el('button', 'navbtn' + (activeName === pair[0] ? ' is-active' : ''), pair[1]);
      btn.type = 'button';
      btn.addEventListener('click', function () {
        UI.go(pair[0]);
      });
      nav.appendChild(btn);
    });
    bar.appendChild(nav);

    /* Today's objective rides in the bar, next to the rank, because it is the
       same kind of thing: standing context you should be able to see from any
       screen. Under the atlas it was below the fold on a laptop, which is a
       strange place for the one number telling you whether you are done. */
    var goal = S.get().goal;
    if (goal && goal.day === U.todayStamp() && goal.target) {
      var done = Math.min(goal.done, goal.target);
      var pip = U.el('button', 'goalpip' + (goal.claimed ? ' is-done' : ''));
      pip.type = 'button';
      pip.title = "Today's rounds";
      var pipText = U.el('span', 'goalpip-text');
      pipText.appendChild(U.el('span', 'goalpip-label', 'ROUNDS'));
      pipText.appendChild(
        U.el('span', 'goalpip-count', goal.claimed ? 'DONE' : done + '/' + goal.target)
      );
      var pipTrack = U.el('span', 'goalpip-track');
      var pipFill = U.el('span', 'goalpip-fill');
      pipFill.style.width = Math.round((done / goal.target) * 100) + '%';
      pipTrack.appendChild(pipFill);
      pipText.appendChild(pipTrack);
      pip.appendChild(pipText);
      pip.addEventListener('click', function () {
        UI.go('ward');
      });
      bar.appendChild(pip);
    }

    var rank = S.rank();
    var rankBox = U.el('button', 'rankbox');
    rankBox.type = 'button';
    rankBox.title = 'Profile and settings';
    var rankText = U.el('span', 'rankbox-text');
    rankText.appendChild(U.el('span', 'rankbox-name', rank.name));
    rankText.appendChild(U.el('span', 'rankbox-xp', U.commas(rank.xp) + ' XP'));
    var ring = U.el('span', 'rankbox-ring');
    ring.style.setProperty('--p', Math.round(rank.progress * 100) + '%');
    ring.appendChild(U.el('span', 'rankbox-ring-text', String(rank.index + 1)));
    rankBox.appendChild(ring);
    rankBox.appendChild(rankText);
    rankBox.addEventListener('click', function () {
      UI.go('settings');
    });
    bar.appendChild(rankBox);

    return bar;
  }

  function masteryRing(value, label, sub) {
    var box = U.el('div', 'ring');
    var pct = Math.round(value * 100);
    box.style.setProperty('--p', pct + '%');
    var inner = U.el('div', 'ring-inner');
    inner.appendChild(U.el('div', 'ring-value', pct + '%'));
    inner.appendChild(U.el('div', 'ring-label', label));
    box.appendChild(inner);
    var wrap = U.el('div', 'ring-wrap');
    wrap.appendChild(box);
    if (sub) wrap.appendChild(U.el('div', 'ring-sub', sub));
    return wrap;
  }

  /* Segmented control for how much time each question is worth. It lives on
     the ward rather than in settings because "there is not enough time to read
     and think" is a thing you discover mid-run, and hunting through a settings
     page to fix it is exactly the friction the whole build is trying to avoid. */
  function paceControl(onChange) {
    var wrap = U.el('div', 'pacebar');
    var head = U.el('div', 'pacebar-head');
    head.appendChild(U.el('span', 'pacebar-title', 'Reading pace'));
    head.appendChild(
      U.el(
        'span',
        'pacebar-sub',
        'How long each question stays on the clock. Every window scales with how much there is to read.'
      )
    );
    wrap.appendChild(head);

    var group = U.el('div', 'segmented');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Reading pace');
    var current = NG.pace.get();
    NG.pace.MODES.forEach(function (mode) {
      var btn = U.el('button', 'segbtn' + (mode.id === current.id ? ' is-active' : ''));
      btn.type = 'button';
      btn.setAttribute('aria-pressed', mode.id === current.id ? 'true' : 'false');
      btn.appendChild(U.el('span', 'segbtn-name', mode.name));
      btn.appendChild(U.el('span', 'segbtn-hint', mode.hint));
      btn.addEventListener('click', function () {
        NG.pace.set(mode.id);
        NG.audio.select();
        if (onChange) onChange();
      });
      group.appendChild(btn);
    });
    wrap.appendChild(group);
    return wrap;
  }

  /* Which chapters are in play, with one-tap presets and a way through to the
     full picker. Sits next to the pace control because both are "set up this
     run" decisions rather than buried preferences. */
  function chapterControl(onChange) {
    var stats = NG.selection.stats();
    var active = NG.selection.activePreset();

    var wrap = U.el('div', 'setuprow');
    var head = U.el('div', 'setuprow-head');
    head.appendChild(U.el('span', 'setuprow-title', 'Chapters in play'));
    var sub = U.el('span', 'setuprow-sub');
    sub.textContent = stats.chapters
      ? NG.selection.label() +
        '  ·  ' +
        U.commas(stats.items) +
        ' questions  ·  ' +
        stats.mappable +
        ' localisable'
      : 'Nothing selected - pick at least one chapter to play.';
    head.appendChild(sub);
    wrap.appendChild(head);

    var group = U.el('div', 'segmented segmented-tight');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Chapter presets');
    NG.selection.PRESETS.forEach(function (preset) {
      var btn = U.el('button', 'segbtn segbtn-sm' + (active === preset.id ? ' is-active' : ''));
      btn.type = 'button';
      btn.setAttribute('aria-pressed', active === preset.id ? 'true' : 'false');
      btn.appendChild(U.el('span', 'segbtn-name', preset.name));
      btn.appendChild(U.el('span', 'segbtn-hint', preset.hint));
      btn.addEventListener('click', function () {
        NG.selection.applyPreset(preset.id);
        NG.audio.select();
        if (onChange) onChange();
      });
      group.appendChild(btn);
    });

    var pick = U.el('button', 'segbtn segbtn-sm segbtn-link');
    pick.type = 'button';
    pick.appendChild(U.el('span', 'segbtn-name', 'Choose…'));
    pick.appendChild(U.el('span', 'segbtn-hint', 'Pick chapters one by one'));
    pick.addEventListener('click', function () {
      UI.go('map');
    });
    group.appendChild(pick);

    wrap.appendChild(group);
    return wrap;
  }

  /* A drawn glyph per control. Line art in the control's own colour: enough
     to make the panel legible at a glance and to stop four text blocks from
     reading as a form. */
  var MODE_GLYPH = {
    triage:
      '<svg class="modeentry-glyph" viewBox="0 0 40 40" fill="none" stroke="#FFB326" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="8" y="4" width="24" height="9" rx="2" opacity="0.35"/>' +
      '<rect x="8" y="15" width="24" height="9" rx="2" opacity="0.65"/>' +
      '<rect x="8" y="26" width="24" height="9" rx="2"/>' +
      '<path d="M4 38h32" stroke="#FF3838" stroke-dasharray="3 3"/></svg>',
    lesion:
      '<svg class="modeentry-glyph" viewBox="0 0 40 40" fill="none" stroke="#26F0F0" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M6 17c0-6 5-11 12-11 7 0 12 4 12 10 0 3-1 5-3 7"/>' +
      '<path d="M6 17c0 5 3 8 7 9"/>' +
      '<circle cx="24" cy="25" r="8"/><path d="M24 15v4M24 31v4M14 25h4M30 25h4"/>' +
      '<circle cx="24" cy="25" r="1.6" fill="#26F0F0"/></svg>',
    boss:
      '<svg class="modeentry-glyph" viewBox="0 0 40 40" fill="none" stroke="#FF3838" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M2 22h8l3-11 5 20 4-13 3 4h11"/>' +
      '<circle cx="20" cy="34" r="2.4" fill="#FF3838" stroke="none"/></svg>',
    rounds:
      '<svg class="modeentry-glyph" viewBox="0 0 40 40" fill="none" stroke="#3EF080" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="5" y="9" width="22" height="26" rx="2"/>' +
      '<path d="M10 4v6M22 4v6M5 16h22" opacity="0.7"/>' +
      '<circle cx="29" cy="27" r="8" fill="#030807"/>' +
      '<path d="M29 23v4l3 2"/></svg>'
  };

  /* A mode is still a place on the anatomy - Rounds at the temporal lobe
     because that is where memory is, Code Neuro at the brainstem because that
     is where the patient dies - but the place is a numbered callout and the
     words live in the legend beside the plate. Both halves are buttons and
     each lights the other, so the number is never a puzzle.

     `site` names a region in NG.atlas.SITES; the pin is positioned from the
     drawing's own coordinates, so the callout cannot drift off the anatomy
     when the illustration is edited. */
  function modeSite(cfg, n) {
    var site = NG.atlas.SITES[cfg.site];
    var pin = U.el('button', 'modepin modepin-' + cfg.key, String(n));
    pin.type = 'button';
    pin.style.left = ((site.x - NG.atlas.BOX.x) / NG.atlas.BOX.w) * 100 + '%';
    pin.style.top = ((site.y - NG.atlas.BOX.y) / NG.atlas.BOX.h) * 100 + '%';
    pin.setAttribute('aria-label', cfg.title);

    var entry = U.el('button', 'modeentry modeentry-' + cfg.key);
    entry.type = 'button';
    entry.appendChild(U.el('span', 'modeentry-num', String(n)));
    var head = U.el('span', 'modeentry-head');
    head.appendChild(U.el('span', 'modeentry-title', cfg.title));
    head.appendChild(U.el('span', 'modeentry-kicker', cfg.kicker));
    if (MODE_GLYPH[cfg.key]) head.appendChild(svg(MODE_GLYPH[cfg.key]));
    entry.appendChild(head);
    entry.appendChild(U.el('span', 'modeentry-body', cfg.body));
    var foot = U.el('span', 'modeentry-foot');
    foot.appendChild(U.el('span', 'modeentry-meta', cfg.meta));
    if (cfg.badge) foot.appendChild(U.el('span', 'modeentry-badge', cfg.badge));
    entry.appendChild(foot);

    var pair = [pin, entry];
    function live(on) {
      pair.forEach(function (el) {
        el.classList.toggle('is-live', on);
      });
    }
    pair.forEach(function (el) {
      el.addEventListener('mouseenter', function () { live(true); });
      el.addEventListener('mouseleave', function () { live(false); });
      el.addEventListener('focus', function () { live(true); });
      el.addEventListener('blur', function () { live(false); });
    });

    if (cfg.disabled) {
      pair.forEach(function (el) {
        el.classList.add('is-disabled');
        el.disabled = true;
      });
      entry.appendChild(U.el('span', 'modeentry-block', cfg.disabled));
    } else {
      pair.forEach(function (el) {
        el.addEventListener('click', cfg.onClick);
      });
    }

    var li = U.el('li');
    li.appendChild(entry);
    return { pin: pin, item: li };
  }

  /* The living plate behind the modes. Static ink is rendered once and
     blitted; only the pulses and the mastery bloom cost anything per frame. */
  function atlasStage(host) {
    var canvas = U.el('canvas', 'atlas-canvas');
    host.appendChild(canvas);

    var ctx = canvas.getContext('2d');
    var plate = null;
    var pw = 0;
    var ph = 0;
    var pulses = NG.atlas.makePulses(15);
    var raf = null;
    var last = performance.now();
    var levels = masteryBySite();

    function resize() {
      var rect = canvas.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(1, Math.round(rect.width));
      var h = Math.max(1, Math.round(rect.height));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      pw = w;
      ph = h;
      plate = NG.atlas.renderPlate(w, h, dpr);
    }

    function frame(now) {
      var dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      // The stage is built before it is in the document, so the first measure
      // reads 0x0. Re-measure whenever the box differs from what we drew for,
      // which also covers layout changes the resize event never fires for.
      var rect = canvas.getBoundingClientRect();
      if (Math.round(rect.width) !== pw || Math.round(rect.height) !== ph) resize();
      ctx.clearRect(0, 0, pw, ph);
      var T = NG.atlas.transform(pw, ph);
      NG.atlas.drawGlow(ctx, T, levels, now / 1000);
      if (plate) ctx.drawImage(plate, 0, 0, pw, ph);
      NG.atlas.drawPulses(ctx, T, pulses, dt);
      raf = requestAnimationFrame(frame);
    }

    resize();
    var offResize = U.on(window, 'resize', resize);
    raf = requestAnimationFrame(frame);

    // The ward is torn down on every navigation; stop the loop with it.
    atlasStop = function () {
      if (raf) cancelAnimationFrame(raf);
      raf = null;
      offResize();
      atlasStop = null;
    };
    return canvas;
  }

  /* Map per-chapter recall onto the regions those chapters are about, so the
     drawing lights up where you are actually strong.

     The keys are the atlas's own region names, and only chapters that really
     belong to a region are listed. Days 1, 29, 34, 35 and 36 - the method, the
     cell biology, the test-selection and treatment chapters, the final review -
     are not about a place, so they light nothing rather than being forced onto
     one. */
  var SITE_DAYS = {
    frontal: [2, 4, 8, 10, 30, 33],
    parietal: [3, 5, 9, 22],
    temporal: [6, 19, 20, 32],
    occipital: [7, 21],
    stem: [11, 12, 17, 18, 24, 31],
    cerebellum: [13, 25, 27],
    cord: [14, 15, 16, 23, 26, 28]
  };

  function masteryBySite() {
    var byDay = NG.srs.dayMastery(NG.deck.all());
    var out = {};
    Object.keys(SITE_DAYS).forEach(function (site) {
      var days = SITE_DAYS[site];
      var sum = 0;
      days.forEach(function (d) {
        sum += (byDay[d] || { mastery: 0 }).mastery;
      });
      out[site] = days.length ? sum / days.length : 0;
    });
    return out;
  }

  function launch(modeKey, params) {
    var host = U.el('div', 'modehost');
    U.clear(root);
    document.body.dataset.screen = 'play';
    root.appendChild(host);
    var opts = Object.assign({}, params || {}, {
      onExit: function (summary) {
        activeMode = null;
        UI.go('results', { summary: summary, from: modeKey, params: params });
      }
    });
    activeMode = NG.modes[modeKey].start(host, opts);
  }
  UI.launch = launch;

  // ------------------------------------------------------------------
  // WARD (home)
  // ------------------------------------------------------------------

  /* Today's objective.

     A day streak on its own counts days you opened the app. This is the thing
     it is a streak *of*: a number of cards taken from what the scheduler
     actually says is owed, fixed once a day so finishing it is reachable
     rather than receding as the queue refills. */
  function goalStrip(due) {
    var goal = S.goal(due.due + Math.min(due.fresh, 10));
    var done = Math.min(goal.done, goal.target);
    var frac = goal.target ? done / goal.target : 1;
    var box = U.el('div', 'goal' + (goal.claimed ? ' is-done' : ''));

    var head = U.el('div', 'goal-head');
    head.appendChild(U.el('span', 'goal-kicker', "TODAY'S ROUNDS"));
    head.appendChild(
      U.el(
        'span',
        'goal-count',
        goal.claimed ? 'COMPLETE' : done + ' / ' + goal.target + ' cards'
      )
    );
    box.appendChild(head);

    var track = U.el('div', 'goal-track');
    var fill = U.el('div', 'goal-fill');
    fill.style.width = Math.round(frac * 100) + '%';
    track.appendChild(fill);
    box.appendChild(track);

    var streak = S.get().streak.count || 0;
    box.appendChild(
      U.el(
        'div',
        'goal-sub',
        goal.claimed
          ? 'Done for today. ' + U.plural(streak, 'day') + ' in a row.'
          : 'Any mode counts. ' + U.plural(streak, 'day') + ' in a row so far.'
      )
    );
    return box;
  }

  /* Commendations, earned and not. Locked ones show their progress rather than
     hiding behind a question mark: a locked badge with a bar is a goal, a
     locked badge without one is a mystery. */
  function commendShelf() {
    var rows = NG.commend.all();
    var box = U.el('section', 'commend');
    var head = U.el('div', 'commend-head');
    var earnedN = rows.filter(function (r) {
      return r.done;
    }).length;
    head.appendChild(U.el('h2', 'commend-title', 'Commendations'));
    head.appendChild(U.el('span', 'commend-count', earnedN + ' of ' + rows.length));
    box.appendChild(head);

    var grid = U.el('div', 'commend-grid');
    rows.forEach(function (row) {
      var card = U.el('div', 'commend-card' + (row.done ? ' is-earned' : ''));
      card.appendChild(U.el('div', 'commend-name', row.name));
      card.appendChild(U.el('div', 'commend-what', row.what));
      if (!row.done) {
        var track = U.el('div', 'commend-track');
        var fill = U.el('div', 'commend-fill');
        fill.style.width = Math.round(row.progress * 100) + '%';
        track.appendChild(fill);
        card.appendChild(track);
      } else {
        card.appendChild(U.el('div', 'commend-on', row.on || 'earned'));
      }
      grid.appendChild(card);
    });
    box.appendChild(grid);
    return box;
  }

  function screenWard(host) {
    var items = NG.deck.all();
    var sch = schedule();
    // Due counts follow the chapters in play, so the number on the ward is the
    // number the Start-rounds button will actually serve.
    var scoped = NG.deck.pool({ days: NG.selection.daysOrNull() });
    var due = NG.srs.dueCount(scoped);
    var mastery = NG.srs.overallMastery(items);
    var profile = S.get();
    var todayInfo = null;
    for (var i = 0; i < NG.data.days.length; i++) {
      if (NG.data.days[i].d === sch.todayDay) todayInfo = NG.data.days[i];
    }

    host.appendChild(topBar('ward'));

    var page = U.el('div', 'page page-ward');

    /* The atlas: the plate is the screen and the modes are callouts on it. */
    var atlas = U.el('section', 'atlas');

    var head = U.el('header', 'atlas-head');
    var todayLine = U.el('div', 'atlas-today');
    if (sch.todayDay) {
      todayLine.appendChild(U.el('span', 'atlas-day', 'Day ' + U.pad2(sch.todayDay)));
      todayLine.appendChild(
        U.el('h1', 'atlas-chapter', todayInfo ? todayInfo.title : '')
      );
    }
    head.appendChild(todayLine);

    if (sch.examIn != null && sch.examIn > 0) {
      var countdown = U.el('div', 'atlas-countdown');
      countdown.appendChild(U.el('span', 'atlas-countdown-num', String(sch.examIn)));
      countdown.appendChild(U.el('span', 'atlas-countdown-label', 'days to the exam'));
      head.appendChild(countdown);
    }
    atlas.appendChild(head);

    var body = U.el('div', 'atlas-body');
    var plate = U.el('div', 'atlas-plate');
    atlasStage(plate);
    body.appendChild(plate);
    atlas.appendChild(body);

    page.appendChild(atlas);

    // due strip    // due strip
    var strip = U.el('div', 'duestrip');
    var dueText =
      due.due > 0
        ? U.plural(due.due, 'card') + ' due for review'
        : 'Nothing overdue';
    strip.appendChild(U.el('span', 'duestrip-dot' + (due.due > 0 ? ' is-hot' : '')));
    strip.appendChild(U.el('span', 'duestrip-text', dueText));
    strip.appendChild(
      U.el(
        'span',
        'duestrip-sub',
        U.plural(due.fresh, 'card') +
          ' never seen' +
          (NG.selection.isAll() ? '' : '  ·  within the chapters in play')
      )
    );
    var roundsBtn = U.el('button', 'btn btn-primary btn-sm', 'Start rounds');
    roundsBtn.type = 'button';
    roundsBtn.disabled = NG.selection.count() === 0;
    roundsBtn.addEventListener('click', function () {
      launch('rounds', { days: NG.selection.daysOrNull() });
    });
    strip.appendChild(roundsBtn);
    page.appendChild(strip);

    page.appendChild(goalStrip(due));

    // The controls come before the settings: what you came to do should be
    // the first thing on the panel, not the third.
    var setup = U.el('section', 'setup');
    setup.appendChild(chapterControl(function () {
      UI.go('ward');
    }));
    setup.appendChild(paceControl(function () {
      UI.go('ward');
    }));

    // modes, scoped to the chapters in play
    var chapters = NG.selection.daysOrNull();
    var sel = NG.selection.stats();
    var scope = NG.selection.isAll()
      ? 'all 36 days'
      : U.plural(sel.chapters, 'chapter') + ' selected';
    var noneSelected = sel.chapters === 0 ? 'Select at least one chapter to play.' : null;

    var MODES = [
      {
        // the frontal lobe, where decisions are made under time pressure
        site: 'frontal',
        key: 'triage',
        kicker: 'ARCADE',
        badge: profile.stats.bestTriage ? 'BEST ' + U.commas(profile.stats.bestTriage) : null,
        title: 'Triage Rush',
        body:
          'Cases queue up and the one at the front is on the clock. Answer it before it reaches the crash line. Later waves stack more cases at once, combos multiply, and a full adrenaline meter buys slow motion.',
        meta: 'Keys 1-4  ·  3 lives  ·  ' + scope,
        disabled: noneSelected,
        onClick: function () {
          launch('triage', { days: chapters });
        }
      },
      {
        // the parietal lobe, which is where the body's map is kept
        site: 'parietal',
        key: 'lesion',
        kicker: 'PRECISION',
        badge: profile.stats.bestLesion ? 'BEST ' + U.commas(profile.stats.bestLesion) : null,
        title: 'Lesion Lock',
        body:
          'A finding appears. Click where the lesion is on the neuraxis before the clock drains. Locking in under two seconds pays a bonus.',
        meta: 'Mouse or touch  ·  ' + sel.mappable + ' localisable  ·  17 sites',
        // Only a subset of the guide states a localisation outright, so a
        // narrow chapter set can genuinely contain none.
        disabled:
          noneSelected ||
          (sel.mappable < 5
            ? 'The selected chapters have ' +
              (sel.mappable ? 'only ' + sel.mappable : 'no') +
              ' localisation questions. Add more chapters to play this mode.'
            : null),
        onClick: function () {
          launch('lesion', { days: chapters });
        }
      },
      {
        // the brainstem: where a deteriorating patient is actually lost
        site: 'stem',
        key: 'boss',
        kicker: 'EMERGENCY',
        badge:
          Object.keys(profile.stats.bossesCleared || {}).length +
          '/' +
          NG.data.bosses.length +
          ' CLEARED',
        title: 'Code Neuro',
        body:
          'Eight deteriorating patients from the guide\'s emergency chapters. Vitals fall in real time while you work the management sequence.',
        // Each emergency is defined by its own chapters; filtering them would
        // change what the encounter is.
        meta: '12 steps  ·  own chapters  ·  the patient can die',
        onClick: function () {
          UI.go('bosses');
        }
      },
      {
        // the medial temporal lobe: memory, which is what Rounds is for
        site: 'temporal',
        key: 'rounds',
        kicker: 'RETENTION',
        badge: due.due ? due.due + ' DUE' : null,
        title: 'Daily Rounds',
        body:
          'The spaced-repetition queue, interleaved across chapters. Anything you miss comes back before the session ends. No timer, no lives.',
        meta: 'Self-paced  ·  ' + scope,
        disabled: noneSelected,
        onClick: function () {
          launch('rounds', { days: chapters });
        }
      }
    ];

    var grid = U.el('div', 'modegrid');
    var legend = U.el('ol', 'modelegend');
    MODES.forEach(function (cfg, i) {
      var built = modeSite(cfg, i + 1);
      grid.appendChild(built.pin);
      legend.appendChild(built.item);
    });
    plate.appendChild(grid);
    body.appendChild(legend);

    page.appendChild(setup);

    // weak areas
    var weak = NG.deck.weakDays(4);
    if (weak.length) {
      var weakBox = U.el('section', 'panelbox');
      weakBox.appendChild(U.el('h2', 'panelbox-title', 'Weakest chapters right now'));
      weakBox.appendChild(
        U.el(
          'p',
          'panelbox-sub',
          'Ranked by how much of each day you would currently recall. Click one to drill it.'
        )
      );
      var list = U.el('div', 'weaklist');
      weak.forEach(function (row) {
        var info = null;
        for (var i = 0; i < NG.data.days.length; i++) {
          if (NG.data.days[i].d === row.day) info = NG.data.days[i];
        }
        if (!info) return;
        var entry = U.el('button', 'weakrow');
        entry.type = 'button';
        entry.appendChild(U.el('span', 'weakrow-day', 'D' + U.pad2(row.day)));
        entry.appendChild(U.el('span', 'weakrow-title', info.title));
        var bar = U.el('span', 'weakrow-bar');
        var fill = U.el('span', 'weakrow-fill');
        fill.style.width = Math.max(2, row.m * 100) + '%';
        bar.appendChild(fill);
        entry.appendChild(bar);
        entry.appendChild(U.el('span', 'weakrow-pct', Math.round(row.m * 100) + '%'));
        entry.addEventListener('click', function () {
          UI.go('day', { day: row.day });
        });
        list.appendChild(entry);
      });
      weakBox.appendChild(list);
      page.appendChild(weakBox);
    }

    host.appendChild(page);
  }

  // ------------------------------------------------------------------
  // 36-DAY MAP
  // ------------------------------------------------------------------

  function screenMap(host) {
    host.appendChild(topBar('map'));
    var page = U.el('div', 'page page-map');
    var sch = schedule();
    var mastery = NG.srs.dayMastery(NG.deck.all());

    page.appendChild(U.el('h1', 'page-title', 'The 36-day chapter map'));
    page.appendChild(
      U.el(
        'p',
        'page-sub',
        'Every chapter of the teaching guide, with how much of it you would currently recall. Tick the chapters you want in play and every mode draws from just those; tap a chapter to open it. Nothing is locked - the calendar only marks where the schedule says you are.'
      )
    );

    // Presets, so the common selections are one tap rather than 36.
    var presetRow = U.el('div', 'segmented segmented-tight preset-row');
    presetRow.setAttribute('role', 'group');
    presetRow.setAttribute('aria-label', 'Chapter presets');
    var activePreset = NG.selection.activePreset();
    NG.selection.PRESETS.forEach(function (preset) {
      var btn = U.el(
        'button',
        'segbtn segbtn-sm' + (activePreset === preset.id ? ' is-active' : '')
      );
      btn.type = 'button';
      btn.setAttribute('aria-pressed', activePreset === preset.id ? 'true' : 'false');
      btn.appendChild(U.el('span', 'segbtn-name', preset.name));
      btn.appendChild(U.el('span', 'segbtn-hint', preset.hint));
      btn.addEventListener('click', function () {
        NG.selection.applyPreset(preset.id);
        NG.audio.select();
        UI.go('map');
      });
      presetRow.appendChild(btn);
    });
    var clearBtn = U.el('button', 'segbtn segbtn-sm');
    clearBtn.type = 'button';
    clearBtn.appendChild(U.el('span', 'segbtn-name', 'Clear'));
    clearBtn.appendChild(U.el('span', 'segbtn-hint', 'Start from nothing'));
    clearBtn.addEventListener('click', function () {
      NG.selection.set([]);
      NG.audio.select();
      UI.go('map');
    });
    presetRow.appendChild(clearBtn);
    page.appendChild(presetRow);

    var grid = U.el('div', 'daygrid');
    NG.data.days.forEach(function (day) {
      var m = mastery[day.d] || { mastery: 0, seen: 0, total: 0 };
      var cell = U.el('div', 'daycell');
      if (day.d === sch.todayDay) cell.classList.add('is-today');
      if (NG.selection.has(day.d)) cell.classList.add('is-picked');
      if (m.mastery >= 0.75) cell.classList.add('is-strong');
      else if (m.mastery >= 0.4) cell.classList.add('is-mid');
      else if (m.seen > 0) cell.classList.add('is-weak');
      cell.style.setProperty('--m', Math.round(m.mastery * 100) + '%');

      // The tick is its own control so the rest of the cell can still open the
      // chapter - selecting and reading are different intents.
      var pick = U.el('label', 'daycell-pick');
      var box = U.el('input');
      box.type = 'checkbox';
      box.checked = NG.selection.has(day.d);
      box.setAttribute(
        'aria-label',
        'Include day ' + day.d + ', ' + day.title + ', in the challenge'
      );
      box.addEventListener('change', function () {
        NG.selection.toggle(day.d);
        cell.classList.toggle('is-picked', box.checked);
        NG.audio.blip();
        refreshBar();
      });
      pick.appendChild(box);

      var open = U.el('button', 'daycell-open');
      open.type = 'button';
      var head = U.el('span', 'daycell-head');
      head.appendChild(U.el('span', 'daycell-num', U.pad2(day.d)));
      if (day.d === sch.todayDay) head.appendChild(U.el('span', 'daycell-flag', 'TODAY'));
      open.appendChild(head);
      open.appendChild(U.el('span', 'daycell-title', day.title));
      var meter = U.el('span', 'daycell-meter');
      var fill = U.el('span', 'daycell-fill');
      fill.style.width = Math.round(m.mastery * 100) + '%';
      meter.appendChild(fill);
      open.appendChild(meter);
      open.addEventListener('click', function () {
        UI.go('day', { day: day.d });
      });

      cell.appendChild(open);
      cell.appendChild(pick);
      grid.appendChild(cell);
    });
    page.appendChild(grid);

    // Sticky summary: what is selected, and play it without going back.
    var bar = U.el('div', 'pickbar');
    var barText = U.el('div', 'pickbar-text');
    var barActions = U.el('div', 'pickbar-actions');
    var playTriage = U.el('button', 'btn btn-primary btn-sm', 'Triage Rush');
    playTriage.type = 'button';
    playTriage.addEventListener('click', function () {
      launch('triage', { days: NG.selection.daysOrNull() });
    });
    var playLesion = U.el('button', 'btn btn-sm', 'Lesion Lock');
    playLesion.type = 'button';
    playLesion.addEventListener('click', function () {
      launch('lesion', { days: NG.selection.daysOrNull() });
    });
    var playRounds = U.el('button', 'btn btn-sm', 'Drill');
    playRounds.type = 'button';
    playRounds.addEventListener('click', function () {
      launch('rounds', { days: NG.selection.daysOrNull() });
    });
    barActions.appendChild(playTriage);
    barActions.appendChild(playLesion);
    barActions.appendChild(playRounds);
    bar.appendChild(barText);
    bar.appendChild(barActions);
    page.appendChild(bar);

    function refreshBar() {
      var stats = NG.selection.stats();
      U.clear(barText);
      barText.appendChild(
        U.el(
          'span',
          'pickbar-count',
          stats.chapters + '/' + stats.total + (stats.chapters === 1 ? ' chapter' : ' chapters')
        )
      );
      barText.appendChild(
        U.el(
          'span',
          'pickbar-sub',
          stats.chapters
            ? U.commas(stats.items) + ' questions  ·  ' + stats.mappable + ' localisable'
            : 'Tick at least one chapter'
        )
      );
      playTriage.disabled = !stats.chapters;
      playRounds.disabled = !stats.chapters;
      playLesion.disabled = stats.mappable < 5;
      playLesion.title =
        stats.mappable < 5
          ? 'Needs at least 5 localisation questions; this selection has ' + stats.mappable
          : '';
    }
    refreshBar();

    host.appendChild(page);
  }

  // ------------------------------------------------------------------
  // SINGLE DAY
  // ------------------------------------------------------------------

  function screenDay(host, params) {
    host.appendChild(topBar('map'));
    var dayNum = params.day;
    var info = null;
    for (var i = 0; i < NG.data.days.length; i++) {
      if (NG.data.days[i].d === dayNum) info = NG.data.days[i];
    }
    if (!info) return UI.go('map');

    var dayItems = NG.deck.forDay(dayNum);
    var mastery = NG.srs.dayMastery(dayItems)[dayNum] || { mastery: 0, seen: 0, total: 0 };

    var page = U.el('div', 'page page-day');
    var back = U.el('button', 'btn btn-ghost btn-back', '← All chapters');
    back.type = 'button';
    back.addEventListener('click', function () {
      UI.go('map');
    });
    page.appendChild(back);

    var head = U.el('div', 'dayhead');
    var headMain = U.el('div', 'dayhead-main');
    headMain.appendChild(U.el('div', 'dayhead-kicker', 'DAY ' + U.pad2(info.d) + '  ·  ' + info.date));
    headMain.appendChild(U.el('h1', 'dayhead-title', info.title));
    var tagRow = U.el('div', 'dayhead-tags');
    Object.keys(info.tags || {}).forEach(function (k) {
      tagRow.appendChild(U.el('span', 'pill pill-sm', k + ': ' + info.tags[k]));
    });
    headMain.appendChild(tagRow);
    head.appendChild(headMain);
    head.appendChild(
      masteryRing(mastery.mastery, 'RECALL', U.plural(dayItems.length, 'card'))
    );
    page.appendChild(head);

    var actions = U.el('div', 'dayactions');
    var runTriage = U.el('button', 'btn btn-primary', 'Triage Rush - this chapter');
    runTriage.type = 'button';
    runTriage.addEventListener('click', function () {
      launch('triage', { days: [dayNum] });
    });
    var runRounds = U.el('button', 'btn', 'Drill this chapter');
    runRounds.type = 'button';
    runRounds.addEventListener('click', function () {
      launch('rounds', { days: [dayNum], target: Math.min(30, dayItems.length) });
    });
    actions.appendChild(runTriage);
    actions.appendChild(runRounds);
    page.appendChild(actions);

    if (info.sections && info.sections.length) {
      var secBox = U.el('section', 'panelbox');
      secBox.appendChild(U.el('h2', 'panelbox-title', 'What this chapter covers'));
      var secList = U.el('ul', 'seclist');
      info.sections.forEach(function (title) {
        secList.appendChild(U.el('li', 'secitem', title));
      });
      secBox.appendChild(secList);
      page.appendChild(secBox);
    }

    host.appendChild(page);
  }

  // ------------------------------------------------------------------
  // BOSSES
  // ------------------------------------------------------------------

  function screenBosses(host) {
    host.appendChild(topBar('bosses'));
    var page = U.el('div', 'page');
    var cleared = S.get().stats.bossesCleared || {};

    page.appendChild(U.el('h1', 'page-title', 'Code Neuro - the emergencies'));
    page.appendChild(
      U.el(
        'p',
        'page-sub',
        'Each encounter is a deteriorating patient. Vitals fall while you work, wrong answers cost more than time, and the crisis only recedes when you get the management right.'
      )
    );

    var grid = U.el('div', 'bossgrid');
    NG.data.bosses.forEach(function (boss) {
      var card = U.el('button', 'bosscard');
      card.type = 'button';
      if (cleared[boss.id]) card.classList.add('is-cleared');
      var top = U.el('div', 'bosscard-top');
      top.appendChild(U.el('span', 'bosscard-name', boss.name));
      if (cleared[boss.id]) top.appendChild(U.el('span', 'bosscard-clear', 'CLEARED'));
      card.appendChild(top);
      card.appendChild(U.el('div', 'bosscard-sub', boss.sub));
      card.appendChild(U.el('div', 'bosscard-brief', boss.brief));
      var foot = U.el('div', 'bosscard-foot');
      foot.appendChild(
        U.el('span', 'bosscard-days', 'Days ' + boss.days.map(U.pad2).join(', '))
      );
      foot.appendChild(U.el('span', 'bosscard-vitals', boss.vitals));
      card.appendChild(foot);
      card.addEventListener('click', function () {
        launch('boss', { boss: boss });
      });
      grid.appendChild(card);
    });
    page.appendChild(grid);
    host.appendChild(page);
  }

  // ------------------------------------------------------------------
  // PROGRESS
  // ------------------------------------------------------------------

  function screenProgress(host) {
    host.appendChild(topBar('progress'));
    var page = U.el('div', 'page');
    var items = NG.deck.all();
    var profile = S.get();
    var rank = S.rank();
    var mastery = NG.srs.dayMastery(items);
    var due = NG.srs.dueCount(items);

    page.appendChild(U.el('h1', 'page-title', 'Progress'));

    var stats = U.el('div', 'statgrid');
    function stat(label, value, sub) {
      var box = U.el('div', 'statbox');
      box.appendChild(U.el('div', 'statbox-value', value));
      box.appendChild(U.el('div', 'statbox-label', label));
      if (sub) box.appendChild(U.el('div', 'statbox-sub', sub));
      return box;
    }
    stats.appendChild(
      stat('Rank', rank.name, rank.next ? U.commas(rank.ceiling - rank.xp) + ' XP to ' + rank.next : 'Top rank')
    );
    var cov = NG.srs.coverage(items);
    stats.appendChild(
      stat(
        'Guide recall',
        U.pct(cov.overallMastery),
        U.pct(cov.studiedMastery) + ' on the ' + U.commas(cov.studied) + ' cards seen'
      )
    );
    stats.appendChild(
      stat(
        'Lifetime accuracy',
        profile.stats.answered ? U.pct(profile.stats.right / profile.stats.answered) : '--',
        U.commas(profile.stats.answered) + ' answered'
      )
    );
    stats.appendChild(stat('Day streak', String(profile.streak.count || 0), 'Best combo ' + profile.stats.bestCombo));
    stats.appendChild(stat('Due now', String(due.due), U.plural(due.fresh, 'card') + ' unseen'));
    /* The two numbers that say whether the scheduler is being used rather than
       out-run. Cards cleared on time, and cards that had beaten you five times
       and then did not. */
    stats.appendChild(
      stat(
        'Queue cleared',
        U.commas(profile.stats.dueCleared || 0),
        'cards answered when due'
      )
    );
    stats.appendChild(
      stat(
        'Leeches broken',
        String(profile.stats.leechesBroken || 0),
        'recovered after five failures'
      )
    );
    stats.appendChild(
      stat(
        'Emergencies',
        Object.keys(profile.stats.bossesCleared || {}).length + '/' + NG.data.bosses.length,
        'cleared'
      )
    );
    page.appendChild(stats);

    page.appendChild(commendShelf());

    // Blueprint coverage, aggregated per ABPN code. A day is tagged with a
    // semicolon-separated list ("22b Vascular; 22d Neuro-oncology; 22e
    // Trauma"), so grouping on the raw string yields dozens of near-duplicate
    // rows instead of the twenty-odd topics the blueprint actually has.
    var byCode = {};
    items.forEach(function (it) {
      var strength = NG.srs.strength(it.id);
      var parts = String(it.g || '').split(';');
      var matched = false;
      parts.forEach(function (part) {
        var m = /^\s*(\d{1,2}[a-z](?:-[a-z])?)\s+(.+?)\s*$/.exec(part);
        if (!m) return;
        matched = true;
        var rec = byCode[m[1]] || (byCode[m[1]] = { total: 0, sum: 0, label: m[2] });
        if (m[2].length > rec.label.length) rec.label = m[2];
        rec.total++;
        rec.sum += strength;
      });
      if (!matched) {
        var other = byCode['--'] || (byCode['--'] = { total: 0, sum: 0, label: 'Untagged' });
        other.total++;
        other.sum += strength;
      }
    });

    var bpBox = U.el('section', 'panelbox');
    bpBox.appendChild(U.el('h2', 'panelbox-title', 'ABPN blueprint coverage'));
    bpBox.appendChild(
      U.el(
        'p',
        'panelbox-sub',
        'Dimension 1 topic codes as tagged in the teaching guide, weighted by how much of each you would currently recall. A chapter tagged with several codes counts toward each of them.'
      )
    );
    var bpList = U.el('div', 'bplist');
    Object.keys(byCode)
      .sort(function (a, b) {
        var na = parseInt(a, 10) || 99;
        var nb = parseInt(b, 10) || 99;
        return na - nb || a.localeCompare(b);
      })
      .forEach(function (code) {
        var rec = byCode[code];
        var frac = rec.total ? rec.sum / rec.total : 0;
        var row = U.el('div', 'bprow');
        var label = U.el('span', 'bprow-label');
        label.appendChild(U.el('b', 'bprow-code', code));
        label.appendChild(document.createTextNode(' ' + rec.label));
        label.title = code + ' ' + rec.label + ' - ' + rec.total + ' cards';
        row.appendChild(label);
        var bar = U.el('span', 'bprow-bar');
        var fill = U.el('span', 'bprow-fill');
        fill.style.width = Math.max(1.5, frac * 100) + '%';
        bar.appendChild(fill);
        row.appendChild(bar);
        row.appendChild(U.el('span', 'bprow-pct', Math.round(frac * 100) + '%'));
        bpList.appendChild(row);
      });
    bpBox.appendChild(bpList);
    page.appendChild(bpBox);

    // day heatmap
    var heat = U.el('section', 'panelbox');
    heat.appendChild(U.el('h2', 'panelbox-title', 'Chapter heat map'));
    var heatGrid = U.el('div', 'heatgrid');
    NG.data.days.forEach(function (day) {
      var m = (mastery[day.d] || { mastery: 0 }).mastery;
      var cell = U.el('button', 'heatcell');
      cell.type = 'button';
      cell.style.setProperty('--heat', m.toFixed(3));
      cell.title = 'Day ' + day.d + ' - ' + day.title + ' (' + Math.round(m * 100) + '%)';
      cell.textContent = U.pad2(day.d);
      cell.addEventListener('click', function () {
        UI.go('day', { day: day.d });
      });
      heatGrid.appendChild(cell);
    });
    heat.appendChild(heatGrid);
    page.appendChild(heat);

    // recent runs
    if (profile.runs.length) {
      var runsBox = U.el('section', 'panelbox');
      runsBox.appendChild(U.el('h2', 'panelbox-title', 'Recent runs'));
      var table = U.el('div', 'runlist');
      profile.runs.slice(0, 12).forEach(function (run) {
        var row = U.el('div', 'runrow');
        row.appendChild(U.el('span', 'runrow-mode', run.modeName || run.mode));
        row.appendChild(U.el('span', 'runrow-score', U.commas(run.score)));
        row.appendChild(
          U.el('span', 'runrow-acc', run.answered ? Math.round(run.accuracy * 100) + '%' : '--')
        );
        row.appendChild(U.el('span', 'runrow-n', run.answered + ' Q'));
        table.appendChild(row);
      });
      runsBox.appendChild(table);
      page.appendChild(runsBox);
    }

    host.appendChild(page);
  }

  // ------------------------------------------------------------------
  // RESULTS
  // ------------------------------------------------------------------

  function screenResults(host, params) {
    var summary = params.summary;
    host.appendChild(topBar(null));
    var page = U.el('div', 'page page-results');

    var won = summary.mode === 'boss' ? summary.won : !summary.quit;
    var head = U.el('div', 'results-head');
    head.appendChild(
      U.el(
        'div',
        'results-kicker',
        summary.mode === 'boss' ? (summary.won ? 'PATIENT STABILISED' : 'RUN ENDED') : 'RUN COMPLETE'
      )
    );
    head.appendChild(U.el('h1', 'results-title', summary.modeName));
    page.appendChild(head);

    var big = U.el('div', 'results-score');
    big.appendChild(U.el('div', 'results-score-value', U.commas(summary.score)));
    big.appendChild(U.el('div', 'results-score-label', 'SCORE'));
    page.appendChild(big);

    var grid = U.el('div', 'results-grid');
    function cell(label, value) {
      var box = U.el('div', 'results-cell');
      box.appendChild(U.el('div', 'results-cell-value', value));
      box.appendChild(U.el('div', 'results-cell-label', label));
      return box;
    }
    grid.appendChild(cell('Answered', String(summary.answered)));
    grid.appendChild(
      cell('Accuracy', summary.answered ? Math.round(summary.accuracy * 100) + '%' : '--')
    );
    if (summary.combo) grid.appendChild(cell('Best streak', String(summary.combo)));
    if (summary.wave) grid.appendChild(cell('Wave reached', String(summary.wave)));
    if (summary.relearn != null) grid.appendChild(cell('Re-learned', String(summary.relearn)));
    grid.appendChild(cell('Chapters touched', String(summary.days)));
    grid.appendChild(cell('XP earned', '+' + U.commas(summary.xp)));
    grid.appendChild(cell('Time', Math.round(summary.seconds) + 's'));
    page.appendChild(grid);

    if (summary.promotion) {
      var promo = U.el('div', 'promotion');
      promo.appendChild(U.el('div', 'promotion-kicker', 'PROMOTED'));
      promo.appendChild(U.el('div', 'promotion-name', summary.promotion.name));
      promo.appendChild(U.el('div', 'promotion-tag', summary.promotion.tag));
      page.appendChild(promo);
    }

    /* Anything earned during the run gets its moment here, since the float that
       announced it mid-run was competing with a falling case at the time. */
    if (summary.commendations && summary.commendations.length) {
      var won = U.el('div', 'promotion promotion-commend');
      won.appendChild(
        U.el(
          'div',
          'promotion-kicker',
          summary.commendations.length > 1 ? 'COMMENDATIONS' : 'COMMENDATION'
        )
      );
      summary.commendations.forEach(function (row) {
        won.appendChild(U.el('div', 'promotion-name', row.name));
        won.appendChild(U.el('div', 'promotion-tag', row.what));
      });
      page.appendChild(won);
    }

    // What this run moved
    var items = NG.deck.all();
    var moved = U.el('section', 'panelbox');
    moved.appendChild(U.el('h2', 'panelbox-title', 'Where that leaves you'));
    var line = U.el('p', 'panelbox-sub');
    var due = NG.srs.dueCount(items);
    var cov = NG.srs.coverage(items);
    line.textContent =
      'You have now seen ' + U.commas(cov.studied) + ' of ' + U.commas(cov.total) +
      ' cards in the guide (' + U.pct(cov.seenFraction) + ' of the material). ' +
      'Across what you have studied, you would currently recall ' +
      U.pct(cov.studiedMastery) + '. ' +
      (due.due
        ? U.plural(due.due, 'card') + ' is now due for review.'
        : 'Nothing is overdue - the scheduler will surface more tomorrow.');
    moved.appendChild(line);
    page.appendChild(moved);

    var actions = U.el('div', 'results-actions');
    var again = U.el('button', 'btn btn-primary', 'Run it again');
    again.type = 'button';
    again.addEventListener('click', function () {
      launch(params.from, params.params || {});
    });
    var rounds = U.el('button', 'btn', 'Review what you missed');
    rounds.type = 'button';
    rounds.addEventListener('click', function () {
      launch('rounds', {});
    });
    var wardBtn = U.el('button', 'btn btn-ghost', 'Back to ward');
    wardBtn.type = 'button';
    wardBtn.addEventListener('click', function () {
      UI.go('ward');
    });
    actions.appendChild(again);
    actions.appendChild(rounds);
    actions.appendChild(wardBtn);
    page.appendChild(actions);

    host.appendChild(page);
  }

  // ------------------------------------------------------------------
  // SETTINGS
  // ------------------------------------------------------------------

  function screenSettings(host) {
    host.appendChild(topBar(null));
    var page = U.el('div', 'page page-settings');
    var settings = S.settings();

    page.appendChild(U.el('h1', 'page-title', 'Profile and settings'));

    var box = U.el('section', 'panelbox');
    function toggle(key, label, help) {
      var row = U.el('label', 'toggle');
      var input = U.el('input');
      input.type = 'checkbox';
      input.checked = !!settings[key];
      input.addEventListener('change', function () {
        settings[key] = input.checked;
        S.save(true);
        if (key === 'sound') NG.audio.setEnabled(input.checked);
      });
      var text = U.el('span', 'toggle-text');
      text.appendChild(U.el('span', 'toggle-label', label));
      text.appendChild(U.el('span', 'toggle-help', help));
      row.appendChild(input);
      row.appendChild(text);
      return row;
    }
    box.appendChild(U.el('h2', 'panelbox-title', 'Play'));
    box.appendChild(
      paceControl(function () {
        UI.go('settings');
      })
    );
    box.appendChild(toggle('sound', 'Sound', 'Procedural monitor tones, alarms and combo cues.'));
    box.appendChild(
      toggle('motion', 'Screen shake and particles', 'Turn off for a calmer, steadier picture.')
    );
    page.appendChild(box);

    var dataBox = U.el('section', 'panelbox');
    dataBox.appendChild(U.el('h2', 'panelbox-title', 'Your progress'));
    dataBox.appendChild(
      U.el(
        'p',
        'panelbox-sub',
        'Everything is stored in this browser only. Export gives you a code you can paste into another browser or share with someone studying the same guide.'
      )
    );
    var codeArea = U.el('textarea', 'codearea');
    codeArea.rows = 4;
    codeArea.placeholder = 'Paste a profile code here to import it';
    var btnRow = U.el('div', 'btnrow');
    var exportBtn = U.el('button', 'btn', 'Export my profile');
    exportBtn.type = 'button';
    exportBtn.addEventListener('click', function () {
      codeArea.value = S.exportString();
      codeArea.select();
    });
    var importBtn = U.el('button', 'btn', 'Import');
    importBtn.type = 'button';
    importBtn.addEventListener('click', function () {
      try {
        S.importString(codeArea.value);
        UI.go('ward');
      } catch (err) {
        codeArea.value = 'That code could not be read.';
      }
    });
    var resetBtn = U.el('button', 'btn btn-danger', 'Reset everything');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', function () {
      if (resetBtn.dataset.armed) {
        S.reset();
        UI.go('ward');
      } else {
        resetBtn.dataset.armed = '1';
        resetBtn.textContent = 'Tap again to erase all progress';
      }
    });
    btnRow.appendChild(exportBtn);
    btnRow.appendChild(importBtn);
    btnRow.appendChild(resetBtn);
    dataBox.appendChild(codeArea);
    dataBox.appendChild(btnRow);
    page.appendChild(dataBox);

    var aboutBox = U.el('section', 'panelbox');
    aboutBox.appendChild(U.el('h2', 'panelbox-title', 'About this build'));
    var meta = NG.data.meta || {};
    aboutBox.appendChild(
      U.el(
        'p',
        'panelbox-sub',
        U.commas(NG.deck.all().length) + ' questions generated from ' + meta.totalDays +
          ' chapters of the teaching guide (' + meta.startDate + ' - ' + meta.endDate +
          '). Every stem, answer, distractor and explanation is text from the guide; nothing medical is invented by the game.'
      )
    );
    page.appendChild(aboutBox);

    host.appendChild(page);
  }

  var SCREENS = {
    ward: screenWard,
    map: screenMap,
    day: screenDay,
    bosses: screenBosses,
    progress: screenProgress,
    results: screenResults,
    settings: screenSettings
  };
})(window.NG || (window.NG = {}));
