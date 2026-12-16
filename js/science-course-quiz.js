// Science hub: "From your course lessons" quiz.
// Renders questions written from the Physics / Chemistry / Biology / Maths
// course lessons (data/course-questions.json), each with its answer marked and
// a link back to the lesson — the same shape as /ca-quiz's lesson panel.
(function () {
  'use strict';
  var ALL = [], SUBJ = 'all', SHOWN = 100;
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  // Render a value as HTML when it carries a figure / equation / structure —
  // inline SVG, an image, MathML, a table, sub/sup, or LaTeX ($…$, \(…\)). Plain
  // text is escaped so inequalities ("x < 5") stay literal. Without this a
  // chemistry "which is the enantiomer?" item could never show its structures.
  function htmlOf(v) {
    var s = String(v == null ? '' : v);
    if (/<svg[\s>]|<img\s|<math[\s>]|<table[\s>]|<sup[\s>]|<sub[\s>]|<span[\s>]|<figure[\s>]/i.test(s)) return s;
    return esc(s);
  }
  function subjectOf(q) {
    var s = (String(q.subject || '') + ' ' + String(q._lesson || '')).toLowerCase();
    if (/physic/.test(s)) return 'Physics';
    if (/chem/.test(s)) return 'Chemistry';
    if (/biolog|botan|zool/.test(s)) return 'Biology';
    if (/math|algebra|calculus|geometr|trigonometr|statistic/.test(s)) return 'Math';
    return 'Other';
  }
  function render() {
    var el = document.getElementById('science-course-quiz');
    if (!el) return;
    var list = ALL.filter(function (q) { return SUBJ === 'all' || q._subj === SUBJ; });
    if (!list.length) { el.innerHTML = '<p class="sub">No questions yet — the lesson lanes are still writing.</p>'; return; }
    var h = '';
    list.slice(0, SHOWN).forEach(function (q, i) {
      var answer = String(q.a == null ? '' : q.a).trim();
      var opts = (q.opts || []).map(function (o, j) {
        var ok = String(o).trim() === answer;
        return '<div style="padding:3px 0;' + (ok ? 'color:var(--emerald);font-weight:600' : '') + '">' + String.fromCharCode(65 + j) + ') ' + htmlOf(o) + (ok ? ' \u2713' : '') + '</div>';
      }).join('');
      h += '<div class="card" style="margin-bottom:8px">' +
        '<div class="tag">' + esc(q._subj) + (q._invented ? ' \u00b7 from lessons' : '') + (q._exam ? ' \u00b7 ' + esc(String(q._exam).toUpperCase()) : '') + '</div>' +
        '<div style="font-size:.92em;font-weight:600;margin:4px 0">' + (i + 1) + '. ' + htmlOf(q.q) + '</div>' +
        '<div style="font-size:.86em">' + opts + '</div>' +
        (q.solution ? '<div style="font-size:.8em;color:var(--muted);margin-top:6px">\uD83D\uDCA1 ' + htmlOf(q.solution) + '</div>' : '') +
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
    var counts = {};
    ALL.forEach(function (q) { counts[q._subj] = (counts[q._subj] || 0) + 1; });
    var order = ['Physics', 'Chemistry', 'Biology', 'Math', 'Other'];
    var el = document.getElementById('cQSubjects');
    if (!el) return;
    var btns = [['all', 'All (' + ALL.length + ')']].concat(order.filter(function (s) { return counts[s]; }).map(function (s) { return [s, s + ' (' + counts[s] + ')']; }));
    el.innerHTML = btns.map(function (b) {
      var on = SUBJ === b[0];
      return '<a href="javascript:void 0" data-s="' + b[0] + '" style="' + (on ? 'border-color:var(--purple);color:var(--text)' : '') + '">' + esc(b[1]) + '</a>';
    }).join('');
    el.querySelectorAll('[data-s]').forEach(function (a) {
      a.addEventListener('click', function () { SUBJ = a.getAttribute('data-s'); buildFilters(); render(); });
    });
  }
  // Procedural visual questions — the banks are plain text, so these supply the
  // figure / structure / equation variants the syllabus needs: a benzene ring
  // with a substituent (functional group), a divided triangle (counting), a
  // figure series, and rendered equations.
  function _vf(inner, w, h, label) {
    var dispW = Math.min(w, 230), dispH = Math.round(h * dispW / w);
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" width="' + dispW + '" height="' + dispH + '" role="img" aria-label="' + (label || 'figure') + '" style="background:#0f1115;border:1px solid var(--border);border-radius:8px;margin:4px 6px 4px 0;vertical-align:middle">' + inner + '</svg>';
  }
  function _ngon(cx, cy, r, n, rot) {
    var p = [];
    for (var i = 0; i < n; i++) { var a = (rot == null ? -Math.PI / 2 : rot) + i * 2 * Math.PI / n; p.push((cx + r * Math.cos(a)).toFixed(1) + ',' + (cy + r * Math.sin(a)).toFixed(1)); }
    return '<polygon points="' + p.join(' ') + '" fill="none" stroke="#e5e7eb" stroke-width="2.4"/>';
  }
  function buildVisual() {
    var out = [];
    // Chemistry: which functional group is on the ring?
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
    // Chemistry: enantiomer (mirror image) of a chiral centre — the example the
    // syllabus needs. A wedge (in front) vs hashed (behind) bond is the only
    // difference between a molecule and its mirror image.
    function chiral(wedge, halogen, permute) {
      var cx = 62, cy = 58, s = '';
      s += '<text x="' + cx + '" y="' + (cy + 6) + '" text-anchor="middle" font-size="16" fill="#e5e7eb">C</text>';
      s += '<line x1="' + cx + '" y1="' + (cy - 8) + '" x2="' + cx + '" y2="' + (cy - 32) + '" stroke="#e5e7eb" stroke-width="2"/>';
      s += '<text x="' + cx + '" y="' + (cy - 38) + '" text-anchor="middle" font-size="13" fill="#93c5fd">' + (permute ? 'CH\u2083' : 'OH') + '</text>';
      s += '<line x1="' + (cx + 10) + '" y1="' + cy + '" x2="' + (cx + 34) + '" y2="' + cy + '" stroke="#e5e7eb" stroke-width="2"/>';
      s += '<text x="' + (cx + 38) + '" y="' + (cy + 5) + '" font-size="13" fill="#93c5fd">H</text>';
      s += '<line x1="' + (cx - 10) + '" y1="' + cy + '" x2="' + (cx - 34) + '" y2="' + cy + '" stroke="#e5e7eb" stroke-width="2"/>';
      s += '<text x="' + (cx - 36) + '" y="' + (cy + 5) + '" text-anchor="end" font-size="13" fill="#93c5fd">' + (permute ? 'OH' : 'CH\u2083') + '</text>';
      if (wedge) { s += '<polygon points="' + cx + ',' + cy + ' ' + (cx - 6) + ',' + (cy + 34) + ' ' + (cx + 6) + ',' + (cy + 34) + '" fill="#a78bfa"/>'; }
      else { for (var i = 1; i <= 5; i++) { var y = cy + i * 6, w = 1 + i * 1.2; s += '<line x1="' + (cx - w) + '" y1="' + y + '" x2="' + (cx + w) + '" y2="' + y + '" stroke="#a78bfa" stroke-width="2"/>'; } }
      s += '<text x="' + cx + '" y="' + (cy + 54) + '" text-anchor="middle" font-size="13" fill="#fca5a5">' + halogen + '</text>';
      return _vf(s, 124, 120, 'chiral structure');
    }
    var orig = chiral(true, 'Br', false), mirrorImg = chiral(false, 'Br', false);
    out.push({
      q: 'In the structure below the wedge (solid) bond comes towards you and the hashed bond goes behind the plane. Which structure is the mirror image (the enantiomer) of this molecule?' + orig,
      opts: [mirrorImg, orig, chiral(true, 'Cl', false), chiral(false, 'Br', true)],
      a: mirrorImg,
      solution: 'An enantiomer keeps the same four groups on the stereocentre but reverses their spatial arrangement — here the wedge becomes hashed (and vice versa). Changing a group (Cl for Br) or moving the groups is a different molecule.',
      _subj: 'Chemistry', _exam: '', _lesson: ''
    });
    // Physics: count the triangles.
    [3, 4].forEach(function (k) {
      var S = 150, pad = 20, inner = '<polygon points="75,' + pad + ' ' + (S - pad) + ',' + (S - pad) + ' ' + pad + ',' + (S - pad) + '" fill="none" stroke="#e5e7eb" stroke-width="2"/>';
      for (var i = 1; i < k; i++) { var bx = pad + (S - 2 * pad) * i / k; inner += '<line x1="75" y1="' + pad + '" x2="' + bx.toFixed(1) + '" y2="' + (S - pad) + '" stroke="#e5e7eb" stroke-width="2"/>'; }
      var ans = k * (k + 1) / 2;
      var opts = [String(ans), String(ans + k), String(ans - 1), String(ans + 2)];
      out.push({ q: 'The triangle below has its base divided into ' + k + ' equal parts by lines from the top vertex. How many triangles are there in total?' + _vf(inner, S, S, 'triangle'), opts: opts, a: String(ans), solution: 'Number of triangles = C(' + (k + 1) + ',2) = ' + ans + '.', _subj: 'Physics', _exam: '', _lesson: '' });
    });
    // Physics: figure series (sides increase by one).
    var start = 3, next = start + 4;
    var qFig = '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
      [start, start + 1, start + 2, start + 3].map(function (n) { return _vf(_ngon(30, 30, 22, n), 60, 60, 'figure'); }).join('') +
      _vf('<text x="20" y="40" font-size="24" fill="#94a3b8">?</text>', 60, 60, '?') + '</div>';
    var correctOpt = _vf(_ngon(30, 30, 22, next), 60, 60, 'figure');
    var opts2 = [correctOpt, _vf(_ngon(30, 30, 22, next - 1), 60, 60, 'figure'), _vf(_ngon(30, 30, 22, next + 1), 60, 60, 'figure'), _vf(_ngon(30, 30, 22, next + 2), 60, 60, 'figure')];
    out.push({ q: 'Study the sequence. Which figure comes next?' + qFig, opts: opts2, a: correctOpt, solution: 'The number of sides increases by one each step; the next figure has ' + next + ' sides.', _subj: 'Physics', _exam: '', _lesson: '' });
    // Maths: equations (typeset by MathJax).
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
      // (a) questions invented from lesson PARAGRAPHS — the same passage-anchored
      //     store /ca-quiz's "From your course lessons" uses.
      var inv = ((res[1] && res[1].questions) || []).filter(function (q) {
        return q && q.q && Array.isArray(q.opts) && q.opts.length >= 3 && /physics|chemistry|biolog|botan|zoolog|math/i.test(String(q.lesson || ''));
      }).map(function (q) { q._lesson = q.lesson; q._invented = true; q._subj = subjectOf(q); return q; });
      // (b) the practice MCQs written inside the lesson pages.
      var cq = ((res[0] && res[0].questions) || []).filter(function (q) {
        if (!q || !q.q || !Array.isArray(q.opts) || q.opts.length < 3) return false;
        return /physics|chemistry|biolog|botan|zoolog|math|algebra|calculus|geometry|trigonometry/i.test(String(q.subject || '') + ' ' + String(q._lesson || ''));
      }).map(function (q) { q._subj = subjectOf(q); return q; });
      ALL = buildVisual().concat(inv, cq);
      var c = document.getElementById('cqCount');
      if (c) c.textContent = ALL.length + ' questions — ' + inv.length + ' invented from lesson paragraphs, ' + cq.length + ' from lesson practice, plus figure/equation variants — each with its answer and a link back to the lesson.';
      buildFilters(); render();
    })
    .catch(function () { var el = document.getElementById('science-course-quiz'); if (el) el.innerHTML = '<p class="sub">Could not load lesson questions.</p>'; });
})();
