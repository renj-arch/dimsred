// Science hub: "From your course lessons" quiz.
// Renders questions written from the Physics / Chemistry / Biology / Maths
// course lessons (data/course-questions.json), each with its answer marked and
// a link back to the lesson — the same shape as /ca-quiz's lesson panel.
(function () {
  'use strict';
  var ALL = [], SUBJ = 'all', SHOWN = 80;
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
        '<div class="tag">' + esc(q._subj) + (q._exam ? ' \u00b7 ' + esc(String(q._exam).toUpperCase()) : '') + '</div>' +
        '<div style="font-size:.92em;font-weight:600;margin:4px 0">' + (i + 1) + '. ' + htmlOf(q.q) + '</div>' +
        '<div style="font-size:.86em">' + opts + '</div>' +
        (q.solution ? '<div style="font-size:.8em;color:var(--muted);margin-top:6px">\uD83D\uDCA1 ' + htmlOf(q.solution) + '</div>' : '') +
        (q._lesson ? '<div style="margin-top:6px"><a href="/' + esc(q._lesson) + '" style="font-size:.78em">\uD83D\uDCD6 Read the lesson \u2192</a></div>' : '') +
        '</div>';
    });
    if (list.length > SHOWN) h += '<div class="sub" style="margin-top:8px">Showing ' + SHOWN + ' of ' + list.length + ' \u2014 use the subject filter to narrow.</div>';
    el.innerHTML = h;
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
  fetch('data/course-questions.json?' + Date.now())
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      var qs = (d && d.questions) || [];
      ALL = qs.filter(function (q) {
        if (!q || !q.q || !Array.isArray(q.opts) || q.opts.length < 3) return false;
        return /physics|chemistry|biolog|botan|zoolog|math|algebra|calculus|geometry|trigonometry/i.test(String(q.subject || '') + ' ' + String(q._lesson || ''));
      }).map(function (q) { q._subj = subjectOf(q); return q; });
      var c = document.getElementById('cqCount');
      if (c) c.textContent = ALL.length + ' questions written from the Physics, Chemistry, Biology and Maths course lessons — each with its answer and a link back to the lesson.';
      buildFilters(); render();
    })
    .catch(function () { var el = document.getElementById('science-course-quiz'); if (el) el.innerHTML = '<p class="sub">Could not load lesson questions.</p>'; });
})();
