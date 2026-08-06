/* LESION LOCK - point at the lesion before the clock runs out.

   The study guide's whole method is "localise first, then name the disease",
   so this mode makes localisation the literal input: read the finding, click
   the place on the neuraxis. Items come only from columns the guide itself
   labels as localisations, so the target is always exactly what the key says. */
(function (NG) {
  'use strict';

  var U = NG.util;
  var FX = NG.fx;
  var A = NG.audio;
  var NX = NG.neuraxis;

  var RUN_LENGTH = 20;
  var MISSES_ALLOWED = 3;
  /* No verdict is on a clock, right or wrong. It names the region the finding
     actually localises to and what every other option would have been, which
     is the entire point of the mode - and worth reading whether or not you
     clicked the right site. */

  function start(host, opts) {
    var o = opts || {};

    U.clear(host);
    var wrap = U.el('div', 'mode mode-lesion');
    var hudBar = U.el('div', 'mode-hud');
    var prompt = U.el('div', 'lesion-prompt');
    var stageWrap = U.el('div', 'mode-stage');
    var canvas = U.el('canvas', 'stage-canvas');
    var overlay = U.el('div', 'stage-overlay');
    stageWrap.appendChild(canvas);
    stageWrap.appendChild(overlay);
    wrap.appendChild(hudBar);
    wrap.appendChild(prompt);
    wrap.appendChild(stageWrap);
    host.appendChild(wrap);

    var chipScore = NG.hud.chip('SCORE', '0');
    var chipStreak = NG.hud.chip('LOCK STREAK', '0');
    var chipProgress = NG.hud.chip('CASE', '1/' + RUN_LENGTH);
    var lives = NG.hud.lives(MISSES_ALLOWED);
    var quitBtn = U.el('button', 'btn btn-ghost btn-quit', 'End run');
    quitBtn.type = 'button';
    hudBar.appendChild(chipScore);
    hudBar.appendChild(chipStreak);
    hudBar.appendChild(chipProgress);
    hudBar.appendChild(lives);
    hudBar.appendChild(quitBtn);

    var promptMeta = U.el('div', 'lesion-meta');
    var promptText = U.el('div', 'lesion-text', 'Locating...');
    var timerTrack = U.el('div', 'lesion-timer');
    var timerFill = U.el('div', 'lesion-timer-fill');
    timerTrack.appendChild(timerFill);
    prompt.appendChild(promptMeta);
    prompt.appendChild(promptText);
    prompt.appendChild(timerTrack);

    var verdict = U.el('div', 'lesion-verdict');
    verdict.hidden = true;
    overlay.appendChild(verdict);
    var banner = NG.hud.banner(overlay);

    var stage = new FX.Stage(canvas);
    var layout = NX.layout(stage);

    var pool = NG.deck.pool({ node: true });
    var drawer = NG.deck.drawer({ node: true, seed: o.seed || 0 });

    var st = {
      score: 0,
      streak: 0,
      bestStreak: 0,
      misses: 0,
      index: 0,
      answered: 0,
      right: 0,
      phase: 'asking',
      current: null,
      timer: 0,
      budget: 0,
      hover: null,
      chosen: null,
      over: false,
      startedAt: performance.now(),
      seenDays: {},
      xp: 0,
      promotion: null
    };

    function refreshHud() {
      chipScore.setValue(U.commas(st.score));
      chipStreak.setValue(String(st.streak));
      chipStreak.setTone(st.streak >= 5 ? 'good' : st.streak >= 3 ? 'warn' : null);
      chipProgress.setValue(Math.min(st.index + 1, RUN_LENGTH) + '/' + RUN_LENGTH);
      lives.setCount(MISSES_ALLOWED - st.misses, MISSES_ALLOWED);
    }

    function budgetFor(prepared) {
      // Scaled by the finding's reading load, then tightened slightly as the
      // streak climbs - staying hot should cost something, but never enough to
      // make the finding unreadable.
      var streakSqueeze = 1 - Math.min(st.streak, 8) * 0.025; // 1.0 -> 0.8
      return NG.pace.budgetMs(prepared, streakSqueeze, 5);
    }

    /* Leave the verdict. Only ever reached from the player - SPACE or the
       Continue button - because nothing dismisses it on a timer. */
    function advance() {
      if (st.phase !== 'revealing') return;
      if (st.misses >= MISSES_ALLOWED) finish(false);
      else nextCase();
    }

    function nextCase() {
      if (st.index >= RUN_LENGTH) {
        finish(true);
        return;
      }
      var prepared = drawer.next();
      if (!prepared) {
        finish(true);
        return;
      }
      st.current = prepared;
      st.seenDays[prepared.day] = true;
      st.phase = 'asking';
      /* Every finding is asked from the same angle. Whatever the last verdict
         turned the model to, or wherever the player dragged it, it eases back
         before the next one appears - otherwise two runs of the same item are
         not the same question. */
      NX.spin(false);
      NX.home();
      st.chosen = null;
      st.budget = budgetFor(prepared);
      st.timer = st.budget / 1000;

      U.clear(promptMeta);
      promptMeta.appendChild(U.el('span', 'tag tag-day', 'DAY ' + U.pad2(prepared.day)));
      promptMeta.appendChild(U.el('span', 'tag tag-kind', 'LOCALISE'));
      if (prepared.section) {
        promptMeta.appendChild(U.el('span', 'tag tag-section', prepared.section));
      }
      promptText.textContent = prepared.stem;
      verdict.hidden = true;
      refreshHud();
    }

    function lock(nodeId) {
      if (st.phase !== 'asking' || !st.current) return;
      var elapsed = st.budget - st.timer * 1000;
      var correct = nodeId === st.current.node;
      st.chosen = nodeId;
      st.phase = 'revealing';
      st.answered++;
      st.index++;

      var paid = NG.reward.answer(st.current.item, correct, elapsed, st.budget);
      drawer.report(correct);

      var target = NX.center(layout, st.current.node);
      NG.reward.bank(st, paid, stage, target.x, target.y);

      if (correct) {
        st.right++;
        st.streak++;
        if (st.streak > st.bestStreak) st.bestStreak = st.streak;
        // Which sites you can actually localise to, for the whole-neuraxis
        // commendation - four easy ones repeated is not the same as covering it.
        var seenSites = NG.store.get().stats.sites;
        seenSites[st.current.node] = (seenSites[st.current.node] || 0) + 1;
        var perfect = elapsed < 2200;
        var gained = Math.round(paid.base * (1 + Math.min(st.streak, 12) * 0.09));
        if (perfect) gained = Math.round(gained * 1.35);
        st.score += gained;
        A.correct(st.streak);
        FX.burst(stage, target.x, target.y, FX.PALETTE.good, 28, 300);
        FX.ring(stage, target.x, target.y, FX.PALETTE.good, 150, 0.6, 4);
        FX.float(stage, target.x, target.y - 34, '+' + gained, FX.PALETTE.good, 22);
        if (perfect) {
          FX.float(stage, target.x, target.y - 64, 'PERFECT LOCK', FX.PALETTE.accent, 15, 42);
        }
        stage.kick(0.4);

      } else {
        st.streak = 0;
        st.misses++;
        A.wrong();
        if (nodeId) {
          var wrongAt = NX.center(layout, nodeId);
          FX.burst(stage, wrongAt.x, wrongAt.y, FX.PALETTE.bad, 18, 240);
        }
        FX.ring(stage, target.x, target.y, FX.PALETTE.warn, 170, 0.9, 3);
        stage.kick(0.9);
      }

      /* Nothing left to click, so the model turns and tucks itself into
         whatever the explanation leaves it, showing the site it is naming. */
      NX.spin(true);
      showVerdict(correct, nodeId);
      refreshHud();
    }

    function showVerdict(correct, nodeId) {
      U.clear(verdict);
      var head = U.el('div', 'verdict-head ' + (correct ? 'is-right' : 'is-wrong'));
      head.textContent = correct ? 'LOCKED' : nodeId ? 'WRONG SITE' : 'TIME OUT';
      verdict.appendChild(head);

      if (!correct) {
        var target = U.el('div', 'verdict-target');
        target.textContent =
          'Localises to: ' + NX.label(st.current.node) +
          (nodeId ? '   (you picked ' + NX.label(nodeId) + ')' : '');
        verdict.appendChild(target);
      }
      NG.explain(verdict, st.current);
      var go = U.el('button', 'btn btn-primary btn-sm lesion-continue', 'Continue  (space)');
      go.type = 'button';
      go.addEventListener('click', function (evt) {
        evt.preventDefault();
        advance();
      });
      verdict.appendChild(go);
      verdict.hidden = false;

      /* Measure rather than assume. A complete explanation is as tall as its
         longest wrong-option line, so the room left over differs by item and
         by viewport - the model has to be told, not given a constant that
         happens to be right once.

         Which way it gets out of the way depends on the shape of what is
         left. On a wide screen the panel is pinned to one side and the model
         keeps its full height beside it; on a narrow one it spans the width
         and the model takes the strip above. Fitting the whole neuraxis into
         that strip on a desktop is what the first version did, and it turned
         the reveal into a thumbnail. */
      var vr = verdict.getBoundingClientRect();
      var cr = canvas.getBoundingClientRect();
      if (!cr.width || !cr.height) return;
      var freeW = (vr.left - cr.left - 16) / cr.width;
      var freeH = (vr.top - cr.top - 14) / cr.height;
      if (freeW >= 0.34) NX.frame({ x: 0, y: 0, w: freeW, h: 1 });
      else NX.frame({ x: 0, y: 0, w: 1, h: freeH });
    }

    // ---- loop --------------------------------------------------------
    stage.start(function (dt, rawDt, ctx) {
      layout = NX.layout(stage);
      FX.drawBench(ctx, stage);
      FX.drawGrid(ctx, stage, 44);

      if (st.phase === 'asking' && st.current) {
        st.timer -= rawDt;
        timerFill.style.width = U.clamp(st.timer / (st.budget / 1000), 0, 1) * 100 + '%';
        var frac = st.timer / (st.budget / 1000);
        timerTrack.classList.toggle('is-critical', frac < 0.28);
        if (frac < 0.28 && Math.floor(stage.time * 4) % 2 === 0 && !st.beeped) {
          st.beeped = true;
          A.blip();
          setTimeout(function () {
            st.beeped = false;
          }, 240);
        }
        if (st.timer <= 0) lock(null);
      }
      // A revealed verdict just waits; the map keeps drawing underneath it.

      var revealing = st.phase === 'revealing' && st.current;
      var missed = revealing && st.chosen !== st.current.node;
      NX.draw(ctx, stage, layout, {
        dt: rawDt,
        hover: st.phase === 'asking' ? st.hover : null,
        correct: revealing && !missed ? st.current.node : null,
        wrong: missed && st.chosen ? st.chosen : null,
        reveal: missed ? st.current.node : null,
        showLabels: revealing ? 'hot' : true
      });
    });

    // ---- pointer -----------------------------------------------------
    function pointAt(evt) {
      var rect = canvas.getBoundingClientRect();
      return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
    }

    /* Pointer: a press that moves is an orbit, a press that does not is a
       lock. The answer therefore commits on release rather than on press,
       because until you let go the machine cannot know which one you meant. */
    var drag = null;
    var DRAG_SLOP = 5;

    var offMove = U.on(canvas, 'pointermove', function (evt) {
      var p = pointAt(evt);
      if (drag) {
        var dx = p.x - drag.x;
        var dy = p.y - drag.y;
        if (!drag.moved && Math.abs(dx) + Math.abs(dy) > DRAG_SLOP) drag.moved = true;
        if (drag.moved) {
          NX.orbit(dx, dy);
          drag.x = p.x;
          drag.y = p.y;
          st.hover = null;
          canvas.style.cursor = 'grabbing';
        }
        return;
      }
      var node = NX.hitTest(layout, p.x, p.y);
      var id = node ? node.id : null;
      if (id !== st.hover) {
        st.hover = id;
        canvas.style.cursor = id ? 'pointer' : 'grab';
      }
    });

    var offDown = U.on(canvas, 'pointerdown', function (evt) {
      evt.preventDefault();
      A.unlock();
      var p = pointAt(evt);
      drag = { x: p.x, y: p.y, startX: p.x, startY: p.y, moved: false };
      if (canvas.setPointerCapture) canvas.setPointerCapture(evt.pointerId);
    });

    var offUp = U.on(canvas, 'pointerup', function (evt) {
      var wasDrag = drag && drag.moved;
      drag = null;
      canvas.style.cursor = 'grab';
      if (wasDrag) return;
      var p = pointAt(evt);
      var node = NX.hitTest(layout, p.x, p.y);
      if (node) {
        A.select();
        lock(node.id);
      }
    });

    var offCancel = U.on(canvas, 'pointercancel', function () {
      drag = null;
    });

    var offLeave = U.on(canvas, 'pointerleave', function () {
      st.hover = null;
    });

    var offKeys = U.on(document, 'keydown', function (evt) {
      if (evt.key === 'Escape') finish(false, true);
      if (evt.code === 'Space' && st.phase === 'revealing') {
        evt.preventDefault();
        advance();
      }
    });
    quitBtn.addEventListener('click', function () {
      finish(false, true);
    });

    function finish(completed, quit) {
      if (st.over) return;
      st.over = true;
      var seconds = (performance.now() - st.startedAt) / 1000;
      if (completed) {
        var bonus = Math.round(st.score * (st.right / Math.max(1, st.answered)) * 0.25);
        st.score += bonus;
        A.promote();
      } else if (!quit) {
        A.defeat();
      }
      var summary = {
        mode: 'lesion',
        modeName: 'Lesion Lock',
        score: st.score,
        combo: st.bestStreak,
        answered: st.answered,
        right: st.right,
        accuracy: st.answered ? st.right / st.answered : 0,
        seconds: seconds,
        completed: !!completed,
        quit: !!quit,
        days: Object.keys(st.seenDays).length,
        xp: st.xp
      };
      NG.store.recordRun(summary);
      NG.store.touchStreak();
      /* XP was banked answer by answer, so the summary reports rather than
         awards - paying it again here would double every run. */
      summary.promotion = st.promotion || null;
      summary.commendations = NG.commend.check();
      cleanup();
      if (o.onExit) o.onExit(summary);
    }

    function cleanup() {
      offMove();
      offDown();
      offUp();
      offCancel();
      offLeave();
      offKeys();
      stage.destroy();
      banner.destroy();
    }

    refreshHud();
    banner.show('LESION LOCK', 'Click where the lesion is', 'banner-wave', 1700);
    if (!pool.length) {
      promptText.textContent = 'No localisation items available.';
    } else {
      nextCase();
    }
    A.unlock();

    return {
      stop: function () {
        if (!st.over) {
          st.over = true;
          cleanup();
        }
      }
    };
  }

  NG.modes = NG.modes || {};
  NG.modes.lesion = { start: start };
})(window.NG || (window.NG = {}));
