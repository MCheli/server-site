// Guided tour and small motion for server.markcheli.com.
// Plain JavaScript, no dependencies, no network requests, no storage, no
// cookies (version-check.js, the page's other script, does the update check). It reads the walkthrough steps that are already in the page (the
// numbered lists under #tour, which are what visitors without JavaScript see)
// and animates the map: highlighted nodes and edges, a packet moving along the
// path, and a camera that frames each step. Served from the same origin under
// a content security policy of script-src 'self'.
(function () {
  'use strict';

  var reduceQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reducedMotion() { return !!(reduceQuery && reduceQuery.matches); }
  var hasIO = 'IntersectionObserver' in window;

  function words(text) { return text.trim().split(/\s+/).length; }
  function split(value) { return value ? value.trim().split(/\s+/) : []; }
  function uniq(list) { return list.filter(function (v, i) { return list.indexOf(v) === i; }); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  // ---------------------------------------------------------------- page polish

  function sectionNav() {
    var links = Array.prototype.slice.call(document.querySelectorAll('.topbar a[href^="#"]'));
    if (!links.length || !hasIO) return;
    var bar = document.querySelector('.topbar ol');
    var byId = {};
    links.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var link = byId[e.target.id];
        if (!link) return;
        links.forEach(function (a) { a.classList.toggle('is-current', a === link); });
        // keep the current link visible in the scrollable bar (small screens)
        var left = link.offsetLeft - bar.clientWidth / 2 + link.clientWidth / 2;
        bar.scrollLeft = clamp(left, 0, bar.scrollWidth);
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    Object.keys(byId).forEach(function (id) {
      var s = document.getElementById(id);
      if (s) io.observe(s);
    });
  }

  function diagramsInView() {
    if (!hasIO) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.target.classList.toggle('in-view', e.isIntersecting); });
    }, { threshold: 0.2 });
    document.querySelectorAll('.diagram').forEach(function (d) { io.observe(d); });
  }

  function reveal() {
    if (!hasIO || reducedMotion()) return;
    var sel = 'main section > .prose, main section > figure, .cat, .decision, .limit, .table-wrap, .note';
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('revealed');
        e.target.classList.remove('pre-reveal');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll(sel).forEach(function (el) {
      // only what starts below the fold, so nothing visible ever blinks out
      if (el.getBoundingClientRect().top > window.innerHeight) {
        el.classList.add('pre-reveal');
        io.observe(el);
      }
    });
  }

  // ---------------------------------------------------------------- the tour

  function Tour(root) {
    var svg = root.querySelector('svg.tour-svg');
    var mapBox = root.querySelector('.tour-map');
    var panel = root.querySelector('.tour-panel');
    var tabsEl = root.querySelector('.tour-tabs');
    if (!svg || !panel || !tabsEl) return;

    var caption = panel.querySelector('.tour-caption');
    var countEl = panel.querySelector('.tour-count');
    var boundaryEl = panel.querySelector('.tour-boundary');
    var dotsEl = panel.querySelector('.tour-dots');
    var bar = panel.querySelector('.tour-progress span');
    var playBtn = panel.querySelector('[data-act="play"]');
    var packet = svg.querySelector('.t-packet');
    var packetDots = packet ? packet.querySelectorAll('circle') : [];

    var FULL = { x: 0, y: 0, w: 1200, h: 740 };

    var nodes = {};
    svg.querySelectorAll('.t-node').forEach(function (g) { nodes[g.id.replace('tm-n-', '')] = g; });
    var edges = {};
    svg.querySelectorAll('.t-edge').forEach(function (p) {
      edges[p.id.replace('tm-e-', '')] = p;
      p.setAttribute('data-marker', p.getAttribute('marker-end') || '');
    });

    var journeys = Array.prototype.map.call(root.querySelectorAll('.journey'), function (art) {
      var steps = Array.prototype.map.call(art.querySelectorAll('ol.steps > li'), function (li) {
        return {
          el: li,
          nodes: split(li.getAttribute('data-nodes')),
          paths: split(li.getAttribute('data-path')),
          state: li.getAttribute('data-state') || '',
          boundary: li.getAttribute('data-boundary') || ''
        };
      });
      var allNodes = [], allPaths = [];
      steps.forEach(function (s) { allNodes = allNodes.concat(s.nodes); allPaths = allPaths.concat(s.paths); });
      return {
        art: art,
        label: art.getAttribute('data-label') || art.querySelector('h3').textContent,
        steps: steps,
        nodes: uniq(allNodes),
        paths: uniq(allPaths.map(function (p) { return p.replace(/^</, ''); }))
      };
    });
    if (!journeys.length) return;

    var cur = { j: 0, s: 0 };
    var view = { x: FULL.x, y: FULL.y, w: FULL.w, h: FULL.h };
    var target = null;
    var playing = false, userPaused = false, inView = false;
    var timer = 0, camFrame = 0, packetRun = 0;

    // --- build the controls

    var tabs = journeys.map(function (J, j) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tour-tab';
      b.id = 'tour-tab-' + j;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-controls', 'tour-panel');
      b.textContent = J.label;
      b.addEventListener('click', function () { userGo(j, 0); });
      tabsEl.appendChild(b);
      return b;
    });
    panel.id = 'tour-panel';
    panel.setAttribute('role', 'tabpanel');

    function buildDots() {
      while (dotsEl.firstChild) dotsEl.removeChild(dotsEl.firstChild);
      var J = journeys[cur.j];
      for (var i = 0; i <= J.steps.length; i++) {
        var d = document.createElement('button');
        d.type = 'button';
        d.className = 'tour-dot';
        d.setAttribute('aria-label', i === 0 ? 'Overview' : 'Step ' + i + ': ' + J.steps[i - 1].el.querySelector('h4').textContent);
        d.addEventListener('click', (function (k) { return function () { userGo(cur.j, k); }; })(i));
        dotsEl.appendChild(d);
      }
    }

    // --- camera: frame the active part of the map

    function bounds(names, paths) {
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      function add(el) {
        if (!el) return;
        var b = el.getBBox();
        x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
        x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height);
      }
      names.forEach(function (n) { add(nodes[n]); });
      paths.forEach(function (p) { add(edges[p.replace(/^</, '')]); });
      if (x0 === Infinity) return { x: FULL.x, y: FULL.y, w: FULL.w, h: FULL.h };
      var pad = 34;
      return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
    }

    function frame(b) {
      var r = svg.getBoundingClientRect();
      if (!r.width || !r.height) return { x: FULL.x, y: FULL.y, w: FULL.w, h: FULL.h };
      var aspect = r.width / r.height;
      // never zoom so far that the map's text gets oversized on wide screens
      var minW = r.width < 700 ? Math.max(380, r.width * 1.15) : 820;
      var w = Math.max(b.w, minW, b.h * aspect);
      var h = w / aspect;
      if (h < b.h) { h = b.h; w = h * aspect; }
      var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      var x = w >= FULL.w ? (FULL.w - w) / 2 : clamp(cx - w / 2, 0, FULL.w - w);
      var y = h >= FULL.h ? (FULL.h - h) / 2 : clamp(cy - h / 2, 0, FULL.h - h);
      return { x: x, y: y, w: w, h: h };
    }

    function setView(v) {
      view = v;
      svg.setAttribute('viewBox', [v.x, v.y, v.w, v.h].map(function (n) { return n.toFixed(1); }).join(' '));
    }

    function camera(b, instant) {
      target = b;
      var to = frame(b);
      cancelAnimationFrame(camFrame);
      if (instant || reducedMotion()) { setView(to); return; }
      var from = { x: view.x, y: view.y, w: view.w, h: view.h };
      var start = performance.now(), dur = 800;
      (function stepCam(now) {
        var t = ease(clamp((now - start) / dur, 0, 1));
        setView({
          x: from.x + (to.x - from.x) * t,
          y: from.y + (to.y - from.y) * t,
          w: from.w + (to.w - from.w) * t,
          h: from.h + (to.h - from.h) * t
        });
        if (t < 1) camFrame = requestAnimationFrame(stepCam);
      })(start);
    }

    // --- the packet: a dot that travels the step's edges in order, then repeats

    function placePacket(x, y) {
      for (var i = 0; i < packetDots.length; i++) {
        packetDots[i].setAttribute('cx', x.toFixed(1));
        packetDots[i].setAttribute('cy', y.toFixed(1));
      }
    }

    function stopPacket() {
      packetRun++;
      if (packet) packet.classList.remove('is-moving');
    }

    function runPacket(paths) {
      stopPacket();
      if (!packet || !paths.length || reducedMotion()) return;
      var run = packetRun;
      var legs = paths.map(function (p) {
        var rev = p.charAt(0) === '<';
        var el = edges[rev ? p.slice(1) : p];
        return el ? { el: el, rev: rev, len: el.getTotalLength() } : null;
      }).filter(Boolean);
      if (!legs.length) return;

      function leg(i) {
        if (run !== packetRun) return;
        if (i >= legs.length) {
          packet.classList.remove('is-moving');
          setTimeout(function () { if (run === packetRun) leg(0); }, 900);
          return;
        }
        var L = legs[i], start = performance.now();
        var dur = Math.max(520, L.len / 0.4);
        packet.classList.add('is-moving');
        (function move(now) {
          if (run !== packetRun) return;
          var t = clamp((now - start) / dur, 0, 1);
          var at = L.rev ? L.len * (1 - ease(t)) : L.len * ease(t);
          var pt = L.el.getPointAtLength(at);
          placePacket(pt.x, pt.y);
          if (t < 1) requestAnimationFrame(move);
          else leg(i + 1);
        })(start);
      }
      leg(0);
    }

    // --- render one step (s = 0 is the journey's overview)

    function render(j, s, instant) {
      var J = journeys[j];
      var journeyChanged = j !== cur.j || !dotsEl.firstChild;
      cur = { j: j, s: s };
      var step = s > 0 ? J.steps[s - 1] : null;
      var on = step ? step.nodes : J.nodes;
      var paths = step ? step.paths : J.paths;
      var lit = paths.map(function (p) { return p.replace(/^</, ''); });

      svg.classList.add('is-touring');
      Object.keys(nodes).forEach(function (n) { nodes[n].classList.toggle('is-on', on.indexOf(n) !== -1); });
      Object.keys(edges).forEach(function (n) {
        var isOn = lit.indexOf(n) !== -1;
        edges[n].classList.toggle('is-on', isOn);
        edges[n].setAttribute('marker-end', isOn ? 'url(#tm-ah-on)' : edges[n].getAttribute('data-marker'));
      });
      svg.setAttribute('data-state', step ? step.state : '');
      camera(bounds(on, paths), instant);
      if (step) runPacket(step.paths); else stopPacket();

      // caption: copies of the step's own markup (no HTML strings)
      while (caption.firstChild) caption.removeChild(caption.firstChild);
      if (step) {
        Array.prototype.forEach.call(step.el.children, function (c) { caption.appendChild(c.cloneNode(true)); });
      } else {
        caption.appendChild(J.art.querySelector('h3').cloneNode(true));
        caption.appendChild(J.art.querySelector('.journey-intro').cloneNode(true));
        var ol = document.createElement('ol');
        ol.className = 'tour-outline';
        J.steps.forEach(function (st) {
          var li = document.createElement('li');
          li.textContent = st.el.querySelector('h4').textContent;
          ol.appendChild(li);
        });
        caption.appendChild(ol);
      }
      caption.classList.remove('is-entering');
      void caption.offsetWidth;
      caption.classList.add('is-entering');

      countEl.textContent = step ? 'Step ' + s + ' of ' + J.steps.length : J.label + ' · overview';
      boundaryEl.textContent = step ? step.boundary : '';

      tabs.forEach(function (t, k) {
        t.setAttribute('aria-selected', k === j ? 'true' : 'false');
        t.tabIndex = k === j ? 0 : -1;
      });
      panel.setAttribute('aria-labelledby', tabs[j].id);
      if (journeyChanged) buildDots();
      Array.prototype.forEach.call(dotsEl.children, function (d, k) {
        if (k === s) d.setAttribute('aria-current', 'step'); else d.removeAttribute('aria-current');
        d.classList.toggle('is-done', k < s);
      });

      if (playing) schedule();
    }

    // --- playback

    function dwell() {
      var n = words(caption.textContent);
      return cur.s === 0 ? clamp(2500 + n * 60, 4500, 8000) : clamp(2500 + n * 95, 6000, 15000);
    }

    function schedule() {
      clearTimeout(timer);
      var d = dwell();
      bar.style.transition = 'none';
      bar.style.width = '0%';
      void bar.offsetWidth;
      bar.style.transition = 'width ' + d + 'ms linear';
      bar.style.width = '100%';
      timer = setTimeout(advance, d);
    }

    function advance() {
      var J = journeys[cur.j];
      if (cur.s < J.steps.length) render(cur.j, cur.s + 1);
      else render((cur.j + 1) % journeys.length, 0);
    }

    function play() {
      if (playing) return;
      playing = true;
      root.classList.add('is-playing');
      playBtn.setAttribute('aria-label', 'Pause');
      caption.setAttribute('aria-live', 'off');
      schedule();
    }

    function pause(byUser) {
      if (byUser) userPaused = true;
      if (!playing) return;
      playing = false;
      clearTimeout(timer);
      root.classList.remove('is-playing');
      playBtn.setAttribute('aria-label', 'Play');
      caption.setAttribute('aria-live', 'polite');
      bar.style.transition = 'none';
      bar.style.width = '0%';
    }

    function userGo(j, s) {
      pause(true);
      render(j, s);
    }

    function next() {
      var J = journeys[cur.j];
      if (cur.s < J.steps.length) userGo(cur.j, cur.s + 1);
      else userGo((cur.j + 1) % journeys.length, 0);
    }

    function prev() {
      if (cur.s > 0) userGo(cur.j, cur.s - 1);
      else {
        var j = (cur.j + journeys.length - 1) % journeys.length;
        userGo(j, journeys[j].steps.length);
      }
    }

    function toggle() {
      if (playing) pause(true);
      else {
        userPaused = false;
        var J = journeys[cur.j];
        if (cur.s === J.steps.length) render((cur.j + 1) % journeys.length, 0);
        play();
      }
    }

    // --- wiring

    panel.querySelector('[data-act="prev"]').addEventListener('click', prev);
    panel.querySelector('[data-act="next"]').addEventListener('click', next);
    playBtn.addEventListener('click', toggle);

    root.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var t = e.target;
      if (t.getAttribute && t.getAttribute('role') === 'tab') {
        var k = tabs.indexOf(t), n = tabs.length, to = -1;
        if (e.key === 'ArrowRight') to = (k + 1) % n;
        else if (e.key === 'ArrowLeft') to = (k + n - 1) % n;
        else if (e.key === 'Home') to = 0;
        else if (e.key === 'End') to = n - 1;
        if (to >= 0) { e.preventDefault(); tabs[to].focus(); userGo(to, 0); }
        return;
      }
      if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
      else if ((e.key === ' ' || e.key === 'k') && t.tagName !== 'BUTTON' && t.tagName !== 'A') { e.preventDefault(); toggle(); }
    });

    // links elsewhere on the page that open a given journey
    document.querySelectorAll('a[data-journey]').forEach(function (a) {
      a.addEventListener('click', function () {
        var j = clamp(parseInt(a.getAttribute('data-journey'), 10) || 0, 0, journeys.length - 1);
        pause(false);
        userPaused = false;
        render(j, 0, true);
      });
    });

    if (hasIO) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          inView = e.isIntersecting;
          if (inView && !userPaused && !reducedMotion()) play();
          else if (!inView) pause(false);
        });
      }, { threshold: 0.45 }).observe(mapBox);
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) pause(false);
      else if (inView && !userPaused && !reducedMotion()) play();
    });

    if (reduceQuery && reduceQuery.addEventListener) {
      reduceQuery.addEventListener('change', function () {
        if (reducedMotion()) { pause(false); stopPacket(); }
      });
    }

    var resizeTimer = 0;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { if (target) camera(target, true); }, 150);
    });

    // --- go live: show the player, hide the plain lists

    root.classList.add('is-live');
    tabsEl.hidden = false;
    panel.hidden = false;
    mapBox.tabIndex = 0;
    mapBox.setAttribute('role', 'group');
    mapBox.setAttribute('aria-label', 'Guided tour map. Use the left and right arrow keys to step through, space to play or pause.');
    render(0, 0, true);
  }

  function init() {
    sectionNav();
    diagramsInView();
    reveal();
    var root = document.querySelector('[data-tour]');
    if (root) Tour(root);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
