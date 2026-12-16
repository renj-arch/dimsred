// Course-lesson quiz — the "From your course lessons" panel used on /science,
// /engineering and /polytechnic. Config-driven so one script serves every hub:
//
//   window.CQ_CONFIG = {
//     container:'course-lesson-quiz', count:'cqCount', subjects:'cqSubjects',
//     include: /engineering|civil|mechanical|…/i,
//     groups: [['Civil',/civil/], ['Mechanical',/mechanic/], …]   // first match wins
//   };
//
// It renders questions invented from lesson paragraphs (data/lesson-invented.json,
// the same audited store /ca-quiz uses) plus the lesson-page practice MCQs
// (data/course-questions.json), and adds procedural figure/equation/structure
// variants (chemistry structures incl. enantiomers, physics figures, maths
// equations). Questions/options may carry inline SVG / MathML / LaTeX; the
// renderer shows them, and MathJax typesets any LaTeX.
(function () {
  'use strict';
  var CFG = window.CQ_CONFIG || {};
  var CONTAINER = CFG.container || 'course-lesson-quiz';
  var COUNT_ID = CFG.count || 'cqCount';
  var SUBJ_ID = CFG.subjects || 'cqSubjects';
  var INCLUDE = CFG.include || /physics|chemistry|biolog|botan|zoolog|math|algebra|calculus|geometry|trigonometry/i;
  var GROUPS = CFG.groups || [
    ['Physics', /physic/], ['Chemistry', /chem/], ['Biology', /biolog|botan|zoolog/],
    ['Math', /math|algebra|calculus|geometr|trigonometr|statistic/], ['Other', /./]
  ];
  var ALL = [], SUBJ = 'all', SHOWN = 100;
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function htmlOf(v) {
    var s = String(v == null ? '' : v);
    if (/<svg[\s>]|<img\s|<math[\s>]|<table[\s>]|<sup[\s>]|<sub[\s>]|<span[\s>]|<figure[\s>]/i.test(s)) return s;
    return esc(s);
  }
  function groupOf(q) {
    var s = (String(q.subject || '') + ' ' + String(q._lesson || '')).toLowerCase();
    for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i][1].test(s)) return GROUPS[i][0];
    return 'Other';
  }
  function render() {
    var el = document.getElementById(CONTAINER); if (!el) return;
    var list = ALL.filter(function (q) { return SUBJ === 'all' || q._subj === SUBJ; });
    if (!list.length) { el.innerHTML = '<p class="sub">No questions yet — the lesson lanes are still writing.</p>'; return; }
    var h = '';
    list.slice(0, SHOWN).forEach(function (q, i) {
      var answer = String(q.a == null ? '' : q.a).trim();
      var opts = (q.opts || []).map(function (o, j) {
        var ok = String(o).trim() === answer;
        return '<div style="padding:3px 0;' + (ok ? 'color:var(--emerald,#34d399);font-weight:600' : '') + '">' + String.fromCharCode(65 + j) + ') ' + htmlOf(o) + (ok ? ' \u2713' : '') + '</div>';
      }).join('');
      h += '<div class="card" style="margin-bottom:8px">' +
        '<div class="tag" style="font-size:.72em;font-weight:700;color:var(--muted,#71717a);text-transform:uppercase">' + esc(q._subj) + (q._invented ? ' \u00b7 from lessons' : '') + (q._exam ? ' \u00b7 ' + esc(String(q._exam).toUpperCase()) : '') + '</div>' +
        '<div style="font-size:.92em;font-weight:600;margin:4px 0">' + (i + 1) + '. ' + htmlOf(q.q) + '</div>' +
        '<div style="font-size:.86em">' + opts + '</div>' +
        (q.solution ? '<div style="font-size:.8em;color:var(--muted,#71717a);margin-top:6px">\uD83D\uDCA1 ' + htmlOf(q.solution) + '</div>' : '') +
        (q._lesson ? '<div style="margin-top:6px"><a href="/' + esc(q._lesson) + '" style="font-size:.78em">\uD83D\uDCD6 Read the lesson \u2192</a></div>' : '') +
        '</div>';
    });
    if (list.length > SHOWN) h += '<button id="cqMore" style="margin-top:10px;padding:10px 18px;border-radius:8px;border:none;background:var(--purple,#a78bfa);color:#0a0a0a;font-weight:700;cursor:pointer">Load more (' + (list.length - SHOWN) + ' left)</button>';
    el.innerHTML = h;
    var _more = document.getElementById('cqMore');
    if (_more) _more.onclick = function () { SHOWN += 200; render(); };
    if (window.MathJax && window.MathJax.typesetPromise) { try { window.MathJax.typesetPromise([el]); } catch (e) {} }
  }
  function buildFilters() {
    var counts = {}; ALL.forEach(function (q) { counts[q._subj] = (counts[q._subj] || 0) + 1; });
    var el = document.getElementById(SUBJ_ID); if (!el) return;
    var order = GROUPS.map(function (g) { return g[0]; });
    var btns = [['all', 'All (' + ALL.length + ')']].concat(order.filter(function (s) { return counts[s]; }).map(function (s) { return [s, s + ' (' + counts[s] + ')']; }));
    el.innerHTML = btns.map(function (b) {
      var on = SUBJ === b[0];
      return '<a href="javascript:void 0" data-s="' + b[0] + '" style="display:inline-block;padding:6px 13px;border:1px solid var(--border,rgba(255,255,255,.1));border-radius:100px;font-size:.8em;margin:4px 6px 0 0;color:' + (on ? 'var(--text,#fafafa)' : 'var(--sec,#a1a1aa)') + ';text-decoration:none;' + (on ? 'border-color:var(--purple,#a78bfa)' : '') + '">' + esc(b[1]) + '</a>';
    }).join('');
    el.querySelectorAll('[data-s]').forEach(function (a) { a.addEventListener('click', function () { SUBJ = a.getAttribute('data-s'); buildFilters(); render(); }); });
  }
  // --- procedural visual variants -------------------------------------------
  function _vf(inner, w, h, label) { var dW = Math.min(w, 230), dH = Math.round(h * dW / w); return '<svg viewBox="0 0 ' + w + ' ' + h + '" width="' + dW + '" height="' + dH + '" role="img" aria-label="' + (label || 'figure') + '" style="background:#0f1115;border:1px solid var(--border,rgba(255,255,255,.1));border-radius:8px;margin:4px 6px 4px 0;vertical-align:middle">' + inner + '</svg>'; }
  function _ngon(cx, cy, r, n, rot) { var p = []; for (var i = 0; i < n; i++) { var a = (rot == null ? -Math.PI / 2 : rot) + i * 2 * Math.PI / n; p.push((cx + r * Math.cos(a)).toFixed(1) + ',' + (cy + r * Math.sin(a)).toFixed(1)); } return '<polygon points="' + p.join(' ') + '" fill="none" stroke="#e5e7eb" stroke-width="2.4"/>'; }
  function buildVisual() {
    var out = [];
    var groups = [
      ['\u2013OH', 'Hydroxyl (\u2013OH)', ['Hydroxyl (\u2013OH)', 'Carboxyl (\u2013COOH)', 'Aldehyde (\u2013CHO)', 'Amine (\u2013NH\u2082)']],
      ['\u2013COOH', 'Carboxyl (\u2013COOH)', ['Hydroxyl (\u2013OH)', 'Carboxyl (\u2013COOH)', 'Ester (\u2013COOR)', 'Ketone (\u2013CO\u2013)']],
      ['\u2013CHO', 'Aldehyde (\u2013CHO)', ['Aldehyde (\u2013CHO)', 'Alcohol (\u2013OH)', 'Nitrile (\u2013CN)', 'Ether (\u2013O\u2013)']],
      ['\u2013NH\u2082', 'Amine (\u2013NH\u2082)', ['Amide (\u2013CONH\u2082)', 'Amine (\u2013NH\u2082)', 'Nitro (\u2013NO\u2082)', 'Nitrile (\u2013CN)']]
    ];
    groups.forEach(function (g) {
      var fig = _vf(_ngon(64, 64, 30, 6) + '<line x1="94" y1="64" x2="126" y2="64" stroke="#e5e7eb" stroke-width="2"/><text x="130" y="70" font-size="20" fill="#fca5a5">' + g[0] + '</text>', 220, 130, 'functional group');
      out.push({ q: 'The ring below carries a single substituent. Which functional group is present?' + fig, opts: g[2], a: g[1], solution: 'The substituent shown is ' + g[1] + ', attached to a benzene ring.', _subj: 'Chemistry', _exam: '', _lesson: '' });
    });
    function chiral(wedge, halogen, permute) {
      var cx = 62, cy = 58, s = '<text x="' + cx + '" y="' + (cy + 6) + '" text-anchor="middle" font-size="16" fill="#e5e7eb">C</text>';
      s += '<line x1="' + cx + '" y1="' + (cy - 8) + '" x2="' + cx + '" y2="' + (cy - 32) + '" stroke="#e5e7eb" stroke-width="2"/><text x="' + cx + '" y="' + (cy - 38) + '" text-anchor="middle" font-size="13" fill="#93c5fd">' + (permute ? 'CH\u2083' : 'OH') + '</text>';
      s += '<line x1="' + (cx + 10) + '" y1="' + cy + '" x2="' + (cx + 34) + '" y2="' + cy + '" stroke="#e5e7eb" stroke-width="2"/><text x="' + (cx + 38) + '" y="' + (cy + 5) + '" font-size="13" fill="#93c5fd">H</text>';
      s += '<line x1="' + (cx - 10) + '" y1="' + cy + '" x2="' + (cx - 34) + '" y2="' + cy + '" stroke="#e5e7eb" stroke-width="2"/><text x="' + (cx - 36) + '" y="' + (cy + 5) + '" text-anchor="end" font-size="13" fill="#93c5fd">' + (permute ? 'OH' : 'CH\u2083') + '</text>';
      if (wedge) s += '<polygon points="' + cx + ',' + cy + ' ' + (cx - 6) + ',' + (cy + 34) + ' ' + (cx + 6) + ',' + (cy + 34) + '" fill="#a78bfa"/>';
      else for (var i = 1; i <= 5; i++) { var y = cy + i * 6, w = 1 + i * 1.2; s += '<line x1="' + (cx - w) + '" y1="' + y + '" x2="' + (cx + w) + '" y2="' + y + '" stroke="#a78bfa" stroke-width="2"/>'; }
      s += '<text x="' + cx + '" y="' + (cy + 54) + '" text-anchor="middle" font-size="13" fill="#fca5a5">' + halogen + '</text>';
      return _vf(s, 124, 120, 'chiral structure');
    }
    var orig = chiral(true, 'Br', false), mirrorImg = chiral(false, 'Br', false);
    out.push({ q: 'In the structure below the solid wedge bond comes towards you and the hashed bond goes behind the plane. Which structure is the mirror image (the enantiomer) of this molecule?' + orig, opts: [mirrorImg, orig, chiral(true, 'Cl', false), chiral(false, 'Br', true)], a: mirrorImg, solution: 'An enantiomer keeps the same four groups but reverses their spatial arrangement (wedge \u2194 hashed). Changing a group or moving the groups is a different molecule.', _subj: 'Chemistry', _exam: '', _lesson: '' });
    [3, 4].forEach(function (k) {
      var S = 150, pad = 20, inner = '<polygon points="75,' + pad + ' ' + (S - pad) + ',' + (S - pad) + ' ' + pad + ',' + (S - pad) + '" fill="none" stroke="#e5e7eb" stroke-width="2"/>';
      for (var i = 1; i < k; i++) { var bx = pad + (S - 2 * pad) * i / k; inner += '<line x1="75" y1="' + pad + '" x2="' + bx.toFixed(1) + '" y2="' + (S - pad) + '" stroke="#e5e7eb" stroke-width="2"/>'; }
      var ans = k * (k + 1) / 2;
      out.push({ q: 'The triangle below has its base divided into ' + k + ' equal parts by lines from the top vertex. How many triangles are there in total?' + _vf(inner, S, S, 'triangle'), opts: [String(ans), String(ans + k), String(ans - 1), String(ans + 2)], a: String(ans), solution: 'Number of triangles = C(' + (k + 1) + ',2) = ' + ans + '.', _subj: 'Physics', _exam: '', _lesson: '' });
    });
    var next = 7;
    var qFig = '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' + [3, 4, 5, 6].map(function (n) { return _vf(_ngon(30, 30, 22, n), 60, 60, 'figure'); }).join('') + _vf('<text x="20" y="40" font-size="24" fill="#94a3b8">?</text>', 60, 60, '?') + '</div>';
    var correctOpt = _vf(_ngon(30, 30, 22, next), 60, 60, 'figure');
    out.push({ q: 'Study the sequence. Which figure comes next?' + qFig, opts: [correctOpt, _vf(_ngon(30, 30, 22, next - 1), 60, 60, 'figure'), _vf(_ngon(30, 30, 22, next + 1), 60, 60, 'figure'), _vf(_ngon(30, 30, 22, next + 2), 60, 60, 'figure')], a: correctOpt, solution: 'The number of sides increases by one each step; the next figure has ' + next + ' sides.', _subj: 'Physics', _exam: '', _lesson: '' });
    var eqs = [
      ['Solve for $x$: $2x + 3 = 11$', '4', ['4', '5', '7', '3'], '$2x = 8 \\Rightarrow x = 4$'],
      ['Solve for $x$: $x^2 - 5x + 6 = 0$', '2 or 3', ['2 or 3', '1 or 6', '-2 or -3', '3 or 4'], '$(x-2)(x-3)=0$'],
      ['Differentiate $f(x)=x^3$ with respect to $x$.', '$3x^2$', ['$3x^2$', '$x^2$', '$3x$', '$\\dfrac{x^4}{4}$'], '$\\dfrac{d}{dx}x^n = n x^{n-1}$'],
      ['Evaluate $\\displaystyle\\int_0^1 x\\,dx$.', '$\\tfrac{1}{2}$', ['$\\tfrac{1}{2}$', '$1$', '$\\tfrac{1}{3}$', '$2$'], '$\\left[\\dfrac{x^2}{2}\\right]_0^1 = \\dfrac{1}{2}$']
    ];
    eqs.forEach(function (e) { out.push({ q: e[0], opts: e[2], a: e[1], solution: e[3], _subj: 'Math', _exam: '', _lesson: '' }); });
    return out;
  }
  Promise.all([
    fetch('data/course-questions.json?' + Date.now()).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
    fetch('data/lesson-invented.json?' + Date.now()).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
  ]).then(function (res) {
    var inv = ((res[1] && res[1].questions) || []).filter(function (q) {
      return q && q.q && Array.isArray(q.opts) && q.opts.length >= 3 && INCLUDE.test(String(q.lesson || ''));
    }).map(function (q) { q._lesson = q.lesson; q._invented = true; q._subj = groupOf(q); return q; });
    var cq = ((res[0] && res[0].questions) || []).filter(function (q) {
      if (!q || !q.q || !Array.isArray(q.opts) || q.opts.length < 3) return false;
      return INCLUDE.test(String(q.subject || '') + ' ' + String(q._lesson || ''));
    }).map(function (q) { q._subj = groupOf(q); return q; });
    ALL = buildVisual().concat(inv, cq);
    var c = document.getElementById(COUNT_ID);
    if (c) c.textContent = ALL.length + ' questions — ' + inv.length + ' invented from lesson paragraphs, ' + cq.length + ' from lesson practice, plus figure/equation variants — each with its answer and a link back to the lesson.';
    buildFilters(); render();
  }).catch(function () { var el = document.getElementById(CONTAINER); if (el) el.innerHTML = '<p class="sub">Could not load lesson questions.</p>'; });
})();
