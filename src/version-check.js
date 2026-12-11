// Loads a new deploy without the visitor having to reload. The page carries
// its build id in <meta name="build-id">; this asks the same origin for
// /version.json (never from a cache) when the tab becomes visible, when it is
// restored from the back/forward cache, on focus, and every 5 minutes while
// visible, at most once per 30 seconds. If the build differs it reloads at
// once, unless the visitor is typing in a field (then at the next visible
// moment). Errors and non-200 answers are ignored. sessionStorage remembers
// the last reload so a half-finished rollout cannot loop: at most one reload
// per new build per 5 minutes, and none when storage is unavailable.
// Its only request is that file; nothing is sent about the visitor.
(function () {
  'use strict';

  var meta = document.querySelector('meta[name="build-id"]');
  var current = meta && meta.content;
  if (!current || !window.fetch) return;

  var KEY = 'version-check-reload';
  var MIN_GAP = 30 * 1000;
  var EVERY = 5 * 60 * 1000;
  var lastCheck = 0;
  var pending = null;

  function typing() {
    var el = document.activeElement;
    if (!el) return false;
    if (el.isContentEditable) return true;
    return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
  }

  function reload(build) {
    try {
      var last = JSON.parse(sessionStorage.getItem(KEY) || 'null');
      if (last && last.build === build && Date.now() - last.at < EVERY) return;
      sessionStorage.setItem(KEY, JSON.stringify({ build: build, at: Date.now() }));
    } catch (e) {
      return;
    }
    location.reload();
  }

  function check() {
    if (document.visibilityState !== 'visible') return;
    if (pending) {
      if (!typing()) reload(pending);
      return;
    }
    var now = Date.now();
    if (now - lastCheck < MIN_GAP) return;
    lastCheck = now;
    fetch('/version.json', { cache: 'no-store', credentials: 'same-origin' })
      .then(function (res) { return res.status === 200 ? res.json() : null; })
      .then(function (v) {
        if (!v || typeof v.build !== 'string' || !v.build || v.build === current) return;
        pending = v.build;
        if (!typing()) reload(pending);
      })
      .catch(function () {});
  }

  document.addEventListener('visibilitychange', check);
  window.addEventListener('pageshow', function (e) { if (e.persisted) check(); });
  window.addEventListener('focus', check);
  setInterval(check, EVERY);
})();
