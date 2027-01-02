/* ==========================================================================
   VLYMBOOQ · MICRO-TEST STUDIO
   Premium micro-test journey: dashboard → explore → configure → test →
   results → analytics → mistakes & saved. Uses the existing topic bank
   (data/topic-index.json + data/topics/<exam>.json + data/micro-solutions.json)
   and keeps the legacy microtest_results storage contract.
   ========================================================================== */
(function () {
  'use strict';

  /* ======================================================================
     1 · UTILITIES
     ====================================================================== */
  var LS = {
    attempts: 'microtest_attempts_v1', results: 'microtest_results', session: 'microtest_session_v1',
    prefs: 'microtest_prefs_v1', mistakes: 'microtest_mistakes_v1', saved: 'microtest_saved_v1',
    notes: 'microtest_notes_v1', badges: 'microtest_badges_v1', ctx: 'microtest_ctx_v1'
  };
  var APP = document.getElementById('miApp');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uid() { return 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  function safeGet(key, fb) { try { var raw = localStorage.getItem(key); if (raw == null) return fb; var v = JSON.parse(raw); return v == null ? fb : v; } catch (e) { return fb; } }
  function safeSet(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; } }
  function reduceMotion() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtClock(totalSec) { totalSec = Math.max(0, Math.round(totalSec || 0)); var m = Math.floor(totalSec / 60), s = totalSec % 60; return pad2(m) + ':' + pad2(s); }
  function fmtMins(sec) { if (!sec) return '0m'; var m = Math.round(sec / 60); if (m < 60) return m + 'm'; var h = Math.floor(m / 60); return h + 'h ' + (m % 60) + 'm'; }
  function fmtDate(iso) { try { var d = new Date(iso); return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
  function fmtDateTime(iso) { try { var d = new Date(iso); return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function localKey(d) { d = d ? new Date(d) : new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function dayKey(iso) { try { return localKey(new Date(iso)); } catch (e) { return String(iso || '').slice(0, 10); } }
  function fmtNum(n) { return String(n == null ? 0 : n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function fmtScore(n) { var v = Math.round(Number(n) * 100) / 100; return (Math.abs(v - Math.round(v)) < .001) ? String(Math.round(v)) : v.toFixed(2).replace(/0$/, ''); }
  function plural(n, s) { return fmtNum(n) + ' ' + s + (n === 1 ? '' : 's'); }

  /* ---------- SVG icons ---------- */
  var ICONS = {
    dashboard: '<rect x="3.5" y="3.5" width="7" height="8" rx="1.2"/><rect x="13.5" y="3.5" width="7" height="5" rx="1.2"/><rect x="13.5" y="11.5" width="7" height="9" rx="1.2"/><rect x="3.5" y="14.5" width="7" height="6" rx="1.2"/>',
    compass: '<circle cx="12" cy="12" r="8.5"/><path d="m15.2 8.8-1.9 5.5-5.5 1.9 1.9-5.5z"/>',
    layers: '<path d="m12 3.5 8.5 4.5L12 12.5 3.5 8z"/><path d="m3.5 12 8.5 4.5 8.5-4.5M3.5 16 12 20.5l8.5-4.5"/>',
    chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6M20 16v-9"/>',
    bookmark: '<path d="M6.5 4h11a1 1 0 0 1 1 1v15l-6.5-4L5.5 20V5a1 1 0 0 1 1-1Z"/>',
    notebook: '<path d="M5 4.5h11a2 2 0 0 1 2 2V20H7a2 2 0 0 1-2-2z"/><path d="M5 17.5h13M8.5 8h6M8.5 11.5h4"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.4 5.4l1.5 1.5M17.1 17.1l1.5 1.5M18.6 5.4l-1.5 1.5M6.9 17.1l-1.5 1.5"/>',
    moon: '<path d="M20 14.5A8.2 8.2 0 0 1 9.5 4a8.2 8.2 0 1 0 10.5 10.5Z"/>',
    user: '<circle cx="12" cy="8.2" r="3.6"/><path d="M4.8 20a7.2 7.2 0 0 1 14.4 0"/>',
    arrow: '<path d="M4 12h15M13 6l6 6-6 6"/>', arrowLeft: '<path d="M20 12H5M11 6l-6 6 6 6"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>', chevronRight: '<path d="m9 6 6 6-6 6"/>', chevronLeft: '<path d="m15 6-6 6 6 6"/>',
    check: '<path d="m5 12.5 4.2 4L19 6.8"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>',
    clock: '<circle cx="12" cy="12" r="8.2"/><path d="M12 7.5V12l3 2"/>',
    flag: '<path d="M6 21V4M6 4h11l-2.5 4L17 12H6"/>',
    play: '<path d="M7 5.5v13l11-6.5z"/>', pause: '<path d="M8 5v14M16 5v14"/>',
    redo: '<path d="M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6"/>',
    share: '<circle cx="6" cy="12" r="2.2"/><circle cx="17.2" cy="5.6" r="2.2"/><circle cx="17.2" cy="18.4" r="2.2"/><path d="m8 11 7.2-4.2M8 13l7.2 4.2"/>',
    print: '<path d="M7 8V4h10v4M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><rect x="7" y="14" width="10" height="7" rx="1"/>',
    sparkles: '<path d="m12 3.5 1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8zM18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5v1.5A3 3 0 0 0 8 10.5M16 6h3v1.5a3 3 0 0 1-3 3M12 13v4M8.5 20h7M10 17h4"/>',
    flame: '<path d="M12 3.5c1 3 4.5 5 4.5 9a4.5 4.5 0 0 1-9 0c0-1.4.5-2.4 1.2-3.4.5 1 1.2 1.5 1.8 1.5C10.2 8 11 5.6 12 3.5Z"/>',
    target: '<circle cx="12" cy="12" r="8.4"/><circle cx="12" cy="12" r="4.6"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/>',
    book: '<path d="M4 5.5c3-1 5.5-.6 8 1 2.5-1.6 5-2 8-1V19c-3-1-5.5-.6-8 1-2.5-1.6-5-2-8-1zM12 6.5V20"/>',
    external: '<path d="M13 5h6v6M19 5l-8 8M11 6H6a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-5"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2.1-1.2L14 3h-4l-.5 2.7a7 7 0 0 0-2.1 1.2l-2.3-1-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2.1 1.2L10 21h4l.5-2.7a7 7 0 0 0 2.1-1.2l2.3 1 2-3.4-2-1.5c.06-.4.1-.8.1-1.2Z"/>',
    info: '<circle cx="12" cy="12" r="8.4"/><path d="M12 11v5.2M12 7.6v.4"/>', alert: '<path d="M12 3.8 21.5 20H2.5zM12 9.5v5M12 17.2v.4"/>',
    trash: '<path d="M5 7h14M9.5 7V4.8h5V7M7 7l.8 12.2h8.4L17 7M10 10.5v5.5M14 10.5v5.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
    note: '<path d="M5 4.5h14v15H5zM8.5 9h7M8.5 12.5h7M8.5 16h4"/>', filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    shield: '<path d="M12 3.5 19 6v6c0 4-3 6.8-7 8.5-4-1.7-7-4.5-7-8.5V6z"/><path d="m9 12 2.2 2.2L15.2 10"/>',
    download: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 19.5h14"/>', upload: '<path d="M12 15.5V4.5M7.5 8.5 12 4l4.5 4.5M5 19.5h14"/>',
    reset: '<path d="M5 12a7 7 0 1 0 2.2-5.1M5 4.5V8h3.5"/>', eye: '<path d="M3 12s3.3-6 9-6 9 6 9 6-3.3 6-9 6-9-6-9-6Z"/><circle cx="12" cy="12" r="2.6"/>',
    award: '<circle cx="12" cy="9" r="5.5"/><path d="m8.5 13.8-1.5 7 5-3 5 3-1.5-7"/>', grid: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
    command: '<path d="M9 6.5V5a2 2 0 1 0-2 2h10a2 2 0 1 0-2-2v1.5M9 17.5V19a2 2 0 1 1-2-2h10a2 2 0 1 1-2 2v-1.5M9 9h6v6H9z"/>',
    sidebar: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M9.5 4.5v15"/>'
  };
  function ico(name, cls) { return '<svg class="mi-icon ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[name] || '') + '</svg>'; }

  /* ======================================================================
     2 · DATA (existing topic bank, untouched)
     ====================================================================== */
  var DATA = { index: null, indexError: false, payload: {}, loading: {}, sol: null, solRequested: false };
  var CAT_META = {
    'Civil Services': { color: '#9A6B2F' }, 'Staff Selection': { color: '#3E6E8E' }, 'Banking': { color: '#1F7A6C' },
    'Railways': { color: '#5C6B7A' }, 'Defence & Law': { color: '#8A4B58' }, 'Engineering': { color: '#4F7A4F' },
    'Medical': { color: '#9A4A4A' }, 'Core Subjects': { color: '#7A6E4A' }
  };
  var EXAM_META = {
    upsc: { cat: 'Civil Services' }, apfc: { cat: 'Civil Services' },
    cgl: { cat: 'Staff Selection' }, 'ssc-gd': { cat: 'Staff Selection' }, ldc: { cat: 'Staff Selection' },
    rbi: { cat: 'Banking' }, 'ibps-po': { cat: 'Banking' }, 'sbi-clerk': { cat: 'Banking' },
    'rrb-station-master': { cat: 'Railways' },
    agniveer: { cat: 'Defence & Law' }, nda: { cat: 'Defence & Law' }, cds: { cat: 'Defence & Law' }, clat: { cat: 'Defence & Law' },
    jee: { cat: 'Engineering' }, gate: { cat: 'Engineering' }, engineering: { cat: 'Engineering' }, polytechnic: { cat: 'Engineering' },
    neet: { cat: 'Medical' },
    'general-studies': { cat: 'Core Subjects' }, 'general-knowledge': { cat: 'Core Subjects' }, english: { cat: 'Core Subjects' },
    mathematics: { cat: 'Core Subjects' }, reasoning: { cat: 'Core Subjects' }, science: { cat: 'Core Subjects' }, ctet: { cat: 'Core Subjects' }
  };
  function examMeta(key) { return EXAM_META[key] || { cat: 'Core Subjects' }; }
  function catColor(key) { return (CAT_META[examMeta(key).cat] || {}).color || '#7A6E4A'; }

  function getIndex() {
    if (DATA.index) return Promise.resolve(DATA.index);
    if (DATA.loading.index) return DATA.loading.index;
    DATA.loading.index = fetch('data/topic-index.json').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) {
      DATA.index = j.exams || {}; DATA.indexError = false; return DATA.index;
    }).catch(function (e) { DATA.indexError = e; DATA.loading.index = null; throw e; });
    return DATA.loading.index;
  }
  function getExamData(key) {
    if (DATA.payload[key]) return Promise.resolve(DATA.payload[key]);
    if (DATA.loading[key]) return DATA.loading[key];
    DATA.loading[key] = fetch('data/topics/' + encodeURIComponent(key) + '.json').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) {
      DATA.payload[key] = j; return j;
    }).catch(function (e) { DATA.loading[key] = null; throw e; });
    return DATA.loading[key];
  }
  function getSolutions() {
    if (DATA.solRequested) return DATA.sol;
    DATA.solRequested = true;
    fetch('data/micro-solutions.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      DATA.sol = j && j.entries ? j.entries : (j && j.generatedAt ? {} : j);
    }).catch(function () {});
    return DATA.sol;
  }
  function solKey(t) { return String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 160); }
  function decodeEntities(s) {
    return String(s == null ? '' : s).replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(parseInt(n, 10)); }).replace(/&#x([0-9a-f]+);/gi, function (_, n) { return String.fromCharCode(parseInt(n, 16)); }).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
  }
  function normSolution(raw) {
    var s = decodeEntities(raw);
    s = s.replace(/<\s*br\s*\/?>/gi, '\n').replace(/<\s*\/p\s*>/gi, '\n').replace(/<\s*li[^>]*>/gi, '\n- ').replace(/<[^>]+>/g, '');
    s = s.replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    return s;
  }
  function fmtRich(text) {
    if (!text) return '';
    var safe = esc(String(text));
    safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    var lines = safe.split(/\n/);
    return lines.map(function (l) {
      var t = l.trim(); if (!t) return '';
      if (/^[-•]\s+/.test(t)) return '<span class="mi-sol-line">• ' + t.replace(/^[-•]\s+/, '') + '</span>';
      return '<span class="mi-sol-line">' + t + '</span>';
    }).join('');
  }

  /* compact question used in sessions, attempts, mistakes and saved items */
  function compactQuestion(q, topic, examKey, opts) {
    opts = opts || {};
    var options = (q.options || []).map(function (o) { return String(o && o.text != null ? o.text : o); });
    var ans = (typeof q.answer === 'number' && q.answer >= 0 && q.answer < options.length) ? q.answer : 0;
    if (opts.shuffleOptions && options.length > 1) {
      var order = shuffle(options.map(function (_, i) { return i; }));
      options = order.map(function (i) { return options[i]; });
      ans = order.indexOf(ans);
    }
    var solRaw = (q.solution && !/^Correct answer:/i.test(String(q.solution))) ? normSolution(q.solution) : '';
    var extra = null;
    try { if (DATA.sol && DATA.sol[solKey(q.text)]) extra = DATA.sol[solKey(q.text)]; } catch (e) {}
    var item = {
      id: q.id != null ? q.id : 'h' + hash(String(q.text || '').slice(0, 140)), q: String(q.text || ''), o: options, a: ans,
      s: String(topic || ''), ex: String(examKey || '')
    };
    if (solRaw) item.sol = solRaw;
    if (extra && extra.solution) item.xsol = normSolution(extra.solution);
    if (extra && extra.research && extra.research.steps && extra.research.steps.length) item.meth = { name: String(extra.research.name || 'Alternative method'), seconds: parseInt(extra.research.seconds, 10) || 0, steps: extra.research.steps.map(function (x) { return decodeEntities(x); }) };
    if (q.imageUrl) item.img = String(q.imageUrl);
    if (q.tableData && q.tableData.headers && q.tableData.rows) item.table = q.tableData;
    if (q.chartData && q.chartData.labels) item.chart = q.chartData;
    return item;
  }
  function questionKey(item) { return (item.ex || '') + '|' + (item.s || '') + '|' + item.id; }
  function poolFromExam(examKey, topics) {
    var data = DATA.payload[examKey]; if (!data) return [];
    var wanted = {}; (topics || []).forEach(function (t) { wanted[t] = 1; });
    var out = [];
    (data.sections || []).forEach(function (sec) {
      if (!wanted[sec.name]) return;
      (sec.questions || []).forEach(function (q) { out.push(compactQuestion(q, sec.name, examKey)); });
    });
    return out;
  }

  /* ======================================================================
     3 · PREFERENCES, THEME & STORAGE
     ====================================================================== */
  var DEFAULT_PREFS = { name: '', theme: 'system', fontScale: 1, defaultCount: 10, timed: true, minutesPerQ: 1, negative: false, instantFeedback: true, randomQ: true, randomOpt: true, sequential: false, dailyGoal: 10, weeklyGoal: 5, sidebarCollapsed: false };
  function getPrefs() { var p = safeGet(LS.prefs, {}) || {}; var out = {}; Object.keys(DEFAULT_PREFS).forEach(function (k) { out[k] = p[k] !== undefined ? p[k] : DEFAULT_PREFS[k]; }); out.dailyGoal = [5, 10, 20, 30, 50].indexOf(Number(out.dailyGoal)) === -1 ? 10 : Number(out.dailyGoal); return out; }
  var prefs = getPrefs();
  function savePrefs(patch) { prefs = Object.assign({}, prefs, patch || {}); safeSet(LS.prefs, prefs); applyPrefs(); return prefs; }
  function effectiveTheme() { if (prefs.theme === 'light' || prefs.theme === 'dark') return prefs.theme; return (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark'; }
  function applyPrefs() {
    document.documentElement.setAttribute('data-theme', effectiveTheme());
    document.documentElement.style.setProperty('--font-scale', String(prefs.fontScale || 1));
    document.body.classList.toggle('mi-side-collapsed', !!prefs.sidebarCollapsed);
    var tb = $('#miThemeBtn'); if (tb) { tb.innerHTML = ico(effectiveTheme() === 'dark' ? 'sun' : 'moon'); tb.setAttribute('aria-label', effectiveTheme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'); }
    var av = $('#miAvatar'); if (av) av.innerHTML = '<i>' + esc((prefs.name || 'L').trim().charAt(0).toUpperCase() || 'L') + '</i><span class="mi-av-name">' + esc(prefs.name || 'Learner') + '</span>';
  }
  function toggleTheme() { savePrefs({ theme: effectiveTheme() === 'dark' ? 'light' : 'dark' }); if (state.view === 'results') renderResults(state.results.id); }

  function getAttempts() { var a = safeGet(LS.attempts, []); return Array.isArray(a) ? a : []; }
  function saveAttempt(att) {
    var arr = getAttempts(); var i = arr.findIndex(function (a) { return a.id === att.id; });
    if (i >= 0) arr[i] = att; else arr.unshift(att);
    if (arr.length > 40) arr = arr.slice(0, 40);
    if (!safeSet(LS.attempts, arr)) { arr = arr.slice(0, 15); safeSet(LS.attempts, arr); }
  }
  function legacyResults() { var a = safeGet(LS.results, []); return Array.isArray(a) ? a.filter(function (r) { return r && !r.attemptId; }) : []; }
  function appendLegacyResult(att) {
    var arr = safeGet(LS.results, []); if (!Array.isArray(arr)) arr = [];
    if (arr.some(function (r) { return r && r.attemptId === att.id; })) return;
    arr.push({ exam: att.exam, examName: att.examName, topic: att.topicLabel, correct: att.correct, wrong: att.wrong, total: att.total, pct: att.pct, date: att.finishedAt, unanswered: att.unanswered, score: att.score, attemptId: att.id });
    if (arr.length > 200) arr = arr.slice(-200);
    safeSet(LS.results, arr);
  }
  function getSession() { var s = safeGet(LS.session, null); return (s && Array.isArray(s.questions) && s.questions.length && !s.submitted) ? s : null; }
  function saveSession() { if (state.session) safeSet(LS.session, state.session); }
  function clearSession() { state.session = null; try { localStorage.removeItem(LS.session); } catch (e) {} }
  function getMistakes() { var a = safeGet(LS.mistakes, []); return Array.isArray(a) ? a : []; }
  function saveMistakes(a) { if (a.length > 300) a = a.slice(0, 300); safeSet(LS.mistakes, a); }
  function getSaved() { var a = safeGet(LS.saved, []); return Array.isArray(a) ? a : []; }
  function saveSaved(a) { if (a.length > 300) a = a.slice(0, 300); safeSet(LS.saved, a); }
  function getNotes() { var a = safeGet(LS.notes, []); return Array.isArray(a) ? a : []; }
  function saveNotes(a) { if (a.length > 300) a = a.slice(0, 300); safeSet(LS.notes, a); }
  function getBadgeStore() { var b = safeGet(LS.badges, {}); return (b && typeof b === 'object' && !Array.isArray(b)) ? b : {}; }
  function saveBadgeStore(b) { safeSet(LS.badges, b); }
  function getCtx() { return safeGet(LS.ctx, null); }
  function saveCtx(c) { if (c) safeSet(LS.ctx, c); else { try { localStorage.removeItem(LS.ctx); } catch (e) {} } }

  /* ======================================================================
     4 · ANALYTICS ENGINE (real local data only)
     ====================================================================== */
  function allHistory() {
    var out = [];
    getAttempts().forEach(function (a) { out.push({ id: a.id, detailed: true, exam: a.exam, examName: a.examName, topic: a.topicLabel, correct: a.correct, wrong: a.wrong, unanswered: a.unanswered, total: a.total, pct: a.pct, date: a.finishedAt }); });
    legacyResults().forEach(function (r, i) {
      var t = r.total || 0, c = r.correct || 0, w = r.wrong || 0;
      out.push({ id: null, legacy: true, exam: r.exam, examName: r.examName || r.exam, topic: r.topic, correct: c, wrong: w, unanswered: Math.max(0, t - c - w), total: t, pct: r.pct != null ? r.pct : (t ? Math.round(c / t * 100) : 0), date: r.date });
    });
    out.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    return out;
  }
  function computeStats() {
    var attempts = getAttempts(), legacy = legacyResults();
    var s = { attempts: attempts, legacy: legacy, tests: 0, questions: 0, correct: 0, wrong: 0, unanswered: 0, answered: 0, timeSec: 0, pctSum: 0, bestPct: 0, topics: {}, exams: {}, activity: {} };
    function addActivity(iso, q, c) { var k = dayKey(iso); if (!s.activity[k]) s.activity[k] = { tests: 0, questions: 0, correct: 0 }; s.activity[k].tests++; s.activity[k].questions += q; s.activity[k].correct += c; }
    function bumpTopic(map, exam, examName, topic, total, correct, tests) {
      var k = exam + '|' + topic; if (!map[k]) map[k] = { key: k, exam: exam, examName: examName, topic: topic, total: 0, correct: 0, tests: 0 };
      map[k].total += total; map[k].correct += correct; map[k].tests += tests; map[k].accuracy = map[k].total ? Math.round(map[k].correct / map[k].total * 100) : 0;
    }
    function bumpExam(exam, examName, total, correct, pct, time) {
      if (!s.exams[exam]) s.exams[exam] = { exam: exam, examName: examName, tests: 0, total: 0, correct: 0, time: 0, best: 0 };
      var e = s.exams[exam]; e.tests++; e.total += total; e.correct += correct; e.time += time || 0; e.best = Math.max(e.best, pct); e.accuracy = e.total ? Math.round(e.correct / e.total * 100) : 0;
    }
    attempts.forEach(function (a) {
      s.tests++; s.questions += a.total; s.correct += a.correct; s.wrong += a.wrong; s.unanswered += a.unanswered || 0; s.answered += a.answered != null ? a.answered : a.correct + a.wrong;
      s.timeSec += a.timeTakenSec || 0; s.pctSum += a.pct; s.bestPct = Math.max(s.bestPct, a.pct);
      addActivity(a.finishedAt, a.total, a.correct); bumpExam(a.exam, a.examName, a.total, a.correct, a.pct, a.timeTakenSec || 0);
      var byTopic = {};
      (a.questions || []).forEach(function (q) { var t = q.s || a.topicLabel || 'General'; if (!byTopic[t]) byTopic[t] = { total: 0, correct: 0 }; byTopic[t].total++; if (q.c === q.a) byTopic[t].correct++; });
      Object.keys(byTopic).forEach(function (t) { bumpTopic(s.topics, a.exam, a.examName, t, byTopic[t].total, byTopic[t].correct, 1); });
    });
    legacy.forEach(function (r) {
      var t = r.total || 0, c = r.correct || 0, w = r.wrong || 0, pct = r.pct != null ? r.pct : (t ? Math.round(c / t * 100) : 0);
      s.tests++; s.questions += t; s.correct += c; s.wrong += w; s.answered += c + w; s.unanswered += Math.max(0, t - c - w); s.pctSum += pct; s.bestPct = Math.max(s.bestPct, pct);
      addActivity(r.date, t, c); bumpExam(r.exam, r.examName || r.exam, t, c, pct, 0);
      bumpTopic(s.topics, r.exam, r.examName || r.exam, r.topic || 'General', t, c, 1);
    });
    s.accuracy = s.questions ? Math.round(s.correct / s.questions * 100) : 0;
    s.answeredAccuracy = s.answered ? Math.round(s.correct / s.answered * 100) : 0;
    s.avgPct = s.tests ? Math.round(s.pctSum / s.tests) : 0;
    s.avgSecPerQ = s.questions && s.timeSec ? Math.round(s.timeSec / s.questions) : 0;
    /* streak */
    var d = new Date(); var streak = 0;
    if (!s.activity[localKey(d)]) d.setDate(d.getDate() - 1);
    while (s.activity[localKey(d)] && s.activity[localKey(d)].tests > 0) { streak++; d.setDate(d.getDate() - 1); }
    s.streak = streak;
    /* today & this week */
    var today = localKey(); s.today = s.activity[today] || { tests: 0, questions: 0, correct: 0 };
    var now = new Date(); var dow = (now.getDay() + 6) % 7; var weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow); weekStart.setHours(0, 0, 0, 0);
    s.weekTests = 0; s.weekQuestions = 0; s.weekActiveDays = 0;
    Object.keys(s.activity).forEach(function (k) { var parts = k.split('-'); var dt = new Date(+parts[0], +parts[1] - 1, +parts[2]); if (dt >= weekStart) { s.weekTests += s.activity[k].tests; s.weekQuestions += s.activity[k].questions; if (s.activity[k].tests > 0) s.weekActiveDays++; } });
    /* topic lists */
    var topics = Object.keys(s.topics).map(function (k) { return s.topics[k]; });
    s.topicList = topics.sort(function (a, b) { return b.total - a.total; });
    s.weakTopics = topics.filter(function (t) { return t.total >= 4 && t.accuracy < 60; }).sort(function (a, b) { return a.accuracy - b.accuracy || b.total - a.total; });
    s.strongTopics = topics.filter(function (t) { return t.total >= 5 && t.accuracy >= 80; }).sort(function (a, b) { return b.accuracy - a.accuracy || b.total - a.total; });
    return s;
  }
  function filteredHistory(range) {
    var all = allHistory(); if (range === 'all') return all;
    var days = range === '7' ? 7 : 30; var cut = Date.now() - days * 86400000;
    return all.filter(function (h) { return new Date(h.date).getTime() >= cut; });
  }
  function topicStatFor(examKey, topic) {
    var st = computeStats(); return st.topics[examKey + '|' + topic] || null;
  }

  /* ---------- badges ---------- */
  var BADGES = [
    { id: 'first', name: 'First Step', desc: 'Complete your first micro-test', icon: 'flag', test: function (s) { return s.tests >= 1; }, prog: function (s) { return Math.min(1, s.tests / 1); } },
    { id: 'five', name: 'Momentum', desc: 'Complete 5 micro-tests', icon: 'layers', test: function (s) { return s.tests >= 5; }, prog: function (s) { return Math.min(1, s.tests / 5); } },
    { id: 'ten', name: 'Committed', desc: 'Complete 10 micro-tests', icon: 'layers', test: function (s) { return s.tests >= 10; }, prog: function (s) { return Math.min(1, s.tests / 10); } },
    { id: 'hundred', name: 'Century', desc: 'Answer 100 questions across tests', icon: 'target', test: function (s) { return s.questions >= 100; }, prog: function (s) { return Math.min(1, s.questions / 100); } },
    { id: 'perfect', name: 'Flawless', desc: 'Score 100% on a completed micro-test', icon: 'award', test: function (s) { return s.attempts.some(function (a) { return a.total > 0 && a.correct === a.total; }); }, prog: function (s) { return s.attempts.some(function (a) { return a.total > 0 && a.correct === a.total; }) ? 1 : 0; } },
    { id: 'sharp', name: 'Sharp Shooter', desc: 'Score 85%+ on a test with 10 or more questions', icon: 'sparkles', test: function (s) { return s.attempts.some(function (a) { return a.total >= 10 && a.pct >= 85; }); }, prog: function (s) { return s.attempts.some(function (a) { return a.total >= 10 && a.pct >= 85; }) ? 1 : 0; } },
    { id: 'stamina', name: 'Full Stamina', desc: 'Complete a test with 20+ questions', icon: 'clock', test: function (s) { return s.attempts.some(function (a) { return a.total >= 20; }); }, prog: function (s) { return s.attempts.some(function (a) { return a.total >= 20; }) ? 1 : 0; } },
    { id: 'streak3', name: 'Three-Day Rhythm', desc: 'Practise on 3 consecutive days', icon: 'flame', test: function (s) { return s.streak >= 3; }, prog: function (s) { return Math.min(1, s.streak / 3); } },
    { id: 'streak7', name: 'Seven-Day Discipline', desc: 'Practise on 7 consecutive days', icon: 'flame', test: function (s) { return s.streak >= 7; }, prog: function (s) { return Math.min(1, s.streak / 7); } },
    { id: 'comeback', name: 'Comeback', desc: 'Correct a question that was previously in your mistake notebook', icon: 'reset', test: function (s, extra) { return !!(extra && extra.cleared > 0); }, prog: function (s, extra) { return extra && extra.cleared > 0 ? 1 : 0; } }
  ];
  function earnedBadgeIds(stats, extra) { var earned = {}; BADGES.forEach(function (b) { try { if (b.test(stats, extra || {})) earned[b.id] = 1; } catch (e) {} }); return earned; }
  function syncBadges(extra) { var st = computeStats(); var store = getBadgeStore(); var now = earnedBadgeIds(st, extra); var changed = false; Object.keys(now).forEach(function (id) { if (!store[id]) { store[id] = new Date().toISOString(); changed = true; } }); if (changed) saveBadgeStore(store); return store; }
  function evaluateNewBadges(extra) { var st = computeStats(); var store = getBadgeStore(); var now = earnedBadgeIds(st, extra); var fresh = []; Object.keys(now).forEach(function (id) { if (!store[id]) { store[id] = new Date().toISOString(); fresh.push(id); } }); if (fresh.length) saveBadgeStore(store); return fresh; }

  /* ======================================================================
     5 · UI HELPERS (toast, modal, confetti, charts)
     ====================================================================== */
  var toastTimer = null;
  function toast(msg) { var t = $('#miToast'); if (!t) return; t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600); }
  var modalLastFocus = null;
  function openModal(html, opts) {
    opts = opts || {}; closeModal(true);
    modalLastFocus = document.activeElement;
    var ov = document.createElement('div'); ov.className = 'mi-overlay'; ov.id = 'miOverlay';
    ov.innerHTML = '<div class="mi-modal ' + (opts.cls || '') + '" role="dialog" aria-modal="true" aria-labelledby="miModalTitle">' + html + '</div>';
    document.getElementById('miModalRoot').appendChild(ov); document.body.classList.add('no-scroll');
    ov.addEventListener('mousedown', function (e) { if (e.target === ov && opts.dismissable !== false) closeModal(); });
    var focusables = $$('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', ov).filter(function (el) { return !el.disabled && el.offsetParent !== null; });
    var firstFocus = opts.initialFocus ? $(opts.initialFocus, ov) : (focusables[0] || null); if (firstFocus) { try { firstFocus.focus({ preventScroll: true }); } catch (e) { firstFocus.focus(); } }
    ov.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && opts.dismissable !== false) { e.preventDefault(); closeModal(); return; }
      if (e.key === 'Tab' && focusables.length) { var f = focusables[0], l = focusables[focusables.length - 1]; if (e.shiftKey && document.activeElement === f) { e.preventDefault(); l.focus(); } else if (!e.shiftKey && document.activeElement === l) { e.preventDefault(); f.focus(); } }
    });
    if (opts.onMount) opts.onMount(ov);
  }
  function closeModal(silent) { var ov = $('#miOverlay'); if (ov) ov.remove(); document.body.classList.remove('no-scroll'); if (!silent && modalLastFocus && modalLastFocus.focus) { try { modalLastFocus.focus({ preventScroll: true }); } catch (e) {} } modalLastFocus = null; }
  function confirmDialog(o) {
    openModal('<div class="mi-modal-head"><div><h2 id="miModalTitle">' + esc(o.title) + '</h2>' + (o.sub ? '<p>' + esc(o.sub) + '</p>' : '') + '</div><button type="button" class="mi-iconbtn" data-action="close-modal" aria-label="Close dialog">' + ico('close') + '</button></div><div class="mi-modal-body">' + (o.body || '') + '</div><div class="mi-modal-foot">' + (o.cancelText !== false ? '<button type="button" class="mi-btn mi-btn-ghost" data-action="close-modal">' + esc(o.cancelText || 'Cancel') + '</button>' : '') + '<button type="button" class="mi-btn ' + (o.danger ? 'mi-btn-danger' : 'mi-btn-primary') + '" id="miConfirmOk">' + esc(o.okText || 'Confirm') + '</button></div>', { initialFocus: '#miConfirmOk', onMount: function (ov) { $('#miConfirmOk', ov).addEventListener('click', function () { closeModal(true); if (o.onOk) o.onOk(); }); } });
  }
  function confetti() {
    if (reduceMotion()) return;
    var canvas = document.createElement('canvas'); canvas.className = 'mi-confetti'; document.body.appendChild(canvas);
    var ctx = canvas.getContext('2d'); var w = canvas.width = window.innerWidth, h = canvas.height = window.innerHeight;
    var colors = ['#8FD9C5', '#E0BE86', '#F2EEE4', '#93C4E0', '#D9A45B']; var ps = [];
    for (var i = 0; i < 110; i++) ps.push({ x: w * .5 + (Math.random() - .5) * w * .3, y: h * .35 + (Math.random() - .5) * 60, vx: (Math.random() - .5) * 9, vy: -4 - Math.random() * 8, r: 3 + Math.random() * 4, c: colors[i % colors.length], a: Math.random() * 6.28, va: (Math.random() - .5) * .3, t: 0 });
    var start = performance.now();
    function frame(now) {
      var el = (now - start) / 1000; ctx.clearRect(0, 0, w, h);
      ps.forEach(function (p) { p.t += .016; p.x += p.vx; p.y += p.vy; p.vy += .22; p.vx *= .992; p.a += p.va; var alpha = Math.max(0, 1 - el / 1.9); ctx.save(); ctx.globalAlpha = alpha; ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.fillRect(-p.r, -p.r * .5, p.r * 2, p.r); ctx.restore(); });
      if (el < 1.9) requestAnimationFrame(frame); else canvas.remove();
    }
    requestAnimationFrame(frame);
  }

  /* ---------- tiny SVG chart helpers ---------- */
  function ringSVG(pct, size, cls, label, sub) {
    var r = 44, c = 2 * Math.PI * r, off = c * (1 - clamp(pct, 0, 100) / 100);
    return '<div class="mi-ring ' + (cls || '') + '" style="width:' + (size || 84) + 'px;height:' + (size || 84) + 'px"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="bg" cx="50" cy="50" r="' + r + '"/><circle class="fg" cx="50" cy="50" r="' + r + '" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/></svg><div class="ring-txt"><div><b>' + esc(label) + '</b><span>' + esc(sub || '') + '</span></div></div></div>';
  }
  function scoreRingSVG(pct) {
    var r = 44, c = 2 * Math.PI * r, off = c * (1 - clamp(pct, 0, 100) / 100);
    return '<div class="mi-score-ring"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="bg" cx="50" cy="50" r="' + r + '"/><circle class="fg" cx="50" cy="50" r="' + r + '" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + c.toFixed(1) + '" data-ring-off="' + off.toFixed(1) + '"/></svg><div class="mid"><div><b data-countup="' + Math.round(pct) + '">0</b><span>score %</span></div></div></div>';
  }
  function lineChart(points, opts) {
    opts = opts || {}; var W = 560, H = 190, padL = 34, padR = 14, padT = 14, padB = 30;
    if (!points.length) return '';
    var maxY = 100; var iw = W - padL - padR, ih = H - padT - padB;
    function x(i) { return points.length === 1 ? padL + iw / 2 : padL + (i / (points.length - 1)) * iw; }
    function y(v) { return padT + ih - (clamp(v, 0, maxY) / maxY) * ih; }
    var grid = ''; [0, 25, 50, 75, 100].forEach(function (g) { grid += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(g).toFixed(1) + '" y2="' + y(g).toFixed(1) + '" stroke="var(--chart-grid)" stroke-width="1"/><text x="' + (padL - 7) + '" y="' + (y(g) + 3.5).toFixed(1) + '" text-anchor="end" font-size="9" fill="var(--muted)" font-family="IBM Plex Mono, monospace">' + g + '</text>'; });
    var line = points.map(function (p, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.v).toFixed(1); }).join(' ');
    var area = line + ' L' + x(points.length - 1).toFixed(1) + ' ' + y(0) + ' L' + x(0).toFixed(1) + ' ' + y(0) + ' Z';
    var dots = points.map(function (p, i) { return '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(p.v).toFixed(1) + '" r="' + (p.hi ? 4.6 : 3.4) + '" fill="' + (p.hi ? 'var(--brass-bg)' : 'var(--brand-bg)') + '" stroke="var(--surface)" stroke-width="1.6"><title>' + esc(p.label + ': ' + p.v + '%') + '</title></circle>'; }).join('');
    var labels = '';
    var step = Math.max(1, Math.ceil(points.length / 6));
    points.forEach(function (p, i) { if (i % step === 0 || i === points.length - 1) labels += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="8.5" fill="var(--muted)" font-family="IBM Plex Mono, monospace">' + esc(p.label) + '</text>'; });
    return '<svg class="mi-chart-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(opts.label || 'Score trend chart') + '"><defs><linearGradient id="miAreaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--brand-bg)" stop-opacity=".22"/><stop offset="1" stop-color="var(--brand-bg)" stop-opacity="0"/></linearGradient></defs>' + grid + '<path d="' + area + '" fill="url(#miAreaGrad)"/><path d="' + line + '" fill="none" stroke="var(--brand-bg)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>' + dots + labels + '</svg>';
  }
  function barsH(items, opts) {
    opts = opts || {}; if (!items.length) return '';
    return '<div style="display:grid;gap:10px">' + items.map(function (it) {
      var pct = clamp(it.pct || 0, 0, 100); var col = it.color || 'var(--brand-bg)';
      return '<div><div style="display:flex;justify-content:space-between;gap:10px;align-items:baseline;font-size:.82rem;margin-bottom:4px"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(it.label) + '</span><b style="font-family:var(--font-mono);font-size:.7rem;font-weight:500;color:var(--muted);white-space:nowrap">' + esc(it.value || (pct + '%')) + '</b></div><div class="mi-bar" style="height:7px"><i style="width:' + pct + '%;background:' + col + '"></i></div>' + (it.sub ? '<div style="font-size:.72rem;color:var(--muted);margin-top:3px">' + esc(it.sub) + '</div>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function donutSVG(correct, wrong, unanswered) {
    var total = correct + wrong + unanswered || 1; var segs = [{ n: correct, c: 'var(--good)' }, { n: wrong, c: 'var(--bad)' }, { n: unanswered, c: 'var(--chart-3)' }]; var r = 44, C = 2 * Math.PI * r, off = 0;
    var circles = segs.map(function (s) { if (!s.n) return ''; var len = (s.n / total) * C; var el = '<circle cx="60" cy="60" r="' + r + '" stroke="' + s.c + '" stroke-dasharray="' + len.toFixed(1) + ' ' + (C - len).toFixed(1) + '" stroke-dashoffset="' + (-off).toFixed(1) + '" transform="rotate(-90 60 60)"/>'; off += len; return el; }).join('');
    return '<svg class="mi-donut" viewBox="0 0 120 120" role="img" aria-label="Answer breakdown: ' + correct + ' correct, ' + wrong + ' incorrect, ' + unanswered + ' unanswered"><circle cx="60" cy="60" r="' + r + '" stroke="var(--surface-3)"/>' + circles + '<text x="60" y="57" text-anchor="middle" font-size="20" font-family="Instrument Serif, Georgia, serif" fill="var(--ink)">' + Math.round(correct / total * 100) + '%</text><text x="60" y="71" text-anchor="middle" font-size="7.5" letter-spacing="1.4" fill="var(--muted)" font-family="IBM Plex Mono, monospace">CORRECT</text></svg>';
  }
  function heatmapHTML(activity, weeks) {
    weeks = weeks || 14; var today = new Date(); today.setHours(0, 0, 0, 0);
    var end = new Date(today); var start = new Date(today); start.setDate(start.getDate() - (weeks * 7 - 1));
    while (start.getDay() !== 0) start.setDate(start.getDate() - 1);
    var cells = []; var d = new Date(start); var max = 1;
    while (d <= today) { var k = localKey(d); var n = activity[k] ? activity[k].questions : 0; if (n > max) max = n; var dt = new Date(d); cells.push({ k: k, n: n, d: dt }); d.setDate(d.getDate() + 1); }
    var html = cells.map(function (c) {
      var lvl = c.n === 0 ? 0 : c.n <= max * .25 ? 1 : c.n <= max * .5 ? 2 : c.n <= max * .78 ? 3 : 4;
      return '<span class="mi-heat l' + lvl + '" title="' + c.d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' · ' + plural(c.n, 'question') + '"></span>';
    }).join('');
    return '<div class="mi-heatmap" role="img" aria-label="Practice activity heatmap for the last ' + weeks + ' weeks">' + html + '</div>';
  }
  function activityBars(activity, days) {
    days = days || 14; var out = ''; var today = new Date(); today.setHours(0, 0, 0, 0); var max = 1; var arr = [];
    for (var i = days - 1; i >= 0; i--) { var d = new Date(today); d.setDate(d.getDate() - i); var k = localKey(d); var n = activity[k] ? activity[k].questions : 0; if (n > max) max = n; arr.push({ d: d, n: n }); }
    arr.forEach(function (a) { var h = a.n ? Math.max(8, Math.round(a.n / max * 100)) : 3; out += '<div class="mi-ab' + (a.n ? ' has' : '') + '" title="' + a.d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' · ' + plural(a.n, 'question') + '"><i style="height:' + h + '%"></i><span>' + a.d.toLocaleDateString(undefined, { weekday: 'narrow' }).slice(0, 1) + '</span></div>'; });
    return '<div class="mi-activity-bars" role="img" aria-label="Questions practised per day over the last ' + days + ' days">' + out + '</div>';
  }

  /* ======================================================================
     6 · STATE & ROUTING
     ====================================================================== */
  var state = {
    view: 'dashboard', param: '',
    session: null, timerId: null, tickWarned: {},
    cfg: null, configCtx: null,
    explore: { q: '', cat: 'all' }, examDetail: { q: '', selected: {} },
    results: { id: null, filter: 'all' }, analytics: { range: 'all' }, review: { tab: 'mistakes', q: '' },
    celebrate: null, pauseUI: false, noteOpen: false, finishing: false
  };
  var NAV_VIEWS = ['dashboard', 'explore', 'exam', 'configure', 'test', 'results', 'analytics', 'review'];

  function parseHash() {
    var h = String(location.hash || '').replace(/^#\/?/, '');
    var parts = h.split('/'); var name = parts[0] || 'dashboard'; var param = '';
    try { param = decodeURIComponent(parts.slice(1).join('/') || ''); } catch (e) { param = parts.slice(1).join('/') || ''; }
    return { name: NAV_VIEWS.indexOf(name) !== -1 ? name : 'dashboard', param: param };
  }
  function go(hash) { if (location.hash === hash) { render(); } else { location.hash = hash; } }
  function render() {
    var r = parseHash(); state.view = r.name; state.param = r.param;
    if (state.view !== 'test') stopTimer();
    if (state.view === 'dashboard') { state.session = getSession(); renderDashboard(); }
    else if (state.view === 'explore') renderExplore();
    else if (state.view === 'exam') renderExamDetail(state.param);
    else if (state.view === 'configure') renderConfigure();
    else if (state.view === 'test') renderTestView();
    else if (state.view === 'results') renderResultsView(state.param);
    else if (state.view === 'analytics') renderAnalytics();
    else if (state.view === 'review') renderReview();
    updateChrome();
  }
  function navKeyFor(view) { if (view === 'exam' || view === 'configure' || view === 'test' || view === 'results') return 'explore'; return view; }
  function updateChrome() {
    var key = navKeyFor(state.view);
    $$('[data-nav]').forEach(function (a) { var on = a.getAttribute('data-nav') === key; if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    var crumb = $('#miCrumb');
    if (crumb) {
      var map = { dashboard: 'Dashboard', explore: 'Examinations', configure: 'Set up test', test: 'Test in progress', analytics: 'Performance', review: 'Mistakes & saved', results: 'Results', exam: 'Examination' };
      var extra = '';
      if (state.view === 'exam' && DATA.index && DATA.index[state.param]) extra = DATA.index[state.param].name;
      if (state.view === 'results' && state.results.id) { var a = getAttempts().find(function (x) { return x.id === state.results.id; }); if (a) extra = a.examName; }
      crumb.innerHTML = '<span>Micro-Test Studio</span><span class="sep">/</span><b>' + esc(extra || map[state.view] || 'Dashboard') + '</b>';
    }
    document.body.classList.toggle('mi-in-test', state.view === 'test');
  }

  /* ======================================================================
     7 · DASHBOARD
     ====================================================================== */
  function greeting() { var h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
  function scoreClass(pct) { return pct >= 75 ? 'good' : pct >= 50 ? 'warn' : 'bad'; }
  function recommendations(stats) {
    var out = [];
    stats.weakTopics.slice(0, 2).forEach(function (t) { out.push({ kind: 'weak', exam: t.exam, examName: t.examName, topic: t.topic, title: t.topic, why: 'Accuracy ' + t.accuracy + '% across ' + plural(t.total, 'question') + ' — revisit and strengthen this.', examLabel: t.examName, cta: 'Practice 10' }); });
    if (out.length < 4) {
      var recentExam = null; var hist = allHistory();
      for (var i = 0; i < hist.length; i++) { if (hist[i].exam && DATA.index && DATA.index[hist[i].exam]) { recentExam = hist[i].exam; break; } }
      var candidates = [];
      if (recentExam) { var ex = DATA.index[recentExam]; (ex.sections || []).forEach(function (s) { var st = stats.topics[recentExam + '|' + s.name]; if (!st && s.count >= 5) candidates.push({ exam: recentExam, examName: ex.name, topic: s.name, count: s.count }); }); }
      if (!candidates.length) {
        Object.keys(DATA.index).forEach(function (k) { (DATA.index[k].sections || []).forEach(function (s) { if (s.count >= 15) candidates.push({ exam: k, examName: DATA.index[k].name, topic: s.name, count: s.count }); }); });
        candidates.sort(function (a, b) { return b.count - a.count; });
      }
      candidates.slice(0, 4 - out.length).forEach(function (c) { out.push({ kind: 'new', exam: c.exam, examName: c.examName, topic: c.topic, title: c.topic, why: 'Not attempted yet · ' + plural(c.count, 'question') + ' available.', examLabel: c.examName, cta: 'Start 10' }); });
    }
    return out.slice(0, 4);
  }
  function renderDashboard() {
    getIndex().then(function () {
      getSolutions();
      var stats = computeStats(); var badgeStore = syncBadges(); var recs = recommendations(stats); var hist = allHistory().slice(0, 5); var session = getSession();
      var p = prefs; var goal = p.dailyGoal; var todayQ = stats.today.questions; var goalPct = Math.min(100, Math.round(todayQ / goal * 100));
      var weekPct = Math.min(100, Math.round(stats.weekTests / p.weeklyGoal * 100));
      var examKeys = Object.keys(DATA.index).sort(function (a, b) { return DATA.index[b].total - DATA.index[a].total; });
      var topExams = examKeys.slice(0, 6);
      var earnedCount = Object.keys(badgeStore).length;

      var html = '';
      html += '<section class="mi-welcome mi-fade" aria-labelledby="miWelcomeTitle">';
      html += '<div class="mi-card mi-welcome-main"><div><div class="mi-welcome-date">' + esc(new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) + ' · Micro-Test Studio</div>';
      html += '<h1 class="mi-display" id="miWelcomeTitle">' + esc(greeting()) + ', <em>' + esc(p.name || 'Explorer') + '</em>.</h1>';
      html += '<p class="mi-lede">' + (stats.tests ? 'Your practice, composed. Pick up where you left off, or choose a topic and let the next ten questions tell you something useful.' : 'A quiet, focused place to test yourself on real exam questions. Choose an exam, set up a micro-test, and get insight you can act on — no accounts, nothing leaves this browser.') + '</p></div>';
      html += '<div class="mi-welcome-actions"><a class="mi-btn mi-btn-primary mi-btn-lg" href="#/explore">' + ico('layers') + ' Start a micro-test</a>';
      if (session) html += '<button type="button" class="mi-btn mi-btn-ghost mi-btn-lg" data-action="resume-session">' + ico('play') + ' Resume test</button>';
      else html += '<a class="mi-btn mi-btn-ghost mi-btn-lg" href="#/review">' + ico('notebook') + ' Review mistakes</a>';
      html += '</div></div>';
      html += '<div class="mi-welcome-side">';
      html += '<div class="mi-card mi-goalcard">' + ringSVG(goalPct, 86, '', todayQ + '/' + goal, 'today') + '<div><h3>Daily goal</h3><p>' + (todayQ >= goal ? 'Today’s target is complete. Every extra question is a bonus.' : plural(Math.max(0, goal - todayQ), 'question') + ' to reach today’s target.') + '</p><label class="sr-only" for="miGoalSel">Daily question goal</label><select class="mi-select" id="miGoalSel" data-change="daily-goal">' + [5, 10, 20, 30, 50].map(function (n) { return '<option value="' + n + '"' + (n === goal ? ' selected' : '') + '>' + n + ' questions / day</option>'; }).join('') + '</select></div></div>';
      html += '<div class="mi-card mi-weekcard"><div class="mi-eyebrow">This week</div><div class="mi-week-rows"><div class="mi-week-row"><span>Tests completed</span><b>' + stats.weekTests + ' / ' + p.weeklyGoal + '</b></div><div class="mi-bar is-brass"><i style="width:' + weekPct + '%"></i></div><div class="mi-week-row"><span>Questions practised</span><b>' + fmtNum(stats.weekQuestions) + '</b></div><div class="mi-week-row"><span>Active days</span><b>' + stats.weekActiveDays + '</b></div><div class="mi-week-row"><span>Current streak</span><b>' + plural(stats.streak, 'day') + '</b></div></div></div>';
      html += '</div></section>';

      if (session) {
        var sTotal = session.questions.length, sAns = Object.keys(session.answers || {}).length, sPct = Math.round(sAns / sTotal * 100);
        html += '<div class="mi-card mi-session-banner mi-fade">' + ico('clock') + '<div><b>Test in progress — ' + esc(session.examName) + ' · ' + esc(session.topicLabel) + '</b><br><span>' + (sAns ? sAns + ' of ' + sTotal + ' answered' : 'No answers yet') + ' · saved in this browser</span></div><div class="mi-row"><button type="button" class="mi-btn mi-btn-primary mi-btn-sm" data-action="resume-session">' + ico('play') + ' Resume</button><button type="button" class="mi-btn mi-btn-ghost mi-btn-sm" data-action="discard-session">Discard</button></div></div>';
      }

      /* stats row */
      html += '<div class="mi-stats-row">';
      html += statCard('Tests completed', fmtNum(stats.tests), stats.tests ? plural(stats.questions, 'question') + ' answered' : 'Your first test is waiting');
      html += statCard('Overall accuracy', stats.questions ? stats.accuracy + '<small>%</small>' : '—', stats.questions ? plural(stats.correct, 'correct answer') : 'Correct ÷ questions');
      html += statCard('Average score', stats.tests ? stats.avgPct + '<small>%</small>' : '—', stats.tests ? 'Best ' + stats.bestPct + '%' : 'Across all attempts');
      html += statCard('Study time', stats.timeSec ? fmtMins(stats.timeSec) : '—', stats.timeSec ? (stats.avgSecPerQ ? stats.avgSecPerQ + 's avg / question' : 'Time on tests') : 'Tracked on timed tests');
      html += statCard('Day streak', stats.streak ? stats.streak + '<small>d</small>' : '0', stats.streak ? 'Keep the rhythm today' : 'Practise today to begin');
      html += '</div>';

      /* body grid */
      html += '<div class="mi-dash-grid">';
      html += '<div class="mi-stack">';
      /* recommended */
      html += '<section class="mi-card mi-pad" aria-labelledby="miRecTitle"><div class="mi-card-head"><div><h3 id="miRecTitle">Recommended next</h3><p>Built from your own attempts and the live topic bank.</p></div><a class="mi-btn mi-btn-ghost mi-btn-sm" href="#/explore">Explore all</a></div>';
      if (recs.length) {
        html += '<div class="mi-rec-grid">' + recs.map(function (r) {
          return '<div class="mi-rec"><span class="mi-tag' + (r.kind === 'weak' ? ' warn' : '') + '">' + (r.kind === 'weak' ? 'Needs work' : 'Unexplored') + '</span><b>' + esc(r.title) + '</b><span class="why">' + esc(r.examLabel) + ' · ' + esc(r.why) + '</span><div class="mi-row"><button type="button" class="mi-btn mi-btn-primary mi-btn-sm" data-action="quick-config" data-exam="' + esc(r.exam) + '" data-topic="' + esc(r.topic) + '" data-count="10">' + esc(r.cta) + '</button><a class="mi-btn mi-btn-quiet mi-btn-sm" href="#/exam/' + encodeURIComponent(r.exam) + '">Open exam</a></div></div>';
        }).join('') + '</div>';
      } else html += '<div class="mi-empty"><p>No recommendations yet.</p></div>';
      html += '</section>';
      /* recent */
      html += '<section class="mi-card mi-pad" aria-labelledby="miRecentTitle"><div class="mi-card-head"><div><h3 id="miRecentTitle">Recent attempts</h3><p>Your latest tests on this device.</p></div>' + (stats.tests ? '<a class="mi-btn mi-btn-ghost mi-btn-sm" href="#/analytics">Performance</a>' : '') + '</div>';
      if (hist.length) {
        html += '<div class="mi-list">' + hist.map(function (h) {
          var sc = scoreClass(h.pct);
          return '<div class="mi-list-row"><div class="mi-list-main"><b>' + esc(h.topic || 'General') + '</b><span>' + esc(h.examName || h.exam) + ' · ' + esc(fmtDateTime(h.date)) + ' · ' + h.correct + '/' + h.total + ' correct</span></div><div class="mi-list-side"><span class="mi-score-pill ' + sc + '">' + h.pct + '%</span>' + (h.id ? '<a class="mi-btn mi-btn-ghost mi-btn-sm" href="#/results/' + encodeURIComponent(h.id) + '">Review</a>' : '<span class="mi-tag">Summary only</span>') + '</div></div>';
        }).join('') + '</div>';
      } else html += '<div class="mi-empty"><div class="mi-empty-art">' + ico('layers') + '</div><h3>No attempts yet</h3><p>Choose an exam and a topic to take your first micro-test. Every attempt will appear here with its score and a full review.</p><a class="mi-btn mi-btn-primary" href="#/explore">Browse examinations</a></div>';
      html += '</section>';
      /* exam mini explorer */
      html += '<section class="mi-card mi-pad" aria-labelledby="miExTitle"><div class="mi-card-head"><div><h3 id="miExTitle">Examinations</h3><p>' + Object.keys(DATA.index).length + ' exams · ' + fmtNum(totalQuestions()) + ' questions in the live topic bank.</p></div><a class="mi-btn mi-btn-ghost mi-btn-sm" href="#/explore">All exams</a></div><div class="mi-chips">' + topExams.map(function (k) { var e = DATA.index[k]; var st = stats.exams[k]; return '<a class="mi-chip" href="#/exam/' + encodeURIComponent(k) + '" style="min-height:42px"><span style="width:8px;height:8px;border-radius:50%;background:' + catColor(k) + '"></span>' + esc(e.name) + '<span class="n">' + fmtNum(e.total) + '</span>' + (st ? '<span class="n" style="color:var(--good)">' + st.accuracy + '%</span>' : '') + '</a>'; }).join('') + '</div></section>';
      html += '</div>';

      /* right column */
      html += '<div class="mi-stack">';
      html += '<section class="mi-card mi-pad" aria-labelledby="miWeakTitle"><div class="mi-card-head"><div><h3 id="miWeakTitle">Focus areas</h3><p>Topics that need another pass.</p></div></div>';
      if (stats.weakTopics.length) {
        html += stats.weakTopics.slice(0, 4).map(function (t) {
          return '<div class="mi-weak-row"><div style="min-width:0"><b>' + esc(t.topic) + '</b><span>' + esc(t.examName) + ' · ' + t.correct + '/' + t.total + ' correct</span></div><button type="button" class="mi-btn mi-btn-ghost mi-btn-sm" data-action="quick-config" data-exam="' + esc(t.exam) + '" data-topic="' + esc(t.topic) + '" data-count="10">Practice</button><div class="mi-bar is-brass"><i style="width:' + t.accuracy + '%"></i></div></div>';
        }).join('');
        if (stats.strongTopics.length) html += '<p class="mi-muted mi-small" style="margin-top:10px">Strongest: ' + stats.strongTopics.slice(0, 3).map(function (t) { return esc(t.topic) + ' (' + t.accuracy + '%)'; }).join(' · ') + '</p>';
      } else if (stats.topicList.length) {
        html += '<p class="mi-muted mi-small">No weak topics flagged yet — a topic is flagged when your accuracy falls below 60% across at least 4 questions. Keep practising to build a clearer picture.</p>';
      } else html += '<p class="mi-muted mi-small">Complete a few micro-tests and this panel will surface the topics that need another look, grounded in your real accuracy.</p>';
      html += '</section>';

      html += '<section class="mi-card mi-pad" aria-labelledby="miActTitle"><div class="mi-card-head"><div><h3 id="miActTitle">Last 14 days</h3><p>Questions practised each day.</p></div></div>' + activityBars(stats.activity, 14) + '<p class="mi-muted mi-small" style="margin-top:8px">' + (stats.questions ? fmtNum(stats.questions) + ' questions across ' + plural(stats.tests, 'test') + ' so far.' : 'Your activity will appear here after your first test.') + '</p></section>';

      html += '<section class="mi-card mi-pad" aria-labelledby="miObjTitle"><div class="mi-card-head"><div><h3 id="miObjTitle">Today’s objectives</h3><p>Simple, real targets.</p></div></div><div class="mi-objectives">';
      html += '<div class="mi-objective"><div class="top"><b>Reach today’s question goal</b><span>' + todayQ + ' / ' + goal + '</span></div><div class="mi-bar"><i style="width:' + goalPct + '%"></i></div></div>';
      html += '<div class="mi-objective"><div class="top"><b>Complete ' + p.weeklyGoal + ' tests this week</b><span>' + stats.weekTests + ' / ' + p.weeklyGoal + '</span></div><div class="mi-bar is-brass"><i style="width:' + weekPct + '%"></i></div></div>';
      html += '<div class="mi-objective"><div class="top"><b>Keep your daily streak alive</b><span>' + plural(stats.streak, 'day') + '</span></div><div class="mi-bar"><i style="width:' + (stats.streak > 0 ? 100 : 0) + '%"></i></div></div>';
      html += '</div></section>';

      html += '<section class="mi-card mi-pad" aria-labelledby="miBadgeTitle"><div class="mi-card-head"><div><h3 id="miBadgeTitle">Achievements</h3><p>' + earnedCount + ' of ' + BADGES.length + ' earned.</p></div><a class="mi-btn mi-btn-ghost mi-btn-sm" href="#/analytics">All</a></div><div class="mi-badges-row">' + BADGES.slice(0, 6).map(function (b) { var on = !!badgeStore[b.id]; return '<span class="mi-badge-chip' + (on ? '' : ' locked') + '" title="' + esc(b.desc) + '"><i>' + ico(b.icon) + '</i>' + esc(b.name) + '</span>'; }).join('') + '</div></section>';
      html += '</div></div>';

      APP.innerHTML = html;
      animateCountUps();
    }).catch(function () { renderIndexError(); });
  }
  function statCard(k, v, d, cls) { return '<div class="mi-stat ' + (cls || '') + '"><span class="k">' + esc(k) + '</span><span class="v">' + v + '</span>' + (d ? '<span class="d">' + esc(d) + '</span>' : '') + '</div>'; }
  function totalQuestions() { var n = 0; if (!DATA.index) return 0; Object.keys(DATA.index).forEach(function (k) { n += DATA.index[k].total || 0; }); return n; }
  function totalTopics() { var n = 0; if (!DATA.index) return 0; Object.keys(DATA.index).forEach(function (k) { n += (DATA.index[k].sections || []).length; }); return n; }
  function animateCountUps() {
    if (reduceMotion()) { $$('[data-countup]').forEach(function (el) { el.textContent = el.getAttribute('data-countup'); }); return; }
    $$('[data-countup]').forEach(function (el) { var target = parseInt(el.getAttribute('data-countup'), 10) || 0; var start = performance.now(); var dur = 900; function step(now) { var p = Math.min(1, (now - start) / dur); var e = 1 - Math.pow(1 - p, 3); el.textContent = Math.round(e * target); if (p < 1) requestAnimationFrame(step); } requestAnimationFrame(step); });
    $$('[data-ring-off]').forEach(function (el) { var off = el.getAttribute('data-ring-off'); requestAnimationFrame(function () { el.style.strokeDashoffset = off; }); });
  }
  function renderIndexError() {
    APP.innerHTML = '<div class="mi-empty" style="margin-top:30px"><div class="mi-empty-art">' + ico('alert') + '</div><h3>We could not load the topic index</h3><p>Check your connection and try again. The topic bank lives at <code>data/topic-index.json</code>.</p><button type="button" class="mi-btn mi-btn-primary" data-action="retry-index">Retry</button></div>';
  }

  /* ======================================================================
     8 · EXPLORE / EXAM UNIVERSE
     ====================================================================== */
  function renderExplore() {
    getIndex().then(function () {
      var keys = Object.keys(DATA.index);
      var cats = {}; keys.forEach(function (k) { var c = examMeta(k).cat; cats[c] = (cats[c] || 0) + 1; });
      var q = state.explore.q.trim().toLowerCase(); var cat = state.explore.cat;
      var filtered = keys.filter(function (k) { if (cat !== 'all' && examMeta(k).cat !== cat) return false; if (q && (DATA.index[k].name + ' ' + k).toLowerCase().indexOf(q) === -1) return false; return true; }).sort(function (a, b) { return DATA.index[b].total - DATA.index[a].total; });
      var topicHits = [];
      if (q.length >= 2) { keys.forEach(function (k) { (DATA.index[k].sections || []).forEach(function (s) { if ((s.name + ' ' + DATA.index[k].name).toLowerCase().indexOf(q) !== -1) topicHits.push({ exam: k, examName: DATA.index[k].name, topic: s.name, count: s.count }); }); }); topicHits.sort(function (a, b) { return b.count - a.count; }); topicHits = topicHits.slice(0, 24); }
      var stats = computeStats();
      var html = '<div class="mi-page-head mi-fade"><div><span class="mi-eyebrow">Examination universe</span><h1 class="mi-display">Choose your <em>arena</em>.</h1><p class="mi-lede" style="margin-top:8px">' + keys.length + ' examinations · ' + totalTopics() + ' topics · ' + fmtNum(totalQuestions()) + ' questions in the live bank. Every number is read from the same topic index the tests use.</p></div></div>';
      html += '<div class="mi-toolbar"><div class="mi-searchfield" style="flex:1 1 300px">' + ico('search') + '<label class="sr-only" for="miExploreSearch">Search exams and topics</label><input id="miExploreSearch" class="mi-input" type="search" placeholder="Search exams or topics — e.g. Polity, Calculus, Reasoning…" value="' + esc(state.explore.q) + '" autocomplete="off" data-input="explore-search"></div></div>';
      html += '<div class="mi-chips" style="margin-bottom:16px" role="group" aria-label="Filter by category"><button type="button" class="mi-chip" data-action="explore-cat" data-cat="all" aria-pressed="' + (cat === 'all' ? 'true' : 'false') + '">All <span class="n">' + keys.length + '</span></button>' + Object.keys(CATS_ORDER).filter(function (c) { return cats[c]; }).map(function (c) { return '<button type="button" class="mi-chip" data-action="explore-cat" data-cat="' + esc(c) + '" aria-pressed="' + (cat === c ? 'true' : 'false') + '"><span style="width:7px;height:7px;border-radius:50%;background:' + CAT_META[c].color + '"></span>' + esc(c) + ' <span class="n">' + cats[c] + '</span></button>'; }).join('') + '</div>';
      if (topicHits.length) html += '<section class="mi-card mi-pad" style="margin-bottom:16px"><div class="mi-section-head"><h2>Matching topics</h2><span class="mi-muted mi-small">' + topicHits.length + ' shown</span></div><div class="mi-topic-results">' + topicHits.map(function (t) { return '<a class="mi-topic-result" href="#/configure" data-action="quick-config" data-exam="' + esc(t.exam) + '" data-topic="' + esc(t.topic) + '" data-count="10"><span class="mi-tag">' + esc(t.examName) + '</span><div style="flex:1;min-width:0"><b>' + esc(t.topic) + '</b><span>' + plural(t.count, 'question') + '</span></div><span class="mi-muted">Start →</span></a>'; }).join('') + '</div></section>';
      html += '<div class="mi-section-head"><h2>' + (cat === 'all' ? 'All examinations' : cat) + '</h2><span class="mi-muted mi-small">' + filtered.length + ' shown</span></div>';
      if (filtered.length) {
        html += '<div class="mi-exam-grid">' + filtered.map(function (k) {
          var e = DATA.index[k]; var exStat = stats.exams[k]; var attemptedTopics = 0; (e.sections || []).forEach(function (s) { if (stats.topics[k + '|' + s.name]) attemptedTopics++; });
          var prog = e.sections.length ? Math.round(attemptedTopics / e.sections.length * 100) : 0;
          return '<a class="mi-exam-card mi-fade" href="#/exam/' + encodeURIComponent(k) + '" style="--ex:' + catColor(k) + '"><span class="arrow">' + ico('arrow') + '</span><span class="cat">' + esc(examMeta(k).cat) + '</span><h3>' + esc(e.name) + '</h3><span class="counts">' + e.sections.length + ' topics · ' + fmtNum(e.total) + ' questions</span><div class="progress"><div class="mi-bar is-thin"><i style="width:' + prog + '%"></i></div><div class="foot"><span>' + (attemptedTopics ? attemptedTopics + ' of ' + e.sections.length + ' topics practised' : 'Not started yet') + '</span>' + (exStat ? '<span class="mi-tag good">' + exStat.accuracy + '% accuracy</span>' : '<span>' + e.sections.length + ' topics</span>') + '</div></div></a>';
        }).join('') + '</div>';
      } else html += '<div class="mi-empty"><div class="mi-empty-art">' + ico('search') + '</div><h3>No exams match “' + esc(state.explore.q) + '”</h3><p>Try a different exam name or clear the search.</p><button type="button" class="mi-btn mi-btn-ghost" data-action="explore-clear">Clear search</button></div>';
      APP.innerHTML = html;
      var inp = $('#miExploreSearch'); if (inp) { inp.addEventListener('input', debounce(function () { state.explore.q = inp.value; renderExplore(); var i2 = $('#miExploreSearch'); if (i2) { i2.focus(); try { i2.setSelectionRange(i2.value.length, i2.value.length); } catch (e) {} } }, 160)); }
    }).catch(renderIndexError);
  }
  var CATS_ORDER = { 'Civil Services': 1, 'Staff Selection': 2, 'Banking': 3, 'Railways': 4, 'Engineering': 5, 'Medical': 6, 'Defence & Law': 7, 'Core Subjects': 8 };
  function debounce(fn, ms) { var t; return function () { var a = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, a); }, ms); }; }

  /* ---------- exam detail ---------- */
  function renderExamDetail(key) {
    getIndex().then(function () {
      if (!DATA.index[key]) { go('#/explore'); return; }
      var e = DATA.index[key]; var stats = computeStats(); var st = stats.exams[key];
      var q = (state.examDetail.q || '').trim().toLowerCase();
      var selected = state.examDetail.selected || {};
      var patchedBy = function () { return EXAM_META[key] || {}; };
      var topics = (e.sections || []).filter(function (s) { return !q || (s.name || '').toLowerCase().indexOf(q) !== -1; });
      var selCount = Object.keys(selected).filter(function (t) { return selected[t]; }).length;
      var html = '<a class="mi-backlink" href="#/explore">' + ico('chevronLeft') + ' All examinations</a>';
      html += '<section class="mi-exam-hero mi-fade"><div class="mi-card mi-exam-hero-main"><div class="mi-row"><span class="mi-tag" style="color:' + catColor(key) + ';border-color:currentColor">' + esc(examMeta(key).cat) + '</span><span class="mi-mono mi-muted" style="letter-spacing:.08em">' + esc(key) + '</span></div><h1 class="mi-display" style="font-size:clamp(2rem,3.8vw,3rem)">' + esc(e.name) + '</h1><p class="mi-lede">' + e.sections.length + ' topics · ' + fmtNum(e.total) + ' practice questions available in the live bank. Select a topic to set up a test, or tick several topics to build a mixed test across them.</p><div class="mi-row"><a class="mi-btn mi-btn-primary" href="#/configure" data-action="quick-config" data-exam="' + esc(key) + '" data-topics-all="1" data-count="10">' + ico('layers') + ' Mixed test across all topics</a><button type="button" class="mi-btn mi-btn-ghost" data-action="exam-weak">' + ico('target') + ' Weak-topic practice</button></div></div>';
      html += '<div class="mi-card mi-exam-hero-side"><div class="mi-eyebrow" style="margin-bottom:2px">Your record here</div><div class="mi-row"><span>Tests taken</span><b>' + (st ? st.tests : 0) + '</b></div><div class="mi-row"><span>Questions practised</span><b>' + (st ? fmtNum(st.total) : 0) + '</b></div><div class="mi-row"><span>Accuracy</span><b>' + (st ? st.accuracy + '%' : '—') + '</b></div><div class="mi-row"><span>Best score</span><b>' + (st ? st.best + '%' : '—') + '</b></div><div class="mi-row"><span>Study time</span><b>' + (st && st.time ? fmtMins(st.time) : '—') + '</b></div></div></section>';
      html += '<div class="mi-toolbar"><div class="mi-searchfield" style="flex:1 1 260px">' + ico('search') + '<label class="sr-only" for="miTopicSearch">Search topics in ' + esc(e.name) + '</label><input id="miTopicSearch" class="mi-input" type="search" placeholder="Search ' + esc(e.name) + ' topics…" value="' + esc(state.examDetail.q || '') + '" data-input="topic-search" autocomplete="off"></div><span class="mi-muted mi-small">Tick topics for a mixed test, or open one to configure it.</span></div>';
      html += '<div class="mi-topic-list">';
      if (topics.length) topics.forEach(function (s) {
        var ts = stats.topics[key + '|' + s.name]; var acc = ts ? ts.accuracy : null; var practised = ts && ts.total > 0;
        var tag = !practised ? '<span class="mi-tag">Not started</span>' : acc >= 80 ? '<span class="mi-tag good">Strong · ' + acc + '%</span>' : acc >= 55 ? '<span class="mi-tag info">Developing · ' + acc + '%</span>' : '<span class="mi-tag bad">Needs work · ' + acc + '%</span>';
        var pctBar = practised ? acc : 0;
        html += '<div class="mi-topic-row' + (selected[s.name] ? ' selected' : '') + '"><input type="checkbox" class="mi-check" id="chk-' + esc(key + '-' + hash(s.name)) + '" data-change="topic-select" data-topic="' + esc(s.name) + '" ' + (selected[s.name] ? 'checked' : '') + ' aria-label="Select ' + esc(s.name) + ' for a mixed test"><div class="mi-topic-main"><div class="title"><b>' + esc(s.name) + '</b>' + tag + '</div><div class="meta"><span>' + plural(s.count, 'question') + '</span>' + (practised ? '<span>' + ts.correct + ' correct of ' + ts.total + ' attempted</span>' : '<span>Not attempted yet</span>') + '</div><div class="mi-bar is-thin" aria-hidden="true"><i style="width:' + pctBar + '%"></i></div></div><div class="mi-topic-actions"><button type="button" class="mi-btn mi-btn-ghost mi-btn-sm" data-action="quick-config" data-exam="' + esc(key) + '" data-topic="' + esc(s.name) + '" data-count="5">Quick 5</button><button type="button" class="mi-btn mi-btn-primary mi-btn-sm" data-action="quick-config" data-exam="' + esc(key) + '" data-topic="' + esc(s.name) + '" data-count="' + Math.min(10, s.count) + '">Practice</button></div></div>';
      }); else html += '<div class="mi-empty"><p>No topics match that search.</p></div>';
      html += '</div>';
      if (selCount) html += '<div class="mi-multi-bar"><b>' + plural(selCount, 'topic') + ' selected</b><span class="mi-muted mi-small">Questions will be drawn from the selected topics and mixed together.</span><div class="mi-row" style="margin-left:auto"><button type="button" class="mi-btn mi-btn-ghost mi-btn-sm" data-action="exam-clear-selection">Clear</button><button type="button" class="mi-btn mi-btn-primary mi-btn-sm" data-action="exam-mix-selected">' + ico('layers') + ' Build mixed test</button></div></div>';
      APP.innerHTML = html;
      var inp = $('#miTopicSearch'); if (inp) inp.addEventListener('input', debounce(function () { state.examDetail.q = inp.value; renderExamDetail(key); var i2 = $('#miTopicSearch'); if (i2) { i2.focus(); try { i2.setSelectionRange(i2.value.length, i2.value.length); } catch (e) {} } }, 150));
    }).catch(renderIndexError);
  }

  /* ======================================================================
     9 · CONFIGURE
     ====================================================================== */
  function defaultCfg(ctx, requestedCount) {
    var count = requestedCount || prefs.defaultCount || 10;
    return { count: count, timed: !!prefs.timed, minutes: 0, negative: !!prefs.negative, instantFeedback: !!prefs.instantFeedback, randomQ: prefs.randomQ !== false, randomOpt: prefs.randomOpt !== false, sequential: !!prefs.sequential, requested: requestedCount || null };
  }
  function startCtxFor(exam, topics, requestedCount) {
    state.configCtx = { source: 'exam', exam: exam, topics: topics.slice() };
    saveCtx(state.configCtx); state.cfg = defaultCfg(state.configCtx, requestedCount); go('#/configure');
  }
  function poolCtx(pool, title) {
    var exams = {}; var topics = {};
    pool.forEach(function (q) { if (q.ex && q.ex !== 'practice') exams[q.ex] = 1; if (q.s) topics[q.s] = 1; });
    var exKeys = Object.keys(exams); var exKey = exKeys.length === 1 ? exKeys[0] : 'practice';
    var exName = exKeys.length === 1 && DATA.index && DATA.index[exKey] ? DATA.index[exKey].name : 'Mixed practice';
    state.configCtx = { source: 'pool', pool: pool, exam: exKey, examName: exName, topics: Object.keys(topics), title: title || 'Targeted practice' };
    saveCtx(state.configCtx); state.cfg = defaultCfg(state.configCtx, Math.min(prefs.defaultCount || 10, pool.length || 10)); state.cfg.instantFeedback = true; go('#/configure');
  }
  function configurePool() {
    var ctx = state.configCtx; if (!ctx) return null;
    if (ctx.source === 'pool') return ctx.pool || [];
    if (!DATA.payload[ctx.exam]) return null;
    return poolFromExam(ctx.exam, ctx.topics || []);
  }
  function renderConfigure() {
    var ctx = state.configCtx || getCtx(); state.configCtx = ctx;
    if (!ctx || !ctx.source) { go('#/explore'); return; }
    if (!state.cfg) state.cfg = defaultCfg(ctx, ctx.requested || null);
    var needLoad = ctx.source === 'exam' && !DATA.payload[ctx.exam];
    if (needLoad) {
      APP.innerHTML = '<a class="mi-backlink" href="#/exam/' + encodeURIComponent(ctx.exam) + '">' + ico('chevronLeft') + ' Back</a><div class="mi-config-grid"><div class="mi-config-main"><div class="mi-card mi-pad"><div class="mi-skeleton" style="height:22px;width:40%;margin-bottom:12px"></div><div class="mi-skeleton" style="height:60px;margin-bottom:10px"></div><div class="mi-skeleton" style="height:44px;width:70%"></div></div></div><div class="mi-card mi-summary"><div class="mi-skeleton" style="height:20px;width:50%"></div><div class="mi-skeleton" style="height:14px"></div><div class="mi-skeleton" style="height:14px"></div><div class="mi-skeleton" style="height:14px;width:70%"></div></div></div>';
      getExamData(ctx.exam).then(function () { if (state.view === 'configure') renderConfigure(); }).catch(function () { APP.innerHTML = '<div class="mi-empty"><div class="mi-empty-art">' + ico('alert') + '</div><h3>Could not load this exam’s questions</h3><p>Check your connection and try again — the bank lives in <code>data/topics/' + esc(ctx.exam) + '.json</code>.</p><button type="button" class="mi-btn mi-btn-primary" data-action="retry-config">Retry</button><button type="button" class="mi-btn mi-btn-ghost" data-action="go-explore">Choose another exam</button></div>'; });
      return;
    }
    var pool = configurePool(); var avail = pool.length;
    if (!avail) { APP.innerHTML = '<div class="mi-empty" style="margin-top:30px"><div class="mi-empty-art">' + ico('info') + '</div><h3>No questions available for this selection</h3><p>The selected topic has no questions in the live bank right now. Try another topic.</p><button type="button" class="mi-btn mi-btn-primary" data-action="go-explore">Browse examinations</button></div>'; return; }
    var cfg = state.cfg; var count = clamp(cfg.count, 1, avail); cfg.count = count;
    if (!cfg.minutes) cfg.minutes = Math.max(1, Math.ceil(count * (prefs.minutesPerQ || 1)));
    var names = ctx.source === 'pool' ? (ctx.title || 'Targeted practice') : (ctx.topics.length === 1 ? ctx.topics[0] : ctx.topics.length + ' topics · mixed');
    var examName = ctx.source === 'pool' ? ctx.examName : ((DATA.index[ctx.exam] || {}).name || ctx.exam);
    var presets = [['5', 'Quick'], ['10', 'Standard'], ['15', 'Practice'], ['20', 'Extended']];
    var html = '<a class="mi-backlink" href="' + (ctx.source === 'pool' ? '#/review' : '#/exam/' + encodeURIComponent(ctx.exam)) + '">' + ico('chevronLeft') + ' Back</a>';
    html += '<div class="mi-page-head mi-fade"><div><span class="mi-eyebrow">Test setup</span><h1 class="mi-display" style="font-size:clamp(1.9rem,3.4vw,2.8rem)">Shape your <em>micro-test</em>.</h1><p class="mi-lede" style="margin-top:8px">' + esc(examName) + ' · ' + esc(names) + ' · <b>' + fmtNum(avail) + '</b> questions available.</p></div></div>';
    html += '<div class="mi-config-grid"><div class="mi-config-main">';
    /* length */
    html += '<section class="mi-card mi-config-card"><h3>How many questions?</h3><p class="sub">Pick a preset or enter any number up to ' + fmtNum(avail) + '.</p><div class="mi-preset-grid">' + presets.map(function (p) { var n = parseInt(p[0], 10); var dis = n > avail; return '<button type="button" class="mi-preset" data-action="cfg-count" data-count="' + n + '" aria-pressed="' + (!cfg.requested && cfg.count === n ? 'true' : 'false') + '" ' + (dis ? 'disabled' : '') + '><span class="n">' + n + '</span><span class="l">' + p[1] + '</span></button>'; }).join('') + '</div><div class="mi-row" style="margin-top:12px"><label class="mi-label" for="miCustomCount" style="margin:0">Custom count</label><input id="miCustomCount" class="mi-input" type="number" min="1" max="' + avail + '" value="' + (cfg.requested ? cfg.count : '') + '" placeholder="e.g. ' + Math.min(7, avail) + '" style="width:120px" data-input="cfg-count-input" aria-describedby="miCountHint"><span class="mi-muted mi-small" id="miCountHint">' + (avail < 5 ? 'Only ' + avail + ' questions available in this selection.' : 'Between 1 and ' + fmtNum(avail) + ' questions.') + '</span></div></section>';
    /* time */
    html += '<section class="mi-card mi-config-card"><h3>Timing</h3><p class="sub">A timer adds exam-like pressure; untimed mode still records how long you take.</p>';
    html += '<div class="mi-toggle-row"><div><b>Timed mode</b><span>' + (cfg.timed ? 'Countdown timer with pause and auto-submit at zero.' : 'No countdown — finish when you are ready.') + '</span></div><button type="button" class="mi-switch" role="switch" aria-checked="' + (cfg.timed ? 'true' : 'false') + '" aria-label="Timed mode" data-action="cfg-toggle" data-key="timed"></button></div>';
    html += '<div class="mi-row" style="margin-top:12px;gap:14px" id="miMinutesRow"' + (cfg.timed ? '' : ' hidden') + '><span class="mi-label" style="margin:0">Duration</span><div class="mi-stepper"><button type="button" data-action="cfg-mins" data-dir="-1" aria-label="Decrease minutes">−</button><input type="number" id="miMinutes" min="1" max="300" value="' + cfg.minutes + '" aria-label="Test duration in minutes" data-change="cfg-mins-input"><button type="button" data-action="cfg-mins" data-dir="1" aria-label="Increase minutes">+</button></div><span class="mi-muted mi-small">minutes · about ' + (cfg.minutes * 60 / Math.max(1, cfg.count)).toFixed(0) + 's per question</span><button type="button" class="mi-linkbtn mi-small" data-action="cfg-mins-suggest" style="margin-left:auto">Suggest ' + Math.max(1, Math.ceil(cfg.count * (prefs.minutesPerQ || 1))) + ' min</button></div></section>';
    /* evaluation */
    html += '<section class="mi-card mi-config-card"><h3>Feedback, marking &amp; order</h3><p class="sub">These options are applied by the test engine on this device.</p>';
    html += '<div class="mi-toggle-row"><div><b>Negative marking (−0.25 per wrong answer)</b><span>Unanswered questions score 0. Maximum marks equal the number of questions.</span></div><button type="button" class="mi-switch" role="switch" aria-checked="' + (cfg.negative ? 'true' : 'false') + '" aria-label="Negative marking" data-action="cfg-toggle" data-key="negative"></button></div>';
    html += '<div class="fieldset" style="margin-top:12px"><span class="mi-label" style="display:block;margin-bottom:6px">Feedback timing</span><div class="mi-radio-cards"><label class="mi-radio-card"><input type="radio" name="miFeedback" value="instant" data-change="cfg-radio" ' + (cfg.instantFeedback ? 'checked' : '') + '><span><b>Instant feedback</b><span>Lock each answer and see the correct option, worked solution and Research Team method immediately.</span></span></label><label class="mi-radio-card"><input type="radio" name="miFeedback" value="end" data-change="cfg-radio" ' + (!cfg.instantFeedback ? 'checked' : '') + '><span><b>Exam mode</b><span>Answer freely, change responses, and review everything only after submitting.</span></span></label></div></div>';
    html += '<div class="mi-toggle-row" style="margin-top:8px"><div><b>Shuffle question order</b><span>Draw questions randomly from the available pool.</span></div><button type="button" class="mi-switch" role="switch" aria-checked="' + (cfg.randomQ ? 'true' : 'false') + '" aria-label="Shuffle questions" data-action="cfg-toggle" data-key="randomQ"></button></div>';
    html += '<div class="mi-toggle-row"><div><b>Shuffle answer options</b><span>Present A–D in a different order for every question.</span></div><button type="button" class="mi-switch" role="switch" aria-checked="' + (cfg.randomOpt ? 'true' : 'false') + '" aria-label="Shuffle options" data-action="cfg-toggle" data-key="randomOpt"></button></div>';
    html += '<div class="fieldset" style="margin-top:8px"><span class="mi-label" style="display:block;margin-bottom:6px">Question navigation</span><div class="mi-segmented" role="group" aria-label="Navigation mode"><button type="button" data-action="cfg-seq" data-val="0" aria-pressed="' + (!cfg.sequential ? 'true' : 'false') + '">Free navigation</button><button type="button" data-action="cfg-seq" data-val="1" aria-pressed="' + (cfg.sequential ? 'true' : 'false') + '">Sequential only</button></div><p class="mi-muted mi-small" style="margin-top:6px">' + (cfg.sequential ? 'Move forward one question at a time; you can revisit earlier questions but not jump ahead.' : 'Jump to any question at any time from the question palette.') + '</p></div>';
    html += '</section>';
    html += '<div class="mi-note">' + ico('info') + '<div><b>Honest limits:</b> difficulty levels, AI-generated explanations and per-option AI reasoning are not connected to this question bank yet. Every test shows the verified solution text and the Research Team method where the bank provides one.</div></div>';
    html += '</div>';
    /* summary */
    html += '<aside class="mi-card mi-summary" id="miSummary" aria-label="Test summary">' + summaryHTML(ctx, cfg, avail, examName, names) + '</aside></div>';
    APP.innerHTML = html;
    bindConfigureInputs();
  }
  function summaryHTML(ctx, cfg, avail, examName, names) {
    var count = clamp(cfg.count, 1, avail); var maxMarks = count; var mins = cfg.timed ? Math.max(1, cfg.minutes) : null;
    var fb = cfg.instantFeedback ? 'Instant feedback' : 'Exam mode (review after submit)';
    return '<span class="mi-eyebrow">Summary</span><h3>Ready when you are.</h3><div class="mi-summary-row"><span>Exam</span><b>' + esc(examName) + '</b></div><div class="mi-summary-row"><span>Topics</span><b>' + esc(names) + '</b></div><div class="mi-summary-row"><span>Questions</span><b>' + count + ' of ' + fmtNum(avail) + ' available</b></div><div class="mi-summary-row"><span>Time</span><b>' + (cfg.timed ? mins + ' minutes (timed)' : 'Untimed') + '</b></div><div class="mi-summary-row"><span>Marks</span><b>' + maxMarks + ' max' + (cfg.negative ? ' · −0.25 per wrong' : ' · no negative marking') + '</b></div><div class="mi-summary-row"><span>Feedback</span><b>' + esc(fb) + '</b></div><div class="mi-summary-row"><span>Order</span><b>' + (cfg.randomQ ? 'Shuffled' : 'Bank order') + ' · ' + (cfg.randomOpt ? 'options shuffled' : 'options as banked') + '</b></div><div class="mi-summary-row"><span>Navigation</span><b>' + (cfg.sequential ? 'Sequential' : 'Free') + '</b></div><div class="mi-summary-row total"><span>Begin</span><b>' + count + ' Q</b></div><button type="button" class="mi-btn mi-btn-primary mi-btn-lg mi-btn-block" id="miBeginBtn" data-action="begin-test">' + ico('play') + ' Begin test</button><p class="mi-muted mi-small" style="text-align:center">Progress is saved automatically in this browser. You can pause a timed test or resume after a refresh.</p>';
  }
  function refreshConfigSummary() {
    var ctx = state.configCtx; var pool = configurePool(); if (!ctx || !pool) return;
    var avail = pool.length; var cfg = state.cfg; cfg.count = clamp(cfg.count, 1, avail);
    var names = ctx.source === 'pool' ? (ctx.title || 'Targeted practice') : (ctx.topics.length === 1 ? ctx.topics[0] : ctx.topics.length + ' topics · mixed');
    var examName = ctx.source === 'pool' ? ctx.examName : ((DATA.index[ctx.exam] || {}).name || ctx.exam);
    var sm = $('#miSummary'); if (sm) sm.innerHTML = summaryHTML(ctx, cfg, avail, examName, names);
    $$('.mi-preset').forEach(function (b) { b.setAttribute('aria-pressed', (!cfg.requested && cfg.count === parseInt(b.getAttribute('data-count'), 10)) ? 'true' : 'false'); });
    var mr = $('#miMinutesRow'); if (mr) mr.hidden = !cfg.timed;
    var mi = $('#miMinutes'); if (mi && document.activeElement !== mi) mi.value = cfg.minutes;
    $$('.mi-switch').forEach(function (b) { var k = b.getAttribute('data-key'); if (k) b.setAttribute('aria-checked', cfg[k] ? 'true' : 'false'); });
    $$('.mi-segmented [data-action="cfg-seq"]').forEach(function (b) { b.setAttribute('aria-pressed', (String(cfg.sequential ? '1' : '0') === b.getAttribute('data-val')) ? 'true' : 'false'); });
  }
  function bindConfigureInputs() {
    var ci = $('#miCustomCount'); if (ci) ci.addEventListener('input', function () { var v = parseInt(ci.value, 10); var pool = configurePool() || []; if (isFinite(v) && v >= 1) { state.cfg.count = clamp(v, 1, pool.length); state.cfg.requested = true; refreshConfigSummary(); } });
    var mi = $('#miMinutes'); if (mi) mi.addEventListener('change', function () { var v = parseInt(mi.value, 10); state.cfg.minutes = clamp(isFinite(v) ? v : 1, 1, 300); refreshConfigSummary(); });
  }

  /* ======================================================================
     10 · TEST ENGINE
     ====================================================================== */
  function createSession(pool, ctx, cfg) {
    var avail = pool.length; var count = clamp(cfg.count || avail, 1, avail);
    var items = pool.slice();
    if (cfg.randomQ) shuffle(items); items = items.slice(0, count);
    if (cfg.randomOpt) { items = items.map(function (it) { var c = Object.assign({}, it); var opts = c.o.slice(); var order = shuffle(opts.map(function (_, i) { return i; })); c.o = order.map(function (i) { return opts[i]; }); c.a = order.indexOf(c.a); return c; }); }
    var examKey = ctx.source === 'pool' ? (ctx.exam || 'practice') : ctx.exam;
    var examName = ctx.source === 'pool' ? (ctx.examName || 'Mixed practice') : ((DATA.index[ctx.exam] || {}).name || ctx.exam);
    var topicLabel = ctx.source === 'pool' ? (ctx.title || 'Targeted practice') : (ctx.topics.length === 1 ? ctx.topics[0] : ctx.topics.slice(0, 3).join(' + ') + (ctx.topics.length > 3 ? ' +' + (ctx.topics.length - 3) : ''));
    var durationSec = cfg.timed ? Math.max(10, Math.round(cfg.minutes * 60)) : 0;
    return {
      id: uid(), v: 2, source: ctx.source, exam: examKey, examName: examName, topics: (ctx.topics || []).slice(), topicLabel: topicLabel,
      config: { count: count, timed: !!cfg.timed, minutes: cfg.timed ? cfg.minutes : 0, durationSec: durationSec, negative: !!cfg.negative, instantFeedback: !!cfg.instantFeedback, randomQ: !!cfg.randomQ, randomOpt: !!cfg.randomOpt, sequential: !!cfg.sequential },
      questions: items, answers: {}, locked: {}, marks: {}, bookmarks: {}, notes: {}, confidence: {}, qTimes: {}, visits: { 0: true }, current: 0, maxVisited: 0,
      startedAt: new Date().toISOString(), baseElapsed: 0, runStartedAt: Date.now(), elapsedSec: 0, remainingSec: cfg.timed ? durationSec : null, paused: false, submitted: false
    };
  }
  function liveElapsed(s) { if (!s) return 0; return (s.baseElapsed || 0) + (s.runStartedAt ? Math.max(0, (Date.now() - s.runStartedAt) / 1000) : 0); }
  function startTimer() {
    stopTimer(); if (!state.session) return;
    state.timerId = setInterval(tick, 1000); tick();
  }
  function stopTimer() { if (state.timerId) { clearInterval(state.timerId); state.timerId = null; } }
  function accrueTime() {
    var s = state.session; if (!s) return; var el = Math.min(liveElapsed(s), s.config.timed ? s.config.durationSec : 1e9); if (typeof s._lastElapsed !== 'number') s._lastElapsed = 0; var d = Math.max(0, el - s._lastElapsed); if (d > 0) { s.qTimes[s.current] = (s.qTimes[s.current] || 0) + d; } s._lastElapsed = el;
  }
  function tick() {
    var s = state.session; if (!s || state.view !== 'test') return;
    if (s.paused) { updateTimerDom(0); return; }
    var el = liveElapsed(s); if (s.config.timed && el >= s.config.durationSec) { el = s.config.durationSec; }
    var delta = Math.max(0, el - (s._lastElapsed || 0)); if (delta > 0) { s.qTimes[s.current] = (s.qTimes[s.current] || 0) + delta; s._lastElapsed = el; }
    s.elapsedSec = el; if (s.config.timed) s.remainingSec = Math.max(0, s.config.durationSec - el);
    updateTimerDom(s.config.timed ? s.remainingSec : el);
    if (s.config.timed) {
      var rem = s.remainingSec;
      if (rem <= 60 && !state.tickWarned.w60) { state.tickWarned.w60 = true; toast('One minute remaining'); }
      if (rem <= 30 && !state.tickWarned.w30) { state.tickWarned.w30 = true; toast('Thirty seconds remaining'); }
      if (rem <= 0) { finishTest('timeout'); return; }
    }
    if (!state._saveTick) state._saveTick = 1; state._saveTick++; if (state._saveTick % 3 === 0) { s._lastElapsed = undefined; saveSession(); }
  }
  function updateTimerDom(val) {
    var s = state.session; var t = $('#miTimer'); if (!t || !s) return;
    var txt = fmtClock(Math.floor(val));
    t.querySelector('.tval').textContent = txt;
    t.classList.toggle('warn', s.config.timed && val <= 60 && val > 30);
    t.classList.toggle('danger', s.config.timed && val <= 30);
    var lbl = t.querySelector('.tlbl'); if (lbl) lbl.textContent = s.config.timed ? 'remaining' : 'elapsed';
  }
  function renderTestView() {
    var s = state.session || getSession(); state.session = s;
    if (!s) { go('#/dashboard'); return; }
    if (typeof s._lastElapsed !== 'number') s._lastElapsed = Math.min(s.elapsedSec || 0, s.config.timed ? s.config.durationSec : 1e9);
    if (s.submitted) { clearSession(); go('#/dashboard'); return; }
    /* on fresh load / re-entry, resume the clock from saved elapsed */
    if ((state.view === 'test') && !state._testMounted) {
      s.baseElapsed = Math.min(s.elapsedSec || s.baseElapsed || 0, s.config.timed ? s.config.durationSec : 1e9);
      if (!s.paused) s.runStartedAt = Date.now(); else s.runStartedAt = null;
      s._lastElapsed = s.baseElapsed; state._testMounted = true;
    }
    state.tickWarned = {};
    var html = testHTML(s);
    APP.innerHTML = html;
    startTimer();
    if (state.noteOpen) openNoteBoxInTest();
  }
  function testProgressPct(s) { var total = s.questions.length || 1; return Math.round(((s.current + 1) / total) * 100); }
  function testHTML(s) {
    var cur = s.current; var q = s.questions[cur]; var cfg = s.config;
    var counts = testCounts(s);
    var html = '<h1 class="sr-only">Test in progress — ' + esc(s.examName) + ', ' + esc(s.topicLabel) + '</h1>';
    html += '<div class="mi-test-top"><div class="mi-test-title"><b>' + esc(s.examName) + '</b><span>' + esc(s.topicLabel) + ' · ' + (cfg.instantFeedback ? 'Instant feedback' : 'Exam mode') + (cfg.negative ? ' · −0.25 negative' : '') + '</span></div><div class="mi-test-ctrls">';
    html += '<span class="mi-timer' + (cfg.timed && s.remainingSec <= 60 ? (s.remainingSec <= 30 ? ' danger' : ' warn') : '') + '" id="miTimer" role="timer" aria-live="off"><span class="mi-icon">' + ico('clock') + '</span><span class="tval">' + fmtClock(cfg.timed ? Math.max(0, (s.remainingSec != null ? s.remainingSec : cfg.durationSec)) : (s.elapsedSec || 0)) + '</span><span class="tlbl mi-muted">' + (cfg.timed ? 'remaining' : 'elapsed') + '</span></span>';
    if (cfg.timed) html += '<button type="button" class="mi-btn mi-btn-ghost mi-btn-sm" data-action="pause-test">' + ico(s.paused ? 'play' : 'pause') + ' ' + (s.paused ? 'Resume' : 'Pause') + '</button>';
    html += '<button type="button" class="mi-btn mi-btn-ghost mi-btn-sm" data-action="exit-test">Save &amp; exit</button></div></div>';
    html += '<div class="mi-test-progress" role="progressbar" aria-label="Test progress" aria-valuemin="0" aria-valuemax="' + s.questions.length + '" aria-valuenow="' + (cur + 1) + '"><i style="width:' + testProgressPct(s) + '%"></i></div>';
    if (s.paused) {
      html += '<div class="mi-card mi-pause mi-fade"><div class="mi-empty-art" style="width:64px;height:64px">' + ico('pause') + '</div><h2>Test paused</h2><p>The countdown is frozen and your answers are saved. Take a breath — resume when you are ready.</p><div class="mi-row" style="justify-content:center"><button type="button" class="mi-btn mi-btn-primary mi-btn-lg" data-action="pause-test">' + ico('play') + ' Resume test</button><button type="button" class="mi-btn mi-btn-ghost mi-btn-lg" data-action="exit-test">Save &amp; exit</button></div></div>';
      return html;
    }
    html += '<div class="mi-test-grid"><div class="mi-test-main"><div id="miQCardWrap">' + questionCardHTML(s) + '</div></div>' + overviewHTML(s, counts) + '</div>';
    html += '<div class="mi-test-bottombar"><button type="button" class="mi-btn mi-btn-ghost" data-action="prev-q" ' + (s.current === 0 ? 'disabled' : '') + ' aria-label="Previous question">' + ico('chevronLeft') + ' Prev</button><button type="button" class="mi-btn mi-btn-ghost mi-btn-sm" data-action="open-palette">' + ico('grid') + ' <span>Palette · ' + (cur + 1) + '/' + s.questions.length + '</span></button><button type="button" class="mi-btn mi-btn-primary" data-action="next-q" ' + (s.current === s.questions.length - 1 ? 'disabled' : '') + '>Next ' + ico('chevronRight') + '</button></div>';
    return html;
  }
  function testCounts(s) {
    var ans = 0, marked = 0; s.questions.forEach(function (_, i) { if (s.answers[i] !== undefined) ans++; if (s.marks[i]) marked++; });
    return { answered: ans, unanswered: s.questions.length - ans, marked: marked };
  }
  function questionCardHTML(s) {
    var i = s.current; var q = s.questions[i]; var chosen = s.answers[i]; var locked = s.config.instantFeedback && !!s.locked[i]; var isMarked = !!s.marks[i]; var isBook = !!s.bookmarks[i]; var conf = s.confidence[i] || '';
    var html = '<article class="mi-card mi-qcard mi-fade" id="miQCard" aria-labelledby="miQText">';
    html += '<div class="mi-qmeta"><span class="qno">Question ' + (i + 1) + ' of ' + s.questions.length + '</span>' + (q.s ? '<span class="mi-tag">' + esc(q.s) + '</span>' : '') + '<span class="mi-tag">' + (s.config.negative ? '−0.25 wrong' : '+1 per correct') + '</span><span class="mi-spacer"></span><div class="mi-qtools">';
    html += '<button type="button" class="mi-toolbtn' + (isMarked ? ' marked' : '') + '" data-action="toggle-mark" aria-pressed="' + (isMarked ? 'true' : 'false') + '" aria-label="' + (isMarked ? 'Remove mark from review' : 'Mark for review') + '">' + ico('flag') + ' <span class="lbl">' + (isMarked ? 'Marked' : 'Mark for review') + '</span></button>';
    html += '<button type="button" class="mi-toolbtn bm' + (isBook ? ' marked' : '') + '" data-action="toggle-bookmark-q" aria-pressed="' + (isBook ? 'true' : 'false') + '" aria-label="' + (isBook ? 'Remove question from saved' : 'Save question') + '">' + ico('bookmark') + ' <span class="lbl">' + (isBook ? 'Saved' : 'Save') + '</span></button>';
    html += '<button type="button" class="mi-toolbtn" data-action="toggle-note" aria-pressed="' + (state.noteOpen ? 'true' : 'false') + '" aria-label="' + (state.noteOpen ? 'Close question note' : 'Open question note') + '">' + ico('note') + ' <span class="lbl">Note</span></button>';
    html += '</div></div>';
    if (q.img) html += '<div class="mi-qimg"><img src="' + esc(q.img) + '" alt="Question diagram" loading="lazy"></div>';
    if (q.table && q.table.headers) html += '<div class="mi-table-wrap"><table class="mi-qtable"><thead><tr>' + q.table.headers.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' + q.table.rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
    if (q.chart) html += chartFromData(q.chart);
    html += '<p class="mi-qtext" id="miQText">' + esc(q.q) + '</p>';
    html += '<div class="mi-opts" role="group" aria-label="Answer options">' + q.o.map(function (opt, oi) {
      var cls = 'mi-opt'; var disabled = '';
      if (locked) { disabled = 'disabled'; if (oi === q.a) cls += ' correct'; else if (oi === chosen) cls += ' wrong'; else cls += ' dim'; }
      else if (chosen === oi) cls += ' selected';
      var markIcon = (locked && oi === q.a) ? ico('check') : (locked && oi === chosen && oi !== q.a) ? ico('x') : '';
      return '<button type="button" class="' + cls + '" data-action="select-opt" data-idx="' + oi + '" ' + disabled + ' aria-pressed="' + (chosen === oi ? 'true' : 'false') + '"><span class="key">' + 'ABCDEFGH'[oi] + '</span><span class="txt">' + esc(opt) + '</span><span class="mark">' + markIcon + '</span></button>';
    }).join('') + '</div>';
    /* explanation / feedback */
    if (s.config.instantFeedback && locked) html += explanationHTML(q, chosen === q.a ? 'correct' : 'wrong');
    /* note box */
    if (state.noteOpen) html += '<div class="mi-note-box" id="miNoteBox"><label class="mi-field"><span class="mi-label">Your note for this question (saved privately in this browser)</span><textarea class="mi-textarea" id="miQNote" placeholder="Write a thought, formula or reminder…" data-input="q-note">' + esc(s.notes[i] || '') + '</textarea></label><div class="mi-row"><button type="button" class="mi-btn mi-btn-ghost mi-btn-sm" data-action="save-note">Save note</button><button type="button" class="mi-btn mi-btn-quiet mi-btn-sm" data-action="toggle-note">Close</button></div></div>';
    /* footer actions */
    html += '<div class="mi-qactions">';
    html += '<button type="button" class="mi-btn mi-btn-ghost" data-action="prev-q" ' + (i === 0 ? 'disabled' : '') + '>' + ico('chevronLeft') + ' Previous</button>';
    if (!locked && chosen !== undefined) html += '<button type="button" class="mi-btn mi-btn-quiet mi-btn-sm" data-action="clear-answer">Clear response</button>';
    html += '<label class="mi-confidence"><span class="sr-only">Confidence for this question</span><select class="mi-select" data-change="confidence" aria-label="Confidence level"><option value="">Confidence…</option><option value="low"' + (conf === 'low' ? ' selected' : '') + '>Low</option><option value="med"' + (conf === 'med' ? ' selected' : '') + '>Medium</option><option value="high"' + (conf === 'high' ? ' selected' : '') + '>High</option></select></label>';
    html += '<span class="mi-spacer"></span>';
    html += '<button type="button" class="mi-btn mi-btn-primary" data-action="next-q" ' + (i === s.questions.length - 1 ? 'disabled' : '') + '>Next ' + ico('chevronRight') + '</button>';
    html += '<button type="button" class="mi-btn mi-btn-brass" data-action="submit-test">' + ico('check') + ' Submit test</button>';
    html += '</div></article>';
    return html;
  }
  function explanationHTML(q, verdict) {
    var correctText = q.o[q.a] || '';
    var html = '<section class="mi-explain" aria-live="polite"><div class="mi-explain-head"><span class="verdict ' + (verdict === 'correct' ? 'ok' : 'no') + '">' + ico(verdict === 'correct' ? 'check' : 'x') + (verdict === 'correct' ? 'Correct' : 'Incorrect') + '</span><span class="mi-muted mi-small">Correct answer: <b style="color:var(--ink)">' + 'ABCDEFGH'[q.a] + '. ' + esc(correctText) + '</b></span></div>';
    var hasSol = !!(q.sol || q.xsol);
    if (q.sol) html += '<div class="mi-sol-block"><h4>' + ico('book') + ' Worked solution</h4>' + fmtRich(q.sol) + '</div>';
    if (q.xsol) html += '<div class="mi-sol-block"><h4>' + ico('sparkles') + ' Step-by-step method</h4>' + fmtRich(q.xsol) + '</div>';
    if (q.meth) html += '<div class="mi-sol-block mi-method"><h4>' + ico('sparkles') + ' Research Team method <span class="secs">· ' + esc(q.meth.name) + (q.meth.seconds ? ' · ~' + q.meth.seconds + 's' : '') + '</span></h4><ol>' + q.meth.steps.map(function (st) { return '<li>' + esc(st) + '</li>'; }).join('') + '</ol></div>';
    if (!hasSol && !q.meth) html += '<div class="mi-sol-block"><h4>' + ico('book') + ' Answer</h4><span class="mi-sol-line">The verified solution text for this question is not available in the bank. The correct option is ' + 'ABCDEFGH'[q.a] + ' — ' + esc(correctText) + '.</span></div>';
    html += '<div class="mi-explain-foot"><span>Option-by-option AI explanations are not connected to this bank yet. Solutions above are the bank’s own verified text.</span><a class="mi-linkbtn mi-small" href="/ask.html" target="_blank" rel="noopener">Search Ask Vlymbooq for this concept ↗</a></div></section>';
    return html;
  }
  function chartFromData(chart) {
    try {
      var labels = chart.labels || []; var sets = (chart.datasets || []); if (!labels.length || !sets.length) return '';
      var vals = sets[0].data || []; var max = Math.max.apply(null, vals.concat([1])); var W = 420, H = 140, pad = 26, bw = (W - pad * 2) / Math.max(1, labels.length) * .6; var bars = '';
      vals.forEach(function (v, i) { var x = pad + i * ((W - pad * 2) / Math.max(1, labels.length)) + 6; var h = (v / max) * (H - 46); bars += '<rect x="' + x.toFixed(1) + '" y="' + (H - 26 - h).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="2" fill="var(--brand-bg)"/><text x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 12) + '" text-anchor="middle" font-size="7.5" fill="var(--muted)" font-family="IBM Plex Mono, monospace">' + esc(String(labels[i]).slice(0, 8)) + '</text>'; });
      return '<div class="mi-qimg" style="padding:10px"><svg viewBox="0 0 ' + W + ' ' + H + '" class="mi-chart-svg" role="img" aria-label="Question chart"><title>Chart: ' + esc(sets[0].label || 'Data') + '</title>' + bars + '</svg></div>';
    } catch (e) { return ''; }
  }
  function overviewHTML(s, counts) {
    var total = s.questions.length;
    var html = '<aside class="mi-card mi-overview" aria-label="Test overview"><div class="mi-card-head" style="margin-bottom:0"><h3>Overview</h3><span class="mi-mono mi-muted">' + (s.current + 1) + ' / ' + total + '</span></div>';
    html += '<div class="mi-ov-stats"><div class="mi-ov-stat"><span><span class="dot" style="background:var(--brand-bg)"></span>Answered</span><b>' + counts.answered + '</b></div><div class="mi-ov-stat"><span>Unanswered</span><b>' + counts.unanswered + '</b></div><div class="mi-ov-stat"><span><span class="dot" style="background:var(--brass-bg)"></span>Marked</span><b>' + counts.marked + '</b></div><div class="mi-ov-stat"><span>Remaining</span><b>' + (total - counts.answered) + '</b></div></div>';
    html += '<div class="mi-palette" role="group" aria-label="Question palette">' + s.questions.map(function (_, i) { var ans = s.answers[i] !== undefined, mk = !!s.marks[i]; var cls = 'mi-pal-btn' + (ans ? ' answered' : '') + (mk ? ' marked' : '') + (i === s.current ? ' current' : ''); var dis = s.config.sequential && i > s.maxVisited && i !== s.current; return '<button type="button" class="' + cls + '" data-action="goto-q" data-idx="' + i + '" ' + (dis ? 'disabled' : '') + ' aria-label="Question ' + (i + 1) + (ans ? ', answered' : ', unanswered') + (mk ? ', marked for review' : '') + (i === s.current ? ', current' : '') + '" aria-current="' + (i === s.current ? 'true' : 'false') + '">' + (i + 1) + '</button>'; }).join('') + '</div>';
    html += '<div class="mi-legend"><span><i class="ans"></i>Answered</span><span><i class="mrk"></i>Marked</span><span><i></i>Unanswered</span></div>';
    html += '<button type="button" class="mi-btn mi-btn-brass mi-btn-block" data-action="submit-test">' + ico('check') + ' Submit test</button>';
    html += '<p class="mi-keyhint"><kbd>A</kbd>–<kbd>' + 'ABCDEFGH'[Math.max(0, (s.questions[s.current].o || []).length - 1)] + '</kbd> or <kbd>1</kbd>–<kbd>' + (s.questions[s.current].o || []).length + '</kbd> choose · <kbd>←</kbd><kbd>→</kbd> navigate · <kbd>M</kbd> mark · <kbd>B</kbd> save · <kbd>Enter</kbd> next · <kbd>Esc</kbd> close dialogs</p>';
    html += '</aside>';
    return html;
  }
  function updateOverview() {
    var s = state.session; if (!s) return; var ov = $('.mi-overview'); if (ov) { var tmp = document.createElement('div'); tmp.innerHTML = overviewHTML(s, testCounts(s)); ov.replaceWith(tmp.firstElementChild); }
    var pb = $('.mi-test-progress'); if (pb) pb.querySelector('i').style.width = testProgressPct(s) + '%';
    var pbbtn = $('.mi-test-bottombar [data-action="open-palette"] span'); if (pbbtn) pbbtn.textContent = 'Palette · ' + (s.current + 1) + '/' + s.questions.length;
  }
  function renderQuestionOnly(focusSel) {
    var wrap = $('#miQCardWrap'); if (!wrap || !state.session) return;
    wrap.innerHTML = questionCardHTML(state.session); updateOverview();
    if (focusSel) { var f = $(focusSel); if (f) { try { f.focus({ preventScroll: true }); } catch (e) {} } }
  }
  function setCurrent(idx) {
    var s = state.session; if (!s) return; var n = s.questions.length;
    if (idx < 0 || idx >= n) return;
    if (s.config.sequential && idx > s.current + 1) { toast('Sequential mode: move forward one question at a time'); return; }
    accrueTime(); saveSessionNow(); s.current = idx; s.visits[idx] = true; s.maxVisited = Math.max(s.maxVisited || 0, idx); state.noteOpen = false; saveSessionNow();
    renderTestView(); var qc = $('#miQCard'); if (qc) { try { qc.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' }); } catch (e) {} }
    var first = $('#miQCard .mi-opt:not(:disabled)'); if (first) { try { first.focus({ preventScroll: true }); } catch (e) {} }
  }
  function saveSessionNow() { var s = state.session; if (!s) return; s.elapsedSec = Math.min(liveElapsed(s), s.config.timed ? s.config.durationSec : 1e9); saveSession(); }
  function selectOption(idx) {
    var s = state.session; if (!s) return; var i = s.current; var q = s.questions[i]; if (idx < 0 || idx >= q.o.length) return;
    if (s.config.instantFeedback && s.locked[i]) return;
    s.answers[i] = idx;
    if (s.config.instantFeedback) { s.locked[i] = true; }
    saveSessionNow(); renderQuestionOnly('#miQCard .mi-opt[data-idx="' + idx + '"]');
    if (s.config.instantFeedback) { var ex = $('#miQCard .mi-explain'); if (ex) { try { ex.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' }); } catch (e) {} } }
  }
  function clearAnswer() { var s = state.session; if (!s) return; var i = s.current; if (s.config.instantFeedback && s.locked[i]) return; delete s.answers[i]; saveSessionNow(); renderQuestionOnly('#miQCard .mi-opt'); }
  function toggleMark() { var s = state.session; if (!s) return; var i = s.current; if (s.marks[i]) delete s.marks[i]; else s.marks[i] = true; saveSessionNow(); renderQuestionOnly('#miQCard [data-action="toggle-mark"]'); }
  function updateBookmarkStore(item, on) {
    var key = questionKey(item); var arr = getSaved(); var idx = arr.findIndex(function (x) { return questionKey(x) === key; });
    if (on) { if (idx === -1) arr.unshift(Object.assign({}, item, { savedAt: new Date().toISOString() })); saveSaved(arr); }
    else if (idx !== -1) { arr.splice(idx, 1); saveSaved(arr); }
  }
  function toggleBookmarkQ() { var s = state.session; if (!s) return; var i = s.current; var on = !s.bookmarks[i]; if (on) s.bookmarks[i] = true; else delete s.bookmarks[i]; updateBookmarkStore(s.questions[i], on); saveSessionNow(); toast(on ? 'Question saved to your vault' : 'Removed from saved questions'); renderQuestionOnly('#miQCard [data-action="toggle-bookmark-q"]'); }
  function toggleNote() { state.noteOpen = !state.noteOpen; renderQuestionOnly('#miQCard [data-action="toggle-note"]'); if (state.noteOpen) { var ta = $('#miQNote'); if (ta) { try { ta.focus(); } catch (e) {} } } }
  function saveCurrentNote(val) { var s = state.session; if (!s) return; var i = s.current; var v = String(val || '').trim(); if (v) s.notes[i] = v; else delete s.notes[i]; saveSessionNow(); syncNotesToStore(); }
  function pauseToggle() { var s = state.session; if (!s || !s.config.timed) return; if (s.paused) { s.paused = false; s.runStartedAt = Date.now(); s._lastElapsed = Math.min(s.baseElapsed, s.config.durationSec); syncNotesToStore(); saveSessionNow(); renderTestView(); } else { accrueTime(); s.baseElapsed = Math.min(liveElapsed(s), s.config.durationSec); s.paused = true; s.runStartedAt = null; s._lastElapsed = s.baseElapsed; syncNotesToStore(); saveSessionNow(); stopTimer(); renderTestView(); } }
  function syncNotesToStore() {
    var s = state.session; if (!s) return; var notes = getNotes();
    Object.keys(s.notes || {}).forEach(function (i) { var q = s.questions[i]; if (!q) return; var v = String(s.notes[i] || '').trim(); if (!v) return; var key = questionKey(q); var ex = notes.find(function (x) { return questionKey(x) === key; }); if (ex) { ex.note = v; ex.updated = new Date().toISOString(); } else notes.unshift(Object.assign({}, q, { note: v, updated: new Date().toISOString() })); });
    saveNotes(notes);
  }
  function exitTest() {
    var s = state.session; if (!s) return;
    accrueTime(); syncNotesToStore(); saveSessionNow();
    var ans = Object.keys(s.answers || {}).length;
    confirmDialog({ title: 'Save and exit?', sub: 'Your progress is stored in this browser.', body: '<p class="mi-small mi-muted">' + ans + ' of ' + s.questions.length + ' questions answered. Resume any time from the dashboard — the test stays saved until you submit or discard it.</p>', okText: 'Save & exit', cancelText: 'Keep going', onOk: function () { savePrefs({}); go('#/dashboard'); } });
  }
  function discardSession() { confirmDialog({ title: 'Discard this test?', sub: 'Saved answers for this attempt will be removed.', body: '<p class="mi-small mi-muted">This cannot be undone. Completed attempts are not affected.</p>', okText: 'Discard test', danger: true, cancelText: 'Keep test', onOk: function () { stopTimer(); clearSession(); state._testMounted = false; toast('In-progress test discarded'); render(); } }); }
  function openPaletteModal() {
    var s = state.session; if (!s) return; var counts = testCounts(s);
    var body = '<div class="mi-ov-stats" style="grid-template-columns:repeat(4,minmax(0,1fr))"><div class="mi-confirm-stat"><b>' + counts.answered + '</b><span>Answered</span></div><div class="mi-confirm-stat"><b>' + counts.unanswered + '</b><span>Unanswered</span></div><div class="mi-confirm-stat"><b>' + counts.marked + '</b><span>Marked</span></div><div class="mi-confirm-stat"><b>' + (s.questions.length - counts.answered) + '</b><span>Remaining</span></div></div><div class="mi-palette" style="margin-top:12px;grid-template-columns:repeat(auto-fill,minmax(46px,1fr))">' + s.questions.map(function (_, i) { var ans = s.answers[i] !== undefined, mk = !!s.marks[i]; var cls = 'mi-pal-btn' + (ans ? ' answered' : '') + (mk ? ' marked' : '') + (i === s.current ? ' current' : ''); var dis = s.config.sequential && i > s.maxVisited && i !== s.current; return '<button type="button" class="' + cls + '" data-action="modal-goto" data-idx="' + i + '" ' + (dis ? 'disabled' : '') + ' aria-label="Question ' + (i + 1) + (ans ? ', answered' : ', unanswered') + (mk ? ', marked' : '') + '">' + (i + 1) + '</button>'; }).join('') + '</div><div class="mi-legend" style="margin-top:10px"><span><i class="ans"></i>Answered</span><span><i class="mrk"></i>Marked</span><span><i></i>Unanswered</span></div>';
    openModal('<div class="mi-modal-head"><div><h2 id="miModalTitle">Question palette</h2><p>Jump to any question' + (s.config.sequential ? ' you have already reached.' : '.') + '</p></div><button type="button" class="mi-iconbtn" data-action="close-modal" aria-label="Close palette">' + ico('close') + '</button></div><div class="mi-modal-body">' + body + '</div><div class="mi-modal-foot"><button type="button" class="mi-btn mi-btn-ghost" data-action="close-modal">Close</button><button type="button" class="mi-btn mi-btn-brass" data-action="submit-test">Submit test</button></div>');
  }
  function openSubmitModal() {
    var s = state.session; if (!s) return; var c = testCounts(s); var el = Math.min(liveElapsed(s), s.config.timed ? s.config.durationSec : 1e9);
    var body = '<div class="mi-confirm-stats"><div class="mi-confirm-stat"><b>' + c.answered + '</b><span>Answered</span></div><div class="mi-confirm-stat"><b>' + c.unanswered + '</b><span>Unanswered</span></div><div class="mi-confirm-stat"><b>' + c.marked + '</b><span>Marked</span></div></div><p class="mi-small mi-muted">' + (c.unanswered ? 'You still have ' + plural(c.unanswered, 'unanswered question') + '. Unanswered questions score zero.' : 'All questions have a response.') + ' Time used: ' + fmtClock(el) + '. Once submitted you will see your full results dashboard and question-by-question review.</p>';
    openModal('<div class="mi-modal-head"><div><h2 id="miModalTitle">Submit this test?</h2><p>' + esc(s.examName) + ' · ' + esc(s.topicLabel) + '</p></div><button type="button" class="mi-iconbtn" data-action="close-modal" aria-label="Close dialog">' + ico('close') + '</button></div><div class="mi-modal-body">' + body + '</div><div class="mi-modal-foot"><button type="button" class="mi-btn mi-btn-ghost" data-action="close-modal">Keep reviewing</button><button type="button" class="mi-btn mi-btn-primary" id="miSubmitConfirm" data-action="confirm-submit">' + ico('check') + ' Submit test</button></div>', { initialFocus: '[data-action="close-modal"].mi-btn' });
  }
  function finishTest(reason) {
    var s = state.session; if (!s || state.finishing || s.submitted) return; state.finishing = true;
    if (reason === 'timeout') { /* auto-submit */ }
    accrueTime(); syncNotesToStore(); stopTimer();
    var totalQ = s.questions.length; var correct = 0, wrong = 0, unanswered = 0, answered = 0; var qTimeSum = 0;
    var qs = s.questions.map(function (q, i) {
      var chosen = s.answers[i] !== undefined ? s.answers[i] : null; var isCorrect = chosen !== null && chosen === q.a; var t = Math.round(s.qTimes[i] || 0); qTimeSum += t;
      if (chosen === null) unanswered++; else { answered++; if (isCorrect) correct++; else wrong++; }
      var out = { id: q.id, q: q.q, o: q.o, a: q.a, c: chosen, s: q.s || '', t: t };
      if (s.marks[i]) out.b = 1; if (s.notes[i]) out.n = s.notes[i]; if (s.confidence[i]) out.cf = s.confidence[i];
      if (q.sol) out.sol = q.sol; if (q.xsol) out.xsol = q.xsol; if (q.meth) out.meth = q.meth; if (q.img) out.img = q.img; if (q.table) out.table = q.table; if (q.chart) out.chart = q.chart;
      return out;
    });
    var penalty = s.config.negative ? 0.25 : 0; var score = Math.max(0, correct - wrong * penalty); if (s.config.negative) score = correct - wrong * penalty; /* allow negative? keep true score */
    score = s.config.negative ? Math.round((correct - wrong * 0.25) * 100) / 100 : correct;
    var pct = totalQ ? Math.round(correct / totalQ * 100) : 0; var accuracy = answered ? Math.round(correct / answered * 100) : 0;
    var timeTakenSec = Math.round(Math.min(liveElapsed(s), s.config.timed ? s.config.durationSec : 1e9));
    var topicsBreak = {};
    qs.forEach(function (q) { var t = q.s || s.topicLabel || 'General'; if (!topicsBreak[t]) topicsBreak[t] = { topic: t, total: 0, correct: 0 }; topicsBreak[t].total++; if (q.c === q.a) topicsBreak[t].correct++; });
    var classification = pct >= 85 ? 'Mastery' : pct >= 70 ? 'Strong' : pct >= 50 ? 'Developing' : 'Foundation';
    var classificationText = pct >= 85 ? 'Excellent command in this attempt — keep the edge with spaced revision and longer tests.' : pct >= 70 ? 'A strong attempt. Tighten the few misses and try a longer set or negative-marking mode.' : pct >= 50 ? 'The foundation is forming. Review the explanations below, then retake or practise the incorrect ones.' : 'This topic needs another pass. Study the worked solutions, then retry a shorter set to build confidence.';
    var nowIso = new Date().toISOString();
    var attempt = {
      id: s.id, v: 2, exam: s.exam, examName: s.examName, topics: s.topics, topicLabel: s.topicLabel, source: s.source,
      config: s.config, startedAt: s.startedAt, finishedAt: nowIso, timeTakenSec: timeTakenSec, avgSecPerQ: totalQ ? Math.round(timeTakenSec / totalQ) : 0,
      total: totalQ, answered: answered, correct: correct, wrong: wrong, unanswered: unanswered, score: score, maxScore: totalQ, negative: !!s.config.negative,
      pct: pct, accuracy: accuracy, classification: classification, classificationText: classificationText, topicsBreakdown: topicsBreak, questions: qs, reason: reason || 'manual'
    };
    /* mistake notebook sync */
    var mistakes = getMistakes(); var cleared = 0;
    qs.forEach(function (q) {
      var key = questionKey({ ex: s.exam, s: q.s, id: q.id }); var idx = mistakes.findIndex(function (m) { return questionKey(m) === key; });
      if (q.c === null || q.c !== q.a) {
        var base = { q: q.q, o: q.o, a: q.a, id: q.id, ex: s.exam, s: q.s || s.topicLabel, sol: q.sol, xsol: q.xsol, meth: q.meth, lastChosen: q.c };
        if (idx >= 0) { mistakes[idx].times = (mistakes[idx].times || 1) + 1; mistakes[idx].lastSeen = nowIso; mistakes[idx].lastChosen = q.c; } else { mistakes.unshift(Object.assign(base, { times: 1, firstSeen: nowIso, lastSeen: nowIso })); }
      } else if (idx >= 0) { mistakes.splice(idx, 1); cleared++; }
    });
    saveMistakes(mistakes);
    /* saved questions referenced in this test stay as-is */
    saveAttempt(attempt); appendLegacyResult(attempt);
    var fresh = evaluateNewBadges({ cleared: cleared });
    var prevBest = Math.max.apply(null, [0].concat(getAttempts().slice(1).map(function (a) { return a.pct || 0; })));
    var isPersonalBest = pct > prevBest && totalQ >= 5;
    clearSession(); state._testMounted = false; state.finishing = false; state.noteOpen = false; delete s._lastElapsed;
    state.celebrate = { badges: fresh, cleared: cleared, personalBest: isPersonalBest };
    state.results = { id: attempt.id, filter: 'all' };
    closeModal(true);
    if (location.hash === '#/results/' + attempt.id || state.view === 'results') { render(); } else { go('#/results/' + encodeURIComponent(attempt.id)); }
  }

  /* ======================================================================
     11 · RESULTS DASHBOARD
     ====================================================================== */
  function renderResultsView(id) {
    var attempts = getAttempts(); var att = null;
    if (id) att = attempts.find(function (a) { return a.id === id; }); else att = attempts[0] || null;
    if (!att) { state.results.id = null; APP.innerHTML = '<div class="mi-empty" style="margin-top:30px"><div class="mi-empty-art">' + ico('chart') + '</div><h3>No result to show yet</h3><p>Complete a micro-test and your full results dashboard will appear here.</p><a class="mi-btn mi-btn-primary" href="#/explore">Start a micro-test</a></div>'; return; }
    state.results.id = att.id;
    var qs = att.questions || []; var filter = state.results.filter || 'all';
    var celebrate = state.celebrate;
    var html = '<a class="mi-backlink" href="#/dashboard">' + ico('chevronLeft') + ' Dashboard</a>';
    if (celebrate && (celebrate.badges.length || celebrate.personalBest)) {
      var msgs = []; if (celebrate.personalBest) msgs.push('New personal best: ' + att.pct + '%'); if (celebrate.badges.length) msgs.push('Badge unlocked: ' + celebrate.badges.map(function (id) { var b = BADGES.find(function (x) { return x.id === id; }); return b ? b.name : id; }).join(', ')); if (celebrate.cleared) msgs.push(celebrate.cleared + ' mistake' + (celebrate.cleared === 1 ? '' : 's') + ' cleared');
      html += '<div class="mi-celebrate mi-fade">' + ico('trophy') + '<div><b>' + esc(msgs.join(' · ')) + '</b><br><span class="mi-small mi-muted">Saved to your local achievements.</span></div></div>';
    }
    html += '<section class="mi-card mi-result-hero mi-fade"><div>' + scoreRingSVG(att.pct) + '</div><div class="mi-result-meta"><span class="mi-eyebrow">' + esc(att.examName) + ' · ' + esc(att.topicLabel) + '</span><h1>' + esc(att.classification) + ' attempt.</h1><p class="sub">' + esc(fmtDateTime(att.finishedAt)) + ' · ' + plural(att.total, 'question') + ' · ' + (att.config && att.config.timed ? 'timed ' + att.config.minutes + ' min' : 'untimed') + ' · ' + (att.negative ? 'negative marking −0.25' : 'no negative marking') + '</p><div class="mi-row"><span class="mi-tag ' + (att.pct >= 70 ? 'good' : att.pct >= 50 ? 'warn' : 'bad') + '">' + esc(att.classification) + '</span><span class="mi-tag">' + att.correct + ' correct</span><span class="mi-tag">' + att.wrong + ' wrong</span><span class="mi-tag">' + att.unanswered + ' unanswered</span><span class="mi-tag brass">' + esc(att.classificationText) + '</span></div></div></section>';
    html += '<div class="mi-result-actions">' + '<button type="button" class="mi-btn mi-btn-primary" data-action="retake" data-id="' + esc(att.id) + '">' + ico('redo') + ' Retake test</button>';
    if (att.wrong > 0) html += '<button type="button" class="mi-btn mi-btn-ghost" data-action="practice-filtered" data-id="' + esc(att.id) + '" data-filter="wrong">' + ico('target') + ' Practice incorrect (' + att.wrong + ')</button>';
    if (att.unanswered > 0) html += '<button type="button" class="mi-btn mi-btn-ghost" data-action="practice-filtered" data-id="' + esc(att.id) + '" data-filter="unanswered">' + ico('target') + ' Practice unanswered (' + att.unanswered + ')</button>';
    html += '<button type="button" class="mi-btn mi-btn-ghost" data-action="try-another" data-exam="' + esc(att.exam) + '">' + ico('compass') + ' Try another topic</button>';
    html += '<button type="button" class="mi-btn mi-btn-ghost" data-action="share-result" data-id="' + esc(att.id) + '">' + ico('share') + ' Share summary</button>';
    html += '<button type="button" class="mi-btn mi-btn-ghost" data-action="print-result">' + ico('print') + ' Save as PDF / Print</button></div>';
    /* stat grid */
    html += '<div class="mi-stat-grid">' + statCard('Score', fmtScore(att.score) + '<small>/' + att.maxScore + '</small>', att.negative ? 'Negative marking applied' : '1 mark per correct answer') + statCard('Accuracy', att.answered ? att.accuracy + '<small>%</small>' : '—', 'Correct ÷ answered (' + att.answered + ')', 'good') + statCard('Correct', String(att.correct), 'of ' + att.total + ' questions', 'good') + statCard('Incorrect', String(att.wrong), 'answered wrongly', att.wrong ? 'bad' : '') + statCard('Unanswered', String(att.unanswered), 'left blank', att.unanswered ? 'warn' : '') + statCard('Time taken', fmtClock(att.timeTakenSec), att.avgSecPerQ + 's average / question') + '</div>';
    /* charts */
    var typeBreak = Object.keys(att.topicsBreakdown || {}).map(function (k) { return att.topicsBreakdown[k]; });
    var maxT = 1; qs.forEach(function (q) { if ((q.t || 0) > maxT) maxT = q.t || 0; });
    var slowest = qs.map(function (q, i) { return { i: i, t: q.t || 0, correct: q.c === q.a, snip: q.q.slice(0, 34) }; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 6);
    html += '<div class="mi-chart-grid"><section class="mi-card mi-chart-card"><div class="mi-card-head"><div><h3>Answer breakdown</h3><p>Every question accounted for.</p></div></div><div class="mi-donut-wrap">' + donutSVG(att.correct, att.wrong, att.unanswered) + '<div style="flex:1;min-width:150px"><div class="mi-chart-legend" style="flex-direction:column;gap:7px;margin-top:0"><span><i class="mi-dot good"></i>Correct <b>' + att.correct + '</b></span><span><i class="mi-dot bad"></i>Incorrect <b>' + att.wrong + '</b></span><span><i class="mi-dot mid"></i>Unanswered <b>' + att.unanswered + '</b></span></div><p class="mi-muted mi-small" style="margin-top:10px">Study classification is a simple accuracy band for guidance — it is not an official score or rank.</p></div></div></section>';
    html += '<section class="mi-card mi-chart-card"><div class="mi-card-head"><div><h3>Topic mastery estimate</h3><p>From this attempt’s questions only.</p></div></div>' + barsH(typeBreak.map(function (t) { var acc = t.total ? Math.round(t.correct / t.total * 100) : 0; return { label: t.topic, pct: acc, value: t.correct + '/' + t.total + ' · ' + acc + '%', sub: 'Estimated mastery ' + acc + '% · based on ' + plural(t.total, 'question') }; }), {}) + '<p class="mi-muted mi-small" style="margin-top:10px">With only a few questions per topic, treat this as a signal, not a precise measure. Difficulty-wise analysis is unavailable because the bank does not tag difficulty yet.</p></section></div>';
    html += '<section class="mi-card mi-chart-card" style="margin-bottom:16px"><div class="mi-card-head"><div><h3>Time per question</h3><p>Slowest questions first — check whether the time went into thinking or hesitation.</p></div></div>' + (att.timeTakenSec ? barsH(slowest.map(function (s) { return { label: 'Q' + (s.i + 1) + ' · ' + s.snip + (s.snip.length >= 34 ? '…' : ''), pct: Math.round(s.t / maxT * 100), value: fmtClock(s.t), color: s.correct ? 'var(--brand-bg)' : 'var(--bad)' }; }), {}) : '<p class="mi-muted mi-small">Time data is captured when a test runs in this browser.</p>') + '</section>';
    /* insights */
    var insights = [];
    if (att.pct >= 85) insights.push('Strong performance: ' + att.pct + '% overall. Lock it in with a longer set or negative-marking mode.');
    else if (att.pct >= 70) insights.push('Solid attempt. Review the ' + (att.wrong + att.unanswered) + ' missed question' + ((att.wrong + att.unanswered) === 1 ? '' : 's') + ' below and retake to push past 85%.');
    else if (att.pct >= 50) insights.push('The idea is forming. Read each worked solution below, then practise the incorrect questions before retaking.');
    else insights.push('This needs another pass. Work through the solutions slowly, then retry a shorter set (5 questions) to rebuild confidence.');
    if (att.unanswered > 0) insights.push(att.unanswered + ' question' + (att.unanswered === 1 ? ' was' : 's were') + ' left unanswered. In exam mode, an educated elimination is better than a blank — unanswered questions always score zero.');
    if (att.negative && att.wrong > 0) insights.push('Negative marking was on: ' + att.wrong + ' wrong answer' + (att.wrong === 1 ? '' : 's') + ' cost ' + (att.wrong * 0.25) + ' marks. Only guess when you can eliminate options.');
    if (slowest[0] && att.avgSecPerQ && slowest[0].t > att.avgSecPerQ * 2) insights.push('Q' + (slowest[0].i + 1) + ' took ' + fmtClock(slowest[0].t) + ' — more than twice your average (' + att.avgSecPerQ + 's). Flag long questions and return to them later.');
    if (typeBreak.length > 1) { var bestT = typeBreak.slice().sort(function (a, b) { return (b.correct / b.total) - (a.correct / a.total); })[0]; var worstT = typeBreak.slice().sort(function (a, b) { return (a.correct / a.total) - (b.correct / b.total); })[0]; if (bestT.topic !== worstT.topic) insights.push('Strongest topic in this mixed test: ' + bestT.topic + ' (' + bestT.correct + '/' + bestT.total + '). Weakest: ' + worstT.topic + ' (' + worstT.correct + '/' + worstT.total + ') — start your next session there.'); }
    if (att.wrong > 0 || att.unanswered > 0) insights.push('All incorrect and unanswered questions were added to your Mistake Notebook automatically; answering them correctly in a later test clears them.');
    html += '<section class="mi-card mi-insights" aria-labelledby="miInsTitle"><div class="mi-card-head" style="margin-bottom:4px"><div><h3 id="miInsTitle">What to do next</h3><p>Generated from this attempt only.</p></div></div>' + insights.map(function (s) { return '<div class="mi-insight">' + ico('sparkles') + '<span>' + esc(s) + '</span></div>'; }).join('') + '</section>';
    /* review */
    var countsRev = { all: qs.length, wrong: att.wrong, unanswered: att.unanswered, correct: att.correct };
    html += '<section aria-labelledby="miReviewTitle" id="miReviewSection"><div class="mi-card-head" style="margin-bottom:10px"><div><h3 id="miReviewTitle">Question-by-question review</h3><p>Correct answer, worked solution and Research Team method where available.</p></div></div>';
    html += '<div class="mi-review-filters" role="group" aria-label="Filter review"><button type="button" class="mi-chip" data-action="result-filter" data-filter="all" aria-pressed="' + (filter === 'all' ? 'true' : 'false') + '">All ' + countsRev.all + '</button><button type="button" class="mi-chip" data-action="result-filter" data-filter="wrong" aria-pressed="' + (filter === 'wrong' ? 'true' : 'false') + '">Incorrect ' + countsRev.wrong + '</button><button type="button" class="mi-chip" data-action="result-filter" data-filter="unanswered" aria-pressed="' + (filter === 'unanswered' ? 'true' : 'false') + '">Unanswered ' + countsRev.unanswered + '</button><button type="button" class="mi-chip" data-action="result-filter" data-filter="correct" aria-pressed="' + (filter === 'correct' ? 'true' : 'false') + '">Correct ' + countsRev.correct + '</button><span class="mi-spacer"></span><button type="button" class="mi-btn mi-btn-ghost mi-btn-sm" data-action="toggle-all-rev">Expand all</button></div>';
    var shown = 0;
    qs.forEach(function (q, i) {
      var stateKey = q.c === null ? 'unanswered' : (q.c === q.a ? 'correct' : 'wrong');
      if (filter !== 'all' && filter !== stateKey) return; shown++;
      var qObj = { id: q.id, q: q.q, o: q.o, a: q.a, s: q.s, ex: att.exam, sol: q.sol, xsol: q.xsol, meth: q.meth };
      var savedNow = getSaved().some(function (x) { return questionKey(x) === questionKey(qObj); });
      html += '<details class="mi-rev"><summary><span class="rev-num">Q' + (i + 1) + '</span><span class="rev-status ' + (stateKey === 'correct' ? 'ok' : stateKey === 'wrong' ? 'no' : 'skip') + '">' + ico(stateKey === 'correct' ? 'check' : stateKey === 'wrong' ? 'x' : 'minus') + '</span><span class="rev-q">' + esc(q.q) + '</span><span class="rev-score">' + fmtClock(q.t || 0) + '</span>' + ico('chevron', 'rev-chev') + '</summary><div class="mi-rev-body"><div class="mi-rev-qfull">' + esc(q.q) + '</div>' + reviewOptionsHTML(q) + (stateKey === 'unanswered' ? '' : '') + explanationReviewHTML(q) + '<div class="mi-rev-time"><span>Time: ' + fmtClock(q.t || 0) + '</span>' + (q.cf ? '<span>Confidence: ' + esc(q.cf) + '</span>' : '') + (q.b ? '<span>Marked for review</span>' : '') + (q.n ? '<span>Your note: ' + esc(q.n) + '</span>' : '') + (q.s ? '<span>Topic: ' + esc(q.s) + '</span>' : '') + '</div><div class="mi-row"><button type="button" class="mi-toolbtn' + (savedNow ? ' bm' : '') + '" data-action="toggle-save-item" data-exam="' + esc(att.exam) + '" data-id="' + esc(q.id) + '" data-idx="' + i + '" data-result="' + esc(att.id) + '" aria-pressed="' + (savedNow ? 'true' : 'false') + '">' + ico('bookmark') + ' ' + (savedNow ? 'Saved' : 'Save question') + '</button><a class="mi-linkbtn mi-small" href="/ask.html" target="_blank" rel="noopener">Ask Vlymbooq ↗</a></div></div></details>';
    });
    if (!shown) html += '<div class="mi-empty"><p>No questions in this filter.</p></div>';
    html += '</section>';
    APP.innerHTML = html;
    animateCountUps();
    if (state.celebrate && (state.celebrate.badges.length || state.celebrate.personalBest || state.celebrate.cleared)) { setTimeout(confetti, 250); setTimeout(function () { state.celebrate = null; }, 400); }
  }
  function reviewOptionsHTML(q) {
    return '<div class="mi-opt-review">' + q.o.map(function (opt, oi) {
      var cls = 'row'; var who = '';
      if (oi === q.a) { cls += ' correct'; who = q.c === q.a ? 'Your answer · correct' : 'Correct answer'; }
      else if (q.c === oi) { cls += ' chosen-wrong'; who = 'Your answer'; }
      return '<div class="' + cls + '"><span class="k">' + 'ABCDEFGH'[oi] + '</span><span>' + esc(opt) + '</span><span class="who">' + who + '</span></div>';
    }).join('') + '</div>';
  }
  function explanationReviewHTML(q) {
    var html = ''; var has = q.sol || q.xsol || q.meth;
    if (q.sol) html += '<div class="mi-sol-block"><h4>' + ico('book') + ' Worked solution</h4>' + fmtRich(q.sol) + '</div>';
    if (q.xsol) html += '<div class="mi-sol-block"><h4>' + ico('sparkles') + ' Step-by-step method</h4>' + fmtRich(q.xsol) + '</div>';
    if (q.meth) html += '<div class="mi-sol-block mi-method"><h4>' + ico('sparkles') + ' Research Team method <span class="secs">· ' + esc(q.meth.name) + (q.meth.seconds ? ' · ~' + q.meth.seconds + 's' : '') + '</span></h4><ol>' + q.meth.steps.map(function (st) { return '<li>' + esc(st) + '</li>'; }).join('') + '</ol></div>';
    if (!has) html += '<div class="mi-sol-block"><h4>' + ico('book') + ' Answer</h4><span class="mi-sol-line">Correct answer: ' + 'ABCDEFGH'[q.a] + '. ' + esc(q.o[q.a] || '') + '. A separate worked solution is not present in the bank for this question yet.</span></div>';
    return html;
  }

  /* ======================================================================
     12 · ANALYTICS
     ====================================================================== */
  function renderAnalytics() {
    getIndex().then(function () {
      var range = state.analytics.range || 'all'; var hist = filteredHistory(range);
      var fullStats = computeStats();
      /* subset stats for range */
      var subset = subsetStats(range);
      var badgeStore = syncBadges(); var earnedCount = Object.keys(badgeStore).length;
      var html = '<div class="mi-page-head mi-fade"><div><span class="mi-eyebrow">Performance observatory</span><h1 class="mi-display">Patterns in your <em>practice</em>.</h1><p class="mi-lede" style="margin-top:8px">Every figure below is computed from attempts stored in this browser. Nothing is estimated or invented — when there is not enough data, the page says so.</p></div><div class="mi-range" role="group" aria-label="Time range"><button type="button" data-action="ana-range" data-range="7" aria-pressed="' + (range === '7' ? 'true' : 'false') + '">7 days</button><button type="button" data-action="ana-range" data-range="30" aria-pressed="' + (range === '30' ? 'true' : 'false') + '">30 days</button><button type="button" data-action="ana-range" data-range="all" aria-pressed="' + (range === 'all' ? 'true' : 'false') + '">All time</button></div></div>';
      if (!subset.tests) {
        html += '<div class="mi-empty" style="margin-top:20px"><div class="mi-empty-art">' + ico('chart') + '</div><h3>No attempts in this window yet</h3><p>' + (range === 'all' ? 'Complete a micro-test and your score trend, topic accuracy, study time, activity heatmap and strongest/weakest topics will appear here.' : 'Try widening the range to All time, or take a new micro-test.') + '</p><a class="mi-btn mi-btn-primary" href="#/explore">Start a micro-test</a></div>';
        APP.innerHTML = html; return;
      }
      html += '<div class="mi-stats-row">' + statCard('Tests', fmtNum(subset.tests), range === 'all' ? 'All time' : 'Last ' + range + ' days') + statCard('Questions', fmtNum(subset.questions), plural(subset.correct, 'correct')) + statCard('Accuracy', subset.accuracy + '<small>%</small>', 'Correct ÷ questions') + statCard('Average score', subset.avgPct + '<small>%</small>', 'Best ' + subset.bestPct + '%') + statCard('Study time', subset.timeSec ? fmtMins(subset.timeSec) : '—', subset.avgSecPerQ ? subset.avgSecPerQ + 's / question' : 'Timed attempts only') + statCard('Current streak', fullStats.streak + '<small>d</small>', 'Consecutive practice days') + '</div>';
      /* charts row 1 */
      var trend = hist.slice().reverse().map(function (h, i) { return { v: h.pct, label: fmtDateShort(h.date), full: h.date, hi: i === hist.length - 1 }; });
      html += '<div class="mi-chart-grid"><section class="mi-card mi-chart-card"><div class="mi-card-head"><div><h3>Score trend</h3><p>Percentage per completed test, oldest to newest.</p></div></div>' + (trend.length >= 2 ? lineChart(trend, { label: 'Score percentage trend over ' + trend.length + ' tests' }) : '<div class="mi-empty" style="padding:22px"><p>Complete at least two tests to draw a trend line. Your first attempt is plotted once a second one exists.</p></div>') + '</section>';
      /* exam-wise */
      var examRows = Object.keys(subset.exams).map(function (k) { return subset.exams[k]; }).sort(function (a, b) { return b.tests - a.tests || b.accuracy - a.accuracy; });
      html += '<section class="mi-card mi-chart-card"><div class="mi-card-head"><div><h3>Accuracy by examination</h3><p>Kept separate — scores from different exams are never combined into one rank.</p></div></div>' + barsH(examRows.slice(0, 7).map(function (e) { return { label: e.examName, pct: e.accuracy, value: e.accuracy + '% · ' + plural(e.tests, 'test'), sub: e.correct + ' of ' + fmtNum(e.total) + ' correct' + (e.time ? ' · ' + fmtMins(e.time) : '') }; }), {}) + '</section></div>';
      /* activity + topic performance */
      html += '<div class="mi-chart-grid"><section class="mi-card mi-chart-card"><div class="mi-card-head"><div><h3>Practice activity</h3><p>Last 14 days · questions practised per day.</p></div></div>' + activityBars(fullStats.activity, 14) + '<div class="mi-section-head" style="margin-top:18px"><h3 style="font-size:1.15rem">14-week heatmap</h3><span class="mi-muted mi-small">' + plural(Object.keys(fullStats.activity).filter(function (k) { return fullStats.activity[k].questions > 0; }).length, 'active day') + ' on record</span></div>' + heatmapHTML(fullStats.activity, 14) + '<div class="mi-chart-legend"><span>Less</span><span class="mi-dot" style="background:var(--surface-3);border-radius:3px"></span><span class="mi-dot" style="background:color-mix(in srgb, var(--brand-bg) 40%, var(--surface));border-radius:3px"></span><span class="mi-dot" style="background:color-mix(in srgb, var(--brand-bg) 65%, var(--surface));border-radius:3px"></span><span class="mi-dot" style="background:var(--brand-bg);border-radius:3px"></span><span>More</span></div></section>';
      /* strongest & weakest */
      var strong = subset.strongTopics.slice(0, 4), weak = subset.weakTopics.slice(0, 4);
      html += '<div class="mi-stack"><section class="mi-card mi-pad"><div class="mi-card-head"><div><h3>Strongest topics</h3><p>80%+ accuracy across at least 5 questions.</p></div></div>' + (strong.length ? strong.map(function (t) { return '<div class="mi-weak-row"><div style="min-width:0"><b>' + esc(t.topic) + '</b><span>' + esc(t.examName) + ' · ' + t.correct + '/' + t.total + ' correct</span></div><span class="mi-tag good">' + t.accuracy + '%</span><div class="mi-bar"><i style="width:' + t.accuracy + '%"></i></div></div>'; }).join('') : '<p class="mi-muted mi-small">No topic has reached the 80% threshold with 5+ questions yet. Keep practising — this list fills in automatically.</p>') + '</section>';
      html += '<section class="mi-card mi-pad"><div class="mi-card-head"><div><h3>Weakest topics</h3><p>Below 60% accuracy across at least 4 questions.</p></div></div>' + (weak.length ? weak.map(function (t) { return '<div class="mi-weak-row"><div style="min-width:0"><b>' + esc(t.topic) + '</b><span>' + esc(t.examName) + ' · ' + t.correct + '/' + t.total + ' correct</span></div><button type="button" class="mi-btn mi-btn-ghost mi-btn-sm" data-action="quick-config" data-exam="' + esc(t.exam) + '" data-topic="' + esc(t.topic) + '" data-count="10">Practice</button><div class="mi-bar is-brass"><i style="width:' + t.accuracy + '%"></i></div></div>'; }).join('') : '<p class="mi-muted mi-small">No weak topics flagged right now. A topic appears here when accuracy drops below 60% over at least 4 questions.</p>') + '</section></div></div>';
      /* exam table + completion */
      var answeredTotal = subset.answered || 0; var comp = subset.questions ? Math.round(answeredTotal / subset.questions * 100) : 0;
      html += '<div class="mi-chart-grid" style="margin-top:16px"><section class="mi-card mi-pad"><div class="mi-card-head"><div><h3>Examination record</h3><p>One row per exam — separate records, no cross-exam ranking.</p></div></div><div class="mi-table-wrap"><table class="mi-table"><thead><tr><th>Exam</th><th>Tests</th><th>Questions</th><th>Accuracy</th><th>Best</th><th>Study time</th></tr></thead><tbody>' + examRows.map(function (e) { return '<tr><td><b>' + esc(e.examName) + '</b></td><td>' + e.tests + '</td><td>' + fmtNum(e.total) + '</td><td>' + e.accuracy + '%</td><td>' + e.best + '%</td><td>' + (e.time ? fmtMins(e.time) : '—') + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
      html += '<section class="mi-card mi-pad"><div class="mi-card-head"><div><h3>Completion &amp; pace</h3><p>How thoroughly and how quickly you answer.</p></div></div><div class="mi-stack"><div><div class="mi-row" style="justify-content:space-between"><span class="mi-small">Questions answered</span><b class="mi-mono">' + comp + '%</b></div><div class="mi-bar" style="margin-top:6px"><i style="width:' + comp + '%"></i></div><p class="mi-muted mi-small" style="margin-top:5px">' + fmtNum(answeredTotal) + ' answered · ' + fmtNum(subset.unanswered) + ' left blank across all attempts.</p></div><div><div class="mi-row" style="justify-content:space-between"><span class="mi-small">Average time per question</span><b class="mi-mono">' + (subset.avgSecPerQ ? subset.avgSecPerQ + 's' : '—') + '</b></div><div class="mi-bar is-brass" style="margin-top:6px"><i style="width:' + clamp(subset.avgSecPerQ / 120 * 100, 0, 100) + '%"></i></div><p class="mi-muted mi-small" style="margin-top:5px">Measured only from attempts with recorded time. ' + (subset.avgSecPerQ > 90 ? 'Try flagging slow questions and returning to them.' : 'Pace looks comfortable for micro-tests.') + '</p></div></div></section></div>';
      /* badges */
      html += '<section class="mi-card mi-pad" style="margin-top:16px"><div class="mi-card-head"><div><h3>Achievements</h3><p>' + earnedCount + ' of ' + BADGES.length + ' unlocked · earned automatically from real activity.</p></div></div><div class="mi-badges-grid">' + BADGES.map(function (b) { var on = !!badgeStore[b.id]; var pr = 0; try { pr = clamp(Math.round((b.prog(fullStats, {}) || 0) * 100), 0, 100); } catch (e) {} return '<div class="mi-badge-card' + (on ? '' : ' locked') + '"><span class="ico">' + ico(b.icon) + '</span><div style="flex:1"><b>' + esc(b.name) + '</b><span>' + esc(b.desc) + '</span>' + (on ? '<span class="mi-tag good" style="margin-top:6px">Unlocked ' + esc(fmtDate(badgeStore[b.id])) + '</span>' : '<div class="mi-bar is-thin" style="margin-top:7px"><i style="width:' + pr + '%"></i></div>') + '</div></div>'; }).join('') + '</div></section>';
      APP.innerHTML = html;
    }).catch(renderIndexError);
  }
  function fmtDateShort(iso) { try { var d = new Date(iso); return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); } catch (e) { return ''; } }
  function subsetStats(range) {
    /* reuse computeStats shape but filtered to range */
    var cut = range === 'all' ? 0 : Date.now() - (range === '7' ? 7 : 30) * 86400000;
    var attempts = getAttempts().filter(function (a) { return !cut || new Date(a.finishedAt).getTime() >= cut; });
    var legacy = legacyResults().filter(function (r) { return !cut || new Date(r.date).getTime() >= cut; });
    var savedA = safeGet(LS.attempts, []), savedR = safeGet(LS.results, []);
    var s = { attempts: attempts, legacy: legacy, tests: 0, questions: 0, correct: 0, wrong: 0, unanswered: 0, answered: 0, timeSec: 0, pctSum: 0, bestPct: 0, topics: {}, exams: {}, activity: {} };
    function bumpTopic(topicObj, exam, examName, topic, total, correct, tests) { var k = exam + '|' + topic; if (!topicObj[k]) topicObj[k] = { key: k, exam: exam, examName: examName, topic: topic, total: 0, correct: 0, tests: 0 }; topicObj[k].total += total; topicObj[k].correct += correct; topicObj[k].tests += tests; topicObj[k].accuracy = topicObj[k].total ? Math.round(topicObj[k].correct / topicObj[k].total * 100) : 0; }
    function bumpExam(exam, examName, total, correct, pct, time) { if (!s.exams[exam]) s.exams[exam] = { exam: exam, examName: examName, tests: 0, total: 0, correct: 0, time: 0, best: 0 }; var e = s.exams[exam]; e.tests++; e.total += total; e.correct += correct; e.time += time || 0; e.best = Math.max(e.best, pct); e.accuracy = e.total ? Math.round(e.correct / e.total * 100) : 0; }
    attempts.forEach(function (a) {
      s.tests++; s.questions += a.total; s.correct += a.correct; s.wrong += a.wrong; s.unanswered += a.unanswered || 0; s.answered += a.answered != null ? a.answered : a.correct + a.wrong; s.timeSec += a.timeTakenSec || 0; s.pctSum += a.pct; s.bestPct = Math.max(s.bestPct, a.pct);
      bumpExam(a.exam, a.examName, a.total, a.correct, a.pct, a.timeTakenSec || 0);
      var by = {}; (a.questions || []).forEach(function (q) { var t = q.s || a.topicLabel || 'General'; if (!by[t]) by[t] = { total: 0, correct: 0 }; by[t].total++; if (q.c === q.a) by[t].correct++; }); Object.keys(by).forEach(function (t) { bumpTopic(s.topics, a.exam, a.examName, t, by[t].total, by[t].correct, 1); });
    });
    legacy.forEach(function (r) {
      var t = r.total || 0, c = r.correct || 0, w = r.wrong || 0, pct = r.pct != null ? r.pct : (t ? Math.round(c / t * 100) : 0);
      s.tests++; s.questions += t; s.correct += c; s.wrong += w; s.answered += c + w; s.unanswered += Math.max(0, t - c - w); s.pctSum += pct; s.bestPct = Math.max(s.bestPct, pct);
      bumpExam(r.exam, r.examName || r.exam, t, c, pct, 0); bumpTopic(s.topics, r.exam, r.examName || r.exam, r.topic || 'General', t, c, 1);
    });
    s.accuracy = s.questions ? Math.round(s.correct / s.questions * 100) : 0; s.answeredAccuracy = s.answered ? Math.round(s.correct / s.answered * 100) : 0; s.avgPct = s.tests ? Math.round(s.pctSum / s.tests) : 0; s.avgSecPerQ = s.questions && s.timeSec ? Math.round(s.timeSec / s.questions) : 0;
    s.topicList = Object.keys(s.topics).map(function (k) { return s.topics[k]; }).sort(function (a, b) { return b.total - a.total; });
    s.weakTopics = s.topicList.filter(function (t) { return t.total >= 4 && t.accuracy < 60; }).sort(function (a, b) { return a.accuracy - b.accuracy || b.total - a.total; });
    s.strongTopics = s.topicList.filter(function (t) { return t.total >= 5 && t.accuracy >= 80; }).sort(function (a, b) { return b.accuracy - a.accuracy || b.total - a.total; });
    return s;
  }

  /* ======================================================================
     13 · MISTAKES, SAVED & NOTES
     ====================================================================== */
  function renderReview() {
    var tab = state.review.tab || 'mistakes'; var mistakes = getMistakes(), saved = getSaved(), notes = getNotes();
    var html = '<div class="mi-page-head mi-fade"><div><span class="mi-eyebrow">Knowledge vault</span><h1 class="mi-display">Mistakes become <em>mastery</em>.</h1><p class="mi-lede" style="margin-top:8px">Questions you missed are collected here automatically. Saving a question keeps it for later. Clear a mistake by answering that question correctly in any future test — all stored locally in this browser.</p></div></div>';
    html += '<div class="mi-tabs" role="tablist" aria-label="Knowledge vault sections"><button type="button" role="tab" class="mi-tab" id="tab-mistakes" aria-selected="' + (tab === 'mistakes' ? 'true' : 'false') + '" data-action="review-tab" data-tab="mistakes">' + ico('notebook') + ' Mistake notebook <span class="n">' + mistakes.length + '</span></button><button type="button" role="tab" class="mi-tab" id="tab-saved" aria-selected="' + (tab === 'saved' ? 'true' : 'false') + '" data-action="review-tab" data-tab="saved">' + ico('bookmark') + ' Saved questions <span class="n">' + saved.length + '</span></button><button type="button" role="tab" class="mi-tab" id="tab-notes" aria-selected="' + (tab === 'notes' ? 'true' : 'false') + '" data-action="review-tab" data-tab="notes">' + ico('note') + ' Notes <span class="n">' + notes.length + '</span></button></div>';
    if (tab === 'mistakes') {
      if (!mistakes.length) html += '<div class="mi-empty"><div class="mi-empty-art">' + ico('notebook') + '</div><h3>Your mistake notebook is clear</h3><p>When you answer a question incorrectly or leave it unanswered in a micro-test, it lands here with its solution so you can practise it again.</p><a class="mi-btn mi-btn-primary" href="#/explore">Take a micro-test</a></div>';
      else {
        html += '<div class="mi-toolbar"><span class="mi-muted mi-small">' + plural(mistakes.length, 'question') + ' to revisit</span><span class="mi-spacer"></span><button type="button" class="mi-btn mi-btn-primary" data-action="practice-mistakes">' + ico('target') + ' Practice all mistakes</button><button type="button" class="mi-btn mi-btn-ghost mi-btn-sm" data-action="clear-mistakes">Clear all</button></div>';
        html += mistakes.map(function (m, i) { var qObj = { q: m.q, o: m.o, a: m.a, sol: m.sol, xsol: m.xsol, meth: m.meth }; return '<article class="mi-card mi-review-item"><div class="top"><span class="mi-tag">' + esc(m.s ? (m.examName || '') + ' · ' + m.s : (m.ex || 'Question')) + '</span><span class="mi-tag bad">Missed ' + (m.times || 1) + '×</span><span class="mi-tag">Last seen ' + esc(fmtDate(m.lastSeen)) + '</span></div><div class="q">' + esc(m.q) + '</div><div class="meta">Correct answer: <b>' + 'ABCDEFGH'[m.a] + '. ' + esc(m.o[m.a] || '') + '</b>' + (m.lastChosen != null && m.o[m.lastChosen] ? ' · Your last choice: ' + 'ABCDEFGH'[m.lastChosen] + '. ' + esc(m.o[m.lastChosen]) : '') + '</div><details class="mi-rev" style="margin:0"><summary><span class="rev-q" style="font-weight:600">Show solution &amp; method</span>' + ico('chevron', 'rev-chev') + '</summary><div class="mi-rev-body" style="padding-left:16px">' + reviewOptionsHTML({ o: m.o, a: m.a, c: m.lastChosen != null ? m.lastChosen : null }) + explanationReviewHTML(m) + '</div></details><div class="acts"><button type="button" class="mi-btn mi-btn-primary mi-btn-sm" data-action="practice-one" data-source="mistakes" data-idx="' + i + '">' + ico('play') + ' Practise this</button><button type="button" class="mi-btn mi-btn-ghost mi-btn-sm" data-action="remove-mistake" data-idx="' + i + '">' + ico('trash') + ' Remove</button></div></article>'; }).join('');
      }
    } else if (tab === 'saved') {
      if (!saved.length) html += '<div class="mi-empty"><div class="mi-empty-art">' + ico('bookmark') + '</div><h3>No saved questions yet</h3><p>Use the Save button while taking a test or reviewing results to build a personal collection of questions worth revisiting.</p><a class="mi-btn mi-btn-primary" href="#/explore">Start practising</a></div>';
      else {
        html += '<div class="mi-toolbar"><span class="mi-muted mi-small">' + plural(saved.length, 'saved question') + '</span><span class="mi-spacer"></span><button type="button" class="mi-btn mi-btn-primary" data-action="practice-saved">' + ico('target') + ' Practice saved questions</button></div>';
        html += saved.map(function (m, i) { return '<article class="mi-card mi-review-item"><div class="top"><span class="mi-tag">' + esc((m.ex || '') + (m.s ? ' · ' + m.s : '')) + '</span><span class="mi-tag info">Saved ' + esc(fmtDate(m.savedAt)) + '</span></div><div class="q">' + esc(m.q) + '</div><details class="mi-rev" style="margin:0"><summary><span class="rev-q" style="font-weight:600">Show answer &amp; solution</span>' + ico('chevron', 'rev-chev') + '</summary><div class="mi-rev-body" style="padding-left:16px">' + reviewOptionsHTML({ o: m.o, a: m.a, c: null }) + explanationReviewHTML(m) + '</div></details><div class="acts"><button type="button" class="mi-btn mi-btn-primary mi-btn-sm" data-action="practice-one" data-source="saved" data-idx="' + i + '">' + ico('play') + ' Practise this</button><button type="button" class="mi-btn mi-btn-ghost mi-btn-sm" data-action="remove-saved" data-idx="' + i + '">' + ico('trash') + ' Remove</button></div></article>'; }).join('');
      }
    } else {
      if (!notes.length) html += '<div class="mi-empty"><div class="mi-empty-art">' + ico('note') + '</div><h3>No notes yet</h3><p>Open the Note panel on any question during a test to keep a thought, formula or reminder attached to that question.</p><a class="mi-btn mi-btn-primary" href="#/explore">Take a test</a></div>';
      else html += notes.map(function (m, i) { return '<article class="mi-card mi-review-item"><div class="top"><span class="mi-tag">' + esc((m.ex || '') + (m.s ? ' · ' + m.s : '')) + '</span><span class="mi-tag">Updated ' + esc(fmtDate(m.updated)) + '</span></div><div class="q">' + esc(m.q) + '</div><div class="mi-review-sol" style="white-space:pre-wrap">' + esc(m.note) + '</div><div class="acts"><button type="button" class="mi-btn mi-btn-primary mi-btn-sm" data-action="practice-one" data-source="notes" data-idx="' + i + '">' + ico('play') + ' Practise this</button><button type="button" class="mi-btn mi-btn-ghost mi-btn-sm" data-action="remove-note" data-idx="' + i + '">' + ico('trash') + ' Delete note</button></div></article>'; }).join('');
    }
    APP.innerHTML = html;
  }
  function toPool(items) { return items.map(function (m) { var c = compactQuestion({ id: m.id, text: m.q, options: (m.o || []).map(function (t) { return { text: t }; }), answer: m.a, solution: m.sol, imageUrl: m.img, tableData: m.table, chartData: m.chart }, m.s || '', m.ex || ''); if (m.xsol) c.xsol = m.xsol; if (m.meth) c.meth = m.meth; return c; }); }

  /* ======================================================================
     14 · COMMAND PALETTE / PROFILE / GLOBAL EVENTS
     ====================================================================== */
  function paletteIndex() {
    var items = [];
    [{ label: 'Dashboard', sub: 'Overview, goals & recent attempts', href: '#/dashboard', icon: 'dashboard' }, { label: 'Examination universe', sub: 'Browse all exams', href: '#/explore', icon: 'compass' }, { label: 'Performance observatory', sub: 'Analytics & achievements', href: '#/analytics', icon: 'chart' }, { label: 'Mistakes & saved', sub: 'Knowledge vault', href: '#/review', icon: 'notebook' }, { label: 'Vlymbooq homepage', sub: 'vlymbooq.qzz.io', href: '/', icon: 'external' }, { label: 'Learning dashboard', sub: 'Site dashboard', href: '/dashboard.html', icon: 'external' }, { label: 'Mistake review (site)', sub: 'mistakes.html', href: '/mistakes.html', icon: 'external' }, { label: 'Recall deck', sub: 'Spaced repetition', href: '/recall.html', icon: 'external' }, { label: 'Adaptive study plan', sub: 'adaptive.html', href: '/adaptive.html', icon: 'external' }, { label: 'Ask Vlymbooq', sub: 'Corpus retrieval search — no generation', href: '/ask.html', icon: 'external' }, { label: 'Performance dashboard (site)', sub: 'performance.html', href: '/performance.html', icon: 'external' }, { label: 'UPSC hub', sub: 'Civil services', href: '/upsc/', icon: 'external' }, { label: 'DIVINITY', sub: 'Universal knowledge experience', href: '/divinity', icon: 'external' }].forEach(function (a) { items.push({ group: 'Go to', label: a.label, sub: a.sub, icon: a.icon, act: function () { if (a.href.charAt(0) === '#') go(a.href); else window.location.href = a.href; } }); });
    items.push({ group: 'Actions', label: 'Switch theme', sub: 'Toggle light / dark appearance', icon: effectiveTheme() === 'dark' ? 'sun' : 'moon', act: toggleTheme });
    items.push({ group: 'Actions', label: 'Export my data', sub: 'Download attempts, mistakes, saved & notes as JSON', icon: 'download', act: exportData });
    if (state.session) items.push({ group: 'Actions', label: 'Resume saved test', sub: state.session.examName + ' · ' + state.session.topicLabel, icon: 'play', act: function () { go('#/test'); } });
    if (DATA.index) {
      Object.keys(DATA.index).forEach(function (k) { var e = DATA.index[k]; items.push({ group: 'Examinations', label: e.name, sub: examMeta(k).cat + ' · ' + e.sections.length + ' topics · ' + fmtNum(e.total) + ' Q', icon: 'layers', act: function () { go('#/exam/' + encodeURIComponent(k)); } }); });
      Object.keys(DATA.index).forEach(function (k) { (DATA.index[k].sections || []).forEach(function (s) { items.push({ group: 'Topics', label: s.name, sub: DATA.index[k].name + ' · ' + plural(s.count, 'question'), icon: 'book', act: function () { startCtxFor(k, [s.name], null); } }); }); });
    }
    return items;
  }
  var palState = { items: [], filtered: [], active: 0 };
  function openPalette() {
    if ($('#miPaletteRoot').childElementCount) return;
    var all = paletteIndex();
    $('#miPaletteRoot').innerHTML = '<div class="mi-overlay" id="miPalOverlay"><div class="mi-modal mi-palette-modal" role="dialog" aria-modal="true" aria-label="Command palette"><div class="mi-pal-inputwrap">' + ico('search') + '<label class="sr-only" for="miPalInput">Search exams, topics and actions</label><input id="miPalInput" type="text" placeholder="Search exams, topics, actions…" autocomplete="off" spellcheck="false" aria-controls="miPalList" aria-activedescendant=""><button type="button" class="mi-iconbtn" data-action="close-palette" aria-label="Close command palette">' + ico('close') + '</button></div><div class="mi-pal-list" id="miPalList" role="listbox"></div><div class="mi-pal-foot"><span>↑↓ move · Enter open · Esc close</span><span>Ctrl/⌘ + K or /</span></div></div></div>';
    var input = $('#miPalInput'), list = $('#miPalList'), overlay = $('#miPalOverlay');
    palState.items = all; palState.active = 0;
    function draw() {
      var q = input.value.trim().toLowerCase();
      var hits = all.filter(function (it) { if (!q) return it.group === 'Go to' || it.group === 'Actions' || it.group === 'Examinations'; var blob = (it.label + ' ' + it.sub + ' ' + it.group).toLowerCase(); return q.split(/\s+/).every(function (w) { return blob.indexOf(w) !== -1; }); });
      palState.filtered = hits.slice(0, 40); if (palState.active >= palState.filtered.length) palState.active = 0;
      var html = ''; var lastGroup = '';
      palState.filtered.forEach(function (it, i) { if (it.group !== lastGroup) { lastGroup = it.group; html += '<div class="mi-pal-group">' + esc(it.group) + '</div>'; } html += '<button type="button" role="option" class="mi-pal-item" id="miPalItem' + i + '" data-pal="' + i + '" aria-selected="' + (i === palState.active ? 'true' : 'false') + '"><span class="pi-ico">' + ico(it.icon) + '</span><span><b>' + esc(it.label) + '</b><span>' + esc(it.sub) + '</span></span></button>'; });
      if (!palState.filtered.length) html = '<div class="mi-pal-empty">No matches for “' + esc(input.value) + '”. Try an exam name, topic or action.</div>';
      list.innerHTML = html; input.setAttribute('aria-activedescendant', palState.filtered.length ? 'miPalItem' + palState.active : '');
    }
    function run(i) { var it = palState.filtered[i]; if (!it) return; closePalette(); it.act(); }
    function closePalette() { $('#miPaletteRoot').innerHTML = ''; document.removeEventListener('keydown', palKey, true); document.body.classList.remove('no-scroll'); }
    function palKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); closePalette(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); palState.active = Math.min(palState.filtered.length - 1, palState.active + 1); draw(); var el = $('#miPalItem' + palState.active); if (el) el.scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); palState.active = Math.max(0, palState.active - 1); draw(); var el2 = $('#miPalItem' + palState.active); if (el2) el2.scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'Enter') { e.preventDefault(); run(palState.active); }
    }
    input.addEventListener('input', function () { palState.active = 0; draw(); });
    list.addEventListener('click', function (e) { var b = e.target.closest('[data-pal]'); if (b) run(parseInt(b.getAttribute('data-pal'), 10)); });
    var closeBtn = overlay.querySelector('[data-action="close-palette"]'); if (closeBtn) closeBtn.addEventListener('click', function (e) { e.stopPropagation(); closePalette(); });
    overlay.addEventListener('mousedown', function (e) { if (e.target === overlay) closePalette(); });
    document.addEventListener('keydown', palKey, true); document.body.classList.add('no-scroll');
    draw(); input.focus();
  }
  function exportData() {
    var data = {}; Object.keys(LS).forEach(function (k) { var v = safeGet(LS[k], null); if (v != null) data[LS[k]] = v; });
    var blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), app: 'vlymbooq-microtest', data: data }, null, 1)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'vlymbooq-microtest-data-' + localKey() + '.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500); toast('Data exported');
  }
  function importData(file) {
    var r = new FileReader();
    r.onload = function () { try { var j = JSON.parse(r.result); var d = j.data || j; if (!d || typeof d !== 'object') throw new Error('bad'); Object.keys(LS).forEach(function (k) { if (d[LS[k]] !== undefined) safeSet(LS[k], d[LS[k]]); }); prefs = getPrefs(); applyPrefs(); state.session = getSession(); toast('Data imported'); render(); } catch (e) { toast('That file could not be imported'); } };
    r.readAsText(file);
  }
  function openProfilePop() {
    var pop = $('#miProfilePop'); pop.hidden = !pop.hidden; var btn = $('#miProfileBtn'); if (btn) btn.setAttribute('aria-expanded', pop.hidden ? 'false' : 'true');
    if (pop.hidden) return;
    pop.innerHTML = '<h3>Your settings</h3><p class="mi-small mi-muted">Stored privately in this browser.</p><div class="mi-field"><label for="miNameInput">Display name</label><input class="mi-input" id="miNameInput" type="text" maxlength="24" value="' + esc(prefs.name) + '" placeholder="Learner"></div><div class="mi-field"><label for="miFontSel">Text size</label><select class="mi-select" id="miFontSel"><option value="0.92"' + (prefs.fontScale < .98 ? ' selected' : '') + '>Compact</option><option value="1"' + (prefs.fontScale >= .98 && prefs.fontScale <= 1.02 ? ' selected' : '') + '>Standard</option><option value="1.08"' + (prefs.fontScale > 1.02 ? ' selected' : '') + '>Large</option></select></div><div class="mi-field"><label for="miWeekGoal">Weekly test goal</label><select class="mi-select" id="miWeekGoal">' + [3, 5, 7, 10, 15].map(function (n) { return '<option value="' + n + '"' + (prefs.weeklyGoal === n ? ' selected' : '') + '>' + n + ' tests / week</option>'; }).join('') + '</select></div><div class="mi-row" style="margin-top:12px"><button type="button" class="mi-btn mi-btn-primary mi-btn-sm" id="miProfileSave">Save settings</button><button type="button" class="mi-btn mi-btn-ghost mi-btn-sm" data-action="export-data">Export</button><label class="mi-btn mi-btn-ghost mi-btn-sm" for="miImportFile" tabindex="0">Import</label><input type="file" id="miImportFile" class="sr-only" accept="application/json"></div><p class="mi-small mi-muted" style="margin-top:10px;line-height:1.5">AI generation is not connected to Micro-Test Studio. Ask Vlymbooq (site search) retrieves passages from the corpus without generating text.</p>';
    $('#miProfileSave').addEventListener('click', function () { savePrefs({ name: $('#miNameInput').value.trim().slice(0, 24), fontScale: parseFloat($('#miFontSel').value) || 1, weeklyGoal: parseInt($('#miWeekGoal').value, 10) || 5 }); toast('Settings saved'); pop.hidden = true; render(); });
    $('#miImportFile').addEventListener('change', function (e) { var f = e.target.files && e.target.files[0]; if (f) importData(f); });
  }
  function openMobileNav(open) { var sb = $('#miSidebar'), sc = $('#miScrim'), btn = $('#miMenuBtn'); if (!sb) return; sb.classList.toggle('open', open); if (sc) sc.hidden = !open; document.body.classList.toggle('no-scroll', open); if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false'); if (open) { var f = sb.querySelector('a,button'); if (f) f.focus(); } }

  /* ======================================================================
     15 · EVENT DELEGATION
     ====================================================================== */
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null; if (!t) return;
    var act = t.getAttribute('data-action');
    if (t.tagName === 'A' && act === 'quick-config') e.preventDefault();
    switch (act) {
      case 'close-modal': closeModal(); break;
      case 'close-palette': $('#miPaletteRoot').innerHTML = ''; document.body.classList.remove('no-scroll'); break;
      case 'retry-index': DATA.loading.index = null; render(); break;
      case 'go-explore': go('#/explore'); break;
      case 'retry-config': renderConfigure(); break;
      case 'explore-cat': state.explore.cat = t.getAttribute('data-cat'); renderExplore(); break;
      case 'explore-clear': state.explore.q = ''; renderExplore(); break;
      case 'resume-session': state._testMounted = false; go('#/test'); break;
      case 'discard-session': discardSession(); break;
      case 'quick-config': {
        var exam = t.getAttribute('data-exam'); var topicsAttr = t.getAttribute('data-topics-all'); var topic = t.getAttribute('data-topic'); var cnt = parseInt(t.getAttribute('data-count'), 10) || null;
        if (!DATA.index || !DATA.index[exam]) { toast('Exam index not ready yet'); break; }
        var topics = topicsAttr ? DATA.index[exam].sections.map(function (s) { return s.name; }) : (topic ? [topic] : []);
        if (topics.length) startCtxFor(exam, topics, cnt);
        break;
      }
      case 'cfg-count': state.cfg.count = parseInt(t.getAttribute('data-count'), 10); state.cfg.requested = false; var ci = $('#miCustomCount'); if (ci) ci.value = ''; refreshConfigSummary(); break;
      case 'cfg-toggle': { var key = t.getAttribute('data-key'); state.cfg[key] = !state.cfg[key]; if (key === 'timed' && state.cfg.timed && !state.cfg.minutes) state.cfg.minutes = Math.max(1, Math.ceil(state.cfg.count * (prefs.minutesPerQ || 1))); refreshConfigSummary(); break; }
      case 'cfg-mins': { var d = parseInt(t.getAttribute('data-dir'), 10) || 1; state.cfg.minutes = clamp((state.cfg.minutes || 1) + d, 1, 300); refreshConfigSummary(); break; }
      case 'cfg-mins-suggest': state.cfg.minutes = Math.max(1, Math.ceil(state.cfg.count * (prefs.minutesPerQ || 1))); refreshConfigSummary(); break;
      case 'cfg-seq': state.cfg.sequential = t.getAttribute('data-val') === '1'; refreshConfigSummary(); break;
      case 'begin-test': beginTest(); break;
      case 'select-opt': selectOption(parseInt(t.getAttribute('data-idx'), 10)); break;
      case 'clear-answer': clearAnswer(); break;
      case 'toggle-mark': toggleMark(); break;
      case 'toggle-bookmark-q': toggleBookmarkQ(); break;
      case 'toggle-note': toggleNote(); break;
      case 'save-note': { var ta = $('#miQNote'); saveCurrentNote(ta ? ta.value : ''); toast('Note saved'); break; }
      case 'prev-q': setCurrent(state.session.current - 1); break;
      case 'next-q': setCurrent(state.session.current + 1); break;
      case 'goto-q': setCurrent(parseInt(t.getAttribute('data-idx'), 10)); break;
      case 'pause-test': pauseToggle(); break;
      case 'exit-test': exitTest(); break;
      case 'submit-test': openSubmitModal(); break;
      case 'confirm-submit': finishTest('manual'); break;
      case 'open-palette': openPaletteModal(); break;
      case 'modal-goto': { var idx = parseInt(t.getAttribute('data-idx'), 10); closeModal(true); setCurrent(idx); break; }
      case 'result-filter': state.results.filter = t.getAttribute('data-filter'); renderResultsView(state.results.id); break;
      case 'toggle-all-rev': { var dets = $$('#miReviewSection details'); var anyClosed = dets.some(function (d) { return !d.open; }); dets.forEach(function (d) { d.open = anyClosed; }); t.textContent = anyClosed ? 'Collapse all' : 'Expand all'; break; }
      case 'retake': retakeAttempt(t.getAttribute('data-id')); break;
      case 'practice-filtered': practiceFromAttempt(t.getAttribute('data-id'), t.getAttribute('data-filter')); break;
      case 'try-another': { var ex = t.getAttribute('data-exam'); if (DATA.index && DATA.index[ex]) go('#/exam/' + encodeURIComponent(ex)); else go('#/explore'); break; }
      case 'share-result': shareResult(t.getAttribute('data-id')); break;
      case 'print-result': window.print(); break;
      case 'toggle-save-item': toggleSaveFromReview(t.getAttribute('data-exam'), t.getAttribute('data-id'), t); break;
      case 'review-tab': state.review.tab = t.getAttribute('data-tab'); renderReview(); break;
      case 'practice-mistakes': { var ms = getMistakes(); if (!ms.length) break; poolCtx(toPool(ms), 'Mistake notebook practice'); break; }
      case 'practice-saved': { var sv = getSaved(); if (!sv.length) break; poolCtx(toPool(sv), 'Saved questions practice'); break; }
      case 'practice-one': { var src = t.getAttribute('data-source'); var arr = src === 'mistakes' ? getMistakes() : src === 'saved' ? getSaved() : getNotes(); var it = arr[parseInt(t.getAttribute('data-idx'), 10)]; if (it) poolCtx(toPool([it]), 'Single question practice'); break; }
      case 'remove-mistake': { var mm = getMistakes(); mm.splice(parseInt(t.getAttribute('data-idx'), 10), 1); saveMistakes(mm); toast('Removed from mistakes'); renderReview(); break; }
      case 'remove-saved': { var ss = getSaved(); ss.splice(parseInt(t.getAttribute('data-idx'), 10), 1); saveSaved(ss); toast('Removed from saved'); renderReview(); break; }
      case 'remove-note': { var nn = getNotes(); nn.splice(parseInt(t.getAttribute('data-idx'), 10), 1); saveNotes(nn); toast('Note deleted'); renderReview(); break; }
      case 'clear-mistakes': confirmDialog({ title: 'Clear mistake notebook?', sub: 'All stored mistakes will be removed from this browser.', okText: 'Clear notebook', danger: true, onOk: function () { saveMistakes([]); toast('Mistake notebook cleared'); renderReview(); } }); break;
      case 'exam-weak': { var exKey = state.param; var st = computeStats(); var weak = st.weakTopics.filter(function (x) { return x.exam === exKey; }); if (weak.length) startCtxFor(exKey, [weak[0].topic], 10); else { toast('No weak topics in ' + ((DATA.index[exKey] || {}).name || exKey) + ' yet — try a mixed test'); } break; }
      case 'exam-clear-selection': state.examDetail.selected = {}; renderExamDetail(state.param); break;
      case 'exam-mix-selected': { var sel = Object.keys(state.examDetail.selected || {}).filter(function (k) { return state.examDetail.selected[k]; }); if (sel.length) startCtxFor(state.param, sel, Math.min(15, Math.max(10, sel.length * 3))); break; }
      case 'ana-range': state.analytics.range = t.getAttribute('data-range'); renderAnalytics(); break;
      case 'export-data': exportData(); break;
      case 'toggle-sidebar': savePrefs({ sidebarCollapsed: !prefs.sidebarCollapsed }); break;
      case 'toggle-theme': toggleTheme(); break;
      case 'open-search': openPalette(); break;
      case 'open-profile': openProfilePop(); break;
      case 'mobile-nav': openMobileNav(false); break;
    }
  });
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t || !t.getAttribute) return; var kind = t.getAttribute('data-change');
    if (kind === 'daily-goal') { savePrefs({ dailyGoal: parseInt(t.value, 10) || 10 }); renderDashboard(); }
    else if (kind === 'confidence') { if (state.session) { var i = state.session.current; if (t.value) state.session.confidence[i] = t.value; else delete state.session.confidence[i]; saveSessionNow(); } }
    else if (kind === 'topic-select') { var tp = t.getAttribute('data-topic'); state.examDetail.selected[tp] = t.checked; renderExamDetail(state.param); }
    else if (kind === 'cfg-mins-input') { var v = parseInt(t.value, 10); state.cfg.minutes = clamp(isFinite(v) ? v : 1, 1, 300); refreshConfigSummary(); }
    else if (kind === 'cfg-radio') { state.cfg.instantFeedback = t.value === 'instant'; refreshConfigSummary(); }
  });
  document.addEventListener('input', function (e) {
    var t = e.target; if (!t || !t.getAttribute) return; var kind = t.getAttribute('data-input');
    if (kind === 'q-note') { saveCurrentNote(t.value); }
  });
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); return; }
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.activeElement.isContentEditable && !$('#miOverlay') && !$('#miPalOverlay')) { e.preventDefault(); openPalette(); return; }
    if (state.view !== 'test' || !state.session || $('#miOverlay') || $('#miPalOverlay')) return;
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable) return;
    var s = state.session; if (s.paused) return; var k = e.key.toLowerCase();
    if (k === 'escape') { return; }
    if (/^[a-h]$/.test(k) && !e.ctrlKey && !e.metaKey) { var idx = 'abcdefgh'.indexOf(k); var q = s.questions[s.current]; if (idx < q.o.length) { e.preventDefault(); selectOption(idx); } return; }
    if (/^[1-8]$/.test(k) && !e.ctrlKey && !e.metaKey && !e.altKey) { var n = parseInt(k, 10) - 1; var qq = s.questions[s.current]; if (n < qq.o.length) { e.preventDefault(); selectOption(n); } return; }
    if (e.key === 'ArrowRight') { e.preventDefault(); setCurrent(s.current + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); setCurrent(s.current - 1); }
    else if (k === 'm') { e.preventDefault(); toggleMark(); }
    else if (k === 'b') { e.preventDefault(); toggleBookmarkQ(); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var pop = $('#miProfilePop'); if (pop && !pop.hidden) { pop.hidden = true; } var sb = $('#miSidebar'); if (sb && sb.classList.contains('open')) openMobileNav(false); } });

  /* ======================================================================
     16 · TEST START & RESULT ACTIONS
     ====================================================================== */
  function beginTest() {
    var ctx = state.configCtx; if (!ctx) return;
    if (ctx.source === 'exam' && !DATA.payload[ctx.exam]) { renderConfigure(); return; }
    var pool = configurePool() || []; if (!pool.length) { toast('No questions available'); return; }
    var cfg = state.cfg; var btn = $('#miBeginBtn'); if (btn) { btn.disabled = true; btn.innerHTML = '<span class="mi-spinner"></span> Preparing questions…'; }
    setTimeout(function () {
      try {
        savePrefs({ defaultCount: cfg.requested ? prefs.defaultCount : clamp(cfg.count, 1, 100), timed: !!cfg.timed, negative: !!cfg.negative, instantFeedback: !!cfg.instantFeedback, randomQ: !!cfg.randomQ, randomOpt: !!cfg.randomOpt, sequential: !!cfg.sequential });
        var session = createSession(pool, ctx, cfg);
        state.session = session; saveSessionNow(); state._testMounted = false; state.noteOpen = false; state.tickWarned = {};
        go('#/test');
      } catch (err) { toast('Could not start the test: ' + (err.message || 'unknown error')); if (btn) { btn.disabled = false; btn.innerHTML = ico('play') + ' Begin test'; } }
    }, 60);
  }
  function retakeAttempt(id) {
    var att = getAttempts().find(function (a) { return a.id === id; }); if (!att) return;
    var pool = toPool(att.questions.map(function (q) { return { id: q.id, q: q.q, o: q.o, a: q.a, s: q.s, ex: att.exam, sol: q.sol, xsol: q.xsol, meth: q.meth, img: q.img, table: q.table, chart: q.chart }; }));
    state.configCtx = { source: 'pool', pool: pool, exam: att.exam, examName: att.examName, topics: att.topics || [], title: att.topicLabel || 'Retake' };
    saveCtx(state.configCtx); state.cfg = { count: att.config.count || pool.length, timed: !!att.config.timed, minutes: att.config.minutes || Math.max(1, Math.ceil(pool.length / 2)), negative: !!att.config.negative, instantFeedback: !!att.config.instantFeedback, randomQ: !!att.config.randomQ, randomOpt: !!att.config.randomOpt, sequential: !!att.config.sequential, requested: null };
    go('#/configure');
  }
  function practiceFromAttempt(id, filter) {
    var att = getAttempts().find(function (a) { return a.id === id; }); if (!att) return;
    var items = (att.questions || []).filter(function (q) { var isUn = q.c === null; var isWrong = q.c !== null && q.c !== q.a; return filter === 'wrong' ? isWrong : isUn; });
    if (!items.length) { toast('Nothing to practise in that filter'); return; }
    var pool = toPool(items.map(function (q) { return { id: q.id, q: q.q, o: q.o, a: q.a, s: q.s, ex: att.exam, sol: q.sol, xsol: q.xsol, meth: q.meth, img: q.img, table: q.table, chart: q.chart }; }));
    poolCtx(pool, filter === 'wrong' ? 'Incorrect questions practice' : 'Unanswered questions practice');
  }
  function toggleSaveFromReview(exam, id, btn) {
    var att = getAttempts().find(function (a) { return a.id === state.results.id; }); if (!att) return;
    var idx = parseInt(btn.getAttribute('data-idx'), 10); var q = (att.questions || [])[idx]; if (!q) return;
    var item = compactQuestion({ id: q.id, text: q.q, options: (q.o || []).map(function (t) { return { text: t }; }), answer: q.a, solution: q.sol, imageUrl: q.img, tableData: q.table, chartData: q.chart }, q.s || '', att.exam);
    if (q.xsol) item.xsol = q.xsol; if (q.meth) item.meth = q.meth;
    var saved = getSaved(); var key = questionKey(item); var exists = saved.some(function (x) { return questionKey(x) === key; });
    if (exists) { saveSaved(saved.filter(function (x) { return questionKey(x) !== key; })); } else { saved.unshift(Object.assign({}, item, { savedAt: new Date().toISOString() })); saveSaved(saved); }
    toast(exists ? 'Removed from saved questions' : 'Saved to your vault'); renderResultsView(att.id);
  }
  function shareResult(id) {
    var att = getAttempts().find(function (a) { return a.id === id; }); if (!att) return;
    var lines = ['VLYMBOOQ Micro-Test result', att.examName + ' · ' + att.topicLabel, 'Score: ' + att.pct + '% (' + att.correct + '/' + att.total + ' correct' + (att.unanswered ? ', ' + att.unanswered + ' unanswered' : '') + ')', 'Classification: ' + att.classification, 'Time: ' + fmtClock(att.timeTakenSec), '— completed on vlymbooq.qzz.io/micro-test (results are stored privately in the browser)'];
    var text = lines.join('\n');
    if (navigator.share) { navigator.share({ title: 'Vlymbooq Micro-Test result', text: text }).catch(function () { copyText(text); }); } else copyText(text);
  }
  function copyText(text) { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { toast('Result summary copied — share it anywhere'); }, function () { fallbackCopy(text); }); else fallbackCopy(text); }
  function fallbackCopy(text) { var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast('Result summary copied'); } catch (e) { toast('Copy failed — select the text manually'); } ta.remove(); }

  /* ======================================================================
     17 · DEEP LINKS & BOOT
     ====================================================================== */
  function applyDeepLink() {
    var params = new URLSearchParams(location.search); var exam = params.get('exam'); var topic = params.get('topic'); var wanted = parseInt(params.get('n'), 10);
    if (!exam || !DATA.index || !DATA.index[exam]) return false;
    var topics = [];
    if (topic && (DATA.index[exam].sections || []).some(function (s) { return s.name === topic; })) topics = [topic];
    if (!topics.length) { history.replaceState(null, '', location.pathname + '#/exam/' + encodeURIComponent(exam)); return true; }
    state.configCtx = { source: 'exam', exam: exam, topics: topics }; saveCtx(state.configCtx);
    state.cfg = defaultCfg(state.configCtx, (isFinite(wanted) && wanted > 0) ? wanted : null);
    try { history.replaceState(null, '', location.pathname + '#/configure'); } catch (e) {}
    return true;
  }
  function boot() {
    applyPrefs();
    var menuBtn = $('#miMenuBtn'); if (menuBtn) menuBtn.addEventListener('click', function () { openMobileNav(true); });
    var scrim = $('#miScrim'); if (scrim) scrim.addEventListener('click', function () { openMobileNav(false); });
    var closeNav = $('#miNavClose'); if (closeNav) closeNav.addEventListener('click', function () { openMobileNav(false); });
    var profBtn = $('#miProfileBtn'); if (profBtn) profBtn.addEventListener('click', function (e) { e.stopPropagation(); openProfilePop(); });
    document.addEventListener('click', function (e) { var pop = $('#miProfilePop'); if (pop && !pop.hidden && !pop.contains(e.target) && !e.target.closest('#miProfileBtn')) { pop.hidden = true; var b = $('#miProfileBtn'); if (b) b.setAttribute('aria-expanded', 'false'); } });
    window.addEventListener('hashchange', function () { if (state.view === 'test' && parseHash().name !== 'test') { var s = state.session; if (s) { accrueTime(); syncNotesToStore(); saveSessionNow(); } stopTimer(); } state._testMounted = (parseHash().name === 'test' && state._testMounted) ? state._testMounted : false; render(); });
    getIndex().then(function () { applyDeepLink(); state.session = getSession(); render(); }).catch(function () { state.view = 'dashboard'; renderIndexError(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden && state.session && state.view === 'test' && !state.session.paused) saveSessionNow(); });
    window.addEventListener('beforeunload', function () { if (state.session && state.view === 'test') { accrueTime(); syncNotesToStore(); saveSessionNow(); } });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
