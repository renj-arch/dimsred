/* DIVINITY — shared interactive components */
(function () {
  'use strict';
  var DV = window.DV;
  var C = DV.components = {};
  var esc = DV.esc, attr = DV.attr;

  /* ---------- prominent search box with live autocomplete ---------- */
  C.searchBox = function (id, opts) {
    opts = opts || {};
    var val = opts.value ? attr(opts.value) : '';
    return '<div class="searchbox ' + (opts.hero ? 'searchbox-hero' : '') + '" data-searchbox>' +
      '<form class="searchbox-inner" role="search" action="' + DV.BASE + 'search.html" method="get">' +
      DV.icon('search') +
      '<label class="sr-only" for="' + id + '">Search DIVINITY</label>' +
      '<input type="search" id="' + id + '" name="q" value="' + val + '" placeholder="' + attr(DV.t('search.placeholder', 'Search a saint, scripture, medicine, plant, teaching or discovery...')) + '" autocomplete="off" spellcheck="false" aria-controls="' + id + 'Panel" aria-expanded="false">' +
      '<button class="btn btn-primary" type="submit">' + esc(DV.t('search.button', 'Search')) + '</button></form>' +
      '<div class="search-panel" id="' + id + 'Panel" role="listbox" aria-label="Search suggestions" hidden></div>' +
      (opts.suggestions === false ? '' : '<div class="search-suggests"><span class="lbl">' + esc(DV.t('search.try', 'Try')) + '</span>' + DV.EXAMPLES.slice(0, opts.maxExamples || 5).map(function (ex) { return '<button type="button" data-example="' + attr(ex) + '">' + esc(ex) + '</button>'; }).join('') + '</div>') +
      '</div>';
  };
  C.wireSearchBoxes = function (root) {
    DV.qsa('[data-searchbox]', root || document).forEach(function (box) {
      if (box.__wired) return; box.__wired = true;
      var input = DV.qs('input[type="search"]', box), panel = DV.qs('.search-panel', box);
      function close() { panel.hidden = true; input.setAttribute('aria-expanded', 'false'); }
      function draw() {
        var q = input.value.trim();
        if (q.length < 2) { close(); return; }
        var s = DV.suggest(q, 6), html = '';
        if (s.suggestion) html += '<div class="sp-label">Did you mean <button type="button" class="chip" data-suggest="' + attr(s.suggestion) + '">' + esc(s.suggestion) + '</button>?</div>';
        if (!s.items.length) html += '<div class="sp-empty">No direct suggestions. Press Enter to search everything.</div>';
        else html += '<div class="sp-label">Suggestions</div>' + s.items.map(function (d) { return '<a role="option" href="' + attr(d.url) + '"><span class="sp-ico">' + DV.icon(DV.TYPE[d.type] ? DV.TYPE[d.type].icon : 'search') + '</span><span><span class="sp-title">' + esc(d.title) + '</span><span class="sp-meta">' + esc(d.typeLabel) + (d.subtitle ? ' · ' + esc(d.subtitle) : '') + '</span></span></a>'; }).join('');
        html += '<a href="' + DV.BASE + 'search.html?q=' + encodeURIComponent(q) + '"><span class="sp-ico">' + DV.icon('arrow') + '</span><span class="sp-title">See all results for “' + esc(q) + '”</span></a>';
        panel.innerHTML = html; panel.hidden = false; input.setAttribute('aria-expanded', 'true');
        DV.qsa('[data-suggest]', panel).forEach(function (b) { b.addEventListener('click', function () { input.value = b.getAttribute('data-suggest'); input.focus(); draw(); }); });
      }
      input.addEventListener('input', DV.debounce(draw, 110));
      input.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
      input.addEventListener('blur', function () { setTimeout(close, 150); });
      input.addEventListener('focus', function () { if (input.value.trim().length >= 2) draw(); });
      DV.qsa('[data-example]', box).forEach(function (b) { b.addEventListener('click', function () { input.value = b.getAttribute('data-example'); input.focus(); draw(); }); });
    });
  };

  /* ---------- Knowledge Journey ---------- */
  C.journey = function (data, opts) {
    opts = opts || {};
    var js = data.journeys || [];
    if (!js.length) return '';
    return '<div class="journey" id="journeyBox">' +
      '<div class="chips" role="tablist" aria-label="Knowledge journeys" id="journeyTabs">' + js.map(function (j, i) { return '<button type="button" class="chip" role="tab" aria-selected="' + (i === 0 ? 'true' : 'false') + '" data-journey="' + attr(j.id) + '">' + esc(j.title) + '</button>'; }).join('') + '</div>' +
      '<div id="journeyBody" style="margin-top:18px"></div></div>';
  };
  C.wireJourney = function (root, data) {
    var box = DV.qs('#journeyBox', root); if (!box) return;
    var js = data.journeys || []; if (!js.length) return;
    var activeId = js[0].id;
    function render() {
      var j = js.find(function (x) { return x.id === activeId; }) || js[0];
      var saved = DV.state.journey[j.id]; var step = typeof saved === 'number' ? Math.min(saved, j.steps.length - 1) : 0;
      var st = j.steps[step], n = DV.nodes[st.node] || { title: st.node, typeLabel: '', summary: '', url: '#' };
      var done = step >= j.steps.length - 1;
      var body = DV.qs('#journeyBody', box);
      body.innerHTML = '<p class="eyebrow" style="margin-bottom:4px">' + esc(j.title) + ' · Step ' + (step + 1) + ' of ' + j.steps.length + '</p>' +
        '<p class="small muted" style="margin-bottom:14px">' + esc(j.intro) + '</p>' +
        '<ol class="journey-steps" aria-label="Journey steps">' + j.steps.map(function (s, i) { return '<li><button type="button" data-step="' + i + '" class="' + (i === step ? '' : (i < step ? 'done' : '')) + '" ' + (i === step ? 'aria-current="step"' : '') + ' aria-label="Step ' + (i + 1) + '">' + (i < step ? '✓' : (i + 1)) + '</button></li>'; }).join('') + '</ol>' +
        '<div class="journey-step"><div class="entry-kicker"><span>' + esc(n.typeLabel || 'Entry') + '</span></div><h3>' + esc(n.title) + '</h3><p>' + esc(st.note) + '</p>' + (n.summary ? '<p class="small muted clamp-3">' + esc(n.summary) + '</p>' : '') + '<p><a class="link-arrow" href="' + attr(n.url) + '">Open ' + esc(n.title) + '</a></p></div>' +
        '<div class="journey-nav"><button type="button" class="btn btn-ghost" data-jnav="prev" ' + (step === 0 ? 'disabled' : '') + '>' + DV.icon('left') + ' Previous</button><button type="button" class="btn btn-primary" data-jnav="next">' + (done ? 'Finish journey' : 'Next step') + DV.icon('right') + '</button></div>';
      DV.qsa('[data-journey]', box).forEach(function (b) { var on = b.getAttribute('data-journey') === j.id; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.classList.toggle('active', on); });
      DV.qsa('[data-step]', body).forEach(function (b) { b.addEventListener('click', function () { DV.state.journey[j.id] = parseInt(b.getAttribute('data-step'), 10); DV.save(); render(); }); });
      var prev = DV.qs('[data-jnav="prev"]', body), next = DV.qs('[data-jnav="next"]', body);
      if (prev) prev.addEventListener('click', function () { if (step > 0) { DV.state.journey[j.id] = step - 1; DV.save(); render(); } });
      if (next) next.addEventListener('click', function () { if (!done) { DV.state.journey[j.id] = step + 1; DV.save(); render(); } else { DV.toast('Journey complete — explore the linked entries to go deeper'); } });
    }
    DV.qsa('[data-journey]', box).forEach(function (b) { b.addEventListener('click', function () { activeId = b.getAttribute('data-journey'); render(); }); });
    render();
  };

  /* ---------- Discover Something New ---------- */
  C.serendipity = function () {
    return '<div class="serendipity" id="serendipity"><div id="serendipityBody"></div><div><button type="button" class="btn btn-gold" id="serendipityNext">' + DV.icon('sparkle') + ' Discover another</button></div></div>';
  };
  C.wireSerendipity = function (root) {
    var box = DV.qs('#serendipity', root); if (!box) return;
    var pool = [];
    ['articles', 'saints', 'plants', 'scriptures', 'traditions', 'concepts', 'civilizations', 'scienceTopics', 'timeline'].forEach(function (t) { Object.keys(DV.nodes).forEach(function (k) { if (DV.nodes[k].type === t) pool.push(k); }); });
    var base = Math.floor(Date.now() / 86400000), offset = 0;
    function draw() {
      var idx = (base + offset) % pool.length; offset += 7;
      var n = DV.nodes[pool[idx]];
      DV.qs('#serendipityBody', box).innerHTML = '<p class="s-kicker">Discover something new</p><div class="entry-kicker"><span>' + esc(n.typeLabel) + '</span></div><h3>' + esc(n.title) + '</h3><p>' + esc(n.summary || '') + '</p><p style="margin-top:10px"><a class="link-arrow" href="' + attr(n.url) + '">Explore this discovery</a></p>';
    }
    draw();
    var btn = DV.qs('#serendipityNext', box); if (btn) btn.addEventListener('click', draw);
  };

  /* ---------- Wisdom Across Traditions ---------- */
  C.wisdom = function (data) {
    var qs = data.wisdomQuestions || []; if (!qs.length) return '';
    return '<div id="wisdomBox"><div class="wisdom-tabs" role="tablist" aria-label="Questions across traditions">' + qs.map(function (q, i) { return '<button type="button" class="chip" role="tab" aria-selected="' + (i === 0 ? 'true' : 'false') + '" data-wq="' + attr(q.id) + '">' + esc(q.q) + '</button>'; }).join('') + '</div><div class="wisdom-panel" id="wisdomPanel" role="tabpanel"></div></div>';
  };
  C.wireWisdom = function (root, data) {
    var box = DV.qs('#wisdomBox', root); if (!box) return;
    var qs = data.wisdomQuestions || []; if (!qs.length) return;
    function render(id) {
      var q = qs.find(function (x) { return x.id === id; }) || qs[0];
      DV.qs('#wisdomPanel', box).innerHTML = '<div class="entry-kicker">Wisdom across traditions</div><h3 style="font-size:var(--step-2)">' + esc(q.q) + '</h3><p class="small muted">' + esc(q.note) + '</p><div class="wisdom-grid">' + q.traditions.map(function (t) { return '<div class="wisdom-tradition"><h4>' + esc(t.name) + '</h4><p>' + esc(t.view) + '</p><div class="source-list" style="font-size:.76rem">' + (t.sources || []).map(function (s) { return '<a href="' + attr(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title) + ' ↗</a>'; }).join(' · ') + '</div></div>'; }).join('') + '</div>';
      DV.qsa('[data-wq]', box).forEach(function (b) { var on = b.getAttribute('data-wq') === q.id; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.classList.toggle('active', on); });
    }
    DV.qsa('[data-wq]', box).forEach(function (b) { b.addEventListener('click', function () { render(b.getAttribute('data-wq')); }); });
    render(qs[0].id);
  };

  /* ---------- Then and Now ---------- */
  C.thenNow = function (data) {
    return '<div class="thennow-grid" id="thennowList">' + (data.thenNow || []).map(function (t) {
      return '<article class="thennow reveal" id="thennow-' + attr(t.id) + '"><div class="tn-then"><h4>Then · historical record</h4><p>' + esc(t.then) + '</p></div><div><h4>Now · modern understanding</h4><p>' + esc(t.now) + '</p></div><div class="tn-foot">' + DV.evidenceChips(t.evidence) + '<span><strong>Caution:</strong> ' + esc(t.caution) + '</span><span>' + (t.sources || []).map(function (s) { return '<a href="' + attr(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title) + ' ↗</a>'; }).join(' · ') + '</span>' + (t.related && t.related.length ? '<span>' + t.related.map(function (k) { return DV.link(k, null); }).join(' · ') + '</span>' : '') + '</div></article>';
    }).join('') + '</div>';
  };

  /* ---------- Research completeness tracker ---------- */
  C.categoryNodes = function (data, catId) {
    var keys = [];
    function byType(t, arr) { (arr || []).forEach(function (x) { var k = t + ':' + x.id; if (DV.nodes[k]) keys.push(k); }); }
    if (catId === 'divinity') { byType('concepts', data.concepts); byType('wisdom', data.wisdomQuestions); }
    else if (catId === 'religions') byType('traditions', data.traditions);
    else if (catId === 'saints') byType('saints', data.figures);
    else if (catId === 'scriptures') { byType('scriptures', data.scriptures); byType('passages', Object.keys(DV.nodes).filter(function (k) { return k.indexOf('passages:') === 0; }).map(function (k) { return DV.nodes[k]; })); }
    else if (catId === 'medicine') byType('medicine', data.medicine);
    else if (catId === 'plants') byType('plants', data.plants);
    else if (catId === 'healing') { byType('diseases', data.diseases); byType('thenNow', data.thenNow); }
    else if (catId === 'anatomy') byType('anatomy', data.anatomy);
    else if (catId === 'philosophy') { byType('philosophySchools', data.philosophySchools); byType('concepts', data.concepts); }
    else if (catId === 'civilizations') byType('civilizations', data.civilizations);
    else if (catId === 'spirituality') byType('spirituality', data.spirituality);
    else if (catId === 'science') { byType('scienceTopics', data.scienceTopics); byType('consciousness', data.consciousness); }
    else if (catId === 'consciousness') { byType('consciousness', data.consciousness); byType('scienceTopics', data.scienceTopics); }
    else if (catId === 'history') { byType('timeline', Object.keys(DV.nodes).filter(function (k) { return k.indexOf('timeline:') === 0; }).map(function (k) { return DV.nodes[k]; })); byType('civilizations', data.civilizations); }
    return keys;
  };
  C.tracker = function (data) {
    var rows = data.categories.map(function (c) {
      var keys = C.categoryNodes(data, c.id); var total = keys.length;
      var cited = keys.filter(function (k) { return (DV.nodes[k].sources || []).length > 0; }).length;
      var evidence = keys.filter(function (k) { var n = DV.nodes[k]; return (n.evidence || []).length > 0 || n.type === 'plants' || n.type === 'thenNow'; }).length;
      var score = Math.min(total / 8, 1) * 0.55 + (total ? cited / total : 0) * 0.45;
      var status = score >= 0.9 ? 'Documented' : (score >= 0.6 ? 'Developing' : 'Needs research');
      return { c: c, total: total, cited: cited, evidence: evidence, score: score, status: status };
    });
    var citedAll = rows.reduce(function (a, r) { return a + r.cited; }, 0), totalAll = rows.reduce(function (a, r) { return a + r.total; }, 0);
    return '<div class="panel"><div class="kv" style="margin-bottom:12px"><span><strong>' + totalAll + '</strong> documented entries in scope</span><span><strong>' + (totalAll ? Math.round(citedAll / totalAll * 100) : 0) + '%</strong> carry at least one cited source</span><span><strong>' + data.thenNow.length + '</strong> Then &amp; Now comparisons</span><span><strong>' + (data.connections || []).length + '</strong> sourced connections</span></div>' +
      rows.map(function (r) { return '<div class="tracker-row"><div><strong>' + esc(r.c.title) + '</strong><div class="small muted">' + r.total + ' entries · ' + r.cited + ' cited</div></div><div class="tr-meter"><div class="progress-track" role="progressbar" aria-label="' + attr(r.c.title) + ' documentation completeness" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(r.score * 100) + '"><span style="width:' + Math.round(r.score * 100) + '%"></span></div></div><span class="tr-status">' + r.status + '</span></div>'; }).join('') +
      '<p class="small muted" style="margin-top:12px">The tracker measures internal documentation — number of entries, citation coverage and evidence labels — not scholarly exhaustiveness. Areas marked “Needs research” are priorities for further work.</p></div>';
  };

  /* ---------- source statistics ---------- */
  C.allSources = function () {
    var map = {};
    function add(s, entryTitle, entryUrl) { if (!s || !s.url) return; if (!map[s.url]) map[s.url] = { title: s.title, url: s.url, entries: [] }; if (entryTitle && !map[s.url].entries.some(function (e) { return e.url === entryUrl; })) map[s.url].entries.push({ title: entryTitle, url: entryUrl }); }
    Object.keys(DV.nodes).forEach(function (k) { var n = DV.nodes[k]; (n.sources || []).forEach(function (s) { add(s, n.title, n.url); }); });
    (DV.connections || []).forEach(function (c) { var a = DV.nodes[c.a], b = DV.nodes[c.b]; (c.sources || []).forEach(function (s) { add(s, (a ? a.title : c.a) + ' ↔ ' + (b ? b.title : c.b), DV.BASE + 'graph.html'); }); });
    return map;
  };

  /* ---------- note editor ---------- */
  C.noteEditor = function (key) {
    return '<div class="panel" id="notePanel"><h3>' + DV.icon('note') + ' Your note</h3><label class="sr-only" for="noteText">Personal note for this entry</label><textarea class="input" id="noteText" placeholder="Write a private note about this entry…">' + esc(DV.noteFor(key)) + '</textarea><div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><button type="button" class="btn btn-primary btn-sm" id="noteSave">' + DV.icon('check') + ' Save note</button><button type="button" class="btn btn-ghost btn-sm" id="noteClear">Clear</button></div><p class="small muted" style="margin-top:8px">Notes stay in this browser and appear in your Library.</p></div>';
  };
  C.wireNote = function (root, key) {
    var save = DV.qs('#noteSave', root); if (!save) return;
    save.addEventListener('click', function () { DV.saveNote(key, DV.qs('#noteText', root).value); });
    var clr = DV.qs('#noteClear', root); if (clr) clr.addEventListener('click', function () { DV.qs('#noteText', root).value = ''; DV.saveNote(key, ''); });
  };

  /* ---------- action bar ---------- */
  C.actions = function (key) {
    return '<div class="actions-row">' + DV.bookmarkButton(key) +
      '<button type="button" class="btn btn-ghost btn-sm" data-cite="' + attr(key) + '">' + DV.icon('copy') + ' ' + esc(DV.t('action.copy', 'Copy citation')) + '</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-collection="' + attr(key) + '">' + DV.icon('plus') + ' ' + esc(DV.t('action.collection', 'Add to collection')) + '</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-share="' + attr((DV.nodes[key] || {}).url || '') + '">' + DV.icon('share') + ' ' + esc(DV.t('action.share', 'Share')) + '</button></div>';
  };
})();
