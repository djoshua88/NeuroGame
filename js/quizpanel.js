/* The question panel shared by every mode.

   Stems and options are DOM rather than canvas: they need to wrap, be
   selectable, be reachable by keyboard, and stay readable at any window size.
   Canvas handles the spectacle; text stays text. */
(function (NG) {
  'use strict';

  var U = NG.util;

  var KIND_LABEL = {
    lookup: 'LOOKUP',
    contrast: 'DISCRIMINATE',
    recall: 'RECALL',
    case: 'CASE',
    define: 'DEFINE'
  };

  function Panel(root, opts) {
    var o = opts || {};
    this.root = root;
    this.compact = !!o.compact;
    this.locked = true;
    this.onAnswer = null;
    this.shownAt = 0;
    this.current = null;

    root.classList.add('qpanel');
    U.clear(root);

    this.meta = U.el('div', 'qpanel-meta');
    this.lead = U.el('div', 'qpanel-lead');
    this.stem = U.el('div', 'qpanel-stem');
    this.options = U.el('div', 'qpanel-options');
    this.verdict = U.el('div', 'qpanel-verdict');
    this.verdict.hidden = true;

    root.appendChild(this.meta);
    root.appendChild(this.lead);
    root.appendChild(this.stem);
    root.appendChild(this.options);
    root.appendChild(this.verdict);

    var self = this;
    this._keyHandler = function (evt) {
      if (self.locked || !self.current) return;
      var idx = -1;
      if (evt.key >= '1' && evt.key <= '9') idx = parseInt(evt.key, 10) - 1;
      else {
        var letters = ['a', 'b', 'c', 'd', 'e'];
        var pos = letters.indexOf((evt.key || '').toLowerCase());
        if (pos !== -1) idx = pos;
      }
      if (idx >= 0 && idx < self.current.options.length) {
        evt.preventDefault();
        self.choose(idx);
      }
    };
    document.addEventListener('keydown', this._keyHandler);
  }

  Panel.prototype.destroy = function () {
    document.removeEventListener('keydown', this._keyHandler);
    U.clear(this.root);
    this.root.classList.remove('qpanel');
  };

  Panel.prototype.show = function (prepared, onAnswer) {
    this.current = prepared;
    this.onAnswer = onAnswer;
    this.locked = false;
    this.shownAt = performance.now();
    this.root.classList.remove('is-revealed');

    U.clear(this.meta);
    var dayTag = U.el('span', 'tag tag-day', 'DAY ' + U.pad2(prepared.day));
    var kindTag = U.el('span', 'tag tag-kind', KIND_LABEL[prepared.kind] || prepared.kind);
    this.meta.appendChild(dayTag);
    this.meta.appendChild(kindTag);
    if (prepared.section) {
      this.meta.appendChild(U.el('span', 'tag tag-section', prepared.section));
    }

    this.lead.textContent = prepared.lead || '';
    this.lead.hidden = !prepared.lead;
    this.stem.textContent = prepared.stem;
    this.stem.className = 'qpanel-stem' + (prepared.stem.length > 190 ? ' is-long' : '');

    /* Flag the heavy tail. Half the guide's items are around 210 characters all
       in, but about one in twenty runs past 400 and a handful reach a thousand -
       and on a phone that is the difference between reading the fourth option
       and scrolling for it while the clock runs. The stylesheet tightens the
       type for these, and only on the screens where it matters. */
    var load = prepared.stem.length;
    for (var q = 0; q < prepared.options.length; q++) load += prepared.options[q].length;
    this.root.classList.toggle('is-dense', load > 380);

    U.clear(this.options);
    this.buttons = [];
    var self = this;
    prepared.options.forEach(function (text, i) {
      var btn = U.el('button', 'qopt');
      btn.type = 'button';
      var key = U.el('span', 'qopt-key', String(i + 1));
      var label = U.el('span', 'qopt-text', text);
      btn.appendChild(key);
      btn.appendChild(label);
      btn.addEventListener('click', function () {
        if (!self.locked) self.choose(i);
      });
      self.options.appendChild(btn);
      self.buttons.push(btn);
    });

    this.verdict.hidden = true;
    U.clear(this.verdict);
  };

  Panel.prototype.choose = function (index) {
    if (this.locked || !this.current) return;
    this.locked = true;
    var elapsed = performance.now() - this.shownAt;
    if (this.onAnswer) this.onAnswer(index, elapsed);
  };

  /* Called by the mode after it has scored the answer. `chosen` may be -1 for
     a timeout. */
  Panel.prototype.reveal = function (chosen) {
    if (!this.current) return;
    this.locked = true;
    var correct = this.current.correct;
    this.root.classList.add('is-revealed');
    for (var i = 0; i < this.buttons.length; i++) {
      var btn = this.buttons[i];
      btn.disabled = true;
      if (i === correct) btn.classList.add('is-correct');
      else if (i === chosen) btn.classList.add('is-wrong');
      else btn.classList.add('is-muted');
    }

    U.clear(this.verdict);
    var right = chosen === correct;
    var head = U.el('div', 'verdict-head ' + (right ? 'is-right' : 'is-wrong'));
    head.textContent = right
      ? 'CORRECT'
      : chosen === -1
        ? 'TIME OUT'
        : 'INCORRECT';
    this.verdict.appendChild(head);
    NG.explain(this.verdict, this.current);
    this.verdict.hidden = false;
    return right;
  };

  /* Render an item's explanation: the full fact, the reasoning, and a line for
     each wrong option saying what it actually belongs to. Shared with Lesion
     Lock, which has its own verdict panel. */
  NG.explain = function (root, prepared) {
    var why = prepared.why || {};
    if (typeof why === 'string') why = { a: why, d: '', c: [] };

    if (why.a) root.appendChild(U.el('div', 'verdict-answer', why.a));
    if (why.d) root.appendChild(U.el('div', 'verdict-why', why.d));

    var others = why.c || [];
    if (others.length) {
      var box = U.el('div', 'verdict-others');
      box.appendChild(U.el('div', 'verdict-others-head', 'The other options'));
      var list = U.el('ul', 'verdict-others-list');
      others.forEach(function (line) {
        list.appendChild(U.el('li', 'verdict-other', line));
      });
      box.appendChild(list);
      root.appendChild(box);
    }

    var src = U.el('div', 'verdict-src');
    src.textContent =
      'Day ' + prepared.day + ' · ' + prepared.topic +
      (prepared.section ? ' · ' + prepared.section : '') +
      (prepared.blueprint ? '  |  ABPN ' + prepared.blueprint : '');
    root.appendChild(src);
    return root;
  };

  Panel.prototype.timeoutReveal = function () {
    return this.reveal(-1);
  };

  Panel.prototype.clear = function () {
    this.current = null;
    this.locked = true;
    U.clear(this.meta);
    U.clear(this.options);
    U.clear(this.verdict);
    this.stem.textContent = '';
    this.lead.textContent = '';
    this.lead.hidden = true;
    this.verdict.hidden = true;
    this.root.classList.remove('is-revealed');
  };

  NG.QuizPanel = Panel;
  NG.KIND_LABEL = KIND_LABEL;
})(window.NG || (window.NG = {}));
