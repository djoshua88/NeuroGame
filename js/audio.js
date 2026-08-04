/* Procedural audio. No sample files, so the whole game stays one folder you
   can open offline - which is the single biggest lever on whether anyone
   actually plays it a second time. */
(function (NG) {
  'use strict';

  var A = (NG.audio = {});
  var ctx = null;
  var master = null;
  var enabled = true;
  var heartbeatTimer = null;

  function ready() {
    if (!enabled) return false;
    if (!ctx) {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) {
        enabled = false;
        return false;
      }
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.32;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }

  A.unlock = function () {
    ready();
  };

  A.setEnabled = function (on) {
    enabled = !!on;
    if (!enabled) A.stopHeartbeat();
    if (enabled) ready();
  };

  A.isEnabled = function () {
    return enabled;
  };

  function tone(opts) {
    if (!ready()) return;
    var t0 = ctx.currentTime + (opts.delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.from, t0);
    if (opts.to && opts.to !== opts.from) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.to), t0 + opts.dur);
    }
    var peak = opts.gain == null ? 0.3 : opts.gain;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.02, opts.dur * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    osc.connect(gain);
    if (opts.pan != null && ctx.createStereoPanner) {
      var pan = ctx.createStereoPanner();
      pan.pan.value = opts.pan;
      gain.connect(pan);
      pan.connect(master);
    } else {
      gain.connect(master);
    }
    osc.start(t0);
    osc.stop(t0 + opts.dur + 0.05);
  }

  function noise(dur, filterFreq, gainVal, delay) {
    if (!ready()) return;
    var t0 = ctx.currentTime + (delay || 0);
    var frames = Math.floor(ctx.sampleRate * dur);
    var buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    var chan = buffer.getChannelData(0);
    for (var i = 0; i < frames; i++) chan[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    var src = ctx.createBufferSource();
    src.buffer = buffer;
    var filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    var gain = ctx.createGain();
    gain.gain.value = gainVal;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  A.blip = function () {
    tone({ type: 'square', from: 660, to: 880, dur: 0.06, gain: 0.12 });
  };

  A.select = function () {
    tone({ type: 'triangle', from: 420, to: 620, dur: 0.08, gain: 0.16 });
  };

  /* Correct answers climb with the combo so a streak is audible. */
  A.correct = function (combo) {
    var step = Math.min(combo || 0, 12);
    var base = 523.25 * Math.pow(2, step / 24);
    tone({ type: 'triangle', from: base, to: base * 1.5, dur: 0.14, gain: 0.22 });
    tone({ type: 'sine', from: base * 2, to: base * 3, dur: 0.2, gain: 0.1, delay: 0.04 });
  };

  A.wrong = function () {
    tone({ type: 'sawtooth', from: 200, to: 70, dur: 0.32, gain: 0.2 });
    noise(0.18, 320, 0.1);
  };

  A.stabilize = function () {
    tone({ type: 'sine', from: 880, to: 1320, dur: 0.18, gain: 0.16 });
  };

  A.flatline = function () {
    tone({ type: 'sine', from: 300, to: 300, dur: 1.1, gain: 0.22 });
    noise(0.5, 180, 0.14);
  };

  A.alarm = function () {
    for (var i = 0; i < 3; i++) {
      tone({ type: 'square', from: 740, to: 740, dur: 0.09, gain: 0.14, delay: i * 0.14 });
    }
  };

  A.charge = function () {
    tone({ type: 'sawtooth', from: 180, to: 1400, dur: 0.55, gain: 0.16 });
  };

  A.codeNeuro = function () {
    tone({ type: 'sawtooth', from: 110, to: 55, dur: 0.9, gain: 0.2 });
    tone({ type: 'square', from: 880, to: 1760, dur: 0.4, gain: 0.14 });
    noise(0.6, 900, 0.12);
  };

  A.wave = function () {
    [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
      tone({ type: 'triangle', from: f, to: f, dur: 0.16, gain: 0.15, delay: i * 0.07 });
    });
  };

  A.promote = function () {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach(function (f, i) {
      tone({ type: 'triangle', from: f, to: f * 1.01, dur: 0.42, gain: 0.17, delay: i * 0.1 });
    });
  };

  A.defeat = function () {
    [440, 392, 330, 262].forEach(function (f, i) {
      tone({ type: 'triangle', from: f, to: f * 0.98, dur: 0.4, gain: 0.16, delay: i * 0.16 });
    });
  };

  A.startHeartbeat = function (bpm) {
    A.stopHeartbeat();
    if (!ready()) return;
    var interval = 60000 / Math.max(30, bpm || 80);
    heartbeatTimer = setInterval(function () {
      tone({ type: 'sine', from: 90, to: 45, dur: 0.11, gain: 0.2 });
      tone({ type: 'sine', from: 70, to: 40, dur: 0.09, gain: 0.13, delay: 0.17 });
    }, interval);
  };

  A.stopHeartbeat = function () {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  };
})(window.NG || (window.NG = {}));
