/* TRIAGE RUSH - the main arcade mode.

   Cases queue up and the one at the front is on the clock. Answer it before it
   crosses the crash line. Waves add simultaneous load, combos multiply score,
   and a full adrenaline meter buys a short window of slow motion.

   Two rules shape the whole mode:

   1. **Every case gets its full reading window.** Queued cases drift only as
      far as a holding line and cannot crash. The descent that can actually
      kill you starts when a case becomes the focused one, and lasts as long as
      that case's reading load says it should (js/pace.js). Difficulty climbs by
      stacking the queue, never by making a case unreadable - the first cut
      started a case's clock when it *spawned*, so with several queued you often
      got the tail of a descent to read a whole vignette.

   2. **The clock stops while the explanation is on screen.** Time pressure
      belongs on retrieval, not on reading why you were wrong - a game that
      charges you for learning teaches you to skip the learning. */
(function (NG) {
  'use strict';

  var U = NG.util;
  var FX = NG.fx;
  var A = NG.audio;

  var LIVES = 3;
  var SPAWN_GAP = 1.7; // seconds between arrivals
  var WAVE_EVERY = 6; // stabilisations per wave
  var CODE_NEURO_TIME = 7;
  /* No explanation is on a clock, right or wrong: the run freezes on the
     reveal and waits for you. Correct answers used to slide past after a
     couple of seconds on the theory that you already knew it, but the
     discriminations for the wrong options are worth reading whether or not
     you picked the key - and having one kind of answer behave differently is
     its own small friction. */
  // A queued case drifts no further than this fraction of the way down, so it
  // can never reach the crash line before you have been able to read it.
  var HOLD_FRACTION = 0.5;
  var HOLD_SECONDS = 16; // how long an unfocused case takes to reach the hold

  var POD_W = 268;
  var POD_H = 96;
  /* Below this the pod stops being a case card and becomes a tag: there is not
     room for a preview, and the panel underneath is showing the same words at a
     readable size anyway. */
  var COMPACT_STAGE = 210;

  function Pod(prepared, lane, seq) {
    this.p = prepared;
    this.lane = lane;
    this.seq = seq;
    this.y = -POD_H;
    this.speed = 0; // set when the case becomes focused
    this.focused = false;
    this.budget = 0; // ms this case is owed once focused
    this.left = 0; // ms remaining
    this.dead = false;
    this.flash = 0;
  }

  function start(host, opts) {
    var o = opts || {};
    var data = NG.data;
    var settings = NG.store.settings();

    // ---- layout ------------------------------------------------------
    U.clear(host);
    var wrap = U.el('div', 'mode mode-triage');
    var hudBar = U.el('div', 'mode-hud');
    var stageWrap = U.el('div', 'mode-stage');
    var canvas = U.el('canvas', 'stage-canvas');
    var overlay = U.el('div', 'stage-overlay');
    var panelRoot = U.el('div', 'mode-panel');
    stageWrap.appendChild(canvas);
    stageWrap.appendChild(overlay);
    wrap.appendChild(hudBar);
    wrap.appendChild(stageWrap);
    wrap.appendChild(panelRoot);
    host.appendChild(wrap);

    var chipScore = NG.hud.chip('SCORE', '0');
    var chipCombo = NG.hud.chip('COMBO', 'x1');
    var chipWave = NG.hud.chip('WAVE', '1');
    var chipAcc = NG.hud.chip('ACC', '--');
    var lives = NG.hud.lives(LIVES);
    var adrenaline = NG.hud.meter('ADRENALINE', 'meter-adrenaline');
    var quitBtn = U.el('button', 'btn btn-ghost btn-quit', 'End run');
    quitBtn.type = 'button';

    hudBar.appendChild(chipScore);
    hudBar.appendChild(chipCombo);
    hudBar.appendChild(chipWave);
    hudBar.appendChild(chipAcc);
    hudBar.appendChild(lives);
    hudBar.appendChild(adrenaline);
    hudBar.appendChild(quitBtn);

    var banner = NG.hud.banner(overlay);
    var readBar = NG.hud.readBar(function () {
      endReading();
    });
    readBar.hidden = true;
    overlay.appendChild(readBar);

    var panel = new NG.QuizPanel(panelRoot);
    var stage = new FX.Stage(canvas);

    // ---- state -------------------------------------------------------
    var drawer = NG.deck.drawer({
      days: o.days || null,
      kinds: o.kinds || null,
      maxOptions: 4,
      seed: o.seed || 0
    });

    var st = {
      score: 0,
      combo: 0,
      bestCombo: 0,
      wave: 1,
      lives: LIVES,
      stabilised: 0,
      answered: 0,
      right: 0,
      adrenaline: 0,
      codeNeuro: 0,
      pods: [],
      seq: 0,
      focus: null,
      frozen: false,
      spawnIn: 0.35,
      over: false,
      startedAt: performance.now(),
      seenDays: {},
      xp: 0,
      promotion: null
    };

    function maxPods() {
      return Math.min(4, 1 + Math.floor(st.wave / 2));
    }
    /* How tall a pod is, and how much room is kept below the crash line for
       its label. Both were constants, and on a 360x640 phone the constants ate
       the playfield: a 46px margin under an 83px stage left 37px of travel for
       a 96px pod, so the case was clipped and the waiting-room and crash lines
       were 28px apart. Everything here is now a fraction of what there is. */
    function compact() {
      return stage.h < COMPACT_STAGE;
    }
    function podH() {
      return Math.max(34, Math.min(POD_H, stage.h * 0.3));
    }
    function crashY() {
      return stage.h - Math.min(46, Math.max(16, stage.h * 0.13));
    }
    function holdY() {
      /* The hold line is normally halfway down, but it also has to leave the
         focused case an honest run at the crash line - otherwise on a short
         stage a case is released a few pixels above the line it is falling
         to and the descent reads as instantaneous. */
      var cy = crashY();
      return Math.min(cy * HOLD_FRACTION, cy - podH() * 0.75);
    }
    /* Waves squeeze the window only gently, and never past a readable floor.
       Real escalation comes from more cases queued at once. */
    function waveScale() {
      return Math.max(0.72, 1 / (1 + (st.wave - 1) * 0.06));
    }
    function comboMult() {
      return 1 + Math.min(st.combo, 15) * 0.1;
    }

    function refreshHud() {
      chipScore.setValue(U.commas(st.score));
      chipCombo.setValue('x' + comboMult().toFixed(1));
      chipCombo.setTone(st.combo >= 8 ? 'good' : st.combo >= 4 ? 'warn' : null);
      chipWave.setValue(String(st.wave));
      chipAcc.setValue(st.answered ? Math.round((st.right / st.answered) * 100) + '%' : '--');
      lives.setCount(st.lives, LIVES);
      var frac = st.codeNeuro > 0 ? st.codeNeuro / CODE_NEURO_TIME : st.adrenaline / 100;
      adrenaline.set(
        frac,
        st.codeNeuro > 0 ? 'CODE NEURO' : st.adrenaline >= 100 ? 'SPACE' : Math.floor(st.adrenaline) + '%',
        st.codeNeuro > 0 ? 'good' : st.adrenaline >= 100 ? 'warn' : null
      );
    }

    // ---- pods --------------------------------------------------------
    function spawn() {
      var prepared = drawer.next();
      if (!prepared) return;
      var lanes = maxPods();
      var taken = {};
      st.pods.forEach(function (p) {
        taken[p.lane] = true;
      });
      var lane = 0;
      for (var i = 0; i < lanes; i++) {
        if (!taken[i]) {
          lane = i;
          break;
        }
      }
      st.pods.push(new Pod(prepared, lane, st.seq++));
      st.seenDays[prepared.day] = true;
    }

    function podX(pod) {
      var lanes = maxPods();
      var slot = stage.w / (lanes + 1);
      return slot * (pod.lane + 1);
    }

    /* Oldest arrival first. Picking the lowest pod instead would let a case
       that just spawned jump the queue on a tall screen. */
    function pickFocus() {
      var best = null;
      for (var i = 0; i < st.pods.length; i++) {
        var pod = st.pods[i];
        if (pod.dead) continue;
        if (!best || pod.seq < best.seq) best = pod;
      }
      if (best === st.focus) return;
      st.focus = best;
      if (!best) {
        panel.clear();
        return;
      }
      if (!best.focused) {
        best.focused = true;
        best.budget = budgetFor(best.p);
        best.left = best.budget;
        /* Whatever distance is left gets covered in exactly the window this
           case is owed, wherever it sits in the queue - but never from above
           the top edge. A case can be promoted while it is still entering, and
           on a short stage that meant the first second of your own window was
           spent watching a pod you could not see yet. */
        best.startY = Math.max(best.y, podH() / 2 + 4);
        best.y = best.startY;
      }
      panel.show(best.p, onAnswer);
    }

    // ---- answering ---------------------------------------------------
    function budgetFor(prepared) {
      return NG.pace.budgetMs(prepared, waveScale(), 5);
    }

    function onAnswer(index, elapsed) {
      var pod = st.focus;
      if (!pod || st.over) return;
      var prepared = pod.p;
      var correct = index === prepared.correct;

      /* Grade against the window this case actually got, not a fresh
         recomputation - the wave may have advanced since it was focused. */
      var paid = NG.reward.answer(
        prepared.item, correct, elapsed, pod.budget || budgetFor(prepared)
      );
      st.answered++;
      drawer.report(correct);
      NG.reward.bank(st, paid, stage, podX(pod), pod.y);

      var px = podX(pod);
      var py = pod.y;

      if (correct) {
        st.right++;
        st.combo++;
        if (st.combo > st.bestCombo) st.bestCombo = st.combo;
        st.stabilised++;

        var gained = Math.round(paid.base * comboMult() * (st.codeNeuro > 0 ? 2 : 1));
        st.score += gained;
        st.adrenaline = U.clamp(st.adrenaline + 9 + Math.min(st.combo, 10), 0, 100);

        A.correct(st.combo);
        A.stabilize();
        FX.burst(stage, px, py, FX.PALETTE.good, 26, 300);
        FX.ring(stage, px, py, FX.PALETTE.good, 120, 0.55, 4);
        FX.float(stage, px, py - 24, '+' + gained, FX.PALETTE.good, 22);
        if (st.combo >= 3) {
          FX.float(stage, px, py - 54, st.combo + ' STREAK', FX.PALETTE.accent, 15, 40);
        }
        stage.kick(0.35);

        if (st.stabilised % WAVE_EVERY === 0) nextWave();
      } else {
        st.combo = 0;
        pod.speed *= 1.45;
        pod.flash = 1;
        A.wrong();
        FX.burst(stage, px, py, FX.PALETTE.bad, 20, 260);
        FX.float(stage, px, py - 24, 'MISS', FX.PALETTE.bad, 20);
        stage.kick(0.85);
      }

      panel.reveal(index);
      beginReading();
      pod.answered = true;
      pod.correct = correct;
      refreshHud();
    }

    function beginReading() {
      st.frozen = true;
      readBar.show();
    }

    function endReading() {
      if (!st.frozen) return;
      st.frozen = false;
      readBar.hidden = true;
      var pod = st.focus;
      if (pod && pod.answered) {
        pod.dead = true;
        st.pods.splice(st.pods.indexOf(pod), 1);
        st.focus = null;
      }
      pickFocus();
    }

    function nextWave() {
      st.wave++;
      A.wave();
      banner.show('WAVE ' + st.wave, maxPods() + ' cases at once', 'banner-wave', 1300);
      stage.kick(0.5);
    }

    function crash(pod) {
      st.lives--;
      st.combo = 0;
      st.answered++;
      NG.srs.review(pod.p.item, false, pod.budget, pod.budget);
      drawer.report(false);
      A.flatline();
      stage.kick(1.3);
      FX.burst(stage, podX(pod), crashY(), FX.PALETTE.bad, 34, 380);
      FX.float(stage, podX(pod), crashY() - 30, 'FLATLINE', FX.PALETTE.bad, 24);
      pod.dead = true;
      st.pods.splice(st.pods.indexOf(pod), 1);
      refreshHud();

      if (st.lives <= 0) return finish(false);
      banner.show('PATIENT LOST', U.plural(st.lives, 'life') + ' left', 'banner-bad', 1200);

      if (st.focus === pod) {
        // Running out of time is the moment you most need the answer - showing
        // the next case instead would waste the failure. Same freeze as a
        // wrong answer, so nothing else deteriorates while you read it.
        pod.answered = true;
        st.focus = null;
        panel.timeoutReveal();
        beginReading();
      }
    }

    function triggerCodeNeuro() {
      if (st.adrenaline < 100 || st.codeNeuro > 0 || st.over) return;
      st.adrenaline = 0;
      st.codeNeuro = CODE_NEURO_TIME;
      stage.timeScale = 0.42;
      A.codeNeuro();
      stage.kick(1.1);
      banner.show('CODE NEURO', 'Slow motion - double score', 'banner-code', 1600);
      refreshHud();
    }

    // ---- loop --------------------------------------------------------
    stage.start(function (dt, rawDt, ctx) {
      // background
      FX.drawBench(ctx, stage);
      FX.drawGrid(ctx, stage, 40);
      var worstHealth = 1;
      st.pods.forEach(function (p) {
        worstHealth = Math.min(worstHealth, 1 - U.clamp(p.y / crashY(), 0, 1));
      });
      // The trace belongs to the bedside monitor at the bottom of the bench,
      // not floating in the middle of an empty field.
      FX.drawEkg(ctx, stage, {
        y: crashY() - 44,
        amp: Math.min(46, stage.h * 0.09),
        health: st.lives / LIVES,
        speed: 0.5 + st.wave * 0.05,
        lineWidth: 2.2
      });
      drawLanes(ctx);

      // crash line
      var cy = crashY();
      var danger = 1 - worstHealth;
      ctx.save();
      ctx.strokeStyle =
        danger > 0.72 ? 'rgba(255,56,56,' + (0.5 + 0.4 * Math.sin(stage.time * 12)) + ')' : 'rgba(255,56,56,0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([9, 7]);
      ctx.beginPath();
      ctx.moveTo(0, cy);
      ctx.lineTo(stage.w, cy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,56,56,0.6)';
      ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText('CRASH LINE', 10, cy - 5);
      ctx.restore();

      if (st.codeNeuro > 0) {
        st.codeNeuro -= rawDt;
        if (st.codeNeuro <= 0) {
          st.codeNeuro = 0;
          stage.timeScale = 1;
        }
        ctx.save();
        ctx.fillStyle = 'rgba(255,179,38,0.05)';
        ctx.fillRect(0, 0, stage.w, stage.h);
        ctx.restore();
        refreshHud();
      }

      if (!st.frozen && !st.over) {
        st.spawnIn -= dt;
        // With the ward empty there is nothing to read and nothing to do, so
        // refill fast; otherwise stagger arrivals.
        if (st.pods.length === 0) st.spawnIn = Math.min(st.spawnIn, 0.18);
        if (st.spawnIn <= 0 && st.pods.length < maxPods()) {
          spawn();
          st.spawnIn = SPAWN_GAP / (1 + (st.wave - 1) * 0.08);
        }
        pickFocus();

        var hold = holdY();
        var driftRate = hold / HOLD_SECONDS;
        for (var i = st.pods.length - 1; i >= 0; i--) {
          var pod = st.pods[i];
          if (pod.focused) {
            // Position is driven from the remaining time rather than
            // integrated from a speed, so the case reaches the line exactly
            // when its window runs out even if the window is resized.
            pod.left = Math.max(0, pod.left - dt * 1000);
            var t = pod.budget ? 1 - pod.left / pod.budget : 1;
            pod.y = pod.startY + (cy - pod.startY) * t;
            if (pod.left <= 0) crash(pod);
          } else {
            // Queued: drift toward the holding line and stop. A case you have
            // not been able to read yet must never be able to kill you.
            pod.y = Math.min(hold, pod.y + driftRate * dt);
          }
        }
      }

      drawPods(ctx);
    });

    function podWidth() {
      return Math.min(POD_W, stage.w / (maxPods() + 0.45));
    }

    /* Faint columns and an incoming marker, so an empty moment still reads as
       "a ward waiting for the next case" rather than a blank canvas. */
    function drawLanes(ctx) {
      var lanes = maxPods();
      var w = podWidth();
      ctx.save();
      ctx.strokeStyle = 'rgba(38,240,240,0.09)';
      ctx.lineWidth = 1;
      for (var i = 0; i < lanes; i++) {
        var slot = (stage.w / (lanes + 1)) * (i + 1);
        ctx.beginPath();
        ctx.moveTo(slot - w / 2, 0);
        ctx.lineTo(slot - w / 2, crashY());
        ctx.moveTo(slot + w / 2, 0);
        ctx.lineTo(slot + w / 2, crashY());
        ctx.stroke();
      }
      // The holding line: queued cases stop here, so it is visible proof that
      // nothing can reach the crash line before you have read it.
      var hold = holdY();
      ctx.strokeStyle = 'rgba(38,240,240,0.2)';
      ctx.setLineDash([3, 9]);
      ctx.beginPath();
      ctx.moveTo(0, hold);
      ctx.lineTo(stage.w, hold);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(38,240,240,0.45)';
      ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText('WAITING ROOM', 10, hold - 4);

      if (!st.frozen && st.pods.length < lanes) {
        var pulse = 0.35 + 0.35 * Math.sin(stage.time * 5);
        ctx.fillStyle = 'rgba(255,179,38,' + pulse.toFixed(3) + ')';
        ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('INCOMING', stage.w / 2, 10);
      }
      ctx.restore();
    }

    function drawPods(ctx) {
      var cy = crashY();
      var w = podWidth();
      var h = podH();
      var tight = compact();
      for (var i = 0; i < st.pods.length; i++) {
        var pod = st.pods[i];
        var x = podX(pod);
        var y = pod.y;
        var focused = pod === st.focus;
        // Urgency is time remaining, not screen position: a queued case parked
        // at the holding line is not urgent, it is simply waiting.
        var urgency = pod.focused && pod.budget ? 1 - pod.left / pod.budget : 0;

        pod.flash = Math.max(0, pod.flash - 0.05);

        var color = !pod.focused
          ? '#72a893'
          : urgency > 0.78
            ? FX.PALETTE.bad
            : urgency > 0.5
              ? FX.PALETTE.warn
              : FX.PALETTE.cool;
        if (pod.flash > 0) color = FX.PALETTE.bad;

        ctx.save();
        ctx.globalAlpha = focused ? 1 : 0.82;

        if (focused && urgency > 0.6) {
          // A halo that tightens as the case approaches the line.
          ctx.strokeStyle = 'rgba(255,56,56,' + ((urgency - 0.6) * 1.6).toFixed(3) + ')';
          ctx.lineWidth = 2;
          FX.roundRect(ctx, x - w / 2 - 8, y - h / 2 - 8, w + 16, h + 16, 18);
          ctx.stroke();
        }

        FX.roundRect(ctx, x - w / 2, y - h / 2, w, h, 13);
        ctx.fillStyle = focused ? 'rgba(9,24,20,0.94)' : 'rgba(6,16,13,0.82)';
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = focused ? 2.6 : 1.3;
        ctx.stroke();

        if (focused) {
          ctx.strokeStyle = 'rgba(255,179,38,0.55)';
          ctx.lineWidth = 1;
          FX.roundRect(ctx, x - w / 2 - 4, y - h / 2 - 4, w + 8, h + 8, 16);
          ctx.stroke();
        }

        var pad = tight ? 9 : 13;
        var left = x - w / 2 + pad;
        var top = y - h / 2;

        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = color;
        ctx.font = '800 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText('DAY ' + U.pad2(pod.p.day), left, top + (tight ? 7 : 10));

        ctx.textAlign = 'right';
        ctx.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        if (pod.focused) {
          // Seconds left, so the window is a number you can plan against
          // rather than a bar you have to eyeball.
          ctx.fillStyle = urgency > 0.72 ? FX.PALETTE.bad : 'rgba(209,247,224,0.6)';
          ctx.fillText(
            Math.ceil(pod.left / 1000) + 's', x + w / 2 - pad, top + (tight ? 7 : 10)
          );
        } else {
          ctx.fillStyle = 'rgba(209,247,224,0.42)';
          ctx.fillText('WAITING', x + w / 2 - pad, top + (tight ? 7 : 10));
        }

        /* A two-line preview of the case, so the pod is the case and not a
           token. Both lines are set identically: an earlier version dimmed the
           second one, which over a scanline overlay read as a rendering fault
           rather than as hierarchy.

           On a short stage there is no room for it, and no need either - the
           panel below is showing the same words at a size you can actually
           read. The pod falls back to being a tag with a clock. */
        if (!tight) {
          ctx.textAlign = 'left';
          var previewFont = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.font = previewFont;
          var label = pod.p.lead || pod.p.stem;
          var lines = FX.wrap(ctx, label, w - pad * 2, previewFont);
          ctx.fillStyle = '#ffffff';
          // A little bloom under the type, so it survives the scanlines.
          ctx.shadowColor = 'rgba(0,0,0,0.9)';
          ctx.shadowBlur = 4;
          ctx.fillText(lines[0] || '', left, top + 29);
          if (lines[1]) {
            var second = lines[2] ? lines[1].replace(/\s+\S*$/, '') + '…' : lines[1];
            ctx.fillText(second, left, top + 47);
          }
          ctx.shadowBlur = 0;
        }

        // vitals bar
        var barW = w - pad * 2;
        var barH = tight ? 4 : 5;
        var barY = y + h / 2 - (tight ? 10 : 17);
        ctx.fillStyle = 'rgba(209,247,224,0.14)';
        ctx.fillRect(left, barY, barW, barH);
        ctx.fillStyle = color;
        ctx.fillRect(left, barY, barW * (1 - urgency), barH);

        ctx.restore();
      }
    }

    // ---- input -------------------------------------------------------
    var offKeys = U.on(document, 'keydown', function (evt) {
      if (st.over) return;
      if (evt.code === 'Space' || evt.code === 'Enter') {
        evt.preventDefault();
        if (st.frozen) endReading();
        else if (evt.code === 'Space') triggerCodeNeuro();
      } else if (evt.key === 'Escape') {
        finish(false, true);
      }
    });
    quitBtn.addEventListener('click', function () {
      finish(false, true);
    });

    // ---- end ---------------------------------------------------------
    function finish(won, quit) {
      if (st.over) return;
      st.over = true;
      stage.timeScale = 1;
      A.stopHeartbeat();
      if (!quit) A.defeat();
      /* A run finished with every life intact and nothing missed. Deliberately
         not "a high score" - a score commendation would reward playing the
         easy chapters, this rewards not letting a case arrest. */
      if (!quit && st.lives === LIVES && st.answered >= 10 && st.right === st.answered) {
        var ts = NG.store.get().stats;
        ts.perfectRuns = (ts.perfectRuns || 0) + 1;
      }
      var seconds = (performance.now() - st.startedAt) / 1000;
      var summary = {
        mode: 'triage',
        modeName: 'Triage Rush',
        score: st.score,
        combo: st.bestCombo,
        answered: st.answered,
        right: st.right,
        accuracy: st.answered ? st.right / st.answered : 0,
        wave: st.wave,
        seconds: seconds,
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
      offKeys();
      stage.destroy();
      panel.destroy();
      banner.destroy();
    }

    refreshHud();
    banner.show('TRIAGE RUSH', 'Answer before the case crashes', 'banner-wave', 1600);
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
  NG.modes.triage = { start: start };
})(window.NG || (window.NG = {}));
