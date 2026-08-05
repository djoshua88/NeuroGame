/* Bootstrap. */
(function (NG) {
  'use strict';

  function fail(message) {
    var root = document.getElementById('app');
    if (!root) return;
    root.innerHTML = '';
    var box = document.createElement('div');
    box.className = 'bootfail';
    var h = document.createElement('h1');
    h.textContent = 'NeuroGame could not start';
    var p = document.createElement('p');
    p.textContent = message;
    box.appendChild(h);
    box.appendChild(p);
    root.appendChild(box);
  }

  function boot() {
    var root = document.getElementById('app');
    if (!root) return;

    if (!window.NG_DATA) {
      fail(
        'content/gamedata.js did not load. Rebuild it with "python3 tools/parse_guide.py && python3 tools/build_items.py", or open neurogame.html instead.'
      );
      return;
    }

    NG.data = window.NG_DATA;
    NG.store.load();
    NG.audio.setEnabled(NG.store.settings().sound !== false);
    NG.deck.init(NG.data);

    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Respect the OS setting on first run without overriding a later choice.
      var settings = NG.store.settings();
      if (settings.motion !== false && !settings._motionAsked) {
        settings.motion = false;
        settings._motionAsked = true;
        NG.store.save(true);
      }
    }

    NG.ui.mount(root);
    NG.ecg.start();
    NG.ui.go('ward');

    // The audio context needs a gesture; unlock on the first one anywhere.
    var unlock = function () {
      NG.audio.unlock();
      document.removeEventListener('pointerdown', unlock);
      document.removeEventListener('keydown', unlock);
    };
    document.addEventListener('pointerdown', unlock);
    document.addEventListener('keydown', unlock);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window.NG || (window.NG = {}));
