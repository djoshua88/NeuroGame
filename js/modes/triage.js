/* TRIAGE RUSH - the main arcade mode.

   Cases descend toward a crash line. You answer the one closest to crashing.
   Speed and simultaneous load climb wave by wave, combos multiply score, and a
   full adrenaline meter buys a short window of slow motion.

   One rule shapes the whole mode: **the clock stops while the explanation is
   on screen.** Time pressure belongs on retrieval, not on reading why you were
   wrong - a game that charges you for learning teaches you to skip the
   learning. */
(function (NG) {
  'use strict';

  var U = NG.util;
  var FX = NG.fx;
  var A = NG.audio;

  var LIVES = 3;
  var SPAWN_GAP = 0.75; // seconds between spawns
  var FALL_SECONDS = 9.5; // spawn-to-crash at wave 1
  var WAVE_EVERY = 6; // stabilisations per wave
  var CODE_NEURO_TIME = 7;
  var READ_MS = { right: 1500, wrong: 3400 };

  var POD_W = 268;
  var POD_H = 88;

  function Pod(prepared, lane, speed) {
    this.p = prepared;
    this.lane = lane;
    this.y = -POD_H;
    this.speed = speed;
    this.dead = false;
    this.flash = 0;
    this.wobble = Math.random() * 6.28;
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
    var readBar = NG.hud.readBar();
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
      focus: null,
      frozen: false,
      reading: 0,
      readingTotal: 0,
      spawnIn: 0.35,
      over: false,
      startedAt: performance.now(),
      seenDays: {}
    };

    function maxPods() {
      return Math.min(4, 1 + Math.floor(st.wave / 2));
    }
    /* Derive speed from the distance the pod actually has to travel, so a case
       takes the same number of seconds on a laptop and on a tall monitor.
       A fixed px/sec made the game trivially slow on big screens. */
    function fallSpeed() {
      var seconds = FALL_SECONDS / (1 + (st.wave - 1) * 0.15);
      return (crashY() + POD_H) / Math.max(2.6, seconds);
    }
    function crashY() {
      return stage.h - 46;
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
      st.pods.push(new Pod(prepared, lane, fallSpeed() * (0.86 + Math.random() * 0.3)));
      st.seenDays[prepared.day] = true;
    }

    function podX(pod) {
      var lanes = maxPods();
      var slot = stage.w / (lanes + 1);
      return slot * (pod.lane + 1);
    }

    function pickFocus() {
      var best = null;
      for (var i = 0; i < st.pods.length; i++) {
        if (st.pods[i].dead) continue;
        if (!best || st.pods[i].y > best.y) best = st.pods[i];
      }
      if (best === st.focus) return;
      st.focus = best;
      if (best) {
        panel.show(best.p, onAnswer);
      } else {
        panel.clear();
      }
    }

    // ---- answering ---------------------------------------------------
    function budgetFor(prepared) {
      return 3800 + prepared.tier * 1700;
    }

    function onAnswer(index, elapsed) {
      var pod = st.focus;
      if (!pod || st.over) return;
      var prepared = pod.p;
      var correct = index === prepared.correct;

      NG.srs.review(prepared.item, correct, elapsed, budgetFor(prepared));
      st.answered++;
      drawer.report(correct);

      var px = podX(pod);
      var py = pod.y;

      if (correct) {
        st.right++;
        st.combo++;
        if (st.combo > st.bestCombo) st.bestCombo = st.combo;
        st.stabilised++;

        var speedFrac = U.clamp(1 - elapsed / budgetFor(prepared), 0, 1);
        var gained = Math.round(
          (100 + speedFrac * 150 + prepared.tier * 20) * comboMult() * (st.codeNeuro > 0 ? 2 : 1)
        );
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
      beginReading(correct ? READ_MS.right : READ_MS.wrong);
      pod.answered = true;
      pod.correct = correct;
      refreshHud();
    }

    function beginReading(ms) {
      st.frozen = true;
      st.reading = ms / 1000;
      st.readingTotal = ms / 1000;
      readBar.hidden = false;
      readBar.set(0);
      readBar.setHint('SPACE to continue');
    }

    function endReading() {
      st.frozen = false;
      st.reading = 0;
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
      NG.srs.review(pod.p.item, false, budgetFor(pod.p), budgetFor(pod.p));
      drawer.report(false);
      A.flatline();
      stage.kick(1.3);
      FX.burst(stage, podX(pod), crashY(), FX.PALETTE.bad, 34, 380);
      FX.float(stage, podX(pod), crashY() - 30, 'FLATLINE', FX.PALETTE.bad, 24);
      pod.dead = true;
      st.pods.splice(st.pods.indexOf(pod), 1);
      if (st.focus === pod) {
        st.focus = null;
        panel.clear();
      }
      refreshHud();
      if (st.lives <= 0) finish(false);
      else banner.show('PATIENT LOST', U.plural(st.lives, 'life') + ' left', 'banner-bad', 1200);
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
      FX.drawGrid(ctx, stage, 40);
      var worstHealth = 1;
      st.pods.forEach(function (p) {
        worstHealth = Math.min(worstHealth, 1 - U.clamp(p.y / crashY(), 0, 1));
      });
      FX.drawEkg(ctx, stage, {
        y: stage.h * 0.5,
        amp: Math.min(80, stage.h * 0.16),
        health: st.lives / LIVES,
        speed: 0.5 + st.wave * 0.05
      });
      drawLanes(ctx);

      // crash line
      var cy = crashY();
      var danger = 1 - worstHealth;
      ctx.save();
      ctx.strokeStyle =
        danger > 0.72 ? 'rgba(255,77,94,' + (0.5 + 0.4 * Math.sin(stage.time * 12)) + ')' : 'rgba(255,77,94,0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([9, 7]);
      ctx.beginPath();
      ctx.moveTo(0, cy);
      ctx.lineTo(stage.w, cy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,77,94,0.6)';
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
        ctx.fillStyle = 'rgba(179,136,255,0.06)';
        ctx.fillRect(0, 0, stage.w, stage.h);
        ctx.restore();
        refreshHud();
      }

      if (st.reading > 0) {
        st.reading -= rawDt;
        readBar.set(st.reading / st.readingTotal);
        if (st.reading <= 0) endReading();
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
        for (var i = st.pods.length - 1; i >= 0; i--) {
          var pod = st.pods[i];
          pod.y += pod.speed * dt;
          if (pod.y >= cy) crash(pod);
        }
        pickFocus();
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
      ctx.strokeStyle = 'rgba(120,180,220,0.07)';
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
      if (!st.frozen && st.pods.length < lanes) {
        var pulse = 0.35 + 0.35 * Math.sin(stage.time * 5);
        ctx.fillStyle = 'rgba(76,201,240,' + pulse.toFixed(3) + ')';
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
      var h = POD_H;
      for (var i = 0; i < st.pods.length; i++) {
        var pod = st.pods[i];
        var x = podX(pod);
        var y = pod.y;
        var focused = pod === st.focus;
        var urgency = U.clamp(y / cy, 0, 1);

        pod.flash = Math.max(0, pod.flash - 0.05);

        var color =
          urgency > 0.78 ? FX.PALETTE.bad : urgency > 0.5 ? FX.PALETTE.warn : FX.PALETTE.cool;
        if (pod.flash > 0) color = FX.PALETTE.bad;

        ctx.save();
        ctx.globalAlpha = focused ? 1 : 0.5;

        if (focused && urgency > 0.6) {
          // A halo that tightens as the case approaches the line.
          ctx.strokeStyle = 'rgba(255,77,94,' + ((urgency - 0.6) * 1.6).toFixed(3) + ')';
          ctx.lineWidth = 2;
          FX.roundRect(ctx, x - w / 2 - 8, y - h / 2 - 8, w + 16, h + 16, 18);
          ctx.stroke();
        }

        FX.roundRect(ctx, x - w / 2, y - h / 2, w, h, 13);
        ctx.fillStyle = focused ? 'rgba(8,16,28,0.95)' : 'rgba(8,16,28,0.75)';
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = focused ? 2.6 : 1.3;
        ctx.stroke();

        if (focused) {
          ctx.strokeStyle = 'rgba(62,240,160,0.32)';
          ctx.lineWidth = 1;
          FX.roundRect(ctx, x - w / 2 - 4, y - h / 2 - 4, w + 8, h + 8, 16);
          ctx.stroke();
        }

        var pad = 13;
        var left = x - w / 2 + pad;

        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = color;
        ctx.font = '800 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText('DAY ' + U.pad2(pod.p.day), left, y - h / 2 + 10);

        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(232,242,255,0.4)';
        ctx.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(
          NG.KIND_LABEL[pod.p.kind] || pod.p.kind,
          x + w / 2 - pad,
          y - h / 2 + 10
        );

        // A two-line preview of the case, so the pod is the case, not a token.
        ctx.textAlign = 'left';
        var previewFont = '600 12px system-ui, -apple-system, Segoe UI, sans-serif';
        ctx.font = previewFont;
        var label = pod.p.lead || pod.p.stem;
        var lines = FX.wrap(ctx, label, w - pad * 2, previewFont);
        ctx.fillStyle = 'rgba(232,242,255,0.92)';
        ctx.fillText(lines[0] || '', left, y - h / 2 + 28);
        if (lines[1]) {
          ctx.fillStyle = 'rgba(232,242,255,0.58)';
          var second = lines[2] ? lines[1].replace(/\s+\S*$/, '') + '…' : lines[1];
          ctx.fillText(second, left, y - h / 2 + 44);
        }

        // vitals bar
        var barW = w - pad * 2;
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.fillRect(left, y + h / 2 - 17, barW, 5);
        ctx.fillStyle = color;
        ctx.fillRect(left, y + h / 2 - 17, barW * (1 - urgency), 5);

        ctx.restore();
      }
    }

    // ---- input -------------------------------------------------------
    var offKeys = U.on(document, 'keydown', function (evt) {
      if (st.over) return;
      if (evt.code === 'Space') {
        evt.preventDefault();
        if (st.reading > 0) endReading();
        else triggerCodeNeuro();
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
        xp: Math.round(st.score / 12)
      };
      NG.store.recordRun(summary);
      NG.store.touchStreak();
      summary.promotion = NG.store.addXp(summary.xp);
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
