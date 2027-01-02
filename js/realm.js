/* ==========================================================================
   VLYMBOOQ — THE INFINITE REALM · homepage experience engine
   Original scenes, cinematic intro, interactions and personal universe.
   No external animation libraries. Canvas 2D + DOM + CSS.
   ========================================================================== */
(function () {
  'use strict';
  var RD = window.REALM_DATA || {};
  var docEl = document.documentElement;
  var TAU = Math.PI * 2;
  var qs = function (s, r) { return (r || document).querySelector(s); };
  var qsa = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var coarse = !!(window.matchMedia && window.matchMedia('(hover: none), (pointer: coarse)').matches);
  var saveData = !!(navigator.connection && navigator.connection.saveData);
  var accent = '94, 231, 255';
  function refreshAccent() { try { var v = getComputedStyle(docEl).getPropertyValue('--accent-rgb').trim(); if (v) accent = v; } catch (e) {} }
  refreshAccent();
  function A(a) { return 'rgba(' + accent + ',' + a + ')'; }
  var SILVER = '201, 212, 224', AMBER = '255, 180, 84', VIOLET = '139, 124, 255', MINT = '87, 240, 194', RED = '255, 122, 122';
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { return t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function rng(seed) { var t = seed >>> 0; return function () { t += 0x6D2B79F5; var r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }
  function safeLS(key, fallback) { try { var v = localStorage.getItem(key); return v == null ? fallback : v; } catch (e) { return fallback; } }
  function safeJSON(key, fallback) { try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (e) { return fallback; } }
  function toast(msg) { var t = qs('#rvToast'); if (!t) return; t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 2600); }
  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  /* ======================================================================
     CANVAS RUNNER — lazy, visibility-aware, reduced-motion safe
     ====================================================================== */
  function Runner(canvas, draw, opts) {
    opts = opts || {};
    var ctx = canvas.getContext('2d');
    var w = 0, h = 0, dpr = 1, raf = 0, running = false, visible = false, started = false, t0 = 0, t = 0, last = 0;
    var state = opts.state || {};
    state.px = 0; state.py = 0;
    function resize() {
      var r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return;
      dpr = Math.min(window.devicePixelRatio || 1, (coarse || r.width < 720) ? 1.2 : 1.7);
      w = r.width; h = r.height; canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!running) renderOnce();
    }
    function renderOnce() { if (!w || !h) return; try { draw(ctx, w, h, reduceMotion ? 0 : t, 0, state); } catch (e) {} }
    function frame(now) {
      if (!running) return;
      if (!last) last = now;
      var dt = Math.min(0.05, (now - last) / 1000); last = now; t = (now - t0) / 1000;
      try { draw(ctx, w, h, t, dt, state); } catch (e) {}
      raf = requestAnimationFrame(frame);
    }
    function shouldRun() { return visible && !document.hidden && !reduceMotion && !opts.paused; }
    function sync() {
      if (shouldRun()) {
        if (running) return; running = true; last = 0; t0 = performance.now() - t * 1000; raf = requestAnimationFrame(frame);
      } else {
        running = false; cancelAnimationFrame(raf); if (visible) renderOnce();
      }
    }
    canvas.addEventListener('pointermove', function (e) {
      var r = canvas.getBoundingClientRect(); if (!r.width) return;
      state.px = clamp(((e.clientX - r.left) / r.width - .5) * 2, -1, 1); state.py = clamp(((e.clientY - r.top) / r.height - .5) * 2, -1, 1);
    });
    canvas.addEventListener('pointerleave', function () { state.px = 0; state.py = 0; });
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { es.forEach(function (en) { visible = en.isIntersecting; if (visible && !started) { started = true; resize(); } sync(); }); }, { rootMargin: '120px', threshold: 0.01 });
      io.observe(canvas);
    } else { visible = true; resize(); sync(); }
    if ('ResizeObserver' in window) { var ro = new ResizeObserver(function () { resize(); }); ro.observe(canvas); }
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('realm:vibe', function () { refreshAccent(); if (!running) renderOnce(); });
    return {
      start: function () { visible = true; if (!started) { started = true; resize(); } sync(); },
      stop: function () { running = false; cancelAnimationFrame(raf); },
      resize: resize, redraw: renderOnce, state: state, canvas: canvas, ctx: ctx
    };
  }

  /* ---------- shared draw helpers ---------- */
  function glow(ctx, x, y, r, rgb, a) { if (r <= 0) return; var g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
  function line(ctx, x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  function circle(ctx, x, y, r, fill, stroke, lw) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); } }
  function polygon(ctx, pts, fill, stroke, lw, close) {
    ctx.beginPath(); for (var i = 0; i < pts.length; i++) { var p = pts[i]; if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); }
    if (close !== false) ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }
  function starfield(ctx, w, h, t, seed, n) {
    var r = rng(seed); ctx.save();
    for (var i = 0; i < n; i++) { var x = r() * w, y = r() * h, tw = .35 + .65 * Math.abs(Math.sin(t * (.4 + r() * .8) + r() * 6)); circle(ctx, x, y, r() * 1.3 + .2, 'rgba(' + SILVER + ',' + (.12 + .35 * tw) + ')'); }
    ctx.restore();
  }
  function gridFloor(ctx, w, h, t, alpha) {
    ctx.save(); ctx.strokeStyle = A(alpha || .1); ctx.lineWidth = 1;
    var hz = h * 0.64;
    for (var i = 0; i < 12; i++) { var y = hz + Math.pow(i / 11, 2.1) * (h - hz); line(ctx, 0, y, w, y); }
    for (var j = -10; j <= 10; j++) { line(ctx, w / 2 + j * (w / 14), hz, w / 2 + j * (w / 3.2), h); }
    ctx.restore();
  }

  /* ======================================================================
     CINEMATIC OPENING
     ====================================================================== */
  var INTRO_KEY = 'vlymbooq_realm_intro_v1';
  var introActive = false;
  function emblemSVG() {
    return '<svg class="rv-emblem" viewBox="0 0 64 64" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="rvEmb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F2F6FA"/><stop offset=".5" stop-color="#5EE7FF"/><stop offset="1" stop-color="#8B7CFF"/></linearGradient></defs><path d="M32 3 L56 25 L32 61 L8 25 Z" fill="none" stroke="url(#rvEmb)" stroke-width="2.2" stroke-linejoin="round"/><path d="M32 15 L44 26 L32 47 L20 26 Z" fill="none" stroke="#5EE7FF" stroke-width="1.4" opacity=".9"/><path d="M8 25 H56" stroke="#C9D4E0" stroke-width="1" opacity=".5"/><path d="M32 3 V61" stroke="#C9D4E0" stroke-width=".8" opacity=".32" stroke-dasharray="2 3"/><circle cx="32" cy="26" r="2.5" fill="#FFB454"/><path d="M3 37 C 15 31, 22 43, 32 37 C 42 31, 49 43, 61 37" fill="none" stroke="#5EE7FF" stroke-width="1" opacity=".5"/></svg>';
  }
  function introParticles(lite) {
    var n = lite ? 180 : 760, r = rng(77), ps = [];
    for (var i = 0; i < n; i++) ps.push({ a: r() * TAU, rad: .35 + r() * .95, spin: (r() - .5) * 1.4, size: .5 + r() * 1.7, delay: r() * .35, hue: r() < .14 ? AMBER : (r() < .3 ? SILVER : accent), wob: r() * 6 });
    return ps;
  }
  function drawIntroFrame(ctx, w, h, t, T, lite, ps) {
    ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#010204'; ctx.fillRect(0, 0, w, h);
    var p = clamp(t / T, 0, 1), cx = w / 2, cy = h / 2, m = Math.min(w, h);
    var r = rng(99);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    /* SCENE 1 — THE VOID (0 → .13) */
    if (p < .16) {
      var q = easeOut(clamp(p / .12, 0, 1)); glow(ctx, cx, cy, m * (.015 + .1 * q), accent, .85 * q + .1); circle(ctx, cx, cy, 1.2 + 2.4 * q, 'rgba(242,246,250,' + (.5 + .5 * q) + ')');
      starfield(ctx, w, h, t, 5, 34);
    }
    /* SCENE 2 — THE AWAKENING (.10 → .38) */
    if (p >= .10 && p < .44) {
      var q2 = clamp((p - .10) / .24, 0, 1), e2 = easeOut(q2);
      var R = m * .26 * e2, rot = t * .35;
      ps.forEach(function (pt) {
        var k = clamp((q2 - pt.delay) / (1 - pt.delay || .01), 0, 1); if (k <= 0) return;
        var ang = pt.a + rot * pt.spin * (1.4 - k * .6);
        var rr = lerp(2, R * pt.rad, easeOut(k)) + Math.sin(t * 2 + pt.wob) * 3 * k;
        var x = cx + Math.cos(ang) * rr, y = cy + Math.sin(ang) * rr * .82;
        circle(ctx, x, y, pt.size * (.6 + .5 * k), 'rgba(' + pt.hue + ',' + (.35 + .55 * k) + ')');
      });
      if (q2 > .55) { var ra = clamp((q2 - .55) / .45, 0, 1); ctx.strokeStyle = A(.5 * ra); ctx.lineWidth = 1; ctx.beginPath(); for (var d = 0; d <= 4; d++) { var an = d * Math.PI / 2 + rot * .4; var px = cx + Math.cos(an) * R, py = cy + Math.sin(an) * R * .82; if (!d) ctx.moveTo(px, py); else ctx.lineTo(px, py); } ctx.closePath(); ctx.stroke(); }
    }
    /* SCENE 3 — THE CREATION (.32 → .64): nested faceted corridor */
    if (p >= .30 && p < .86) {
      var q3 = clamp((p - .30) / .34, 0, 1), fadeIn = clamp((p - .30) / .08, 0, 1), speed = lite ? .22 : .34;
      var nR = lite ? 9 : 17;
      for (var i = 0; i < nR; i++) {
        var z = ((i / nR) + t * speed * .22) % 1; var zz = .22 + z * 5.4; var s = 1.15 / zz; var rr2 = s * m * .34;
        var alpha = clamp((1 - z) * .85, 0, .85) * fadeIn * (p > .64 ? clamp(1 - (p - .64) / .16, .25, 1) : 1);
        ctx.strokeStyle = i % 4 === 0 ? 'rgba(' + AMBER + ',' + (alpha * .5) + ')' : A(alpha * .55); ctx.lineWidth = i % 4 === 0 ? 1.2 : .9;
        ctx.beginPath();
        for (var d2 = 0; d2 < 4; d2++) { var ang2 = d2 * Math.PI / 2 + Math.PI / 4 + Math.sin(t * .18 + i * .4) * .12; var vx = cx + Math.cos(ang2) * rr2 * 1.22, vy = cy + Math.sin(ang2) * rr2 * .8; if (!d2) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy); }
        ctx.closePath(); ctx.stroke();
        if (i % 2 === 0 && i < nR - 1) { /* rails */ }
      }
      /* perspective rails */
      var nL = lite ? 6 : 10; ctx.lineWidth = .8;
      for (var j = 0; j < nL; j++) { var angR = j * TAU / nL + Math.PI / 4 + t * .08; var x1 = cx + Math.cos(angR) * m * .8, y1 = cy + Math.sin(angR) * m * .52; var x2 = cx + Math.cos(angR) * 4, y2 = cy + Math.sin(angR) * 3; ctx.strokeStyle = A(.12 * fadeIn); line(ctx, x2, y2, x1, y1); }
      glow(ctx, cx, cy, m * .24, accent, .16 * fadeIn);
    }
    /* SCENE 4 — reveal (brand DOM shows) */
    if (p >= .64 && p < .84) { glow(ctx, cx, cy, m * .3, VIOLET, .12); }
    /* SCENE 5 — ENTER THE REALM: rush + flash */
    if (p >= .82) {
      var q5 = clamp((p - .82) / .18, 0, 1), e5 = q5 * q5;
      glow(ctx, cx, cy, m * (.18 + e5 * .9), accent, .55 * e5);
      for (var k5 = 0; k5 < 26; k5++) { var a5 = r() * TAU, r1 = m * (.06 + r() * .4), r2 = r1 * (1.6 + e5 * 2.2); ctx.strokeStyle = 'rgba(' + (k5 % 4 === 0 ? SILVER : accent) + ',' + (.35 * e5) + ')'; ctx.lineWidth = .8 + e5; line(ctx, cx + Math.cos(a5) * r1, cy + Math.sin(a5) * r1 * .7, cx + Math.cos(a5) * r2, cy + Math.sin(a5) * r2 * .7); }
      ctx.fillStyle = 'rgba(230,248,255,' + (e5 * e5 * .9) + ')'; ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }
  function playIntro(forceReplay) {
    if (introActive) return;
    var lite = coarse || saveData || window.innerWidth < 760 || reduceMotion;
    var T = reduceMotion ? 1.9 : (lite ? 4.8 : 6.7);
    var ov = document.createElement('div'); ov.className = 'rv-intro'; ov.id = 'rvIntro'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Vlymbooq opening sequence');
    ov.innerHTML = '<canvas id="rvIntroCanvas" aria-hidden="true"></canvas>' +
      '<button type="button" class="rv-intro-skip" id="rvIntroSkip">Skip intro →</button>' +
      '<div class="rv-intro-caption" id="rvIntroCaption" aria-live="polite"><b>01</b> THE VOID</div>' +
      '<div class="rv-intro-brand" id="rvIntroBrand">' + emblemSVG() + '<div class="rv-intro-rule"></div><div class="rv-intro-word">VLYMBOOQ</div><div class="rv-intro-tag">THE UNIVERSE IS YOURS TO DISCOVER.</div></div>' +
      '<div class="rv-intro-progress" aria-hidden="true"><i id="rvIntroBar"></i></div>';
    document.body.appendChild(ov); document.body.classList.add('no-scroll');
    var main = qs('#rvMain'); if (main && 'inert' in main) main.inert = true;
    introActive = true;
    var canvas = qs('#rvIntroCanvas', ov), ctx = canvas.getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, lite ? 1.2 : 1.6), W = 0, H = 0;
    function size() { W = window.innerWidth; H = window.innerHeight; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    size();
    var ps = introParticles(lite), start = performance.now(), raf = 0, done = false, phases = [[0, '01', 'THE VOID'], [.14, '02', 'THE AWAKENING'], [.34, '03', 'THE CREATION'], [.64, '04', 'THE REALM'], [.83, '05', 'ENTER THE REALM']], lastPhase = -1;
    var capEl = qs('#rvIntroCaption', ov), bar = qs('#rvIntroBar', ov), skip = qs('#rvIntroSkip', ov);
    function finish() {
      if (done) return; done = true; cancelAnimationFrame(raf); introActive = false;
      try { localStorage.setItem(INTRO_KEY, String(Date.now())); } catch (e) {}
      ov.classList.add('done');
      if (main && 'inert' in main) main.inert = false;
      document.body.classList.remove('no-scroll');
      setTimeout(function () { if (ov.parentNode) ov.remove(); }, 850);
      document.removeEventListener('keydown', onKey); window.removeEventListener('resize', size);
      document.dispatchEvent(new CustomEvent('realm:enter'));
      if (forceReplay) { var h = qs('#infinite'); if (h) h.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' }); }
    }
    function onKey(e) { if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); finish(); } }
    skip.addEventListener('click', finish);
    document.addEventListener('keydown', onKey); window.addEventListener('resize', size);
    function tick(now) {
      if (done) return;
      var t = (now - start) / 1000, p = clamp(t / T, 0, 1);
      if (reduceMotion) { ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#010204'; ctx.fillRect(0, 0, W, H); glow(ctx, W / 2, H / 2, Math.min(W, H) * .35, accent, .35); }
      else drawIntroFrame(ctx, W, H, t, T, lite, ps);
      bar.style.width = (p * 100).toFixed(1) + '%';
      var ph = 0; for (var i = 0; i < phases.length; i++) if (p >= phases[i][0]) ph = i;
      if (ph !== lastPhase) { lastPhase = ph; capEl.innerHTML = '<b>' + phases[ph][1] + '</b> ' + phases[ph][2]; }
      if (p >= .64) ov.classList.add('phase-reveal'); if (p >= .82) ov.classList.add('phase-enter');
      if (p >= 1) { finish(); return; }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    try { skip.focus({ preventScroll: true }); } catch (e) { skip.focus(); }
  }
  function initIntro() {
    var force = new URLSearchParams(location.search).get('intro') === '1';
    var last = parseInt(safeLS(INTRO_KEY, '0'), 10) || 0;
    var recent = last && (Date.now() - last) < 5 * 86400000;
    var replay = qs('#replayIntro');
    if (replay) replay.addEventListener('click', function () { playIntro(true); });
    if (force || (!recent && !reduceMotion)) { setTimeout(function () { playIntro(false); }, 60); }
  }

  /* ======================================================================
     HERO SCENE — THE INFINITE APERTURE
     ====================================================================== */
  function drawHero(ctx, w, h, t, dt, st) {
    ctx.clearRect(0, 0, w, h);
    var lite = w < 720 || coarse;
    var narrow = w < 820;
    var cx = narrow ? w * 0.5 : w * 0.66, cy = narrow ? h * 0.36 : h * 0.5;
    cx += st.px * 18; cy += st.py * 10;
    var m = Math.min(w, h), focal = 1.32, cam = t * 0.075 + (st.scroll || 0) * 0.32;
    var N = lite ? 13 : 22;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    starfield(ctx, w, h, t, 11, lite ? 46 : 110);
    glow(ctx, cx, cy, m * .62, accent, .13);
    glow(ctx, cx, cy, m * .3, VIOLET, .12);
    /* volumetric beam */
    var beam = ctx.createLinearGradient(cx, 0, cx, h); beam.addColorStop(0, A(0)); beam.addColorStop(.42, A(.09)); beam.addColorStop(1, A(0));
    ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(cx - m * .06, 0); ctx.lineTo(cx + m * .06, 0); ctx.lineTo(cx + m * .42, h); ctx.lineTo(cx - m * .42, h); ctx.closePath(); ctx.fill();
    /* tunnel rings */
    for (var i = 0; i < N; i++) {
      var z = ((i / N) + cam) % 1; var zz = 0.28 + z * 6.2; var s = focal / zz;
      var rad = s * m * 0.46 * (0.86 + 0.14 * Math.sin(i * .7 + t * .4));
      var alpha = clamp((1 - z) * (1 - z) * 1.25, 0, .8);
      var rot = t * .14 + i * .1;
      var sides = 4, pts = [];
      for (var d = 0; d < sides; d++) { var a = d * TAU / sides + Math.PI / 4 + rot * (d % 2 ? .6 : 1); pts.push([cx + Math.cos(a) * rad * 1.15, cy + Math.sin(a) * rad * .84]); }
      ctx.strokeStyle = i % 5 === 0 ? 'rgba(' + AMBER + ',' + (alpha * .5) + ')' : A(alpha * .62); ctx.lineWidth = i % 5 === 0 ? 1.3 : .9;
      polygon(ctx, pts, null, ctx.strokeStyle, ctx.lineWidth);
      if (i < N - 1) {
        var z2 = (((i + 1) / N) + cam) % 1, zz2 = 0.28 + z2 * 6.2, s2 = focal / zz2, rad2 = s2 * m * 0.46, rot2 = t * .14 + (i + 1) * .1;
        for (var c = 0; c < 4; c++) { var a1 = c * TAU / 4 + Math.PI / 4 + rot, a2 = c * TAU / 4 + Math.PI / 4 + rot2; ctx.strokeStyle = A(alpha * .16); ctx.lineWidth = .8; line(ctx, cx + Math.cos(a1) * rad * 1.15, cy + Math.sin(a1) * rad * .84, cx + Math.cos(a2) * rad2 * 1.15, cy + Math.sin(a2) * rad2 * .84); }
      }
      if (i % 5 === 0 && z < .7) { for (var v = 0; v < 4; v++) glow(ctx, pts[v][0], pts[v][1], 10 * s + 4, AMBER, .5 * alpha); }
    }
    /* central monolith — rotating octahedron */
    var ms = m * (narrow ? 0.085 : 0.1) * (1 + 0.04 * Math.sin(t * 1.2));
    var rx = t * .32 + st.px * .35, ry = t * .21 + st.py * .25;
    var verts = [[0, -1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, 1, 0]];
    var proj = verts.map(function (v) {
      var x = v[0], y = v[1], z = v[2];
      var x1 = x * Math.cos(ry) + z * Math.sin(ry), z1 = -x * Math.sin(ry) + z * Math.cos(ry);
      var y1 = y * Math.cos(rx) - z1 * Math.sin(rx), z2 = y * Math.sin(rx) + z1 * Math.cos(rx);
      var sc = 1 / (1 - z2 * .22);
      return [cx + x1 * ms * sc, cy + y1 * ms * sc, z2];
    });
    var edges = [[0, 1], [0, 2], [0, 3], [0, 4], [5, 1], [5, 2], [5, 3], [5, 4], [1, 2], [2, 3], [3, 4], [4, 1]];
    glow(ctx, cx, cy, ms * 2.4, accent, .3);
    edges.forEach(function (e) { var a = proj[e[0]], b = proj[e[1]]; var front = (a[2] + b[2]) > 0; ctx.strokeStyle = front ? 'rgba(' + SILVER + ',.75)' : A(.42); ctx.lineWidth = front ? 1.5 : 1; line(ctx, a[0], a[1], b[0], b[1]); });
    proj.forEach(function (p) { glow(ctx, p[0], p[1], 8, p[2] > 0 ? AMBER : accent, .8); });
    /* horizon wave */
    ctx.strokeStyle = A(.22); ctx.lineWidth = 1.1; ctx.beginPath();
    for (var x = 0; x <= w; x += 14) { var y = h * .82 + Math.sin(x * .006 + t * .7) * 8 + Math.sin(x * .013 - t * .4) * 4; if (!x) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
    ctx.restore();
  }

  /* ======================================================================
     REALM PREVIEW SCENES
     ====================================================================== */
  function gear(ctx, cx, cy, r, teeth, rot, color, lw) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.strokeStyle = color; ctx.lineWidth = lw || 1.4; ctx.beginPath();
    var n = teeth * 2;
    for (var i = 0; i <= n; i++) { var a = i / n * TAU, rr = i % 2 ? r : r * .82; var x = Math.cos(a) * rr, y = Math.sin(a) * rr; if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.closePath(); ctx.stroke(); circle(ctx, 0, 0, r * .34, null, color, lw || 1.4); circle(ctx, 0, 0, r * .1, color);
    for (var s = 0; s < 4; s++) { var sa = s * Math.PI / 2; line(ctx, Math.cos(sa) * r * .1, Math.sin(sa) * r * .1, Math.cos(sa) * r * .32, Math.sin(sa) * r * .32); }
    ctx.restore();
  }
  var REALM_SCENES = {
    engineering: function (ctx, w, h, t) {
      var cx = w * .5, cy = h * .52, s = Math.min(w, h); gridFloor(ctx, w, h, t, .1);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      gear(ctx, cx - s * .13, cy, s * .19, 12, t * .5, A(.85), 1.5);
      gear(ctx, cx + s * .1, cy - s * .11, s * .13, 8, -t * .75 + .3, 'rgba(' + SILVER + ',.7)', 1.3);
      gear(ctx, cx + s * .16, cy + s * .17, s * .1, 6, t * .9, 'rgba(' + AMBER + ',.75)', 1.2);
      ctx.restore();
      glow(ctx, cx - s * .13, cy, s * .24, accent, .12);
    },
    mathematics: function (ctx, w, h, t) {
      var cx = w * .5, cy = h * .5, s = Math.min(w, h);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      /* rotating wire polyhedron */
      var R = s * .27, a = t * .5, b = t * .32, verts = [];
      var cube = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
      cube.forEach(function (v) { var x = v[0], y = v[1], z = v[2]; var x1 = x * Math.cos(a) + z * Math.sin(a), z1 = -x * Math.sin(a) + z * Math.cos(a); var y1 = y * Math.cos(b) - z1 * Math.sin(b), z2 = y * Math.sin(b) + z1 * Math.cos(b); var sc = 1 / (1.9 - z2 * .32); verts.push([cx + x1 * R * sc, cy + y1 * R * sc, z2]); });
      var E = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
      E.forEach(function (e) { var p = verts[e[0]], q = verts[e[1]]; ctx.strokeStyle = (p[2] + q[2]) > 0 ? A(.8) : A(.28); ctx.lineWidth = 1.1; line(ctx, p[0], p[1], q[0], q[1]); });
      /* lissajous orbit */
      ctx.strokeStyle = 'rgba(' + SILVER + ',.35)'; ctx.lineWidth = 1; ctx.beginPath();
      for (var i = 0; i <= 140; i++) { var u = i / 140 * TAU; var x = cx + Math.sin(u * 3 + t * .4) * s * .38, y = cy + Math.sin(u * 2 + t * .25) * s * .25; if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke();
      ctx.restore();
    },
    physics: function (ctx, w, h, t) {
      var cx = w * .5, cy = h * .5, s = Math.min(w, h);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      glow(ctx, cx, cy, s * .16, AMBER, .4); circle(ctx, cx, cy, s * .035, 'rgba(' + AMBER + ',.95)');
      for (var i = 0; i < 3; i++) {
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(i * Math.PI / 3 + t * .12); ctx.strokeStyle = A(.45); ctx.lineWidth = 1.1; ctx.beginPath(); ctx.ellipse(0, 0, s * .34, s * .13, 0, 0, TAU); ctx.stroke();
        var ea = t * (1.6 + i * .35) + i * 2; var ex = Math.cos(ea) * s * .34, ey = Math.sin(ea) * s * .13;
        glow(ctx, ex, ey, 14, accent, .8); circle(ctx, ex, ey, 3.2, 'rgba(242,246,250,.95)'); ctx.restore();
      }
      ctx.strokeStyle = 'rgba(' + SILVER + ',.35)'; ctx.lineWidth = 1.1; ctx.beginPath();
      for (var x = 0; x <= w; x += 8) { var y = h * .84 + Math.sin(x * .028 - t * 2.2) * h * .04 * Math.sin(x / w * Math.PI); if (!x) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke();
      ctx.restore();
    },
    chemistry: function (ctx, w, h, t) {
      var cx = w * .5, cy = h * .5, s = Math.min(w, h);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var R = s * .2; var pts = [];
      for (var i = 0; i < 6; i++) { var a = i * TAU / 6 + t * .22; pts.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R * .9]); }
      ctx.strokeStyle = A(.7); ctx.lineWidth = 1.4; polygon(ctx, pts, null, ctx.strokeStyle, 1.4);
      ctx.strokeStyle = 'rgba(' + SILVER + ',.45)'; ctx.lineWidth = 1; for (var k = 0; k < 3; k++) { var p1 = pts[k * 2], p2 = pts[k * 2 + 2]; line(ctx, p1[0], p1[1], p2[0], p2[1]); }
      pts.forEach(function (p, i) { glow(ctx, p[0], p[1], 14, i % 2 ? MINT : accent, .7); circle(ctx, p[0], p[1], 3.4, i % 2 ? 'rgba(' + MINT + ',.95)' : 'rgba(' + accent + ',.95)'); });
      /* drifting molecules */
      for (var j = 0; j < 5; j++) { var mx = (j * .23 + .08 + Math.sin(t * .3 + j) * .04) * w, my = h * (.2 + (j % 3) * .26) + Math.cos(t * .4 + j * 2) * 8; circle(ctx, mx, my, 4 + (j % 2) * 2, null, 'rgba(' + AMBER + ',.45)', 1); line(ctx, mx, my, mx + 12, my - 8); circle(ctx, mx + 12, my - 8, 2.2, 'rgba(' + AMBER + ',.7)'); }
      ctx.restore();
    },
    biology: function (ctx, w, h, t) {
      var cx = w * .5, cy = h * .5, s = Math.min(w, h), amp = s * .1, step = 14, len = Math.min(w * .56, 560);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineWidth = 1.8;
      for (var strand = 0; strand < 2; strand++) {
        ctx.strokeStyle = strand ? 'rgba(' + MINT + ',.8)' : A(.85); ctx.beginPath();
        for (var x = -len / 2; x <= len / 2; x += 6) { var y = Math.sin(x * .026 + t * 1.5 + strand * Math.PI) * amp; if (x === -len / 2) ctx.moveTo(cx + x, cy + y); else ctx.lineTo(cx + x, cy + y); } ctx.stroke();
      }
      for (var r = -len / 2 + 10; r <= len / 2 - 10; r += step) { var y1 = Math.sin(r * .026 + t * 1.5) * amp, y2 = Math.sin(r * .026 + t * 1.5 + Math.PI) * amp; var k = (Math.sin(r * .026 + t * 1.5) + 1) / 2; ctx.strokeStyle = 'rgba(' + (k > .5 ? SILVER : AMBER) + ',' + (.2 + .35 * Math.abs(y1 - y2) / amp) + ')'; ctx.lineWidth = 1; line(ctx, cx + r, cy + y1, cx + r, cy + y2); }
      ctx.restore();
    },
    computer: function (ctx, w, h, t) {
      var s = Math.min(w, h); ctx.save(); ctx.globalCompositeOperation = 'lighter';
      /* sorting bars + neural graph */
      var n = 14, bw = w * .5 / n;
      for (var i = 0; i < n; i++) { var v = .5 + .5 * Math.sin(t * 1.1 + i * .55) * Math.cos(t * .4 + i * .2); var bh = (0.12 + .62 * Math.abs(v)) * h; ctx.fillStyle = i % 4 === 0 ? 'rgba(' + AMBER + ',.35)' : A(.28); ctx.fillRect(w * .08 + i * bw, h * .82 - bh, bw * .58, bh); }
      var nodes = [[.68, .3], [.8, .2], [.9, .34], [.76, .5], [.88, .56], [.64, .62], [.78, .74], [.92, .78]];
      for (var a = 0; a < nodes.length; a++) for (var b = a + 1; b < nodes.length; b++) { if ((a + b) % 3 === 0) { ctx.strokeStyle = A(.16); ctx.lineWidth = 1; line(ctx, nodes[a][0] * w, nodes[a][1] * h, nodes[b][0] * w, nodes[b][1] * h); } }
      nodes.forEach(function (nd, i) { var pulse = .5 + .5 * Math.sin(t * 2 + i * 1.7); glow(ctx, nd[0] * w, nd[1] * h, 12 + pulse * 10, i % 3 === 0 ? AMBER : accent, .5 + .3 * pulse); circle(ctx, nd[0] * w, nd[1] * h, 3.2, 'rgba(242,246,250,.9)'); });
      /* binary rain */
      ctx.font = '10px "JetBrains Mono", monospace'; for (var c = 0; c < 8; c++) { var x = w * (.44 + c * .028), yy = ((t * (40 + c * 9) + c * 70) % (h + 40)) - 20; ctx.fillStyle = A(.22); ctx.fillText((c + Math.floor(t)) % 2 ? '1' : '0', x, yy); }
      ctx.restore();
    },
    science: function (ctx, w, h, t) {
      var cx = w * .5, cy = h * .5, s = Math.min(w, h); ctx.save(); ctx.globalCompositeOperation = 'lighter';
      /* prism + spectrum */
      var px = cx - s * .12, py = cy, R = s * .16; var tri = [[px, py - R], [px + R * 1.1, py + R * .75], [px - R * 1.1, py + R * .75]];
      polygon(ctx, tri, 'rgba(10,20,32,.6)', 'rgba(' + SILVER + ',.8)', 1.4);
      ctx.strokeStyle = 'rgba(242,246,250,.7)'; ctx.lineWidth = 1.2; line(ctx, 0, py, px - R * .55, py);
      var cols = [accent, MINT, SILVER, AMBER, VIOLET, '255,122,122']; cols.forEach(function (c, i) { ctx.strokeStyle = 'rgba(' + c + ',.55)'; ctx.lineWidth = 1.3; line(ctx, px + R * .3, py + (i - 2.5) * 2, w * .96, py + (i - 2.5) * s * .085); });
      /* orbit */
      ctx.strokeStyle = A(.3); ctx.beginPath(); ctx.ellipse(cx + s * .22, cy - s * .18, s * .26, s * .09, -.4, 0, TAU); ctx.stroke(); var ea = t * 1.3; var ex = cx + s * .22 + Math.cos(ea) * s * .26, ey = cy - s * .18 + Math.sin(ea) * s * .09; glow(ctx, ex, ey, 12, AMBER, .8); circle(ctx, ex, ey, 3, 'rgba(' + AMBER + ',.95)');
      ctx.restore();
    },
    humanities: function (ctx, w, h, t) {
      var s = Math.min(w, h); ctx.save(); ctx.globalCompositeOperation = 'lighter';
      /* colonnade + orbiting scroll line */
      var baseY = h * .74, topY = h * .34, n = 5, startX = w * .22, gap = w * .14;
      ctx.strokeStyle = 'rgba(' + SILVER + ',.6)'; ctx.lineWidth = 1.2; line(ctx, startX - w * .06, baseY, startX + gap * (n - 1) + w * .06, baseY); line(ctx, startX - w * .05, topY, startX + gap * (n - 1) + w * .05, topY);
      polygon(ctx, [[startX - w * .055, topY], [w * .5, topY - h * .13], [startX + gap * (n - 1) + w * .055, topY]], null, 'rgba(' + SILVER + ',.55)', 1.1);
      for (var i = 0; i < n; i++) { var x = startX + i * gap, hh = (baseY - topY); var lit = (Math.sin(t * 1.2 + i * .9) + 1) / 2; ctx.strokeStyle = A(.3 + .35 * lit); ctx.lineWidth = 1.3; line(ctx, x - w * .018, topY, x - w * .018, baseY); line(ctx, x + w * .018, topY, x + w * .018, baseY); for (var f = 1; f < 5; f++) line(ctx, x - w * .02, topY + f * hh / 5, x + w * .02, topY + f * hh / 5); }
      ctx.strokeStyle = 'rgba(' + AMBER + ',.45)'; ctx.lineWidth = 1; ctx.beginPath(); for (var k = 0; k <= 120; k++) { var u = k / 120 * TAU; var ox = w * .5 + Math.sin(u * 2 + t * .5) * w * .34, oy = h * .52 + Math.cos(u * 3 + t * .3) * h * .26; if (!k) ctx.moveTo(ox, oy); else ctx.lineTo(ox, oy); } ctx.stroke();
      ctx.restore();
    },
    current: function (ctx, w, h, t) {
      var cx = w * .5, cy = h * .5, s = Math.min(w, h); ctx.save(); ctx.globalCompositeOperation = 'lighter';
      /* wire globe + signal rings + news bars */
      circle(ctx, cx, cy, s * .22, null, A(.55), 1.3); for (var i = 1; i < 4; i++) { ctx.strokeStyle = A(.25); ctx.beginPath(); ctx.ellipse(cx, cy, s * .22 * Math.cos(i * .55), s * .22, 0, 0, TAU); ctx.stroke(); line(ctx, cx - s * .22, cy + (i - 2) * s * .09, cx + s * .22, cy + (i - 2) * s * .09); }
      for (var k = 0; k < 3; k++) { var pr = ((t * .35 + k / 3) % 1); circle(ctx, cx, cy, s * .22 + pr * s * .22, null, A((1 - pr) * .4), 1); }
      var r = rng(31); for (var j = 0; j < 5; j++) { var yy = h * (.2 + j * .14); var len = w * (.14 + .2 * Math.abs(Math.sin(t * .8 + j * 1.3))); ctx.fillStyle = j % 2 ? 'rgba(' + AMBER + ',.35)' : A(.32); ctx.fillRect(w * .06, yy, len, 4); ctx.fillStyle = A(.2); ctx.fillRect(w * .06 + len + 8, yy, w * .06, 4); }
      ctx.restore();
    },
    languages: function (ctx, w, h, t) {
      var r = rng(404), s = Math.min(w, h); ctx.save(); ctx.globalCompositeOperation = 'lighter';
      /* glyph-like stroke grid */
      for (var row = 0; row < 4; row++) for (var col = 0; col < 9; col++) {
        var x = w * .14 + col * w * .085, y = h * .22 + row * h * .16; var act = .25 + .5 * Math.max(0, Math.sin(t * 1.4 - col * .5 - row * .3));
        ctx.strokeStyle = A(act); ctx.lineWidth = 1.3; ctx.beginPath();
        var seg = 3 + Math.floor(r() * 3);
        for (var k = 0; k < seg; k++) { var dx = (r() - .5) * 22, dy = (r() - .5) * 20; if (!k) ctx.moveTo(x, y); else ctx.lineTo(x + dx, y + dy); }
        ctx.stroke(); circle(ctx, x + (r() - .5) * 10, y + 12, 1.4, 'rgba(' + AMBER + ',' + (act + .2) + ')');
      }
      ctx.strokeStyle = 'rgba(' + SILVER + ',.3)'; ctx.lineWidth = 1; ctx.beginPath(); for (var i = 0; i <= w; i += 10) { var yy = h * .86 + Math.sin(i * .02 + t * 1.6) * 5; if (!i) ctx.moveTo(i, yy); else ctx.lineTo(i, yy); } ctx.stroke();
      ctx.restore();
    },
    divinity: function (ctx, w, h, t) {
      var cx = w * .5, cy = h * .5, s = Math.min(w, h); ctx.save(); ctx.globalCompositeOperation = 'lighter';
      glow(ctx, cx, cy, s * .3, AMBER, .16);
      for (var ring = 0; ring < 3; ring++) { var R = s * (.11 + ring * .085), rot = t * (ring % 2 ? -.22 : .22); ctx.strokeStyle = ring === 1 ? 'rgba(' + AMBER + ',.45)' : A(.5); ctx.lineWidth = 1.2; ctx.beginPath(); for (var i = 0; i <= 8; i++) { var a = i * TAU / 8 + rot; var x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R; if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke(); }
      for (var p = 0; p < 12; p++) { var pa = p * TAU / 12 + t * .12, pr = s * (.17 + .03 * Math.sin(t * 1.2 + p)); ctx.strokeStyle = A(.3); ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(cx + Math.cos(pa) * pr, cy + Math.sin(pa) * pr * .8, s * .05, s * .018, pa, 0, TAU); ctx.stroke(); }
      glow(ctx, cx, cy, s * .07, AMBER, .85); circle(ctx, cx, cy, s * .016, 'rgba(255,235,200,.95)');
      ctx.restore();
    }
  };

  /* ======================================================================
     ENGINEERING SCENES
     ====================================================================== */
  var ENG_SCENES = {
    civil: function (ctx, w, h, t) {
      var deck = h * .64, x0 = w * .08, x1 = w * .92, mid = (x0 + x1) / 2, tw = w * .28, top = h * .16;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; gridFloor(ctx, w, h, t, .07);
      ctx.strokeStyle = 'rgba(' + SILVER + ',.75)'; ctx.lineWidth = 1.6; line(ctx, x0, deck, x1, deck);
      ctx.strokeStyle = A(.65); ctx.lineWidth = 1.3;
      [mid - tw, mid + tw].forEach(function (tx) { line(ctx, tx, deck, tx, top); line(ctx, tx - 6, top, tx + 6, top); });
      ctx.strokeStyle = A(.45); ctx.lineWidth = 1;
      /* main cables */
      [0, 1].forEach(function (side) {
        var sgn = side ? 1 : -1, tx = mid + sgn * tw, ex = side ? x1 : x0; ctx.beginPath();
        for (var i = 0; i <= 30; i++) { var u = i / 30; var x = lerp(tx, ex, u); var y = top + (deck - top) * Math.pow(u, 1.7); if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke();
        for (var k = 1; k <= 8; k++) { var u2 = k / 9; var x2 = lerp(tx, ex, u2), y2 = top + (deck - top) * Math.pow(u2, 1.7); ctx.strokeStyle = A(.18); line(ctx, x2, y2, x2, deck); }
      });
      /* truss */
      ctx.strokeStyle = A(.28); ctx.lineWidth = 1; for (var x = x0 + 14; x < x1 - 14; x += 28) { line(ctx, x, deck, x + 14, deck + 22); line(ctx, x + 14, deck + 22, x + 28, deck); }
      line(ctx, x0, deck + 22, x1, deck + 22);
      /* moving load pulses */
      for (var p = 0; p < 3; p++) { var px = x0 + ((t * (.11 + p * .03) + p * .37) % 1) * (x1 - x0); glow(ctx, px, deck, 26, p === 1 ? AMBER : accent, .7); circle(ctx, px, deck, 4, 'rgba(242,246,250,.95)'); }
      ctx.restore();
    },
    mechanical: function (ctx, w, h, t) {
      var cx = w * .5, cy = h * .48, s = Math.min(w, h); ctx.save(); ctx.globalCompositeOperation = 'lighter';
      gear(ctx, cx - s * .14, cy, s * .17, 14, t * .9, A(.85), 1.5);
      gear(ctx, cx + s * .06, cy - s * .11, s * .11, 9, -t * 1.4 + .2, 'rgba(' + SILVER + ',.7)', 1.3);
      /* slider-crank */
      var rx = s * .13, ang = t * 2.2, px = cx - s * .14 + Math.cos(ang) * rx, py = cy + Math.sin(ang) * rx * .55;
      var sx = cx + s * .26, sy = cy + s * .22;
      ctx.strokeStyle = 'rgba(' + AMBER + ',.8)'; ctx.lineWidth = 1.6; line(ctx, px, py, sx, sy);
      ctx.strokeStyle = 'rgba(' + SILVER + ',.55)'; ctx.lineWidth = 1; line(ctx, cx + s * .18, sy, cx + s * .36, sy);
      glow(ctx, px, py, 14, AMBER, .8); circle(ctx, px, py, 3.6, 'rgba(255,225,190,.95)'); circle(ctx, sx, sy, 5, 'rgba(10,16,24,.9)', A(.9), 1.4);
      ctx.restore();
    },
    electrical: function (ctx, w, h, t) {
      var s = Math.min(w, h); ctx.save(); ctx.globalCompositeOperation = 'lighter';
      /* field coils */
      var cx = w * .5, cy = h * .46;
      for (var c = 0; c < 3; c++) { ctx.strokeStyle = A(.22); ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(cx, cy, s * (.14 + c * .07), s * (.07 + c * .04), 0, 0, TAU); ctx.stroke(); }
      for (var i = 0; i < 3; i++) { var rr = s * (.1 + i * .09); ctx.strokeStyle = i === 1 ? 'rgba(' + AMBER + ',.5)' : A(.5); ctx.lineWidth = 1.2; ctx.beginPath(); for (var a = 0; a <= 60; a++) { var an = a / 60 * TAU; var r2 = rr + Math.sin(an * 6 + t * 2 + i * 2) * 4; var x = cx + Math.cos(an) * r2, y = cy + Math.sin(an) * r2 * .62; if (!a) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke(); }
      for (var p = 0; p < 6; p++) { var pa = t * 1.1 + p * TAU / 6; var px = cx + Math.cos(pa) * s * .34, py = cy + Math.sin(pa) * s * .34 * .62; glow(ctx, px, py, 14, p % 2 ? AMBER : accent, .75); circle(ctx, px, py, 3, 'rgba(242,246,250,.9)'); }
      /* three-phase waves */
      for (var k = 0; k < 3; k++) { ctx.strokeStyle = k === 0 ? A(.75) : (k === 1 ? 'rgba(' + AMBER + ',.65)' : 'rgba(' + SILVER + ',.5)'); ctx.lineWidth = 1.3; ctx.beginPath(); for (var x = 0; x <= w; x += 8) { var y = h * .86 + Math.sin(x * .022 - t * 2.6 + k * 2.1) * h * .055; if (!x) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke(); }
      ctx.restore();
    },
    electronics: function (ctx, w, h, t) {
      var s = Math.min(w, h); ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var cx = w * .5, cy = h * .5, cw = s * .26, ch = s * .26;
      ctx.strokeStyle = 'rgba(' + SILVER + ',.7)'; ctx.lineWidth = 1.4; ctx.strokeRect(cx - cw / 2, cy - ch / 2, cw, ch);
      ctx.strokeStyle = A(.5); ctx.lineWidth = 1.1; for (var i = 0; i < 7; i++) { var off = (i + .5) / 7; var py = cy - ch / 2 + off * ch; line(ctx, cx - cw / 2 - 16, py, cx - cw / 2, py); line(ctx, cx + cw / 2, py, cx + cw / 2 + 16, py); var px = cx - cw / 2 + off * cw; line(ctx, px, cy - ch / 2 - 14, px, cy - ch / 2); line(ctx, px, cy + ch / 2, px, cy + ch / 2 + 14); }
      ctx.fillStyle = A(.1); ctx.fillRect(cx - cw * .28, cy - ch * .28, cw * .56, ch * .56); ctx.strokeStyle = A(.6); ctx.strokeRect(cx - cw * .28, cy - ch * .28, cw * .56, ch * .56);
      /* PCB traces with travelling pulses */
      var traces = [[[cx - cw / 2 - 16, cy - ch * .35], [w * .1, cy - ch * .35], [w * .06, cy - ch * .7]], [[cx + cw / 2 + 16, cy + ch * .2], [w * .86, cy + ch * .2], [w * .92, cy + ch * .55]], [[cx - cw * .2, cy + ch / 2 + 14], [cx - cw * .2, h * .86], [w * .2, h * .86]], [[cx + cw * .25, cy - ch / 2 - 14], [cx + cw * .25, h * .14], [w * .82, h * .14]]];
      traces.forEach(function (tr, idx) { ctx.strokeStyle = A(.32); ctx.lineWidth = 1.2; ctx.beginPath(); tr.forEach(function (p, j) { if (!j) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); }); ctx.stroke(); var k = (t * (.45 + idx * .08) + idx * .27) % 1; var seg = k * (tr.length - 1), si = Math.floor(seg), sf = seg - si; var a = tr[si], b = tr[Math.min(si + 1, tr.length - 1)]; var qx = lerp(a[0], b[0], sf), qy = lerp(a[1], b[1], sf); glow(ctx, qx, qy, 16, idx % 2 ? AMBER : accent, .85); circle(ctx, qx, qy, 2.6, 'rgba(242,246,250,.95)'); });
      ctx.restore();
    },
    computer: function (ctx, w, h, t) {
      var s = Math.min(w, h); ctx.save(); ctx.globalCompositeOperation = 'lighter';
      /* sorting lattice */
      var n = 18, bw = (w * .62) / n, base = h * .82;
      for (var i = 0; i < n; i++) { var v = .5 + .5 * Math.sin(i * .75 + t * 1.4) * Math.cos(i * .3 - t * .5); var bh = (0.1 + .62 * Math.abs(v)) * h; ctx.fillStyle = i % 5 === 0 ? 'rgba(' + AMBER + ',.45)' : A(.34); ctx.fillRect(w * .08 + i * bw, base - bh, bw * .58, bh); }
      /* neural net */
      var layers = [[.62, .22], [.62, .42], [.62, .62], [.76, .16], [.76, .36], [.76, .56], [.76, .76], [.9, .3], [.9, .6]];
      for (var a = 0; a < 3; a++) for (var b = 3; b < 7; b++) { ctx.strokeStyle = A(.12); ctx.lineWidth = 1; line(ctx, layers[a][0] * w, layers[a][1] * h, layers[b][0] * w, layers[b][1] * h); }
      for (var c = 3; c < 7; c++) for (var d = 7; d < 9; d++) { ctx.strokeStyle = A(.12); ctx.lineWidth = 1; line(ctx, layers[c][0] * w, layers[c][1] * h, layers[d][0] * w, layers[d][1] * h); }
      layers.forEach(function (nd, i) { var pl = .5 + .5 * Math.sin(t * 2.4 + i * 1.1); glow(ctx, nd[0] * w, nd[1] * h, 10 + pl * 12, i >= 7 ? AMBER : accent, .45 + .35 * pl); circle(ctx, nd[0] * w, nd[1] * h, 3.4, 'rgba(242,246,250,.92)'); });
      ctx.restore();
    },
    chemical: function (ctx, w, h, t) {
      var s = Math.min(w, h); ctx.save(); ctx.globalCompositeOperation = 'lighter';
      /* reactor column + bubbles */
      var cx = w * .34, top = h * .16, bot = h * .86, cw = s * .16;
      ctx.strokeStyle = 'rgba(' + SILVER + ',.65)'; ctx.lineWidth = 1.4; line(ctx, cx - cw / 2, top, cx - cw / 2, bot); line(ctx, cx + cw / 2, top, cx + cw / 2, bot); line(ctx, cx - cw / 2, top, cx + cw / 2, top); line(ctx, cx - cw / 2, bot, cx + cw / 2, bot);
      for (var f = 1; f < 6; f++) { var fy = top + f * (bot - top) / 6; ctx.strokeStyle = A(.22); line(ctx, cx - cw / 2, fy, cx + cw / 2, fy); }
      for (var b = 0; b < 9; b++) { var by = bot - ((t * (.1 + b * .017) + b * .13) % 1) * (bot - top); var bx = cx - cw * .32 + ((b * .37) % 1) * cw * .64; glow(ctx, bx, by, 10, b % 3 === 0 ? AMBER : accent, .6); circle(ctx, bx, by, 2.4, 'rgba(242,246,250,.8)'); }
      /* molecule */
      var mx = w * .72, my = h * .44, R = s * .15, rot = t * .4; var pts = [];
      for (var i = 0; i < 6; i++) { var a = i * TAU / 6 + rot; pts.push([mx + Math.cos(a) * R, my + Math.sin(a) * R]); }
      ctx.strokeStyle = 'rgba(' + MINT + ',.65)'; ctx.lineWidth = 1.4; polygon(ctx, pts, null, ctx.strokeStyle, 1.4);
      pts.forEach(function (p, i) { glow(ctx, p[0], p[1], 12, i % 2 ? MINT : accent, .6); circle(ctx, p[0], p[1], 3, 'rgba(242,246,250,.9)'); });
      ctx.restore();
    },
    aerospace: function (ctx, w, h, t) {
      var s = Math.min(w, h), cx = w * .52, cy = h * .5; ctx.save(); ctx.globalCompositeOperation = 'lighter';
      starfield(ctx, w, h, t, 21, 70);
      /* planetary arc + orbit */
      circle(ctx, w * .78, h * 1.02, s * .62, null, A(.35), 1.3); glow(ctx, w * .78, h * 1.02, s * .7, accent, .12);
      for (var o = 0; o < 3; o++) { ctx.strokeStyle = o === 1 ? 'rgba(' + AMBER + ',.4)' : A(.28); ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(cx, cy, s * (.3 + o * .11), s * (.14 + o * .05), -.25 + o * .12, 0, TAU); ctx.stroke(); var ea = t * (.5 - o * .12) + o * 2; var ex = cx + Math.cos(ea) * s * (.3 + o * .11) * .96, ey = cy + Math.sin(ea) * s * (.14 + o * .05) * .96; glow(ctx, ex, ey, 14, o === 1 ? AMBER : accent, .8); circle(ctx, ex, ey, 3.2, 'rgba(242,246,250,.95)'); }
      /* jet + streamlines */
      var jx = w * .26 + Math.sin(t * .6) * 10, jy = h * .56; var jet = [[jx + 30, jy], [jx - 14, jy - 8], [jx - 4, jy], [jx - 14, jy + 8]]; polygon(ctx, jet, 'rgba(10,18,28,.85)', 'rgba(' + SILVER + ',.85)', 1.3);
      for (var l = 0; l < 4; l++) { ctx.strokeStyle = A(.25 - l * .04); ctx.lineWidth = 1; ctx.beginPath(); for (var x = jx - 20; x > w * .04; x -= 8) { var y = jy - 6 + l * 4 + Math.sin(x * .05 + t * 2 + l) * 2; if (x === jx - 20) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke(); }
      ctx.restore();
    },
    instrumentation: function (ctx, w, h, t) {
      var s = Math.min(w, h), cx = w * .34, cy = h * .5, R = s * .24; ctx.save(); ctx.globalCompositeOperation = 'lighter';
      /* gauge */
      circle(ctx, cx, cy, R, 'rgba(8,14,22,.6)', 'rgba(' + SILVER + ',.7)', 1.5);
      for (var i = 0; i <= 24; i++) { var a = Math.PI * .75 + i / 24 * Math.PI * 1.5; var r1 = R * (i % 4 === 0 ? .8 : .88), r2 = R * .96; ctx.strokeStyle = i % 4 === 0 ? A(.8) : A(.32); ctx.lineWidth = i % 4 === 0 ? 1.5 : 1; line(ctx, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); }
      var na = Math.PI * .75 + (0.5 + 0.5 * Math.sin(t * 1.1)) * Math.PI * 1.5; ctx.strokeStyle = 'rgba(' + AMBER + ',.95)'; ctx.lineWidth = 2; line(ctx, cx, cy, cx + Math.cos(na) * R * .72, cy + Math.sin(na) * R * .72); glow(ctx, cx + Math.cos(na) * R * .72, cy + Math.sin(na) * R * .72, 12, AMBER, .8); circle(ctx, cx, cy, 5, 'rgba(242,246,250,.9)');
      /* oscilloscope */
      var ox = w * .62, oy = h * .3, ow = w * .3, oh = h * .34; ctx.strokeStyle = A(.4); ctx.lineWidth = 1; ctx.strokeRect(ox, oy, ow, oh);
      for (var g = 1; g < 4; g++) { ctx.strokeStyle = A(.1); line(ctx, ox, oy + g * oh / 4, ox + ow, oy + g * oh / 4); line(ctx, ox + g * ow / 4, oy, ox + g * ow / 4, oy + oh); }
      ctx.strokeStyle = 'rgba(' + MINT + ',.85)'; ctx.lineWidth = 1.5; ctx.beginPath(); for (var x = 0; x <= ow; x += 4) { var y = oy + oh / 2 + Math.sin(x * .11 - t * 3.4) * oh * .3 * Math.sin(x / ow * Math.PI); if (!x) ctx.moveTo(ox + x, y); else ctx.lineTo(ox + x, y); } ctx.stroke();
      /* second small wave */
      ctx.strokeStyle = 'rgba(' + SILVER + ',.4)'; ctx.beginPath(); for (var x2 = 0; x2 <= ow; x2 += 4) { var y2 = h * .8 + Math.sin(x2 * .06 + t * 1.6) * h * .05; if (!x2) ctx.moveTo(ox + x2, y2); else ctx.lineTo(ox + x2, y2); } ctx.stroke();
      ctx.restore();
    },
    metallurgy: function (ctx, w, h, t) {
      var r = rng(88), s = Math.min(w, h); ctx.save(); ctx.globalCompositeOperation = 'lighter';
      /* grain lattice cells */
      var pts = []; for (var i = 0; i < 26; i++) pts.push([w * .12 + r() * w * .76, h * .14 + r() * h * .72]);
      pts.forEach(function (p, i) {
        var best = 1e9, second = 1e9, nb = null;
        for (var j = 0; j < pts.length; j++) { if (i === j) continue; var dx = pts[i][0] - pts[j][0], dy = pts[i][1] - pts[j][1], d = dx * dx + dy * dy; if (d < best) { second = best; best = d; nb = j; } else if (d < second) second = d; }
        var heat = .5 + .5 * Math.sin(t * 1.3 + i * .8);
        var rr = Math.sqrt(best) * .34;
        ctx.strokeStyle = i % 5 === 0 ? 'rgba(' + AMBER + ',' + (.25 + .4 * heat) + ')' : A(.22 + .22 * heat); ctx.lineWidth = 1.1;
        ctx.beginPath(); for (var k = 0; k < 6; k++) { var a = k * TAU / 6 + i * .5; var x = p[0] + Math.cos(a) * rr * (.8 + .3 * heat), y = p[1] + Math.sin(a) * rr * .8; if (!k) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.closePath(); ctx.stroke();
        if (i % 4 === 0) { glow(ctx, p[0], p[1], 16, AMBER, .35 + .3 * heat); circle(ctx, p[0], p[1], 2.6, 'rgba(255,225,180,.9)'); }
      });
      ctx.restore();
    },
    mining: function (ctx, w, h, t) {
      var s = Math.min(w, h); ctx.save(); ctx.globalCompositeOperation = 'lighter';
      /* strata layers */
      for (var l = 0; l < 6; l++) { var y = h * (.24 + l * .1); ctx.strokeStyle = l % 2 ? 'rgba(' + SILVER + ',.24)' : A(.3); ctx.lineWidth = 1.1; ctx.beginPath(); for (var x = 0; x <= w; x += 12) { var yy = y + Math.sin(x * .012 + l * 1.7 + t * .12) * 7; if (!x) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); } ctx.stroke(); }
      /* tunnel path */
      ctx.strokeStyle = 'rgba(' + AMBER + ',.65)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(w * .08, h * .8); ctx.bezierCurveTo(w * .3, h * .68, w * .42, h * .86, w * .6, h * .68); ctx.bezierCurveTo(w * .72, h * .56, w * .8, h * .62, w * .92, h * .46); ctx.stroke();
      var u = (t * .16) % 1, mt = 1 - u; var p0 = [w * .08, h * .8], p1 = [w * .3, h * .68], p2 = [w * .42, h * .86], p3 = [w * .6, h * .68];
      var cx = mt * mt * mt * p0[0] + 3 * mt * mt * u * p1[0] + 3 * mt * u * u * p2[0] + u * u * u * p3[0], cy = mt * mt * mt * p0[1] + 3 * mt * mt * u * p1[1] + 3 * mt * u * u * p2[1] + u * u * u * p3[1];
      glow(ctx, cx, cy, 22, AMBER, .8); circle(ctx, cx, cy, 4, 'rgba(255,235,200,.95)');
      /* shaft lights */
      for (var k = 0; k < 5; k++) { var lx = w * (.16 + k * .17), ly = h * (.4 + (k % 2) * .14); glow(ctx, lx, ly, 18, accent, .35 + .25 * Math.sin(t * 1.4 + k)); }
      ctx.restore();
    },
    agricultural: function (ctx, w, h, t) {
      var s = Math.min(w, h); ctx.save(); ctx.globalCompositeOperation = 'lighter';
      /* field rows */
      for (var r = 0; r < 8; r++) { var y = h * (.2 + r * .085); ctx.strokeStyle = A(.14); ctx.lineWidth = 1; ctx.beginPath(); for (var x = 0; x <= w; x += 10) { var yy = y + Math.sin(x * .02 + r) * 3; if (!x) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); } ctx.stroke(); }
      /* centre pivot circles */
      var cx = w * .56, cy = h * .52;
      for (var c = 0; c < 3; c++) { var rad = s * (.12 + c * .1); ctx.strokeStyle = c === 1 ? 'rgba(' + MINT + ',.5)' : A(.42); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, TAU); ctx.stroke(); }
      /* rotating irrigation arm + water droplets */
      for (var arm = 0; arm < 3; arm++) { var a = t * .5 + arm * TAU / 3; var ex = cx + Math.cos(a) * s * .32, ey = cy + Math.sin(a) * s * .32; ctx.strokeStyle = 'rgba(' + SILVER + ',.6)'; ctx.lineWidth = 1.6; line(ctx, cx, cy, ex, ey); glow(ctx, ex, ey, 16, MINT, .7); for (var d = 0; d < 5; d++) { var u = .25 + d * .15; var dx = lerp(cx, ex, u), dy = lerp(cy, ey, u) + Math.sin(t * 3 + d + arm) * 4; circle(ctx, dx, dy, 1.8, 'rgba(' + MINT + ',.6)'); } }
      glow(ctx, cx, cy, 14, MINT, .8); circle(ctx, cx, cy, 4, 'rgba(220,255,245,.95)');
      ctx.restore();
    }
  };

  /* ======================================================================
     HEADER · NAV · SEARCH · SCROLL
     ====================================================================== */
  function initChrome() {
    var header = qs('#rvHeader'), bar = qs('#rvProgress');
    function onScroll() {
      var y = window.scrollY || 0; if (header) header.classList.toggle('scrolled', y > 24);
      if (bar) { var max = document.documentElement.scrollHeight - window.innerHeight; bar.style.width = (max > 0 ? clamp(y / max, 0, 1) * 100 : 0) + '%'; }
      var hero = qs('#infinite'); var st = qs('#heroCanvas'); if (st && hero) { var p = clamp(y / Math.max(1, hero.offsetHeight), 0, 1); if (st._runner) st._runner.state.scroll = p; }
    }
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
    /* tools dropdown */
    var toolsBtn = qs('#toolsBtn'), toolsMenu = qs('#toolsMenu');
    if (toolsBtn && toolsMenu) {
      function setMenu(open) { toolsMenu.hidden = !open; toolsBtn.setAttribute('aria-expanded', open ? 'true' : 'false'); }
      toolsBtn.addEventListener('click', function (e) { e.stopPropagation(); setMenu(toolsMenu.hidden); });
      document.addEventListener('click', function (e) { if (!toolsMenu.hidden && !toolsMenu.contains(e.target) && e.target !== toolsBtn) setMenu(false); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !toolsMenu.hidden) { setMenu(false); toolsBtn.focus(); } });
    }
    /* mobile menu */
    var mBtn = qs('#menuToggle'), mNav = qs('#mobileNav'), mClose = qs('#menuClose');
    if (mBtn && mNav) {
      function setM(open) { mNav.hidden = !open; mBtn.setAttribute('aria-expanded', open ? 'true' : 'false'); document.body.classList.toggle('no-scroll', open); if (open) { var f = mNav.querySelector('a,button'); if (f) f.focus(); } else mBtn.focus(); }
      mBtn.addEventListener('click', function () { setM(mNav.hidden); });
      if (mClose) mClose.addEventListener('click', function () { setM(false); });
      mNav.addEventListener('click', function (e) { if (e.target.closest('a')) setM(false); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !mNav.hidden) setM(false); });
    }
    /* search overlay */
    var searchBtns = qsa('[data-search-open]');
    function openSearch() {
      if (qs('#rvSearchOverlay')) return;
      var ov = document.createElement('div'); ov.className = 'rv-overlay'; ov.id = 'rvSearchOverlay';
      ov.innerHTML = '<div class="rv-search-modal" role="dialog" aria-modal="true" aria-label="Search vlymbooq"><form class="rv-search-form" action="search.html" method="get" role="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg><label class="sr-only" for="rvSearchInput">Search vlymbooq</label><input id="rvSearchInput" name="q" type="search" placeholder="Search papers, lessons, topics, exams, tools…" autocomplete="off" spellcheck="false"><button type="button" class="rv-search-close" id="rvSearchClose" aria-label="Close search">✕</button></form><div class="rv-search-body"><p>Universal search across papers, lessons, topics and tools. Press Enter to search, or start with a popular destination:</p><div class="rv-search-tags"><a href="search.html?q=percentage">Percentage</a><a href="search.html?q=ayurveda">Ayurveda</a><a href="search.html?q=indian%20polity">Indian Polity</a><a href="search.html?q=thermodynamics">Thermodynamics</a><a href="search.html?q=current%20affairs">Current affairs</a><a href="micro-test.html">Topic micro-tests</a><a href="mock-test.html">Mock tests</a><a href="ask.html">Ask vlymbooq</a></div></div><div class="rv-search-foot"><span>Enter — search</span><span>Esc — close</span><span>vlymbooq universal index</span></div></div>';
      document.body.appendChild(ov); document.body.classList.add('no-scroll');
      var input = qs('#rvSearchInput', ov); var prev = document.activeElement;
      function onDocKey(e) { if (e.key === 'Escape') { e.preventDefault(); close(); } }
      function close() { ov.remove(); document.removeEventListener('keydown', onDocKey); document.body.classList.remove('no-scroll'); if (prev && prev.focus) prev.focus(); }
      qs('#rvSearchClose', ov).addEventListener('click', close);
      ov.addEventListener('mousedown', function (e) { if (e.target === ov) close(); });
      document.addEventListener('keydown', onDocKey);
      ov.addEventListener('keydown', function (e) { if (e.key === 'Tab') { var f = qsa('a[href],button,input', ov).filter(function (el) { return !el.disabled; }); var first = f[0], last = f[f.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } } });
      input.focus();
    }
    searchBtns.forEach(function (b) { b.addEventListener('click', function (e) { e.preventDefault(); openSearch(); }); });
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.activeElement.isContentEditable && !introActive) { e.preventDefault(); openSearch(); }
    });
    /* reveal */
    var els = qsa('.rv-reveal');
    if (!('IntersectionObserver' in window) || reduceMotion) els.forEach(function (el) { el.classList.add('in'); });
    else { var io = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }); }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 }); els.forEach(function (el) { io.observe(el); }); }
    /* active nav link */
    var links = qsa('.rv-nav > a[href^="#"]'); var secs = links.map(function (a) { return qs(a.getAttribute('href')); }).filter(Boolean);
    if ('IntersectionObserver' in window && secs.length) {
      var io2 = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) { links.forEach(function (a) { a.classList.toggle('active', a.getAttribute('href') === '#' + en.target.id); }); } }); }, { rootMargin: '-42% 0px -52% 0px' });
      secs.forEach(function (s) { io2.observe(s); });
    }
  }

  /* ======================================================================
     CHAPTER 02 — REALMS
     ====================================================================== */
  function initRealms() {
    var rows = qsa('.rv-realm-row'), panels = qsa('.rv-realm-panel'), canvas = qs('#realmCanvas'); if (!rows.length || !canvas) return;
    var runner = null, current = null;
    function select(id, focusStage) {
      if (current === id) return; current = id;
      rows.forEach(function (r) { var on = r.getAttribute('data-realm') === id; r.classList.toggle('active', on); r.setAttribute('aria-current', on ? 'true' : 'false'); });
      panels.forEach(function (p) { p.classList.toggle('active', p.getAttribute('data-realm-panel') === id); });
      if (runner) runner.stop();
      var draw = REALM_SCENES[id] || REALM_SCENES.engineering;
      canvas.setAttribute('aria-label', 'Animated preview of the ' + (qs('.rv-realm-row[data-realm="' + id + '"] .rv-realm-name') || {}).textContent + ' realm');
      runner = Runner(canvas, function (ctx, w, h, t, dt, st) { ctx.clearRect(0, 0, w, h); var narrow = w < 560; ctx.save(); if (narrow) ctx.translate(0, 0); draw(ctx, w, h, t, dt, st); ctx.restore(); });
      runner.start();
    }
    rows.forEach(function (row) {
      var id = row.getAttribute('data-realm');
      row.addEventListener('pointerenter', function () { if (!coarse) select(id); });
      row.addEventListener('focus', function () { select(id); });
      row.addEventListener('click', function (e) { if (current !== id && coarse) { e.preventDefault(); select(id, true); } });
    });
    select('engineering');
  }

  /* ======================================================================
     CHAPTER 03 — ENGINEERING UNIVERSE
     ====================================================================== */
  function initEngineering() {
    var tabs = qsa('.rv-eng-tab'), panels = qsa('.rv-eng-panel'), canvas = qs('#engCanvas'); if (!tabs.length || !canvas) return;
    var runner = null, current = null;
    function select(id) {
      if (current === id) return; current = id;
      tabs.forEach(function (t) { var on = t.getAttribute('data-dept') === id; t.setAttribute('aria-selected', on ? 'true' : 'false'); t.setAttribute('tabindex', on ? '0' : '-1'); });
      panels.forEach(function (p) { p.classList.toggle('active', p.getAttribute('data-dept-panel') === id); });
      var badge = qs('#engBadgeName'); if (badge) { var tab = qs('.rv-eng-tab[data-dept="' + id + '"] .rv-eng-name'); badge.textContent = tab ? tab.textContent : id; }
      if (runner) runner.stop();
      var draw = ENG_SCENES[id] || ENG_SCENES.civil;
      runner = Runner(canvas, function (ctx, w, h, t, dt, st) { ctx.clearRect(0, 0, w, h); ctx.save(); draw(ctx, w, h, t, dt, st); ctx.restore(); });
      runner.start();
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(tab.getAttribute('data-dept')); });
      tab.addEventListener('keydown', function (e) {
        var idx = i;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') idx = (i + 1) % tabs.length;
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') idx = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') idx = 0; else if (e.key === 'End') idx = tabs.length - 1; else return;
        e.preventDefault(); tabs[idx].focus(); select(tabs[idx].getAttribute('data-dept'));
      });
    });
    select('civil');
  }

  /* ======================================================================
     CHAPTER 05 — DISCOVERY LAB (wave interference)
     ====================================================================== */
  function initLab() {
    var canvas = qs('#labCanvas'); if (!canvas) return;
    var off = document.createElement('canvas'); off.width = 210; off.height = 118; var octx = off.getContext('2d'); var img = octx.createImageData(off.width, off.height);
    var state = { freq: 4, sep: 46, speed: 1, paused: false, time: 0 };
    function render(ctx, w, h, t) {
      var W = off.width, H = off.height, d = img.data; var f = state.freq, k = 0.16 + f * 0.055, sepPx = (state.sep / 100) * W * .5, s1x = W / 2 - sepPx, s2x = W / 2 + sepPx, s1y = H * .5, s2y = H * .5, tt = t * state.speed * 3.2;
      var ar = parseFloat(accent.split(',')[0]), ag = parseFloat(accent.split(',')[1]), ab = parseFloat(accent.split(',')[2]);
      for (var y = 0; y < H; y++) {
        for (var x = 0; x < W; x++) {
          var r1 = Math.sqrt((x - s1x) * (x - s1x) + (y - s1y) * (y - s1y)), r2 = Math.sqrt((x - s2x) * (x - s2x) + (y - s2y) * (y - s2y));
          var v = Math.sin(k * r1 - tt) * (1 / (1 + r1 * .035)) + Math.sin(k * r2 - tt) * (1 / (1 + r2 * .035));
          var a = Math.min(1, Math.abs(v) * .62); var idx = (y * W + x) * 4;
          if (v >= 0) { d[idx] = Math.round(ar * .55 + 30); d[idx + 1] = Math.round(ag * .95); d[idx + 2] = Math.round(ab); }
          else { d[idx] = Math.round(VIOLETRGB[0] * .7); d[idx + 1] = Math.round(VIOLETRGB[1] * .7); d[idx + 2] = Math.round(VIOLETRGB[2]); }
          d[idx + 3] = Math.round(a * 235);
        }
      }
      octx.putImageData(img, 0, 0);
      ctx.clearRect(0, 0, w, h); ctx.imageSmoothingEnabled = true; ctx.drawImage(off, 0, 0, w, h);
      /* source markers + rings */
      var sx = (sepPx / W) * w, cx = w / 2, cy = h / 2;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      [cx - sx, cx + sx].forEach(function (x, i) { glow(ctx, x, cy, 26, i ? MINT : accent, .85); circle(ctx, x, cy, 4, 'rgba(242,246,250,.95)'); circle(ctx, x, cy, 12 + 4 * Math.sin(t * 3 + i), null, 'rgba(242,246,250,' + (.35 + .2 * Math.sin(t * 2 + i)) + ')', 1); });
      ctx.restore();
      /* frame ticks */
      ctx.strokeStyle = 'rgba(201,212,224,.18)'; ctx.lineWidth = 1; ctx.strokeRect(.5, .5, w - 1, h - 1);
    }
    var VIOLETRGB = [139, 124, 255];
    var runner = Runner(canvas, function (ctx, w, h, t, dt, st) { render(ctx, w, h, t); }, { state: state });
    var fEl = qs('#labFreq'), sEl = qs('#labSep'), vEl = qs('#labSpeed'), oF = qs('#outFreq'), oS = qs('#outSep'), oV = qs('#outSpeed'), pauseBtn = qs('#labPause'), resetBtn = qs('#labReset'), readout = qs('#labReadout');
    function sync() {
      if (oF) oF.textContent = Number(state.freq).toFixed(1); if (oS) oS.textContent = state.sep + '%'; if (oV) oV.textContent = Number(state.speed).toFixed(1) + '×';
      if (readout) readout.innerHTML = 'Wavelength <b>λ ∝ 1/f</b> · fringe spacing <b>∝ λ / d</b> · two coherent sources interfere: crests meet as bright bands, crest + trough cancel.';
      if (pauseBtn) { pauseBtn.textContent = state.paused ? '▶ Resume wave' : '❚❚ Pause wave'; pauseBtn.setAttribute('aria-pressed', state.paused ? 'true' : 'false'); }
      if (runner) { if (state.paused || reduceMotion) { runner.redraw(); } }
    }
    function onInput() { state.freq = parseFloat(fEl.value); state.sep = parseFloat(sEl.value); state.speed = parseFloat(vEl.value); sync(); }
    [fEl, sEl, vEl].forEach(function (el) { if (el) el.addEventListener('input', onInput); });
    if (pauseBtn) pauseBtn.addEventListener('click', function () { state.paused = !state.paused; runner.state.paused = state.paused; sync(); runner.start(); if (state.paused || reduceMotion) runner.redraw(); });
    if (resetBtn) resetBtn.addEventListener('click', function () { state.freq = 4; state.sep = 46; state.speed = 1; if (fEl) fEl.value = 4; if (sEl) sEl.value = 46; if (vEl) vEl.value = 1; sync(); });
    sync(); runner.start();
  }

  /* ======================================================================
     CHAPTER 06 — DAILY CHALLENGE
     ====================================================================== */
  function initArena() {
    var qsList = RD.dailyQuestions || []; var qText = qs('#qText'), qOpts = qs('#qOptions'), qRes = qs('#qResult'), qReveal = qs('#qReveal'), qNext = qs('#qNext'), qStreak = qs('#qStreak');
    if (!qText || !qOpts || !qsList.length) return;
    var today = new Date().toISOString().slice(0, 10); var dailyKey = 'studypro_daily_q_' + today;
    var dailyIndex = parseInt(safeLS(dailyKey, ''), 10); if (isNaN(dailyIndex) || dailyIndex < 0 || dailyIndex >= qsList.length) { var dayNum = parseInt(today.replace(/-/g, ''), 10); dailyIndex = dayNum % qsList.length; try { localStorage.setItem(dailyKey, String(dailyIndex)); } catch (e) {} }
    var cur = dailyIndex, answered = false, revealed = false;
    function answers() { return safeJSON('studypro_daily_answers', {}) || {}; }
    function streak() {
      var a = answers(); var n = 0; var d = new Date();
      for (var i = 0; i < 400; i++) { var key = d.toISOString().slice(0, 10); if (a[key]) { n++; d.setDate(d.getDate() - 1); } else if (i === 0) { d.setDate(d.getDate() - 1); } else break; }
      return n;
    }
    function paintStreak() { if (qStreak) qStreak.innerHTML = 'Daily streak <b>' + streak() + '</b>'; }
    function setResult(html, bad) { if (!qRes) return; qRes.innerHTML = html; qRes.classList.toggle('bad', !!bad); }
    function render(index, isDaily) {
      cur = index; answered = false; revealed = false; var q = qsList[index];
      qText.textContent = 'Q: ' + q.q;
      qOpts.innerHTML = '';
      q.opts.forEach(function (o, i) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'rv-opt'; b.setAttribute('data-idx', i);
        b.innerHTML = '<span class="rv-opt-key">' + 'ABCD'[i] + '</span><span>' + String(o).replace(/^[A-D]\.\s*/, '') + '</span>';
        b.addEventListener('click', function () { answer(i, q, isDaily); });
        qOpts.appendChild(b);
      });
      if (qReveal) { qReveal.hidden = false; qReveal.disabled = false; }
      if (qNext) qNext.textContent = isDaily ? 'Another question' : 'Back to today\'s challenge';
      if (isDaily) {
        var prev = answers()[today];
        if (prev) {
          answered = true; revealed = true; qsa('.rv-opt', qOpts).forEach(function (b) { b.disabled = true; if (parseInt(b.getAttribute('data-idx'), 10) === q.ans) b.classList.add('correct'); });
          if (qReveal) qReveal.hidden = true;
          setResult('<strong>' + (prev.correct ? 'You already solved today\'s challenge.' : 'Today\'s challenge is already attempted.') + '</strong> ' + (prev.correct ? 'Brilliant.' : 'Review the explanation below.') + '<em>💡 ' + q.explain + '</em>', !prev.correct);
        } else { setResult('Choose an answer to lock it in. Feedback is instant, and the explanation appears right here.'); }
      } else { setResult('Practice question — not counted toward today\'s daily streak. Choose an answer for instant feedback.'); }
      if (qNext) qNext.setAttribute('data-daily', isDaily ? '1' : '0');
    }
    function answer(idx, q, isDaily) {
      if (answered) return; answered = true; var ok = idx === q.ans;
      qsa('.rv-opt', qOpts).forEach(function (b, i) { b.disabled = true; if (i === q.ans) b.classList.add('correct'); if (i === idx && !ok) b.classList.add('wrong'); });
      if (qReveal) qReveal.hidden = true;
      setResult((ok ? '<strong>Correct.</strong> ' : '<strong>Not quite.</strong> ') + '<em>💡 ' + q.explain + '</em>', !ok);
      if (isDaily) { var a = answers(); a[today] = { correct: ok }; try { localStorage.setItem('studypro_daily_answers', JSON.stringify(a)); } catch (e) {} paintStreak(); }
      document.dispatchEvent(new CustomEvent('realm:answer', { detail: { correct: ok } }));
    }
    if (qReveal) qReveal.addEventListener('click', function () {
      if (answered) return; answered = true; revealed = true; var q = qsList[cur];
      qsa('.rv-opt', qOpts).forEach(function (b, i) { b.disabled = true; if (i === q.ans) b.classList.add('correct'); });
      qReveal.hidden = true; setResult('<strong>Answer revealed.</strong><em>💡 ' + q.explain + '</em>');
    });
    if (qNext) qNext.addEventListener('click', function () {
      var isDaily = qNext.getAttribute('data-daily') === '1';
      if (isDaily) render((cur + 1 + Math.floor(Math.random() * (qsList.length - 1))) % qsList.length, false); else render(dailyIndex, true);
    });
    paintStreak(); render(dailyIndex, true);
    /* Paper of the Day — same daily rotation and real practice-set paths as the legacy homepage */
    (function () {
      var pod = qs('#rvPod'); if (!pod) return;
      var list = [{ id: 'cgl', label: 'SSC CGL', count: 12 }, { id: 'rbi', label: 'RBI Grade B', count: 14 }, { id: 'jee', label: 'JEE Main', count: 3 }, { id: 'neet', label: 'NEET UG', count: 9 }, { id: 'gate', label: 'GATE', count: 9 }, { id: 'agniveer', label: 'Agniveer', count: 11 }, { id: 'upsc', label: 'UPSC CSE', count: 2 }, { id: 'ibps-po', label: 'IBPS PO', count: 2 }, { id: 'sbi-clerk', label: 'SBI Clerk', count: 2 }, { id: 'ssc-gd', label: 'SSC GD', count: 3 }, { id: 'ctet', label: 'CTET', count: 2 }];
      var total = 0; list.forEach(function (e) { total += e.count; });
      var d = new Date(); var doy = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000); var idx = doy % total; var cum = 0, chosen = list[0], setNum = 1;
      for (var i = 0; i < list.length; i++) { if (idx < cum + list[i].count) { chosen = list[i]; setNum = idx - cum + 1; break; } cum += list[i].count; }
      var setStr = setNum < 10 ? '0' + setNum : '' + setNum; var path = '/' + chosen.id + '/papers/practice-set-' + setStr + '.html';
      pod.innerHTML = '<span class="rv-mono">Paper of the day</span><a class="rv-pod-link" href="' + path + '"><b>' + chosen.label + ' — Practice Set ' + setNum + '</b><span>' + (setNum * 15) + '+ questions · ' + chosen.count + ' paper' + (chosen.count === 1 ? '' : 's') + ' in this series · open the set →</span></a>';
    })();
  }

  /* ======================================================================
     CHAPTER 07 — YOUR UNIVERSE (real local data only)
     ====================================================================== */
  function userName() {
    try { var u = window.supabaseUser || safeJSON('sb_user', null); if (u) { var meta = u.user_metadata || u.user || {}; return (meta.full_name || meta.name || u.email || '').split('@')[0].split(' ')[0]; } } catch (e) {}
    return '';
  }
  function initUniverse() {
    var PT = window.ProgressTracker; if (!qs('#uniPages')) return;
    function set(id, v) { var el = qs('#' + id); if (el) el.textContent = v; }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function render() {
      var sum = PT && PT.getSummary ? PT.getSummary() : { totalPages: 0, streak: 0, studySubjects: [], subjects: [] };
      var recs = PT && PT.getRecommendations ? PT.getRecommendations(5) : [];
      var recent = PT && PT.getRecentPages ? PT.getRecentPages(6) : [];
      var bookmarks = safeJSON('studypro_bookmarks', null); var bmCount = 0, bmList = [];
      if (Array.isArray(bookmarks)) { bmCount = bookmarks.length; bmList = bookmarks.slice(0, 5); } else if (bookmarks && typeof bookmarks === 'object') { bmList = Object.keys(bookmarks).slice(0, 5).map(function (k) { var v = bookmarks[k]; return typeof v === 'object' && v ? v : { title: k }; }); bmCount = Object.keys(bookmarks).length; }
      var results = safeJSON('studypro_results', null); var attempts = Array.isArray(results) ? results.length : (results && typeof results === 'object' ? Object.keys(results).length : 0);
      var name = userName(); var greet = qs('#uniGreeting'), sub = qs('#uniSub');
      if (greet) greet.textContent = name ? ('Welcome back, ' + name + '.') : 'Your universe, Explorer.';
      if (sub) sub.textContent = sum.totalPages ? 'This is your real study footprint on this device — every page, streak and saved lesson below comes from your own activity. Nothing here is simulated.' : 'Nothing here is invented. Start exploring and your real progress, recent pages, saved lessons and daily practice will appear here.';
      set('uniPages', sum.totalPages || 0); set('uniStreak', sum.streak || 0); set('uniSubjects', (sum.studySubjects || []).length); set('uniSaved', bmCount); set('uniAttempts', attempts);
      /* recent pages */
      var rEl = qs('#uniRecent');
      if (rEl) rEl.innerHTML = recent.length ? recent.map(function (p) { var href = '/' + p.page.replace(/^\/+/, ''); return '<a href="' + esc(href) + '">' + esc(p.page.replace(/\.html$/, '').replace(/\//g, ' / ').slice(0, 44)) + '<span>' + esc(p.subject || 'General') + ' · ' + p.visits + ' visit' + (p.visits === 1 ? '' : 's') + '</span></a>'; }).join('') : '<p class="rv-empty">No pages recorded yet. Open any realm above, or begin with the <a href="#practice">Daily Challenge</a>.</p>';
      /* recommendations */
      var rc = qs('#uniRecs');
      if (rc) rc.innerHTML = recs.length ? recs.map(function (r) { return '<a href="' + esc(r.href) + '">' + esc(r.name) + '<span>Recommended next</span></a>'; }).join('') : '<p class="rv-empty">You have explored the recommended subjects. Try a <a href="mock-test.html">mock test</a> or the <a href="archive.html">GK archive</a>.</p>';
      /* exam prep bars */
      var prep = qs('#uniPrep'); var study = (sum.studySubjects || []).slice(0, 5);
      if (prep) prep.innerHTML = study.length ? '<div class="rv-prep">' + study.map(function (s) { var pct = Math.min(100, Math.round((s.pagesVisited / 5) * 100)); var sub = PT.subjects ? PT.subjects.filter(function (x) { return x.name === s.name; })[0] : null; var href = sub ? sub.href : '#'; return '<div class="rv-prep-row"><a href="' + esc(href) + '">' + esc(s.name) + '</a><div class="rv-bar"><i style="width:' + pct + '%"></i></div><b>' + s.pagesVisited + ' page' + (s.pagesVisited === 1 ? '' : 's') + '</b></div>'; }).join('') + '</div><p class="rv-empty" style="margin-top:6px">Based on distinct pages you have opened in each exam or subject.</p>' : '<p class="rv-empty">No exam preparation recorded yet. Open an <a href="#examinations">examination pathway</a> to begin tracking real progress.</p>';
      /* saved lessons */
      var sv = qs('#uniSavedList');
      if (sv) sv.innerHTML = bmList.length ? '<div class="rv-uni-list">' + bmList.map(function (b, i) { var title = b.title || b.name || b.label || ('Saved item ' + (i + 1)); var url = b.url || b.href || b.link || '#'; return '<a href="' + esc(url) + '">' + esc(title) + '<span>Saved lesson</span></a>'; }).join('') + '</div>' : '<p class="rv-empty">No saved lessons yet. Use the bookmark button inside a lesson to keep it here — your saved lessons are read from the same browser storage the lessons use.</p>';
      /* daily practice */
      var dd = qs('#uniDaily'); var ans = answersSafe(); var html = '';
      for (var i = 6; i >= 0; i--) { var dt = new Date(); dt.setDate(dt.getDate() - i); var key = dt.toISOString().slice(0, 10); var rec = ans[key]; var cls = rec ? (rec.correct ? ' ok' : ' miss') : ''; html += '<span class="rv-day' + cls + '" title="' + key + (rec ? (rec.correct ? ' · correct' : ' · attempted') : ' · not attempted') + '">' + dt.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2) + '</span>'; }
      var streakNow = (qs('#qStreak') || {}).textContent || '';
      if (dd) dd.innerHTML = '<div class="rv-days">' + html + '</div><p class="rv-empty" style="margin-top:8px">Last 7 days of Daily Challenge attempts from this browser. Correct answers glow mint; attempts to review glow red.</p>';
      var authSlot = qs('#uniAuth');
      if (authSlot) authSlot.innerHTML = name ? '<span class="rv-mono" style="color:var(--muted)">Signed in as ' + esc(name) + '</span>' : '<a class="rv-auth auth-btn" href="login.html?redirect=%2Findex.html" data-return="/index.html">Sign in to sync</a>';
      if (!name && window.updateAuthUI) { try { window.updateAuthUI(); } catch (e) {} }
    }
    function answersSafe() { return safeJSON('studypro_daily_answers', {}) || {}; }
    render(); setTimeout(render, 900); setTimeout(render, 2400);
    document.addEventListener('realm:answer', function () { setTimeout(render, 60); });
    window.addEventListener('focus', function () { setTimeout(render, 120); });
  }

  /* ======================================================================
     STUDY VIBE + STUDY BUDDY + DAILY SPARK
     ====================================================================== */
  var VIBES = [ { id: 'rainy', label: 'Midnight Rain', color: '#7C9BFC' }, { id: 'library', label: "Scholar's Nook", color: '#D4A574' }, { id: 'coffee', label: 'Velvet Dawn', color: '#E8A87C' }, { id: 'nightowl', label: 'Night Owl', color: '#8B7CFF' } ];
  function initDock() {
    /* vibe */
    var savedVibe = safeLS('studypro_vibe', ''); if (savedVibe) docEl.setAttribute('data-vibe', savedVibe);
    var vibeBtn = qs('#vibeBtn'), vibePop = qs('#vibePop'), buddyBtn = qs('#buddyBtn'), buddyPop = qs('#buddyPop'), bubble = qs('#buddyBubble');
    function refreshVibeButtons() { qsa('.rv-vibe').forEach(function (b) { b.setAttribute('aria-pressed', (docEl.getAttribute('data-vibe') || '') === b.getAttribute('data-vibe') ? 'true' : 'false'); }); }
    if (vibePop) {
      vibePop.innerHTML = '<h3>Study Vibe</h3><p>Change the atmosphere of the realm. Your choice is remembered on this device and shared with the rest of vlymbooq.</p><div class="rv-vibes">' + VIBES.map(function (v) { return '<button type="button" class="rv-vibe" data-vibe="' + v.id + '" aria-pressed="false"><i style="background:' + v.color + ';color:' + v.color + '"></i>' + v.label + '</button>'; }).join('') + '</div><p class="rv-pop-tip">Default atmosphere: <button type="button" class="rv-replay" data-vibe="">The Infinite Realm</button></p>';
      qsa('[data-vibe]', vibePop).forEach(function (b) { b.addEventListener('click', function () { var id = b.getAttribute('data-vibe'); if (id) { docEl.setAttribute('data-vibe', id); try { localStorage.setItem('studypro_vibe', id); } catch (e) {} } else { docEl.removeAttribute('data-vibe'); try { localStorage.removeItem('studypro_vibe'); } catch (e) {} } refreshAccent(); window.dispatchEvent(new Event('realm:vibe')); refreshVibeButtons(); toast('Atmosphere updated'); }); });
      refreshVibeButtons();
    }
    /* daily spark */
    var fortunes = RD.fortunes || []; var today = new Date().toISOString().slice(0, 10); var fKey = 'studypro_fortune_' + today; var fi = parseInt(safeLS(fKey, ''), 10); if (isNaN(fi) || fi < 0 || fi >= fortunes.length) { fi = parseInt(today.replace(/-/g, ''), 10) % fortunes.length; try { localStorage.setItem(fKey, String(fi)); } catch (e) {} }
    var f = fortunes[fi] || { msg: 'The universe rewards the curious.', sub: 'Explore one new realm today.', tip: 'Start with a realm preview.' };
    if (buddyPop) buddyPop.innerHTML = '<div class="rv-mono" style="color:var(--amber);margin-bottom:8px">Daily Spark · ' + today + '</div><h3>' + f.msg.replace(/</g, '&lt;') + '</h3><p>' + f.sub.replace(/</g, '&lt;') + '</p><p class="rv-pop-tip">💡 ' + f.tip.replace(/</g, '&lt;') + '</p>';
    function togglePop(which) {
      var target = which === 'vibe' ? vibePop : buddyPop, other = which === 'vibe' ? buddyPop : vibePop;
      if (!target) return; if (other) other.hidden = true; target.hidden = !target.hidden;
      if (which === 'vibe' && vibeBtn) vibeBtn.setAttribute('aria-expanded', target.hidden ? 'false' : 'true');
      if (which === 'buddy' && buddyBtn) buddyBtn.setAttribute('aria-expanded', target.hidden ? 'false' : 'true');
    }
    if (vibeBtn) vibeBtn.addEventListener('click', function (e) { e.stopPropagation(); togglePop('vibe'); });
    if (buddyBtn) buddyBtn.addEventListener('click', function (e) { e.stopPropagation(); togglePop('buddy'); });
    document.addEventListener('click', function (e) { [vibePop, buddyPop].forEach(function (p) { if (p && !p.hidden && !p.contains(e.target) && !e.target.closest('#vibeBtn') && !e.target.closest('#buddyBtn')) p.hidden = true; }); if (vibeBtn) vibeBtn.setAttribute('aria-expanded', vibePop && !vibePop.hidden ? 'true' : 'false'); if (buddyBtn) buddyBtn.setAttribute('aria-expanded', buddyPop && !buddyPop.hidden ? 'true' : 'false'); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (vibePop) vibePop.hidden = true; if (buddyPop) buddyPop.hidden = true; } });
    /* buddy reactions */
    var baseBubble = bubble ? bubble.textContent : '';
    document.addEventListener('realm:answer', function (e) {
      if (!bubble) return; var ok = e.detail && e.detail.correct; bubble.textContent = ok ? 'Brilliant — that is how it is done. ✦' : 'Good attempt. Read the explanation — that is where the gain is.'; bubble.classList.add('show'); clearTimeout(initDock._bt); initDock._bt = setTimeout(function () { bubble.textContent = baseBubble; bubble.classList.remove('show'); }, 4200);
    });
    var yr = qs('#rvYear'); if (yr) yr.textContent = new Date().getFullYear();
  }

  /* ======================================================================
     INIT
     ====================================================================== */
  function init() {
    refreshAccent();
    initChrome();
    var heroCanvas = qs('#heroCanvas');
    if (heroCanvas) {
      var hr = Runner(heroCanvas, drawHero, { state: { scroll: 0 } }); heroCanvas._runner = hr; hr.start();
    }
    initRealms(); initEngineering(); initLab(); initArena(); initUniverse(); initDock(); initIntro();
    /* remove no-js helper class */
    docEl.classList.remove('no-js');
    window.addEventListener('realm:vibe', function () { setTimeout(refreshAccent, 0); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
