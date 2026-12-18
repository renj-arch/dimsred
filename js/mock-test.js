'use strict';
// Mock test engine: timer, scoring, review, percentile simulation.
// Usage: data-exam="upsc" data-paper="upsc-prelims-2023-gs1" on the page body.

(function () {
  // "Draw your own" sketch pad for the Research-Team method box: a tiny canvas
  // the reader draws on with mouse or finger (burn-after: the method should be
  // constructed, not just read).
  window.__initSketch = function (cv) {
    if (!cv || cv.__ready) return; cv.__ready = true;
    var ctx = cv.getContext('2d'); ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.strokeStyle = '#93c5fd';
    var drawing = false;
    function pos(e) { var r = cv.getBoundingClientRect(); var p = e.touches ? e.touches[0] : e; return [p.clientX - r.left, p.clientY - r.top]; }
    function down(e) { drawing = true; var p = pos(e); ctx.beginPath(); ctx.moveTo(p[0], p[1]); e.preventDefault(); }
    function move(e) { if (!drawing) return; var p = pos(e); ctx.lineTo(p[0], p[1]); ctx.stroke(); e.preventDefault(); }
    function up() { drawing = false; }
    cv.addEventListener('mousedown', down); cv.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
    cv.addEventListener('touchstart', down, { passive: false }); cv.addEventListener('touchmove', move, { passive: false }); cv.addEventListener('touchend', up);
  };
  // Read data attributes lazily — they are set by the inline config script
  // which runs after this IIFE. Use getters so values are always current.
  function cfg() {
    return {
      exam: document.body.getAttribute('data-exam') || '',
      paper: document.body.getAttribute('data-paper') || ''
    };
  }
  function paperDataPath() {
    return 'papers-data/' + cfg().paper + '.json';
  }
  // ?answers=1 turns the test into a study mode that reveals every answer.
  var ANSWERS_MODE = /(?:^|[?&])answers=1/.test(String(location.search || ''));

  // Research Team methods (data/research-invented.json) and a rule-based
  // "quick trick" so a solution shows both the full method and a fast guess.
  var RESEARCH = {};
  try {
    fetch('data/research-invented.json').then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { RESEARCH = (j && j.methods) || {}; }).catch(function () {});
  } catch (e) {}
  function _qaKey(t) { return String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 160); }
  function researchFor(t) { return RESEARCH[_qaKey(t)] || null; }
  // Deterministic fingerprint checks (scripts/digital-check-questions.js):
  // zero-model elimination of arithmetic-MCQ options via mod 9 / mod 11.
  var DIGITAL = {};
  try {
    fetch('data/digital-checks.json').then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { DIGITAL = (j && j.items) || {}; }).catch(function () {});
  } catch (e) {}
  function digitalFor(t) { return DIGITAL[_qaKey(t)] || null; }
  var EXPLAIN = {};
  try {
    fetch('data/question-explain.json').then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { EXPLAIN = (j && j.items) || {}; }).catch(function () {});
  } catch (e) {}
  function explainFor(t) { return EXPLAIN[_qaKey(t)] || null; }
  function quickTrick(t) {
    var s = String(t || '').toLowerCase();
    if (/average|mean/.test(s)) return 'The average must lie between the smallest and largest value, pulled toward the biggest group — reject any option outside that band.';
    if (/scheme|invest|principal|compound|semi-?annual|per annum/.test(s)) return 'Work out the whole amount at the base rate once; moving part of it to a scheme that compounds more often adds only a small margin — so pick the option just above (or below) that base figure and eliminate the far ones.';
    if (/percentage|percent|% ?increase|% ?decrease/.test(s)) return 'Build from 10% (shift the decimal), then add multiples; pick the option nearest your estimate.';
    if (/ratio|proportion|respectively/.test(s)) return 'Add the parts for the denominator, then scale; the answer is a simple fraction of the total.';
    if (/profit|loss|cost price|selling price|marked price|discount/.test(s)) return 'Take CP = 100, apply the percentage, then convert — SP/CP gives the answer directly.';
    if (/time and work|efficiency|together|days|hours/.test(s)) return 'Convert to per-day rates, add for "together", and invert; together is always faster than the fastest alone.';
    if (/speed|distance|train|km\/|m\/s/.test(s)) return 'Speeds are in inverse ratio to times for the same distance; fix units first (×5/18 for km/h to m/s).';
    if (/interest|simple|compound/.test(s)) return 'SI grows linearly (P×R×T/100); CI is slightly more — estimate and pick the nearest, not the linear value.';
    if (/data interpretation|chart|graph|pie|bar|table/.test(s)) return 'Read the axis units first; the answer is usually a clean round figure — reject odd ones.';
    if (/probability|chance/.test(s)) return 'Probability = favourable ÷ total; eliminate options above 1 or outside the obvious range.';
    if (/area|perimeter|volume|radius|diameter/.test(s)) return 'Write the formula, keep units consistent, and sanity-check the magnitude (areas scale as the square).';
    // non-quant variants: give every paper type its own fastest method
    if (/assertion|reason\s*\(r\)|both a and r|a\) and \(r\)/.test(s)) return 'Read the Reason first: if (R) is false the answer is not "both true"; if (R) is true but does not explain (A), choose the "true but not the explanation" option.';
    if (/match the following|match (list|column)|list i with list ii|column i with/.test(s)) return 'Anchor the one pair you are sure of, then strike out every option that breaks it — that usually kills two options at once.';
    if (/chronolog|arrange.*order|correct (sequence|order)|sequence of events|earliest/.test(s)) return 'Fix the earliest and the latest item; only an option that starts with the earliest (and ends with the latest) can be right — eliminate the rest.';
    if (/how many of the (above|following)|how many statements|number of correct|number of incorrect/.test(s)) return 'Find the one statement whose truth you are sure of; it cuts the "how many" choices roughly in half, then test only the borderline one.';
    if (/consider the following statements|which of the (above|following) statements|statements? (is|are) (correct|incorrect)/.test(s)) return 'Judge the single most doubtful statement first; if it is false, every option that includes it drops away — often only one survives.';
    if (/odd one|does not belong|different from the others/.test(s)) return 'Name the common trait shared by three options; the one lacking that trait is the answer.';
    if (/correctly matched|correct pair|correctly paired/.test(s)) return 'Test each option against the one pair you know is solid; reject any option that contains a pair you know is wrong.';
    if (/always|never|first ever|largest|highest|all of the above|none of the above/.test(s)) return 'Absolute words (always/never/only/first) are usually wrong unless certain; "all/none of the above" is right only when every middle option is confirmed.';
    return 'Eliminate absurd or absolute claims first, then pick the most specific survivor; if it is a number, estimate the magnitude and drop options far from it.';
  }


  var state = {
    questions: [],
    current: 0,
    answers: {},        // qIndex -> option index
    marked: {},         // qIndex -> true
    timeLeft: 0,        // seconds
    timerId: null,
    started: false,
    submitted: false,
    totalTime: 0,
    sections: [],       // [{name, color, indices:[qIndex,…]}]
    sectionOf: {}       // qIndex -> section position
  };

  var els = {
    grid: document.getElementById('questionGrid'),
    timer: document.getElementById('timerDisplay'),
    currentQ: document.getElementById('currentQuestion'),
    qText: document.getElementById('qText'),
    options: document.getElementById('options'),
    markBtn: document.getElementById('markBtn'),
    nextBtn: document.getElementById('nextBtn'),
    prevBtn: document.getElementById('prevBtn'),
    submitBtn: document.getElementById('submitBtn'),
    revealBtn: document.getElementById('revealBtn'),
    resultPanel: document.getElementById('resultPanel'),
    scoreDisplay: document.getElementById('scoreDisplay'),
    percentileDisplay: document.getElementById('percentileDisplay'),
    accuracyDisplay: document.getElementById('accuracyDisplay'),
    reviewList: document.getElementById('reviewList'),
    testWrapper: document.getElementById('testWrapper'),
    introPanel: document.getElementById('introPanel'),
    startBtn: document.getElementById('startBtn'),
    paperTitle: document.getElementById('paperTitle'),
    paperMeta: document.getElementById('paperMeta'),
    introTitle: document.getElementById('introTitle'),
    introDesc: document.getElementById('introDesc'),
    introQuestions: document.getElementById('introQuestions'),
    introMarks: document.getElementById('introMarks'),
    introMinutes: document.getElementById('introMinutes'),
    introSections: document.getElementById('introSections'),
    introList: document.getElementById('introList'),
    sectionNav: document.getElementById('sectionNav'),
    qSection: document.getElementById('qSection'),
    testHeader: document.querySelector('.test-header')
  };

  function loadPaper() {
    fetch(paperDataPath())
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var meta = d;
        var arr = Array.isArray(d) ? d : (d.questions || []);
        state.questions = arr.map(function (q, i) {
          var opts = (q.options || []).map(function (o) {
            return typeof o === 'string' ? o : (o && (o.text || o.t || o.label)) || '';
          });
          var correct = 0;
          if (Array.isArray(q.options)) {
            var ci = q.options.findIndex(function (o) { return o && o.correct === true; });
            if (ci >= 0) correct = ci;
          }
          if (q.correct != null) correct = q.correct;
          else if (q.answer != null) correct = q.answer;
          return {
            index: i,
            text: q.text || q.question || '',
            options: opts,
            correct: correct,
            section: q.section || '',
            chart: q.chart || '',
            solution: q.solution || q.explain || ''
          };
        });
        state.totalQuestions = state.questions.length;
        // Determine timer minutes from meta or default 60
        var mins = 60;
        if (d.timerMinutes) mins = d.timerMinutes;
        else if (d.meta && d.meta.timerMinutes) mins = d.meta.timerMinutes;
        else if (state.totalQuestions) mins = Math.max(5, Math.round(state.totalQuestions / 1.5));
        state.totalTime = mins * 60;
        state.timeLeft = state.totalTime;

        if (els.paperTitle) els.paperTitle.textContent = (meta.pageTitle || meta.paper || cfg().paper);
        if (els.paperMeta) {
          els.paperMeta.textContent =
            (meta.exam || '') + ' · ' + state.totalQuestions + ' Q · ' +
            mins + ' min · ' + (d.pageDesc || '');
        }
        var mq = document.getElementById('metaQuestions'); if (mq) mq.textContent = state.totalQuestions;
        var me = document.getElementById('metaExam'); if (me) me.textContent = (meta.exam || cfg().exam || 'Paper');
        var mt = document.getElementById('metaTime'); if (mt) mt.textContent = mins + ' min';

        if (!state.questions.length) {
          if (els.introPanel) els.introPanel.style.display = 'block';
          if (els.qText) els.qText.innerHTML = 'This paper has no questions. <a href="mock-test.html">Choose another paper →</a>';
          return;
        }

        // Real exam window: show the instructions screen first. The timer only
        // starts when the candidate presses Start Test (see beginTest), so the
        // clock never runs while they are reading the rules.
        buildSections(d);
        updateTimerDisplay();
        renderIntro(d, meta, mins);
      })
      .catch(function (e) {
        console.error('Mock test: failed to load paper', e);
        if (els.qText) els.qText.innerHTML = 'Could not load this paper. <a href="mock-test.html">Browse papers →</a>';
      });
  }

  // Group the paper into its sections (in first-appearance order) so the runner
  // can offer section-wise navigation and colour the palette.
  function buildSections(d) {
    var defs = Array.isArray(d.sections) ? d.sections : [];
    var names = [];
    state.questions.forEach(function (q) {
      var name = q.section || '';
      if (names.indexOf(name) < 0) names.push(name);
    });
    state.sections = names.map(function (name) {
      var def = null;
      for (var k = 0; k < defs.length; k++) { if (defs[k] && defs[k].name === name) { def = defs[k]; break; } }
      return {
        name: name || 'Section',
        color: (def && def.color) || '#3b82f6',
        indices: state.questions.map(function (q, i) { return (q.section || '') === name ? i : -1; })
          .filter(function (i) { return i >= 0; })
      };
    });
    state.sectionOf = {};
    state.sections.forEach(function (s, si) { s.indices.forEach(function (i) { state.sectionOf[i] = si; }); });
  }

  // The instructions screen: paper stats, the rules, and a Start button. This is
  // what gives the test a real exam feel before the clock begins.
  function renderIntro(d, meta, mins) {
    if (!els.introPanel) { beginTest(); return; }
    var total = state.totalQuestions;
    var hasMarks = typeof d.totalMarks === 'number' && d.totalMarks > 0;
    var marks = hasMarks ? d.totalMarks : total;
    var nSec = state.sections.length;
    if (els.introTitle) els.introTitle.textContent = (meta.pageTitle || meta.paper || d.title || 'Mock Test');
    if (els.introDesc) {
      els.introDesc.textContent = d.pageDesc || d.meta ||
        ((meta.exam ? meta.exam + ' mock test' : 'Full-length mock test') + ' with a timer, section-wise navigation and detailed solutions.');
    }
    if (els.introQuestions) els.introQuestions.textContent = total;
    if (els.introMarks) els.introMarks.textContent = marks;
    if (els.introMinutes) els.introMinutes.textContent = mins;
    if (els.introSections) els.introSections.textContent = nSec || 1;
    var negative = d.negativeNote || (d.negativeMarking ? ('Negative marking: ' + d.negativeMarking + ' for each wrong answer.') : '');
    var list = [
      'The test has ' + (nSec > 1 ? nSec + ' sections with a total of ' : '') + total + ' question' + (total === 1 ? '' : 's') + '.',
      'You have ' + mins + ' minutes. The timer starts only when you press Start Test.',
      hasMarks ? ('The test carries a total of ' + marks + ' marks.') : 'Each question carries its indicated marks.',
      negative,
      'You can mark questions for review and move freely between sections and questions.',
      'Use the question palette to see which questions are answered, not answered, or marked.',
      'The test will auto-submit when the time runs out.'
    ].filter(Boolean);
    if (els.introList) els.introList.innerHTML = list.map(function (x) { return '<li>' + x + '</li>'; }).join('');
    if (els.testWrapper) els.testWrapper.style.display = 'none';
    if (els.resultPanel) els.resultPanel.style.display = 'none';
    els.introPanel.style.display = 'block';
    window.scrollTo({ top: 0 });
  }

  // Start the test: hide the instructions, reveal the runner, start the clock.
  function beginTest() {
    if (els.introPanel) els.introPanel.style.display = 'none';
    if (els.resultPanel) els.resultPanel.style.display = 'none';
    if (els.testWrapper) els.testWrapper.style.display = 'block';
    state.started = true;
    renderSectionNav();
    renderGrid();
    startTimer();
    showQuestion(0);
  }

  function renderSectionNav() {
    if (!els.sectionNav) return;
    if (state.sections.length <= 1) { els.sectionNav.style.display = 'none'; return; }
    els.sectionNav.style.display = '';
    els.sectionNav.innerHTML = '';
    state.sections.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'section-tab';
      b.style.borderLeftColor = s.color || '#3b82f6';
      b.innerHTML = s.name + '<span class="st-count">' + s.indices.length + '</span>';
      b.onclick = function () { if (s.indices.length) showQuestion(s.indices[0]); };
      els.sectionNav.appendChild(b);
    });
    updateSectionNav();
  }

  function updateSectionNav() {
    if (!els.sectionNav || state.sections.length <= 1) return;
    var si = state.sectionOf[state.current];
    var tabs = els.sectionNav.querySelectorAll('.section-tab');
    for (var k = 0; k < tabs.length; k++) {
      tabs[k].className = 'section-tab' + (k === si ? ' active' : '');
      tabs[k].style.borderLeftColor = (state.sections[k] && state.sections[k].color) || '#3b82f6';
    }
  }

  function renderGrid() {
    if (!els.grid) return;
    els.grid.innerHTML = '';
    state.questions.forEach(function (q, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'q-chip';
      btn.textContent = i + 1;
      var _si = state.sectionOf ? state.sectionOf[i] : -1;
      var _sec = (_si >= 0) ? state.sections[_si] : null;
      if (_sec && state.sections.length > 1) { btn.style.borderLeftColor = _sec.color; btn.classList.add('section-body'); }
      btn.onclick = function () { showQuestion(i); };
      els.grid.appendChild(btn);
    });
    updateChipStates();
  }

  function updateChipStates() {
    if (!els.grid) return;
    var chips = els.grid.querySelectorAll('.q-chip');
    chips.forEach(function (chip, i) {
      chip.className = 'q-chip';
      if (state.marked[i]) chip.classList.add('marked');
      if (state.answers[i] != null) chip.classList.add('answered');
      if (i === state.current) chip.classList.add('current');
    });
  }

  function showQuestion(i) {
    if (i < 0 || i >= state.questions.length) return;
    state.current = i;
    var q = state.questions[i];
    var _chartEl = document.getElementById('qChart');
    if (_chartEl) _chartEl.innerHTML = q.chart || '';
    if (els.qText) els.qText.textContent = 'Q' + (i + 1) + '. ' + q.text;
    if (els.currentQ) els.currentQ.textContent = 'Question ' + (i + 1) + ' of ' + state.questions.length;
    if (els.options) {
      els.options.innerHTML = '';
      q.options.forEach(function (opt, j) {
        var label = document.createElement('label');
        label.className = 'q-option';
        var radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = 'q' + i;
        radio.value = j;
        radio.checked = state.answers[i] === j;
        radio.onchange = function () { selectOption(i, j); };
        var span = document.createElement('span');
        span.textContent = String.fromCharCode(65 + j) + ') ' + opt;
        label.appendChild(radio);
        label.appendChild(span);
        els.options.appendChild(label);
      });
    }
    var _sb = document.getElementById('solutionBox'); if (_sb && _sb.parentNode) _sb.parentNode.removeChild(_sb);
    if (els.qSection) {
      var _si = state.sectionOf ? state.sectionOf[i] : -1;
      var _sec = (_si >= 0) ? state.sections[_si] : null;
      if (_sec && state.sections.length > 1) {
        els.qSection.style.display = 'inline-block';
        els.qSection.textContent = _sec.name;
        els.qSection.style.borderColor = _sec.color;
        els.qSection.style.color = _sec.color;
      } else {
        els.qSection.style.display = 'none';
      }
    }
    if (els.markBtn) {
      els.markBtn.textContent = state.marked[i] ? 'Unmark' : 'Mark for Review';
    }
    updateChipStates();
    updateSectionNav();
    if (ANSWERS_MODE) revealAnswer();
    var _q = els.qText || els.testWrapper;
    if (_q && _q.getBoundingClientRect) {
      var _y = _q.getBoundingClientRect().top + window.pageYOffset - 80;
      window.scrollTo({ top: Math.max(0, _y), behavior: 'smooth' });
    }
  }

  function revealAnswer() {
    if (!state.questions.length) return;
    var q = state.questions[state.current];
    if (!q) return;
    if (els.options) {
      var labels = els.options.querySelectorAll('label');
      for (var j = 0; j < labels.length; j++) {
        if (j === q.correct) {
          labels[j].style.borderColor = '#34d399';
          labels[j].style.background = 'rgba(52,211,153,.12)';
        }
      }
    }
    var sol = document.getElementById('solutionBox');
    if (!sol) {
      sol = document.createElement('div');
      sol.id = 'solutionBox';
      sol.style.cssText = 'margin-top:10px;padding:10px 12px;border-radius:8px;background:rgba(52,211,153,.08);border:1px solid rgba(52,211,153,.2);font-size:.9em;color:#a1a1aa;line-height:1.6;text-align:left';
      if (els.options && els.options.parentNode) els.options.parentNode.insertBefore(sol, els.options.nextSibling);
    }
    var _res = researchFor(q.text);
    var _dc = digitalFor(q.text);
    var _trick = quickTrick(q.text);
    if (q.keyStatus === 'absent') {
      // This paper has no readable answer key: the RRB shifts were ingested from
      // a compilation whose key was a colour highlight, and a solver overlay
      // once filled in guessed answers that were wrong (CI on 2000 at 20% for
      // two years shown as 1000 instead of 880). Show no answer rather than
      // teach one.
      sol.innerHTML = '<div style="color:#fbbf24"><strong>No verified key.</strong> This paper has no readable answer key, so no answer or explanation is shown for it.</div>';
      return;
    }
    var _html = '<strong style="color:#34d399">Answer: ' + String.fromCharCode(65 + q.correct) + ') ' + (q.options[q.correct] || '') + '</strong>';
    if (q.solution) _html += '<br>' + q.solution;
    if (_trick) _html += '<div style="margin-top:8px;color:#f59e0b"><strong>⚡ Quick guess:</strong> ' + _trick + '</div>';
    if (_dc) {
      var _keptTxt = (_dc.options || []).filter(function (o) { return o.keep; }).map(function (o) { return o.text; }).join(', ');
      var _fpTxt = _dc.fp ? ' (mod 9 = ' + (_dc.fp.m9 == null ? '\u2014' : _dc.fp.m9) + ', mod 11 = ' + (_dc.fp.m11 == null ? '\u2014' : _dc.fp.m11) + ')' : '';
      _html += '<div style="margin-top:8px;color:#34d399"><strong>\uD83D\uDD22 Fingerprint check \u2014 mod 99, no model:</strong> ' + (_dc.expr ? '<code>' + _dc.expr + '</code> ' : '') + 'eliminates ' + _dc.eliminated + ' of ' + (_dc.options || []).length + ' options \u2014 only <strong>' + _keptTxt + '</strong> survives' + _fpTxt + '</div>';
    }
    if (_res) {
      if (_res.status === 'no_shortcut') {
        _html += '<div style="margin-top:8px;color:#fbbf24"><strong>\uD83D\uDD0E Research Team \u2014 no shortcut exists:</strong>' + (_res.shortcut ? '<div style="margin:4px 0">' + _res.shortcut + '</div>' : '') + (_res.steps && _res.steps.length ? '<ol style="margin:4px 0 0 18px">' + _res.steps.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>' : '') + '</div>';
      } else {
      var _vis = String(_res.visual || '');
      var _visHtml = _vis ? (/<svg[\s>]/i.test(_vis) ? '<div style="margin:6px 0">' + _vis + '</div>' : '<div style="color:#93c5fd;margin:4px 0">\uD83D\uDDBC Visualise: ' + _vis + '</div>') : '';
      var _faster = _res.faster ? '<div style="color:#34d399;margin:4px 0">\u23F1 ' + _res.faster + '</div>' : '';
      var _why = _res.why ? '<div style="color:#a7f3d0;margin:4px 0">\u2713 Why valid: ' + _res.why + '</div>' : '';
      var _novel = _res.novel ? '<div style="color:#c4b5fd;margin:4px 0">\u2728 ' + _res.novel + '</div>' : '';
      var _sid = 'sketch' + state.current;
      var _sketch = '<div style="margin-top:6px"><button type="button" style="padding:4px 10px;border-radius:8px;border:1px solid #334155;background:transparent;color:#93c5fd;cursor:pointer;font-size:.8em" onclick="(function(c){c.style.display=(c.style.display===\'block\'?\'none\':\'block\');if(window.__initSketch)window.__initSketch(c);})(document.getElementById(\'' + _sid + '\'))">\u270F\uFE0F Draw your own</button><canvas id="' + _sid + '" width="360" height="220" style="display:none;margin-top:6px;background:#0b0b0e;border:1px solid #334155;border-radius:8px;touch-action:none;cursor:crosshair"></canvas></div>';
      _html += '<div style="margin-top:8px;color:#c4b5fd"><strong>\uD83E\uDDEA Research Team \u2014 ' + (_res.status === 'verified' ? '<span style="color:#34d399">\u2705 VERIFIED</span> \u00B7 ' : '') + (_res.name || 'shortcut') + (_res.seconds ? ' (' + _res.seconds + 's)' : '') + ':</strong>' + (_res.shortcut ? '<div style="color:#f59e0b;margin:4px 0">\u26A1 ' + _res.shortcut + '</div>' : '') + _faster + _why + _novel + _visHtml + '<ol style="margin:4px 0 0 18px">' + (_res.steps || []).map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>' + _sketch + '</div>';
      }
    }
    var _ex = explainFor(q.text);
    if (_ex) {
      var _cl = String.fromCharCode(65 + q.correct);
      var _exHtml = '<div style="margin-top:8px;color:#93c5fd"><strong>Why ' + _cl + ' is right:</strong> ' + (_ex.whyCorrect || '') + '</div>';
      var _w = '';
      q.options.forEach(function (o, j) {
        if (j === q.correct) return;
        var L = String.fromCharCode(65 + j);
        var why = (_ex.wrong || {})[L];
        if (why) _w += '<li><strong>' + L + ') ' + o + '</strong> — ' + why + '</li>';
      });
      if (_w) _exHtml += '<div style="margin-top:4px;color:#fca5a5"><strong>Why the others are wrong:</strong><ul style="margin:4px 0 0 18px">' + _w + '</ul></div>';
      _html += _exHtml;
    }
    sol.innerHTML = _html;
  }

  function selectOption(qIndex, optIndex) {
    state.answers[qIndex] = optIndex;
    updateChipStates();
  }

  function toggleMark() {
    state.marked[state.current] = !state.marked[state.current];
    if (els.markBtn) els.markBtn.textContent = state.marked[state.current] ? 'Unmark' : 'Mark for Review';
    updateChipStates();
  }

  function next() { if (state.current < state.questions.length - 1) showQuestion(state.current + 1); }
  function prev() { if (state.current > 0) showQuestion(state.current - 1); }

  function startTimer() {
    if (state.timerId) return;
    state.timerId = setInterval(function () {
      state.timeLeft--;
      updateTimerDisplay();
      if (state.timeLeft <= 0) autoSubmit();
    }, 1000);
    updateTimerDisplay();
  }

  function updateTimerDisplay() {
    if (!els.timer) return;
    var m = Math.floor(state.timeLeft / 60);
    var s = state.timeLeft % 60;
    els.timer.textContent =
      (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    if (state.timeLeft < 300) els.timer.style.color = '#ef4444';
  }

  function autoSubmit() {
    if (state.timerId) { clearInterval(state.timerId); state.timerId = null; }
    submitTest();
  }

  function submitTest() {
    state.submitted = true;
    if (state.timerId) { clearInterval(state.timerId); state.timerId = null; }

    var correct = 0, attempted = 0, wrong = 0;
    state.questions.forEach(function (q, i) {
      if (state.answers[i] != null) {
        attempted++;
        if (state.answers[i] === q.correct) correct++;
        else wrong++;
      }
    });
    var accuracy = attempted ? Math.round((correct / attempted) * 100) : 0;

    // Percentile simulation: based on accuracy + speed
    var timeTaken = state.totalTime - state.timeLeft;
    var speedScore = timeTaken > 0 ? Math.round((attempted / timeTaken) * 60) : 0;
    var percentile = Math.min(99, Math.max(1, Math.round(accuracy * 0.6 + speedScore * 0.4)));

    // Save to performance dashboard
    var perfKey = 'perf_' + cfg().exam + '_' + cfg().paper;
    var perf = JSON.parse(localStorage.getItem(perfKey) || '{}');
    perf.lastAttempt = {
      date: new Date().toISOString(),
      correct: correct,
      attempted: attempted,
      wrong: wrong,
      accuracy: accuracy,
      percentile: percentile,
      timeTaken: timeTaken,
      totalTime: state.totalTime
    };
    var history = perf.history || [];
    history.push(perf.lastAttempt);
    if (history.length > 50) history = history.slice(-50);
    perf.history = history;
    perf.bestAccuracy = Math.max(perf.bestAccuracy || 0, accuracy);
    perf.bestPercentile = Math.max(perf.bestPercentile || 0, percentile);
    localStorage.setItem(perfKey, JSON.stringify(perf));

    // Show results
    if (els.testWrapper) els.testWrapper.style.display = 'none';
    if (els.introPanel) els.introPanel.style.display = 'none';
    if (els.resultPanel) {
      els.resultPanel.style.display = 'block';
      if (els.scoreDisplay) els.scoreDisplay.textContent = correct + ' / ' + state.questions.length;
      if (els.percentileDisplay) els.percentileDisplay.textContent = percentile + ' percentile';
      if (els.accuracyDisplay) els.accuracyDisplay.textContent = accuracy + '% accuracy';
      renderReview();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderReview() {
    if (!els.reviewList) return;
    els.reviewList.innerHTML = '';
    state.questions.forEach(function (q, i) {
      var userAns = state.answers[i] != null ? q.options[state.answers[i]] : null;
      var isCorrect = state.answers[i] === q.correct;
      var item = document.createElement('div');
      item.className = 'review-item ' + (isCorrect ? 'correct' : 'incorrect');
      var optLetters = q.options.map(function (_, j) { return String.fromCharCode(65 + j); });
      var userLetter = state.answers[i] != null ? optLetters[state.answers[i]] : '--';
      var correctLetter = optLetters[q.correct];
      var _revRes = researchFor(q.text), _revTrick = quickTrick(q.text), _revDc = digitalFor(q.text);
      var _revEx = explainFor(q.text);
      var _revWrong = '';
      if (_revEx) {
        q.options.forEach(function (o, j) { if (j === q.correct) return; var L = String.fromCharCode(65 + j); var w = (_revEx.wrong || {})[L]; if (w) _revWrong += '<li><strong>' + L + ') ' + o + '</strong> — ' + w + '</li>'; });
      }
      item.innerHTML =
        '<div class="review-q">Q' + (i + 1) + '. ' + q.text + '</div>' +
        '<div class="review-ans">Your answer: <strong>' + userLetter + '</strong> ' +
        (userAns ? userAns : '') + '</div>' +
        '<div class="review-correct">Correct: <strong>' + correctLetter + '</strong> ' + q.options[q.correct] + '</div>' +
        (q.solution ? '<div class="review-sol">Solution: ' + q.solution + '</div>' : '') +
        (_revTrick ? '<div class="review-sol" style="color:#f59e0b">⚡ ' + _revTrick + '</div>' : '') +
        (_revRes ? '<div class="review-sol" style="color:#c4b5fd">🧪 ' + (_revRes.status === 'verified' ? '✅ ' : (_revRes.status === 'no_shortcut' ? '🔎 ' : '')) + (_revRes.name || 'Research method') + ': ' + (_revRes.shortcut ? '⚡ ' + _revRes.shortcut + ' — ' : '') + (_revRes.steps || []).join(' → ') + '</div>' : '') +
        (_revDc ? '<div class="review-sol" style="color:#34d399">🔢 mod 99: eliminates ' + _revDc.eliminated + ' of ' + (_revDc.options || []).length + ' options — ' + (_revDc.options || []).filter(function (o) { return o.keep; }).map(function (o) { return o.text; }).join(', ') + ' survives</div>' : '') +
        (_revEx ? '<div class="review-sol" style="color:#93c5fd"><strong>Why ' + correctLetter + ' is right:</strong> ' + (_revEx.whyCorrect || '') + '</div>' : '') +
        (_revWrong ? '<div class="review-sol" style="color:#fca5a5"><strong>Why the others are wrong:</strong><ul style="margin:4px 0 0 18px">' + _revWrong + '</ul></div>' : '');
      els.reviewList.appendChild(item);
    });
  }

  // Wire up buttons
  function wire() {
    if (els.startBtn) els.startBtn.onclick = beginTest;
    if (els.markBtn) els.markBtn.onclick = toggleMark;
    if (els.nextBtn) els.nextBtn.onclick = next;
    if (els.prevBtn) els.prevBtn.onclick = prev;
    if (els.submitBtn) els.submitBtn.onclick = function () {
      if (ANSWERS_MODE || !state.started) { submitTest(); return; }
      var attempted = Object.keys(state.answers).length;
      var marked = Object.keys(state.marked).filter(function (k) { return state.marked[k]; }).length;
      var ok = window.confirm(
        'Submit the test?\n\nAnswered: ' + attempted + ' of ' + state.questions.length +
        (marked ? '\nMarked for review: ' + marked : '') +
        '\n\nOnce submitted you cannot change your answers.'
      );
      if (ok) submitTest();
    };
    if (els.revealBtn) {
      if (ANSWERS_MODE) { els.revealBtn.onclick = revealAnswer; }
      else { els.revealBtn.style.display = 'none'; }
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { wire(); loadPaper(); });
  else { wire(); loadPaper(); }
})();
