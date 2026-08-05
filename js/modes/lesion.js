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
  /* A correct lock moves on by itself, scaled by reading pace. A wrong site or
     a timeout holds until the player continues: that verdict names the region
     it actually localises to, which is the entire point of the mode. */
  var REVEAL_RIGHT = 2400;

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
      revealIn: 0,
      hover: null,
      chosen: null,
      over: false,
      startedAt: performance.now(),
      seenDays: {}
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

    /* Leave the verdict. Reached from the auto-advance after a correct lock,
       from SPACE, and from the Continue button on a held verdict. */
    function advance() {
      if (st.phase !== 'revealing') return;
      st.revealIn = 0;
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

      NG.srs.review(st.current.item, correct, elapsed, st.budget);
      drawer.report(correct);

      var target = NX.center(layout, st.current.node);

      if (correct) {
        st.right++;
        st.streak++;
        if (st.streak > st.bestStreak) st.bestStreak = st.streak;
        var speedFrac = U.clamp(1 - elapsed / st.budget, 0, 1);
        var perfect = elapsed < 2200;
        var gained = Math.round(
          (140 + speedFrac * 200 + st.current.tier * 25) * (1 + Math.min(st.streak, 12) * 0.09)
        );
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
        st.revealIn = (REVEAL_RIGHT * NG.pace.get().mult) / 1000;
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
        st.revealIn = null;
      }

      // Out of lives: hold, so the last verdict can actually be read. Decided
      // *before* the verdict renders, because that is what puts the Continue
      // button on it.
      if (st.misses >= MISSES_ALLOWED) st.revealIn = null;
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
      if (st.revealIn == null) {
        var go = U.el('button', 'btn btn-primary btn-sm lesion-continue', 'Continue  (space)');
        go.type = 'button';
        go.addEventListener('click', function (evt) {
          evt.preventDefault();
          advance();
        });
        verdict.appendChild(go);
      }
      verdict.hidden = false;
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
      } else if (st.phase === 'revealing' && st.revealIn != null) {
        // null holds the verdict until the player continues; the map keeps
        // drawing underneath either way, so this must not skip the frame.
        st.revealIn -= rawDt;
        if (st.revealIn <= 0) advance();
      }

      var revealing = st.phase === 'revealing' && st.current;
      var missed = revealing && st.chosen !== st.current.node;
      NX.draw(ctx, stage, layout, {
        hover: st.phase === 'asking' ? st.hover : null,
        correct: revealing && !missed ? st.current.node : null,
        wrong: missed && st.chosen ? st.chosen : null,
        reveal: missed ? st.current.node : null,
        showLabels: true
      });
    });

    // ---- pointer -----------------------------------------------------
    function pointAt(evt) {
      var rect = canvas.getBoundingClientRect();
      return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
    }

    var offMove = U.on(canvas, 'pointermove', function (evt) {
      var p = pointAt(evt);
      var node = NX.hitTest(layout, p.x, p.y);
      var id = node ? node.id : null;
      if (id !== st.hover) {
        st.hover = id;
        canvas.style.cursor = id ? 'pointer' : 'default';
      }
    });

    var offDown = U.on(canvas, 'pointerdown', function (evt) {
      evt.preventDefault();
      A.unlock();
      var p = pointAt(evt);
      var node = NX.hitTest(layout, p.x, p.y);
      if (node) {
        A.select();
        lock(node.id);
      }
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
        xp: Math.round(st.score / 12)
      };
      NG.store.recordRun(summary);
      NG.store.touchStreak();
      summary.promotion = NG.store.addXp(summary.xp);
      cleanup();
      if (o.onExit) o.onExit(summary);
    }

    function cleanup() {
      offMove();
      offDown();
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
