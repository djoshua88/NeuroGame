/* CODE NEURO - boss encounters.

   Eight emergencies drawn from the guide's own emergency chapters. A patient
   deteriorates in real time while you work a management sequence: right
   answers push the crisis back and buy vitals, wrong answers cost blood
   pressure you do not have.

   As in Triage Rush, deterioration pauses while an explanation is on screen. */
(function (NG) {
  'use strict';

  var U = NG.util;
  var FX = NG.fx;
  var A = NG.audio;

  var STEPS = 12;
  var DECAY_BASE = 0.9; // vitals per second
  var RECOVER = 9;
  var PENALTY = 22;
  // Crisis damage per correct answer. Tuned so an average-speed run needs
  // roughly nine right answers, leaving room for two mistakes inside STEPS.
  var DMG_BASE = 9;
  var DMG_SPEED = 6;
  var DMG_COMBO = 0.7;
  // Fraction of a question's reading window during which vitals hold steady.
  var GRACE_FRACTION = 0.85;
  /* No explanation is on a clock. A deteriorating patient is exactly the
     situation where you most need to read the management reasoning, and the
     crisis holds while you do. */

  function start(host, opts) {
    var o = opts || {};
    var boss = o.boss;
    if (!boss) {
      var list = NG.data.bosses;
      boss = list[Math.floor(Math.random() * list.length)];
    }

    U.clear(host);
    var wrap = U.el('div', 'mode mode-boss');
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

    var vitalsMeter = NG.hud.meter(boss.vitals.toUpperCase(), 'meter-vitals');
    var bossBar = NG.hud.bossBar('EMERGENCY  \u00b7  ' + boss.name.toUpperCase());
    var chipStep = NG.hud.chip('STEP', '1/' + STEPS);
    var chipScore = NG.hud.chip('SCORE', '0');
    var quitBtn = U.el('button', 'btn btn-ghost btn-quit', 'Abandon');
    quitBtn.type = 'button';
    hudBar.appendChild(vitalsMeter);
    hudBar.appendChild(chipStep);
    hudBar.appendChild(chipScore);
    hudBar.appendChild(quitBtn);
    // built after the HUD, so it slots in under it rather than above
    wrap.insertBefore(bossBar, stageWrap);

    var banner = NG.hud.banner(overlay);
    var readBar = NG.hud.readBar(function () {
      endReading();
    });
    readBar.hidden = true;
    overlay.appendChild(readBar);

    var panel = new NG.QuizPanel(panelRoot);
    var stage = new FX.Stage(canvas);

    // Boss pools favour the harder, treatment-shaped material from its days.
    var drawer = NG.deck.drawer({
      days: boss.days,
      maxOptions: 4,
      startSkill: 0.7,
      seed: o.seed || 0
    });

    var st = {
      vitals: 100,
      crisis: 100,
      step: 0,
      score: 0,
      answered: 0,
      right: 0,
      combo: 0,
      bestCombo: 0,
      frozen: true,
      grace: 0,
      over: false,
      intro: 2.4,
      current: null,
      startedAt: performance.now(),
      xp: 0,
      promotion: null
    };

    function refreshHud() {
      var vitalTone = st.vitals > 60 ? 'good' : st.vitals > 30 ? 'warn' : 'bad';
      // Say so while the grace window is holding, otherwise a steady number
      // just looks like the meter is broken.
      vitalsMeter.setLabel(
        boss.vitals.toUpperCase() + (st.grace > 0 && !st.frozen ? '  ·  HOLDING' : '')
      );
      vitalsMeter.set(st.vitals / 100, Math.round(st.vitals) + '%', vitalTone);
      bossBar.set(st.crisis / 100, Math.round(st.crisis) + ' / 100 CRISIS');
      chipStep.setValue(Math.min(st.step + 1, STEPS) + '/' + STEPS);
      chipScore.setValue(U.commas(st.score));
    }

    function budgetFor(prepared) {
      return NG.pace.budgetMs(prepared, 1, 5);
    }

    function nextStep() {
      if (st.crisis <= 0) return finish(true);
      if (st.step >= STEPS) return finish(st.crisis <= 0);
      var prepared = drawer.next();
      if (!prepared) return finish(st.crisis <= 0);
      st.current = prepared;
      st.frozen = false;
      // Vitals hold while you read. Deterioration is meant to punish
      // dithering, not the time it takes to take in a four-line vignette.
      st.grace = NG.pace.readSeconds(prepared) * NG.pace.get().mult * GRACE_FRACTION;
      panel.show(prepared, onAnswer);
      refreshHud();
    }

    function onAnswer(index, elapsed) {
      if (st.over || !st.current) return;
      var prepared = st.current;
      var correct = index === prepared.correct;
      var budget = budgetFor(prepared);

      var paid = NG.reward.answer(prepared.item, correct, elapsed, budget);
      drawer.report(correct);
      st.answered++;
      st.step++;
      NG.reward.bank(st, paid, stage, stage.w / 2, stage.h * 0.34);

      if (correct) {
        st.right++;
        st.combo++;
        if (st.combo > st.bestCombo) st.bestCombo = st.combo;
        var speedFrac = U.clamp(1 - elapsed / budget, 0, 1);
        var damage = DMG_BASE + speedFrac * DMG_SPEED + Math.min(st.combo, 6) * DMG_COMBO;
        st.crisis = Math.max(0, st.crisis - damage);
        st.vitals = U.clamp(st.vitals + RECOVER, 0, 100);
        var gained = Math.round(paid.base * 1.6 * (1 + st.combo * 0.08));
        st.score += gained;
        A.correct(st.combo);
        FX.burst(stage, stage.w / 2, stage.h * 0.5, FX.PALETTE.good, 26, 320);
        FX.float(stage, stage.w / 2, stage.h * 0.42, '+' + gained, FX.PALETTE.good, 24);
        FX.float(stage, stage.w / 2, stage.h * 0.6, '-' + Math.round(damage) + ' CRISIS', FX.PALETTE.cool, 16, 44);
        stage.kick(0.45);
      } else {
        st.combo = 0;
        st.vitals = Math.max(0, st.vitals - PENALTY);
        A.wrong();
        A.alarm();
        FX.burst(stage, stage.w / 2, stage.h * 0.5, FX.PALETTE.bad, 26, 320);
        FX.float(stage, stage.w / 2, stage.h * 0.42, '-' + PENALTY + ' ' + boss.vitals.toUpperCase(), FX.PALETTE.bad, 22);
        stage.kick(1.1);
      }

      panel.reveal(index);
      beginReading();
      refreshHud();
    }

    function beginReading() {
      st.frozen = true;
      readBar.show();
    }

    function endReading() {
      if (!st.frozen) return;
      readBar.hidden = true;
      if (st.vitals <= 0) return finish(false);
      if (st.crisis <= 0) return finish(true);
      nextStep();
    }

    // ---- loop --------------------------------------------------------
    stage.start(function (dt, rawDt, ctx) {
      var health = st.vitals / 100;

      // Deteriorating vignette
      ctx.save();
      var danger = 1 - health;
      if (danger > 0.25) {
        var pulse = 0.5 + 0.5 * Math.sin(stage.time * (3 + danger * 6));
        ctx.fillStyle = 'rgba(255,56,56,' + (danger - 0.25) * 0.16 * (0.6 + pulse * 0.6) + ')';
        ctx.fillRect(0, 0, stage.w, stage.h);
      }
      ctx.restore();

      FX.drawBench(ctx, stage);
      FX.drawGrid(ctx, stage, 38);

      // The crisis as an encroaching band from the top
      var crisisFrac = st.crisis / 100;
      ctx.save();
      var bandH = stage.h * 0.34 * crisisFrac;
      var grad = ctx.createLinearGradient(0, 0, 0, bandH);
      grad.addColorStop(0, 'rgba(255,56,56,0.30)');
      grad.addColorStop(1, 'rgba(255,56,56,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, stage.w, bandH);
      ctx.strokeStyle = 'rgba(255,56,56,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (var x = 0; x <= stage.w; x += 8) {
        var y = bandH + Math.sin(x * 0.02 + stage.time * 2.2) * 7 * crisisFrac;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      // Monitor trace
      FX.drawEkg(ctx, stage, {
        y: stage.h * 0.52,
        amp: Math.min(110, stage.h * 0.2),
        health: health,
        speed: 0.5 + (1 - health) * 0.8,
        color: health > 0.35 ? FX.PALETTE.trace : FX.PALETTE.bad,
        lineWidth: 2.4
      });

      // Boss identity
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(209,247,224,0.85)';
      ctx.font = '800 clamp(18px, 3.2vw, 30px) ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(boss.name, stage.w / 2, stage.h * 0.16);
      ctx.fillStyle = 'rgba(209,247,224,0.42)';
      ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(boss.sub, stage.w / 2, stage.h * 0.16 + 22);
      ctx.restore();

      if (st.intro > 0) {
        st.intro -= rawDt;
        if (st.intro <= 0) nextStep();
      }

      if (!st.frozen && !st.over) {
        if (st.grace > 0) {
          st.grace -= rawDt;
          if (st.grace <= 0) refreshHud(); // drop the HOLDING label
        } else {
          // Deterioration accelerates as the encounter runs long.
          var rate = DECAY_BASE * (1 + st.step * 0.06);
          st.vitals = Math.max(0, st.vitals - rate * dt);
          refreshHud();
          if (st.vitals <= 0) finish(false);
        }
      }
    });

    var offKeys = U.on(document, 'keydown', function (evt) {
      if ((evt.code === 'Space' || evt.code === 'Enter') && st.frozen) {
        evt.preventDefault();
        endReading();
      } else if (evt.key === 'Escape') {
        finish(false, true);
      }
    });
    quitBtn.addEventListener('click', function () {
      finish(false, true);
    });

    function finish(won, quit) {
      if (st.over) return;
      st.over = true;
      A.stopHeartbeat();
      if (won) {
        st.score += Math.round(st.vitals * 26);
        /* A clean run is every step right. Worth its own commendation because
           an emergency sequence punishes a wrong turn twice - once in vitals
           and once in the time it costs to recover. */
        if (st.answered && st.right === st.answered) {
          var bs = NG.store.get().stats;
          bs.cleanBosses = (bs.cleanBosses || 0) + 1;
        }
        A.promote();
        banner.show('STABILISED', boss.name + ' resolved', 'banner-code', 2000);
      } else if (!quit) {
        A.flatline();
        banner.show('PATIENT LOST', 'Review and run it again', 'banner-bad', 2000);
      }
      var summary = {
        mode: 'boss',
        modeName: boss.name,
        bossId: boss.id,
        won: !!won,
        score: st.score,
        combo: st.bestCombo,
        answered: st.answered,
        right: st.right,
        accuracy: st.answered ? st.right / st.answered : 0,
        vitals: Math.round(st.vitals),
        seconds: (performance.now() - st.startedAt) / 1000,
        quit: !!quit,
        days: boss.days.length,
        xp: st.xp
      };
      NG.store.recordRun(summary);
      NG.store.touchStreak();
      /* XP was banked answer by answer, so the summary reports rather than
         awards - paying it again here would double every run. */
      summary.promotion = st.promotion || null;
      summary.commendations = NG.commend.check();
      var delay = quit ? 0 : 900;
      setTimeout(function () {
        cleanup();
        if (o.onExit) o.onExit(summary);
      }, delay);
    }

    function cleanup() {
      offKeys();
      stage.destroy();
      panel.destroy();
      banner.destroy();
    }

    refreshHud();
    banner.show(boss.name, boss.brief, 'banner-boss', 2400);
    A.unlock();
    A.startHeartbeat(88);

    return {
      stop: function () {
        if (!st.over) {
          st.over = true;
          A.stopHeartbeat();
          cleanup();
        }
      }
    };
  }

  NG.modes = NG.modes || {};
  NG.modes.boss = { start: start };
})(window.NG || (window.NG = {}));
