/* lazy loader for translation data (non-blocking, allowlist-guarded) */
(function () {
  var AVAILABLE_READERS = {
    'reader-00-binet': 1,
    'reader-01-effective-potential': 1,
    'reader-02-scattering': 1,
    'reader-03-two-body': 1,
    'reader-04-variational': 1,
    'reader-05-virtual-work': 1,
    'reader-06-collisions': 1,
    'reader-07-rigid-body': 1,
    'reader-08-kinematics': 1,
    'reader-09-atwood-pulley': 1,
    'reader-10-coupled-systems': 1,
    'reader-11-rotation-and-field': 1,
    'reader-ch-01-newton-book': 1,
    'reader-ch-01-newton-chapter2': 1,
    'reader-ch-01-newton-hw1': 1,
    'reader-ch-01-newton-intro': 1,
    'reader-ch-02-variational-book': 1,
    'reader-ch-02-variational-chapter2': 1,
    'reader-ch-02-variational-variational': 1,
    'reader-ch-03-lagrangian-book': 1,
    'reader-ch-03-lagrangian-variational': 1,
    'reader-ch-04-oscillations-book': 1,
    'reader-ch-05-rigid-body-book': 1,
    'reader-ch-06-hamiltonian-book': 1,
    'reader-ch-07-relativity-book': 1
  };

  function lang() {
    try { return localStorage.getItem('tm-lang') || 'zh-CN'; } catch (e) { return 'zh-CN'; }
  }

  function findScriptBase() {
    var s = document.currentScript;
    if (!s) {
      var all = document.getElementsByTagName('script');
      for (var i = all.length - 1; i >= 0; i--) {
        if (/tm-i18n-data\.js([?#]|$)/.test(all[i].src || '')) { s = all[i]; break; }
      }
    }
    return s && s.src ? s.src.replace(/[^/]*$/, '') : '';
  }

  var base = findScriptBase();
  var loaded = false;
  var loading = false;
  var waiters = [];

  function notify() {
    loaded = true;
    loading = false;
    try { window.dispatchEvent(new Event('tm:i18n-ready')); } catch (e) {}
    while (waiters.length) {
      var fn = waiters.shift();
      try { fn(); } catch (e2) {}
    }
  }

  function loadDictionaries(cb) {
    if (typeof cb === 'function') {
      if (loaded && window.TM_I18N_DATA) { cb(); return; }
      waiters.push(cb);
    }
    if (loaded || loading) return;
    if (!base) base = findScriptBase();
    if (!base) { notify(); return; }
    loading = true;

    var p = location.pathname || '';
    var key = '';
    var m = p.match(/\/chapters\/([^/]+)\/manuscripts\/([^/]+)\.html$/);
    if (m) key = 'reader-ch-' + m[1] + '-' + m[2];
    else {
      m = p.match(/\/modules\/([^/]+)\/(?:note|binet)\.html$/);
      if (m) key = 'reader-' + m[1];
    }

    var files = ['i18n/global.js'];
    if (key && AVAILABLE_READERS[key]) files.push('i18n/' + key + '.js');

    var remaining = files.length;
    var parent = document.head || document.documentElement;
    function done() {
      remaining -= 1;
      if (remaining <= 0) notify();
    }
    for (var j = 0; j < files.length; j++) {
      var el = document.createElement('script');
      el.async = false;
      el.src = base + files[j];
      el.onload = done;
      el.onerror = done;
      parent.appendChild(el);
    }
  }

  window.TM_I18N_LOAD = loadDictionaries;
  if (lang() !== 'zh-CN') loadDictionaries();
})();
