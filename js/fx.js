/* Canvas stage: device-pixel-correct sizing, a fixed-step-ish RAF loop,
   screen shake, particles and floating text. Shared by every action mode. */
(function (NG) {
  'use strict';

  var U = NG.util;
  var FX = (NG.fx = {});

  /* Matches the stylesheet's instrument palette: an amber-phosphor trace on
     enamel, copper rules, bone text. Deliberately not green-on-black. */
  FX.PALETTE = {
    bg: '#030807',
    grid: 'rgba(38,240,240,0.07)',
    trace: '#ffb326',
    traceDim: 'rgba(255,179,38,0.3)',
    warn: '#ffd07a',
    bad: '#ff3838',
    good: '#3ef080',
    cool: '#26f0f0',
    ink: '#d1f7e0',
    muted: '#7d6f60',
    accent: '#ffb326',
    bone: '#d1f7e0',
    enamel: '#16211f'
  };

  function Stage(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.entities = [];
    this.shake = 0;
    this.shakeDecay = 6;
    this.time = 0;
    this.timeScale = 1;
    this.running = false;
    this._raf = null;
    this._last = 0;
    this._onFrame = null;
    this._resize = this.resize.bind(this);
    window.addEventListener('resize', this._resize);
    this.resize();
  }

  Stage.prototype.resize = function () {
    var rect = this.canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.w = Math.max(1, Math.round(rect.width));
    this.h = Math.max(1, Math.round(rect.height));
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  Stage.prototype.start = function (onFrame) {
    if (this.running) return;
    this._onFrame = onFrame;
    this.running = true;
    this._last = performance.now();
    var self = this;
    var loop = function (now) {
      if (!self.running) return;
      var dt = Math.min((now - self._last) / 1000, 0.05);
      self._last = now;
      self.step(dt);
      self._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  };

  Stage.prototype.stop = function () {
    this.running = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
  };

  Stage.prototype.destroy = function () {
    this.stop();
    window.removeEventListener('resize', this._resize);
    this.entities.length = 0;
  };

  Stage.prototype.step = function (rawDt) {
    /* Re-measure whenever the box differs from what the backing store was
       sized for. The window-resize listener is not enough: the question panel
       below the stage changes height on every question - a one-line lookup
       against a four-line vignette, and again when an explanation opens - and
       until this was here the canvas kept its old backing size and CSS
       squashed the whole playfield vertically. Descending cases came out
       compressed and their text with them. */
    var rect = this.canvas.getBoundingClientRect();
    if (Math.round(rect.width) !== this.w || Math.round(rect.height) !== this.h) {
      this.resize();
    }

    var dt = rawDt * this.timeScale;
    this.time += dt;
    this.shake = Math.max(0, this.shake - rawDt * this.shakeDecay * Math.max(1, this.shake));

    var ctx = this.ctx;
    ctx.save();
    ctx.clearRect(0, 0, this.w, this.h);
    if (this.shake > 0.01) {
      var mag = this.shake * 9;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    if (this._onFrame) this._onFrame(dt, rawDt, ctx);

    for (var i = this.entities.length - 1; i >= 0; i--) {
      var e = this.entities[i];
      e.update(dt, this);
      if (e.dead) {
        this.entities.splice(i, 1);
        continue;
      }
      e.draw(ctx, this);
    }
    ctx.restore();
  };

  Stage.prototype.add = function (entity) {
    this.entities.push(entity);
    return entity;
  };

  Stage.prototype.kick = function (amount) {
    if (NG.store && !NG.store.settings().motion) return;
    this.shake = Math.min(2.2, this.shake + amount);
  };

  // ---- entities --------------------------------------------------------

  function Particle(x, y, vx, vy, life, color, size) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.life = life;
    this.max = life;
    this.color = color;
    this.size = size || 2.4;
    this.dead = false;
  }
  Particle.prototype.update = function (dt) {
    this.life -= dt;
    if (this.life <= 0) {
      this.dead = true;
      return;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vy += 220 * dt;
    this.vx *= 1 - 1.4 * dt;
  };
  Particle.prototype.draw = function (ctx) {
    var t = this.life / this.max;
    ctx.globalAlpha = Math.max(0, t);
    ctx.fillStyle = this.color;
    var s = this.size * (0.4 + t * 0.9);
    ctx.fillRect(this.x - s / 2, this.y - s / 2, s, s);
    ctx.globalAlpha = 1;
  };

  FX.burst = function (stage, x, y, color, count, power) {
    if (NG.store && !NG.store.settings().motion) count = Math.min(count, 6);
    var n = count || 18;
    var p = power || 260;
    for (var i = 0; i < n; i++) {
      var a = (Math.PI * 2 * i) / n + Math.random() * 0.5;
      var sp = p * (0.35 + Math.random() * 0.9);
      stage.add(
        new Particle(
          x,
          y,
          Math.cos(a) * sp,
          Math.sin(a) * sp - 40,
          0.42 + Math.random() * 0.55,
          color,
          1.8 + Math.random() * 3.4
        )
      );
    }
  };

  function FloatText(x, y, text, color, size, rise) {
    this.x = x;
    this.y = y;
    this.text = text;
    this.color = color;
    this.size = size || 18;
    this.life = 1.05;
    this.max = 1.05;
    this.rise = rise == null ? 58 : rise;
    this.dead = false;
  }
  FloatText.prototype.update = function (dt) {
    this.life -= dt;
    if (this.life <= 0) this.dead = true;
  };
  FloatText.prototype.draw = function (ctx) {
    var t = 1 - this.life / this.max;
    ctx.globalAlpha = Math.max(0, Math.min(1, this.life * 2));
    ctx.fillStyle = this.color;
    ctx.font = '700 ' + this.size + 'px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.text, this.x, this.y - U.easeOut(t) * this.rise);
    ctx.globalAlpha = 1;
  };

  FX.float = function (stage, x, y, text, color, size, rise) {
    return stage.add(new FloatText(x, y, text, color, size, rise));
  };

  function Ring(x, y, color, maxR, life, width) {
    this.x = x;
    this.y = y;
    this.color = color;
    this.maxR = maxR;
    this.life = life;
    this.max = life;
    this.width = width || 3;
    this.dead = false;
  }
  Ring.prototype.update = function (dt) {
    this.life -= dt;
    if (this.life <= 0) this.dead = true;
  };
  Ring.prototype.draw = function (ctx) {
    var t = 1 - this.life / this.max;
    ctx.globalAlpha = Math.max(0, 1 - t);
    ctx.strokeStyle = this.color;
    ctx.lineWidth = this.width * (1 - t * 0.6);
    ctx.beginPath();
    ctx.arc(this.x, this.y, U.easeOut(t) * this.maxR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  };

  FX.ring = function (stage, x, y, color, maxR, life, width) {
    return stage.add(new Ring(x, y, color, maxR || 90, life || 0.5, width));
  };

  // ---- reusable drawing ------------------------------------------------

  FX.roundRect = function (ctx, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  };

  /* Wrap text to a pixel width, returning the lines. Cached per (text,width)
     because the arcade modes re-measure the same stem every frame. */
  var wrapCache = {};
  FX.wrap = function (ctx, text, maxWidth, font) {
    var key = font + '|' + Math.round(maxWidth) + '|' + text;
    if (wrapCache[key]) return wrapCache[key];
    ctx.save();
    ctx.font = font;
    var words = String(text).split(/\s+/);
    var lines = [];
    var line = '';
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = words[i];
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    ctx.restore();
    if (Object.keys(wrapCache).length > 900) wrapCache = {};
    wrapCache[key] = lines;
    return lines;
  };

  /* The EKG trace that runs behind every action mode. `health` 0..1 flattens
     and reddens the trace as the patient deteriorates. */
  function EkgTrace(width) {
    this.points = [];
    this.width = width;
    this.phase = 0;
  }
  EkgTrace.prototype.sample = function (t, health) {
    // One PQRST complex per beat, squashed toward flat as health falls.
    var beat = t % 1;
    var amp = 0.25 + health * 0.75;
    var v = 0;
    if (beat < 0.08) v = -0.08 * Math.sin((beat / 0.08) * Math.PI);
    else if (beat < 0.16) v = 0;
    else if (beat < 0.2) v = -0.14;
    else if (beat < 0.26) v = 1.0;
    else if (beat < 0.32) v = -0.32;
    else if (beat < 0.5) v = 0;
    else if (beat < 0.66) v = 0.22 * Math.sin(((beat - 0.5) / 0.16) * Math.PI);
    return v * amp;
  };

  FX.drawEkg = function (ctx, stage, opts) {
    var o = opts || {};
    var health = o.health == null ? 1 : U.clamp(o.health, 0, 1);
    var y0 = o.y == null ? stage.h * 0.5 : o.y;
    var h = o.amp || Math.min(90, stage.h * 0.14);
    var speed = o.speed || 0.55;
    var trace = new EkgTrace(stage.w);
    ctx.save();
    ctx.strokeStyle = o.color || (health > 0.35 ? FX.PALETTE.traceDim : 'rgba(255,56,56,0.35)');
    ctx.lineWidth = o.lineWidth || 2;
    ctx.beginPath();
    var step = 4;
    for (var x = 0; x <= stage.w; x += step) {
      var t = (x / stage.w) * 3 - stage.time * speed;
      var v = trace.sample(((t % 1) + 1) % 1, health);
      var y = y0 - v * h;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  };

  /* Warm pool of light in the middle, darkening to the edges - the single
     cheapest way to stop a large flat field reading as empty space. */
  FX.drawBench = function (ctx, stage) {
    var g = ctx.createRadialGradient(
      stage.w / 2, stage.h * 0.42, Math.min(stage.w, stage.h) * 0.1,
      stage.w / 2, stage.h * 0.42, Math.max(stage.w, stage.h) * 0.72
    );
    g.addColorStop(0, '#1b2825');
    g.addColorStop(1, '#0b1211');
    ctx.save();
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, stage.w, stage.h);
    ctx.restore();
  };

  FX.drawGrid = function (ctx, stage, size, color) {
    var s = size || 34;
    ctx.save();
    ctx.strokeStyle = color || FX.PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var x = 0; x <= stage.w; x += s) {
      ctx.moveTo(Math.round(x) + 0.5, 0);
      ctx.lineTo(Math.round(x) + 0.5, stage.h);
    }
    for (var y = 0; y <= stage.h; y += s) {
      ctx.moveTo(0, Math.round(y) + 0.5);
      ctx.lineTo(stage.w, Math.round(y) + 0.5);
    }
    ctx.stroke();
    ctx.restore();
  };

  FX.Stage = Stage;
  FX.Particle = Particle;
})(window.NG || (window.NG = {}));
