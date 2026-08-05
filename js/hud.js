/* Shared HUD widgets: stat chips, meters, and the banner used for wave/boss
   callouts. Modes build their own arrangement out of these. */
(function (NG) {
  'use strict';

  var U = NG.util;
  var H = (NG.hud = {});

  H.chip = function (label, value, cls) {
    var wrap = U.el('div', 'chip' + (cls ? ' ' + cls : ''));
    var l = U.el('span', 'chip-label', label);
    var v = U.el('span', 'chip-value', value);
    wrap.appendChild(l);
    wrap.appendChild(v);
    wrap.setValue = function (next, flash) {
      v.textContent = next;
      if (flash) {
        wrap.classList.remove('is-flash');
        void wrap.offsetWidth; // restart the animation
        wrap.classList.add('is-flash');
      }
    };
    wrap.setTone = function (tone) {
      wrap.classList.remove('tone-good', 'tone-warn', 'tone-bad');
      if (tone) wrap.classList.add('tone-' + tone);
    };
    return wrap;
  };

  H.meter = function (label, cls) {
    var wrap = U.el('div', 'meter' + (cls ? ' ' + cls : ''));
    var head = U.el('div', 'meter-head');
    var name = U.el('span', 'meter-label', label);
    var val = U.el('span', 'meter-value', '');
    head.appendChild(name);
    head.appendChild(val);
    var track = U.el('div', 'meter-track');
    var fill = U.el('div', 'meter-fill');
    track.appendChild(fill);
    wrap.appendChild(head);
    wrap.appendChild(track);
    wrap.set = function (frac, text, tone) {
      fill.style.width = U.clamp(frac, 0, 1) * 100 + '%';
      val.textContent = text == null ? '' : text;
      wrap.classList.remove('tone-good', 'tone-warn', 'tone-bad', 'is-full');
      if (tone) wrap.classList.add('tone-' + tone);
      if (frac >= 1) wrap.classList.add('is-full');
    };
    wrap.setLabel = function (text) {
      name.textContent = text;
    };
    wrap.set(0, '');
    return wrap;
  };

  /* The boss bar: a full-width crisis gauge under the HUD, named after the
     emergency you are in. A crisis that has to be beaten down is the one thing
     in the game that genuinely is a health bar, so it gets to look like one -
     and putting it across the whole screen rather than in a chip is what makes
     Code Neuro feel different from the other three modes before you answer a
     single question. */
  H.bossBar = function (name) {
    var wrap = U.el('div', 'bosshp');
    var head = U.el('div', 'bosshp-head');
    var label = U.el('span', 'bosshp-name', name);
    var num = U.el('span', 'bosshp-num', '');
    head.appendChild(label);
    head.appendChild(num);
    var track = U.el('div', 'bosshp-track');
    var fill = U.el('div', 'bosshp-fill');
    track.appendChild(fill);
    wrap.appendChild(head);
    wrap.appendChild(track);
    wrap.set = function (frac, text) {
      var f = U.clamp(frac, 0, 1);
      fill.style.width = f * 100 + '%';
      num.textContent = text == null ? '' : text;
      // The last stretch is where a run is won or lost; say so.
      wrap.classList.toggle('is-critical', f > 0 && f <= 0.25);
    };
    wrap.set(1, '');
    return wrap;
  };

  H.lives = function (count) {
    var wrap = U.el('div', 'lives');
    wrap.setCount = function (n, max) {
      U.clear(wrap);
      for (var i = 0; i < (max || 3); i++) {
        var pip = U.el('span', 'life' + (i < n ? '' : ' is-lost'));
        pip.textContent = i < n ? '♥' : '♡';
        wrap.appendChild(pip);
      }
    };
    wrap.setCount(count, count);
    return wrap;
  };

  /* Big transient callout over the stage: "WAVE 3", "CODE NEURO". */
  H.banner = function (host) {
    var node = U.el('div', 'banner');
    node.hidden = true;
    host.appendChild(node);
    var timer = null;
    return {
      node: node,
      show: function (text, sub, cls, ms) {
        U.clear(node);
        node.className = 'banner' + (cls ? ' ' + cls : '');
        node.appendChild(U.el('div', 'banner-main', text));
        if (sub) node.appendChild(U.el('div', 'banner-sub', sub));
        node.hidden = false;
        node.classList.remove('is-in');
        void node.offsetWidth;
        node.classList.add('is-in');
        if (timer) clearTimeout(timer);
        timer = setTimeout(function () {
          node.hidden = true;
        }, ms || 1400);
      },
      destroy: function () {
        if (timer) clearTimeout(timer);
        if (node.parentNode) node.parentNode.removeChild(node);
      }
    };
  };

  /* The bar under the stage while an explanation is up.

     It used to be a countdown that dismissed the explanation by itself after
     1.5-3.4 seconds. That is nowhere near long enough to read a full one - the
     fact, the rest of the row, and a line per wrong option - and it flatly
     contradicts the rule the rest of the game is built on: time pressure
     belongs on recall, never on reading why you were wrong.

     So it now carries a real button, and `hold` means it waits for you
     indefinitely. Only a *correct* answer gets an auto-advance, because there
     you already knew it and the arcade flow is worth more than the prose. */
  H.readBar = function (onContinue) {
    var wrap = U.el('div', 'readbar');
    var track = U.el('div', 'readbar-track');
    var fill = U.el('div', 'readbar-fill');
    track.appendChild(fill);
    var btn = U.el('button', 'btn btn-primary btn-sm readbar-btn', 'Continue  (space)');
    btn.type = 'button';
    if (onContinue) {
      btn.addEventListener('click', function (evt) {
        evt.preventDefault();
        onContinue();
      });
    }
    wrap.appendChild(track);
    wrap.appendChild(btn);
    wrap.set = function (frac) {
      fill.style.width = U.clamp(1 - frac, 0, 1) * 100 + '%';
    };
    /* hold = nothing is counting down, so the track goes away entirely and
       the control is just the button. */
    wrap.show = function (hold) {
      wrap.hidden = false;
      wrap.classList.toggle('is-hold', !!hold);
      fill.style.width = '0%';
      btn.textContent = hold ? 'Continue  (space)' : 'Next  (space)';
    };
    return wrap;
  };
})(window.NG || (window.NG = {}));
