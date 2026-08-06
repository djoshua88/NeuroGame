/* DAILY ROUNDS - the retention mode.

   No falling cases, no crash line. This is the spaced-repetition queue: what
   the scheduler says is due today, hardest-first, with items you miss pushed
   back into the same session so you leave having actually re-learned them.

   The arcade modes exist to get you here often. This is where the material
   sticks. */
(function (NG) {
  'use strict';

  var U = NG.util;
  var A = NG.audio;

  var DEFAULT_TARGET = 24;
  var PEARL_EVERY = 6;

  function start(host, opts) {
    var o = opts || {};
    var target = o.target || DEFAULT_TARGET;

    U.clear(host);
    var wrap = U.el('div', 'mode mode-rounds');
    var hudBar = U.el('div', 'mode-hud');
    var body = U.el('div', 'rounds-body');
    var panelRoot = U.el('div', 'mode-panel rounds-panel');
    var footer = U.el('div', 'rounds-footer');
    body.appendChild(panelRoot);
    wrap.appendChild(hudBar);
    wrap.appendChild(body);
    wrap.appendChild(footer);
    host.appendChild(wrap);

    var progress = NG.hud.meter('PROGRESS', 'meter-progress');
    var chipRight = NG.hud.chip('CORRECT', '0');
    var chipRelearn = NG.hud.chip('RELEARN', '0');
    var chipStreakDays = NG.hud.chip('DAY STREAK', String(NG.store.get().streak.count || 0));
    var quitBtn = U.el('button', 'btn btn-ghost btn-quit', 'End session');
    quitBtn.type = 'button';
    hudBar.appendChild(progress);
    hudBar.appendChild(chipRight);
    hudBar.appendChild(chipRelearn);
    hudBar.appendChild(chipStreakDays);
    hudBar.appendChild(quitBtn);

    /* What the last answer earned, and why. Daily Rounds has no canvas to
       float it over, and it is the mode where the reason matters most - this
       is the queue, so "DUE CLEARED" and "LEECH BROKEN" are the entire point
       of being here. */
    var earned = U.el('div', 'earned');
    earned.hidden = true;
    footer.appendChild(earned);

    var nextBtn = U.el('button', 'btn btn-primary', 'Continue  (space)');
    nextBtn.type = 'button';
    nextBtn.hidden = true;
    footer.appendChild(nextBtn);

    function showEarned(paid) {
      U.clear(earned);
      var amount = U.el('span', 'earned-xp', '+' + paid.xp + ' XP');
      earned.appendChild(amount);
      paid.tags.forEach(function (tag) {
        if (tag === 'LOGGED') return;
        earned.appendChild(U.el('span', 'earned-tag', tag));
      });
      earned.hidden = false;
    }

    var panel = new NG.QuizPanel(panelRoot, { compact: true });

    // ---- queue -------------------------------------------------------
    var pool = NG.deck.pool({ days: o.days || null, kinds: o.kinds || null });
    var scored = pool
      .map(function (item) {
        return { item: item, p: NG.srs.priority(item), due: NG.srs.isDue(item.id) };
      })
      .filter(function (row) {
        return row.due;
      })
      .sort(function (a, b) {
        return b.p - a.p;
      });

    // Spread across days rather than serving one chapter in a block:
    // interleaving is what makes the discriminations stick.
    var byDay = {};
    var interleaved = [];
    scored.forEach(function (row) {
      (byDay[row.item.d] || (byDay[row.item.d] = [])).push(row);
    });
    var dayKeys = Object.keys(byDay);
    var cursor = 0;
    while (interleaved.length < scored.length) {
      var moved = false;
      for (var i = 0; i < dayKeys.length; i++) {
        var list = byDay[dayKeys[i]];
        if (list.length > cursor) {
          interleaved.push(list[cursor]);
          moved = true;
        }
      }
      if (!moved) break;
      cursor++;
    }

    var queue = interleaved.slice(0, target).map(function (row) {
      return row.item;
    });

    var st = {
      done: 0,
      right: 0,
      relearn: 0,
      answered: 0,
      current: null,
      total: queue.length,
      pearlsShown: 0,
      over: false,
      startedAt: performance.now(),
      seenDays: {},
      xp: 0,
      promotion: null
    };

    function refreshHud() {
      progress.set(st.total ? st.done / st.total : 1, st.done + '/' + st.total);
      chipRight.setValue(String(st.right));
      chipRelearn.setValue(String(st.relearn));
    }

    function budgetFor(prepared) {
      return 9000 + prepared.tier * 2500;
    }

    function advance() {
      nextBtn.hidden = true;
      earned.hidden = true;
      if (!queue.length) return finish();

      // Reward pearl between blocks, drawn from the guide's callout boxes.
      if (st.done > 0 && st.done % PEARL_EVERY === 0 && st.pearlsShown < st.done / PEARL_EVERY) {
        st.pearlsShown++;
        return showPearl();
      }

      var item = queue.shift();
      var prepared = NG.deck.prepare(item);
      st.current = prepared;
      st.seenDays[prepared.day] = true;
      panel.show(prepared, onAnswer);
      refreshHud();
    }

    function onAnswer(index, elapsed) {
      var prepared = st.current;
      if (!prepared) return;
      var correct = index === prepared.correct;
      var paid = NG.reward.answer(prepared.item, correct, elapsed, budgetFor(prepared));
      st.answered++;
      st.done++;
      /* No stage in Daily Rounds - it is a page, not a playfield - so the
         reward is banked without a float and the panel reports it instead. */
      NG.reward.bank(st, paid, null);
      showEarned(paid);
      if (correct) {
        st.right++;
        A.correct(st.right);
      } else {
        st.relearn++;
        A.wrong();
        // Miss it and you see it again before you leave.
        queue.push(prepared.item);
        st.total++;
      }
      panel.reveal(index);
      nextBtn.hidden = false;
      nextBtn.focus();
      refreshHud();
    }

    function showPearl() {
      var pearls = NG.data.pearls || [];
      if (!pearls.length) return advance();
      var pearl = pearls[Math.floor(Math.random() * pearls.length)];
      panel.clear();
      U.clear(panelRoot);
      var card = U.el('div', 'pearl');
      card.appendChild(U.el('div', 'pearl-kicker', 'BOARD PEARL - DAY ' + U.pad2(pearl.d)));
      card.appendChild(U.el('div', 'pearl-label', pearl.label));
      card.appendChild(U.el('div', 'pearl-body', pearl.body));
      card.appendChild(U.el('div', 'pearl-src', pearl.t));
      panelRoot.appendChild(card);
      A.wave();
      nextBtn.hidden = false;
      nextBtn.focus();
      st.pearlPending = true;
    }

    nextBtn.addEventListener('click', function () {
      if (st.pearlPending) {
        st.pearlPending = false;
        // Destroy before replacing: each panel registers a document-level
        // keydown handler, so leaking one per pearl would leave several
        // panels all reacting to the number keys.
        panel.destroy();
        panel = new NG.QuizPanel(panelRoot, { compact: true });
      }
      advance();
    });

    var offKeys = U.on(document, 'keydown', function (evt) {
      if (evt.code === 'Space' && !nextBtn.hidden) {
        evt.preventDefault();
        nextBtn.click();
      } else if (evt.key === 'Escape') {
        finish(true);
      }
    });
    quitBtn.addEventListener('click', function () {
      finish(true);
    });

    function finish(quit) {
      if (st.over) return;
      st.over = true;
      var summary = {
        mode: 'rounds',
        modeName: 'Daily Rounds',
        score: st.right * 120,
        combo: 0,
        answered: st.answered,
        right: st.right,
        relearn: st.relearn,
        accuracy: st.answered ? st.right / st.answered : 0,
        seconds: (performance.now() - st.startedAt) / 1000,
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
      panel.destroy();
    }

    refreshHud();
    if (!queue.length) {
      U.clear(panelRoot);
      var empty = U.el('div', 'rounds-empty');
      empty.appendChild(U.el('div', 'rounds-empty-title', 'Nothing due right now'));
      empty.appendChild(
        U.el(
          'div',
          'rounds-empty-body',
          'Every card you have studied is still inside its interval. Play Triage Rush or Lesion Lock to pull in new material, or come back tomorrow.'
        )
      );
      panelRoot.appendChild(empty);
      nextBtn.textContent = 'Back to ward';
      nextBtn.hidden = false;
      nextBtn.onclick = function () {
        finish(true);
      };
    } else {
      advance();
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
  NG.modes.rounds = { start: start };
})(window.NG || (window.NG = {}));
