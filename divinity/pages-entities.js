/* DIVINITY — page renderers: religions, saints, scriptures, medicine, healing, plants, philosophy, history, science, category, topic */
(function () {
  'use strict';
  var DV = window.DV;
  var P = DV.pages = DV.pages || {};
  var C = DV.components;
  var esc = DV.esc, attr = DV.attr, icon = DV.icon, BASE = DV.BASE;

  function param(name) { return new URLSearchParams(location.search).get(name); }
  function notFound(root, what, backHref, backLabel) {
    root.innerHTML = DV.pageHead({ crumbs: [{ label: 'Home', href: BASE }, { label: 'Not found' }], title: what + ' not found', lede: 'The entry you requested does not exist in the current DIVINITY knowledge base.' }) + '<div class="wrap section"><div class="empty-state"><p>It may have been renamed or not yet documented.</p><a class="btn btn-primary" href="' + attr(backHref) + '">' + esc(backLabel) + '</a></div></div>';
    DV.setTitle(what + ' not found');
  }
  function topicCard(type, item, label) {
    var key = type + ':' + item.id, url = DV.nodes[key] ? DV.nodes[key].url : '#';
    return '<article class="card linkable reveal"><div class="entry-kicker"><span>' + esc(label) + '</span>' + (item.evidence ? '<span class="dot"></span><span>' + esc(item.evidence) + '</span>' : '') + '</div><h3><a class="card-title-link" href="' + attr(url) + '">' + esc(item.title) + '</a></h3><p class="clamp-4">' + esc(item.summary) + '</p>' + (item.keyIdeas ? '<div class="chips" style="margin:10px 0">' + item.keyIdeas.map(function (k) { return '<span class="tag">' + esc(k) + '</span>'; }).join('') + '</div>' : '') + '<div class="card-foot"><span>' + (item.sources || []).length + ' source' + ((item.sources || []).length === 1 ? '' : 's') + '</span><span class="link-arrow">Explore</span></div></article>';
  }
  function scriptureCard(s) {
    return '<article class="card linkable reveal"><a class="card-art" href="' + BASE + 'scripture.html?id=' + encodeURIComponent(s.id) + '" tabindex="-1" aria-hidden="true" style="display:block">' + DV.art.emblem('scr-' + s.id, { r: 46 }) + '</a><div class="entry-kicker"><span>' + esc(s.tradition) + '</span><span class="dot"></span><span>' + esc(s.language.split(',')[0]) + '</span></div><h3><a class="card-title-link" href="' + BASE + 'scripture.html?id=' + encodeURIComponent(s.id) + '">' + esc(s.name) + '</a></h3><p class="small muted" style="margin-bottom:6px">' + esc(s.date) + '</p><p class="clamp-3">' + esc(s.summary) + '</p><div class="card-foot"><span>' + (s.passages ? s.passages.length : 0) + ' passage' + (s.passages && s.passages.length === 1 ? '' : 's') + ' · ' + (s.sources ? s.sources.length : 0) + ' sources</span><span class="link-arrow">Read</span></div></article>';
  }
  function traditionCard(t) {
    return '<article class="card linkable reveal"><a class="card-art" href="' + BASE + 'religion.html?id=' + encodeURIComponent(t.id) + '" tabindex="-1" aria-hidden="true" style="display:block">' + DV.art.emblem('tradition-' + t.id, { r: 46 }) + '</a><div class="entry-kicker"><span>' + esc(t.region) + '</span><span class="dot"></span><span>' + esc(t.timeframe) + '</span></div><h3><a class="card-title-link" href="' + BASE + 'religion.html?id=' + encodeURIComponent(t.id) + '">' + esc(t.name) + '</a></h3><p class="clamp-4">' + esc(t.summary) + '</p><div class="chips" style="margin:10px 0">' + (t.texts || []).slice(0, 3).map(function (x) { return '<span class="tag">' + esc(x) + '</span>'; }).join('') + '</div><div class="card-foot"><span>' + (t.sources || []).length + ' sources</span><span class="link-arrow">Explore tradition</span></div></article>';
  }
  function medCard(m) {
    return '<article class="card linkable reveal"><div class="entry-kicker"><span>' + esc(m.region) + '</span><span class="dot"></span><span>' + esc(m.period) + '</span></div><h3><a class="card-title-link" href="' + BASE + 'medicine-detail.html?id=' + encodeURIComponent(m.id) + '">' + esc(m.name) + '</a></h3><p class="clamp-4">' + esc(m.summary) + '</p><div class="chips" style="margin:10px 0">' + (m.texts || []).slice(0, 2).map(function (x) { return '<span class="tag">' + esc(x) + '</span>'; }).join('') + '</div><p class="small muted" style="margin-bottom:8px"><strong>Evidence:</strong> ' + esc(m.evidence) + '</p><div class="card-foot"><span>' + (m.sources || []).length + ' sources</span><span class="link-arrow">Explore</span></div></article>';
  }

  /* ======================= RELIGIONS ======================= */
  P.religions = function (root, data) {
    root.innerHTML = DV.pageHead({ eyebrow: 'World religions', title: 'Living traditions, respectfully studied', lede: 'Histories, scriptures, practices and internal diversity across major religious traditions. Summaries are starting points — read primary texts with qualified teachers and communities.' }) +
      '<div class="wrap section" style="padding-top:26px"><div class="filters"><div class="field" style="flex:2 1 260px"><label for="relFilter">Filter traditions</label><input id="relFilter" type="search" placeholder="e.g. Sikhism, Taoism, South Asia" autocomplete="off"></div><div class="filter-meta" style="flex:1 1 200px;margin:0"><span id="relCount" role="status" aria-live="polite"></span></div></div>' +
      '<div class="grid grid-3" id="relGrid">' + data.traditions.map(traditionCard).join('') + '</div>' +
      '<div class="callout info" style="margin-top:26px"><strong>Compare without ranking.</strong> See how traditions approach shared questions in <a href="' + BASE + 'discover.html#wisdom">Wisdom Across Traditions</a>. No tradition is presented as superior to another.</div></div>';
    var inp = DV.qs('#relFilter', root), grid = DV.qs('#relGrid', root), count = DV.qs('#relCount', root);
    var cards = DV.qsa('.card', grid);
    function apply() {
      var q = inp.value.trim().toLowerCase(), shown = 0;
      data.traditions.forEach(function (t, i) { var ok = !q || (t.name + ' ' + t.summary + ' ' + t.region + ' ' + (t.texts || []).join(' ') + ' ' + (t.practices || []).join(' ')).toLowerCase().indexOf(q) !== -1; cards[i].hidden = !ok; if (ok) shown++; });
      count.textContent = shown + ' of ' + data.traditions.length + ' traditions';
    }
    inp.addEventListener('input', DV.debounce(apply, 120)); apply();
    DV.setTitle('World Religions'); DV.initReveal(root);
  };

  /* ======================= RELIGION DETAIL ======================= */
  P.religion = function (root, data) {
    var id = param('id'); var t = data.traditions.find(function (x) { return x.id === id; });
    if (!t) return notFound(root, 'Tradition', BASE + 'religions.html', 'All traditions');
    var key = 'traditions:' + t.id; DV.recordHistory(key);
    var rel = (t.related || []).concat(DV.relatedByConnections(key)).filter(function (k, i, arr) { return DV.nodes[k] && arr.indexOf(k) === i; });
    root.innerHTML = DV.pageHead({ crumbs: [{ label: 'Home', href: BASE }, { label: 'Religions', href: BASE + 'religions.html' }, { label: t.name }], eyebrow: 'World religions · ' + t.region, title: t.name, lede: t.summary, extra: '<div class="kv" style="margin-top:14px"><span><strong>Region</strong> ' + esc(t.region) + '</span><span><strong>Timeframe</strong> ' + esc(t.timeframe) + '</span><span><strong>Key texts</strong> ' + (t.texts || []).length + '</span><span><strong>Sources</strong> ' + (t.sources || []).length + '</span></div>' }) +
      '<div class="wrap detail-grid"><div class="prose">' + C.actions(key) +
      '<div class="detail-art" style="margin-bottom:22px"><div>' + DV.art.emblem('tradition-' + t.id) + '</div><div class="art-note">Original DIVINITY emblem illustration for ' + esc(t.name) + '.</div></div>' +
      '<h2>Overview</h2><p>' + esc(t.summary) + '</p>' +
      '<h2>Key texts</h2><ul>' + (t.texts || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
      '<h2>Practices</h2><div class="chips">' + (t.practices || []).map(function (x) { return '<span class="chip">' + esc(x) + '</span>'; }).join('') + '</div>' +
      '<div class="callout info" style="margin-top:24px"><strong>Respectful study.</strong> This page summarises a living tradition from public reference sources. Traditions are internally diverse; no summary replaces their scriptures, teachers or communities.</div>' +
      '<h2>Sources</h2>' + DV.sourceList(t.sources) + '<p style="margin-top:10px">' + DV.confidence(t) + '</p>' +
      '</div><aside class="side"><div class="panel"><h3>At a glance</h3><dl class="meta-list"><div><dt>Region</dt><dd>' + esc(t.region) + '</dd></div><div><dt>Timeframe</dt><dd>' + esc(t.timeframe) + '</dd></div><div><dt>Texts</dt><dd>' + (t.texts || []).map(esc).join(', ') + '</dd></div><div><dt>Practices</dt><dd>' + (t.practices || []).map(esc).join(', ') + '</dd></div></dl></div>' + C.noteEditor(key) + '</aside></div>' +
      (rel.length ? '<div class="wrap">' + DV.relatedBlock(rel, 'Related entries') + '</div>' : '');
    C.wireNote(root, key);
    DV.setTitle(t.name); DV.setDescription(t.summary);
  };

  /* ======================= SAINTS ======================= */
  function periodStart(f) {
    var p = f.period || ''; var bce = /BCE|BC\b/i.test(p);
    var m = p.match(/(\d{3,4})/); if (m) { var y = parseInt(m[1], 10); return bce ? -y : y; }
    var c = p.match(/(\d+)(?:st|nd|rd|th)\s+century/i); if (c) { var yy = (parseInt(c[1], 10) - 1) * 100 + 50; return bce ? -yy : yy; }
    return 0;
  }
  P.saints = function (root, data) {
    var trad = {}, region = {};
    data.figures.forEach(function (f) { trad[f.tradition] = 1; region[f.region] = 1; });
    function opts(o) { return Object.keys(o).sort().map(function (k) { return '<option value="' + attr(k) + '">' + esc(k) + '</option>'; }).join(''); }
    root.innerHTML = DV.pageHead({ eyebrow: 'Saints & sages', title: 'Lives of wisdom and care', lede: 'Mystics, philosophers, healers, poets and teachers across traditions — with their writings, teachings, historical context and sources. Click any figure for a full biography.' }) +
      '<div class="wrap section" style="padding-top:26px"><div class="filters"><div class="field" style="flex:2 1 220px"><label for="saintSearch">Search figures</label><input id="saintSearch" type="search" placeholder="Name, teaching, region…" autocomplete="off"></div><div class="field"><label for="saintTrad">Tradition</label><select id="saintTrad"><option value="">All traditions</option>' + opts(trad) + '</select></div><div class="field"><label for="saintRegion">Region</label><select id="saintRegion"><option value="">All regions</option>' + opts(region) + '</select></div><div class="field"><label for="saintSort">Sort</label><select id="saintSort"><option value="period">Earliest first</option><option value="name">Name A–Z</option></select></div><button type="button" class="filter-reset" id="saintReset">Reset</button></div>' +
      '<div class="filter-meta"><span id="saintCount" role="status" aria-live="polite"></span><span>Portraits are original emblem illustrations, not historical likenesses.</span></div><div class="grid grid-4" id="saintGrid"></div></div>';
    var els = { q: DV.qs('#saintSearch', root), trad: DV.qs('#saintTrad', root), region: DV.qs('#saintRegion', root), sort: DV.qs('#saintSort', root) };
    var grid = DV.qs('#saintGrid', root), count = DV.qs('#saintCount', root);
    function apply() {
      var q = els.q.value.trim().toLowerCase();
      var list = data.figures.filter(function (f) {
        if (els.trad.value && f.tradition !== els.trad.value) return false;
        if (els.region.value && f.region !== els.region.value) return false;
        if (q && (f.name + ' ' + (f.alt || '') + ' ' + f.teachings + ' ' + (f.works || []).join(' ') + ' ' + f.region + ' ' + f.tradition + ' ' + (f.bio || '')).toLowerCase().indexOf(q) === -1) return false;
        return true;
      });
      if (els.sort.value === 'name') list.sort(function (a, b) { return a.name.localeCompare(b.name); }); else list.sort(function (a, b) { return periodStart(a) - periodStart(b); });
      grid.innerHTML = list.length ? list.map(DV.figureCard).join('') : '<div class="empty-state" style="grid-column:1/-1">No figures match these filters. <button type="button" class="filter-reset" id="saintReset2">Reset filters</button></div>';
      count.textContent = list.length + ' of ' + data.figures.length + ' figures';
      var r2 = DV.qs('#saintReset2', grid); if (r2) r2.addEventListener('click', reset);
      DV.initReveal(grid);
    }
    function reset() { els.q.value = ''; els.trad.value = ''; els.region.value = ''; els.sort.value = 'period'; apply(); }
    els.q.addEventListener('input', DV.debounce(apply, 120)); els.trad.addEventListener('change', apply); els.region.addEventListener('change', apply); els.sort.addEventListener('change', apply); DV.qs('#saintReset', root).addEventListener('click', reset);
    apply();
    DV.setTitle('Saints & Sages'); DV.initReveal(root);
  };

  /* ======================= SAINT DETAIL ======================= */
  P.saint = function (root, data) {
    var id = param('id'); var f = data.figures.find(function (x) { return x.id === id; });
    if (!f) return notFound(root, 'Figure', BASE + 'saints.html', 'All saints & sages');
    var key = 'saints:' + f.id; DV.recordHistory(key);
    var rel = (f.related || []).concat(DV.relatedByConnections(key)).filter(function (k, i, arr) { return DV.nodes[k] && arr.indexOf(k) === i; });
    root.innerHTML = '<div class="wrap">' + DV.crumbs([{ label: 'Home', href: BASE }, { label: 'Saints & Sages', href: BASE + 'saints.html' }, { label: f.name }]) + '</div>' +
      '<div class="wrap detail-hero"><div><p class="eyebrow">Saint &amp; sage · ' + esc(f.tradition) + '</p><h1>' + esc(f.name) + '</h1>' + (f.alt ? '<p class="detail-sub">Also known as ' + esc(f.alt) + '</p>' : '') +
      '<div class="kv" style="margin-bottom:14px"><span><strong>Period</strong> ' + esc(f.period) + '</span><span><strong>Region</strong> ' + esc(f.region) + '</span><span><strong>Tradition</strong> ' + esc(f.tradition) + '</span></div>' +
      C.actions(key) + '<p class="lede">' + esc(f.teachings) + '</p></div>' +
      '<div class="detail-art"><div class="medallion" style="width:100%;height:auto;border-radius:0;border:0">' + DV.art.medallion(f) + '</div><div class="art-note">Original emblem illustration created for DIVINITY — not a historical portrait. Historical portraits vary by edition and are not reproduced without a clear licence.</div></div></div>' +
      '<div class="wrap detail-grid"><div class="prose">' +
      '<h2>Biography</h2><p>' + esc(f.bio || f.teachings) + '</p>' +
      '<h2>Major teachings</h2><p>' + esc(f.teachings) + '</p>' +
      (f.healing ? '<h2>Healing traditions</h2><p>' + esc(f.healing) + '</p>' : '') +
      '<h2>Books &amp; writings</h2><ul>' + (f.works || []).map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>' +
      (f.quotes && f.quotes.length ? '<h2>Quotations</h2>' + f.quotes.map(function (q) { return '<blockquote class="quote">' + esc(q) + '</blockquote>'; }).join('') : '') +
      '<h2>Historical sources</h2>' + DV.sourceList(f.sources) + '<p style="margin-top:10px">' + DV.confidence(f) + '</p>' +
      '</div><aside class="side"><div class="panel"><h3>At a glance</h3><dl class="meta-list"><div><dt>Period</dt><dd>' + esc(f.period) + '</dd></div><div><dt>Region</dt><dd>' + esc(f.region) + '</dd></div><div><dt>Tradition</dt><dd>' + esc(f.tradition) + '</dd></div><div><dt>Works</dt><dd>' + (f.works || []).length + ' listed</dd></div><div><dt>Sources</dt><dd>' + (f.sources || []).length + ' cited</dd></div></dl></div>' + C.noteEditor(key) + '</aside></div>' +
      (rel.length ? '<div class="wrap">' + DV.relatedBlock(rel, 'Related saints, texts & traditions') + '</div>' : '');
    C.wireNote(root, key);
    DV.setTitle(f.name + ' — Biography'); DV.setDescription(f.bio || f.teachings);
  };

  /* ======================= SCRIPTURES ======================= */
  P.scriptures = function (root, data) {
    root.innerHTML = DV.pageHead({ eyebrow: 'Scriptures & manuscripts', title: 'Sacred texts, read with context', lede: 'Original-language passages, parallel translations, historical context, commentary and careful reading notes — without claiming to replace scholarly editions or living teachers.' }) +
      '<div class="wrap section" style="padding-top:26px"><div class="filters"><div class="field" style="flex:2 1 260px"><label for="scrFilter">Filter scriptures</label><input id="scrFilter" type="search" placeholder="e.g. Sanskrit, Buddhism, Gurmukhi" autocomplete="off"></div><div class="filter-meta" style="flex:1 1 200px;margin:0"><span id="scrCount" role="status" aria-live="polite"></span></div></div><div class="grid grid-3" id="scrGrid">' + data.scriptures.map(scriptureCard).join('') + '</div>' +
      '<div class="callout" style="margin-top:24px"><strong>About translations.</strong> Working glosses are editorial aids and are clearly labelled. Public-domain translations (KJV 1611, Griffith 1889, Legge 1891) are credited. Translations of the Quran and other scriptures are interpretations, not the original text.</div></div>';
    var inp = DV.qs('#scrFilter', root), grid = DV.qs('#scrGrid', root), count = DV.qs('#scrCount', root); var cards = DV.qsa('.card', grid);
    function apply() {
      var q = inp.value.trim().toLowerCase(), shown = 0;
      data.scriptures.forEach(function (s, i) { var ok = !q || (s.name + ' ' + s.language + ' ' + s.tradition + ' ' + s.summary + ' ' + (s.chapters || []).join(' ')).toLowerCase().indexOf(q) !== -1; cards[i].hidden = !ok; if (ok) shown++; });
      count.textContent = shown + ' of ' + data.scriptures.length + ' scriptures';
    }
    inp.addEventListener('input', DV.debounce(apply, 120)); apply();
    DV.setTitle('Scriptures & Manuscripts'); DV.initReveal(root);
  };

  /* ======================= SCRIPTURE READER ======================= */
  P.scripture = function (root, data) {
    var id = param('id'); var s = data.scriptures.find(function (x) { return x.id === id; });
    if (!s) return notFound(root, 'Scripture', BASE + 'scriptures.html', 'All scriptures');
    var key = 'scriptures:' + s.id; DV.recordHistory(key);
    var LANG = { vedas: 'sa', upanishads: 'sa', gita: 'sa', tripitaka: 'pi', tipitaka: 'pi', gurugranth: 'pa', bible: 'he', quran: 'ar', torah: 'he', avesta: 'ae', taoteching: 'zh' };
    var lang = LANG[s.id] || '';
    var passages = s.passages || [];
    var rel = DV.relatedByConnections(key);
    root.innerHTML = '<div class="wrap" style="padding-top:20px">' + DV.crumbs([{ label: 'Home', href: BASE }, { label: 'Scriptures', href: BASE + 'scriptures.html' }, { label: s.name }]) + '</div>' +
      '<header class="page-head" style="border-bottom:0;padding-bottom:10px"><div class="wrap"><p class="eyebrow">Scripture &amp; manuscript reader · ' + esc(s.tradition) + '</p><h1>' + esc(s.name) + (s.originalName ? ' <span class="script" style="font-weight:500;color:var(--gold-ink);font-size:.62em">' + esc(s.originalName) + '</span>' : '') + '</h1><p class="lede">' + esc(s.summary) + '</p><div class="kv" style="margin-top:14px"><span><strong>Language</strong> ' + esc(s.language) + '</span><span><strong>Date</strong> ' + esc(s.date) + '</span><span><strong>Passages</strong> ' + passages.length + '</span><span><strong>Sources</strong> ' + (s.sources || []).length + '</span></div></div></header>' +
      '<div class="wrap reader"><aside class="reader-nav" aria-label="Scripture navigation"><h2>Passages</h2><ol id="scrNav">' + passages.map(function (p, i) { return '<li><a href="#passage-' + i + '" data-pnav="' + i + '"' + (i === 0 ? ' class="active"' : '') + '>' + esc(p.ref) + '</a></li>'; }).join('') + '</ol><h2 style="margin-top:18px">Context</h2><ol><li><a href="#scrContext">Historical context &amp; structure</a></li><li><a href="#scrSources">Sources</a></li><li><a href="#scrRelated">Related entries</a></li></ol></aside>' +
      '<div class="reader-main"><div class="reader-tools" role="group" aria-label="Reading tools">' +
      '<label class="sr-only" for="scrSearch">Search within this scripture</label><input class="input" id="scrSearch" type="search" placeholder="Search within ' + attr(s.name) + '" autocomplete="off">' +
      '<span class="small muted" id="scrCount" role="status" aria-live="polite"></span>' +
      '<div class="tool-group" role="group" aria-label="Text size"><button type="button" data-font="sm" aria-pressed="false" aria-label="Smaller text">A−</button><button type="button" data-font="md" aria-pressed="true" aria-label="Normal text size">A</button><button type="button" data-font="lg" aria-pressed="false" aria-label="Larger text">A+</button></div>' +
      '<div class="tool-group"><button type="button" id="parallelBtn" aria-pressed="true">Parallel translations: on</button></div></div>' +
      '<p class="small muted" style="margin-bottom:14px"><strong>Reading note:</strong> ' + esc(s.readingNote || 'Original-language text with working glosses; compare scholarly editions.') + '</p>' +
      '<div id="passages"></div>' +
      '<section class="panel" id="scrContext" style="margin-top:22px"><h3>Historical context &amp; structure</h3><p><strong>Date:</strong> ' + esc(s.date) + '</p><p>' + esc(s.context || '') + '</p><h4 style="margin-top:14px">Chapters &amp; structure</h4><ul>' + (s.chapters || []).map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul><h4 style="margin-top:14px">Scholarly commentary &amp; reading guidance</h4><p>' + esc(s.commentary || '') + '</p></section>' +
      '<section class="panel" id="scrSources" style="margin-top:16px"><h3>Sources</h3>' + DV.sourceList(s.sources) + '<p style="margin-top:10px">' + DV.confidence(s) + '</p></section>' +
      '<section style="margin-top:18px">' + C.actions(key) + C.noteEditor(key) + '</section>' +
      '</div></div>' +
      '<div class="wrap" id="scrRelated">' + DV.relatedBlock(rel, 'Related entries') + '</div>';

    var passagesEl = DV.qs('#passages', root), countEl = DV.qs('#scrCount', root);
    var state = { q: '', parallel: true, font: 'md' };
    function hl(text) {
      if (!state.q) return esc(text);
      var words = state.q.toLowerCase().split(/\s+/).filter(function (w) { return w.length > 1; });
      return DV.highlight(text, words);
    }
    function renderPassages() {
      var q = state.q.toLowerCase();
      var visible = passages.map(function (p, i) { return { p: p, i: i }; }).filter(function (o) {
        if (!q) return true;
        var p = o.p; var blob = [p.ref, p.original, p.translit, p.context, p.commentary].concat((p.translations || []).map(function (t) { return t.label + ' ' + t.text; })).join(' ').toLowerCase();
        return blob.indexOf(q) !== -1;
      });
      countEl.textContent = state.q ? visible.length + ' of ' + passages.length + ' passages match' : passages.length + ' passage' + (passages.length === 1 ? '' : 's');
      if (!visible.length) { passagesEl.innerHTML = '<div class="empty-state"><p>No passage in this scripture matches “' + esc(state.q) + '”.</p><button type="button" class="btn btn-ghost btn-sm" id="scrClear">Clear search</button></div>'; var cb = DV.qs('#scrClear', passagesEl); if (cb) cb.addEventListener('click', function () { state.q = ''; DV.qs('#scrSearch', root).value = ''; renderPassages(); }); return; }
      passagesEl.innerHTML = visible.map(function (o) {
        var p = o.p, i = o.i; var pkey = 'passages:' + s.id + '-' + i; var hasKey = !!DV.nodes[pkey];
        var trans = p.translations || [];
        return '<article class="passage" id="passage-' + i + '"><div class="passage-head"><span class="passage-ref">' + hl(p.ref) + '</span>' + (hasKey ? '<span>' + DV.bookmarkButton(pkey) + '</span>' : '') + '</div>' +
          '<div class="passage-orig" lang="' + attr(lang) + '" dir="' + (lang === 'ar' || lang === 'he' ? 'rtl' : 'ltr') + '">' + hl(p.original) + '</div>' +
          (p.translit ? '<div class="passage-translit">' + hl(p.translit) + '</div>' : '') +
          '<div class="translations ' + (state.parallel && trans.length > 1 ? 'parallel' : '') + '">' + trans.map(function (t) { return '<div class="translation"><span class="t-label">' + hl(t.label) + '</span><p>' + hl(t.text) + '</p>' + (t.license ? '<span class="t-lic">' + esc(t.license) + '</span>' : '') + '</div>'; }).join('') + '</div>' +
          '<div class="passage-note"><p><strong>Context.</strong> ' + hl(p.context) + '</p><p><strong>Commentary.</strong> ' + hl(p.commentary) + '</p></div>' +
          '<div class="passage-actions"><button type="button" class="btn btn-ghost btn-sm" data-copy="' + attr((p.ref + ' — ' + (trans[0] ? trans[0].text : '') + ' (' + s.name + ', DIVINITY)').replace(/"/g, '&quot;')) + '">' + icon('copy') + ' Copy passage &amp; reference</button></div></article>';
      }).join('');
      passagesEl.className = state.font === 'lg' ? 'font-lg' : (state.font === 'sm' ? 'font-sm' : '');
      DV.syncBookmarkButtons();
    }
    var search = DV.qs('#scrSearch', root);
    search.addEventListener('input', DV.debounce(function () { state.q = search.value.trim(); renderPassages(); }, 140));
    DV.qsa('[data-font]', root).forEach(function (b) { b.addEventListener('click', function () { state.font = b.getAttribute('data-font'); DV.qsa('[data-font]', root).forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); passagesEl.className = state.font === 'lg' ? 'font-lg' : (state.font === 'sm' ? 'font-sm' : ''); }); });
    var par = DV.qs('#parallelBtn', root); par.addEventListener('click', function () { state.parallel = !state.parallel; par.setAttribute('aria-pressed', state.parallel ? 'true' : 'false'); par.textContent = 'Parallel translations: ' + (state.parallel ? 'on' : 'off'); renderPassages(); });
    DV.qsa('[data-pnav]', root).forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); DV.qsa('[data-pnav]', root).forEach(function (x) { x.classList.remove('active'); }); a.classList.add('active'); var t = DV.qs('#passage-' + a.getAttribute('data-pnav')); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }); });
    renderPassages(); C.wireNote(root, key);
    DV.setTitle(s.name + ' — Reader'); DV.setDescription(s.summary);
  };

  /* ======================= MEDICINE ======================= */
  P.medicine = function (root, data) {
    root.innerHTML = DV.pageHead({ eyebrow: 'Ancient medicine', title: 'Medical traditions, honestly labelled', lede: 'Ayurveda, Siddha, Unani, traditional Chinese medicine, historical Christian and Islamic medicine, Indigenous healing and modern medical science — each with a visible evidence classification.' }) +
      '<section class="section"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Evidence framework</p><h2>How to read a claim</h2><p class="lede">Every historical treatment carries a visible evidence classification. Traditional use is never presented as established medical treatment.</p></div></div>' + DV.evidenceLegend() + '</div></section>' +
      '<section class="section" style="padding-top:0"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Traditions</p><h2>Medical systems across history</h2></div><a class="link-arrow" href="' + BASE + 'plants.html">Medicinal plant explorer</a></div><div class="grid grid-4">' + data.medicine.map(medCard).join('') + '</div></div></section>' +
      '<section class="section" style="padding-top:0"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Then and now</p><h2>Historical knowledge beside modern evidence</h2></div><a class="link-arrow" href="' + BASE + 'healing.html">Healing &amp; health</a></div>' + C.thenNow(data) + '</div></section>' +
      '<section class="section" style="padding-top:0"><div class="wrap"><div class="callout warn"><strong>Safety first.</strong> Historical and traditional remedies are not automatically safe or effective. Herbs and supplements can interact with medicines; some traditional preparations contain toxic substances. Never delay medical care or replace prescribed treatment with a historical remedy.</div></div></section>';
    DV.setTitle('Ancient Medicine'); DV.initReveal(root);
  };
  P['medicine-detail'] = function (root, data) {
    var id = param('id'); var m = data.medicine.find(function (x) { return x.id === id; });
    if (!m) return notFound(root, 'Medical tradition', BASE + 'medicine.html', 'Ancient medicine');
    var key = 'medicine:' + m.id; DV.recordHistory(key);
    var figs = (m.keyFigures || []).filter(function (k) { return DV.nodes['saints:' + k]; });
    var rel = DV.relatedByConnections(key);
    root.innerHTML = '<div class="wrap" style="padding-top:20px">' + DV.crumbs([{ label: 'Home', href: BASE }, { label: 'Ancient Medicine', href: BASE + 'medicine.html' }, { label: m.name }]) + '</div>' +
      '<div class="wrap detail-hero"><div><p class="eyebrow">Medical tradition · ' + esc(m.region) + '</p><h1>' + esc(m.name) + '</h1><p class="detail-sub">' + esc(m.period) + '</p>' + C.actions(key) + '<p class="lede">' + esc(m.summary) + '</p></div>' +
      '<div class="detail-art"><div>' + DV.art.emblem('medicine-' + m.id) + '</div><div class="art-note">Original DIVINITY emblem illustration.</div></div></div>' +
      '<div class="wrap detail-grid"><div class="prose">' +
      '<h2>Overview</h2><p>' + esc(m.summary) + '</p>' +
      '<div class="callout info"><strong>Evidence classification:</strong> ' + esc(m.evidence) + '. This describes the evidence for specific interventions within the tradition; particular remedies must be assessed individually through modern research.</div>' +
      '<h2>Key texts &amp; sources</h2><ul>' + (m.texts || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
      (figs.length ? '<h2>Key figures</h2><div class="related-grid">' + figs.map(function (k) { var n = DV.nodes['saints:' + k]; return '<a class="related-card" href="' + attr(n.url) + '"><span class="rc-ico">' + icon('user') + '</span><span><strong>' + esc(n.title) + '</strong><span>' + esc(n.subtitle || 'Biography') + '</span></span></a>'; }).join('') + '</div>' : '') +
      '<h2>Safety &amp; responsible use</h2><div class="callout warn">' + esc(m.safety || 'Consult a qualified practitioner and verify safety, quality and interactions.') + '</div>' +
      '<h2>References</h2>' + DV.sourceList(m.sources) + '<p style="margin-top:10px">' + DV.confidence(m) + '</p>' +
      '</div><aside class="side"><div class="panel"><h3>At a glance</h3><dl class="meta-list"><div><dt>Region</dt><dd>' + esc(m.region) + '</dd></div><div><dt>Period</dt><dd>' + esc(m.period) + '</dd></div><div><dt>Evidence</dt><dd>' + esc(m.evidence) + '</dd></div><div><dt>Key texts</dt><dd>' + (m.texts || []).length + ' listed</dd></div><div><dt>Sources</dt><dd>' + (m.sources || []).length + ' cited</dd></div></dl></div>' + C.noteEditor(key) + '</aside></div>' +
      (rel.length ? '<div class="wrap">' + DV.relatedBlock(rel, 'Related plants, figures & concepts') + '</div>' : '');
    C.wireNote(root, key);
    DV.setTitle(m.name + ' — Medical Tradition'); DV.setDescription(m.summary);
  };

  /* ======================= HEALING & HEALTH ======================= */
  P.healing = function (root, data) {
    root.innerHTML = DV.pageHead({ eyebrow: 'Healing & health', title: 'From traditional care to modern evidence', lede: 'How communities have understood illness, care and healing — and how modern medicine assesses specific claims. Every section carries an evidence label and safety guidance.' }) +
      '<section class="section"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Evidence labels</p><h2>Reading health claims responsibly</h2></div></div>' + DV.evidenceLegend() + '</div></section>' +
      '<section class="section" id="thennow" style="padding-top:0"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Then and now</p><h2>Historical knowledge beside modern science</h2></div></div>' + C.thenNow(data) + '</div></section>' +
      '<section class="section" style="padding-top:0"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Disease research pages</p><h2>Historical and modern perspectives</h2><p class="lede">See how specific conditions were understood historically, what modern medicine says, and which plants are studied — with safety red flags.</p></div></div><div class="grid grid-2">' + data.diseases.map(function (x) { return '<article class="card linkable reveal"><div class="entry-kicker"><span>Disease &amp; healing</span></div><h3><a class="card-title-link" href="' + BASE + 'disease.html?id=' + encodeURIComponent(x.id) + '">' + esc(x.name) + '</a></h3><p class="clamp-3">' + esc(x.modern) + '</p><div class="card-foot"><span>' + esc(x.evidence) + '</span><span class="link-arrow">Read</span></div></article>'; }).join('') + '</div></div></section>' +
      '<section class="section" style="padding-top:0"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Medical traditions</p><h2>Historical systems of care</h2></div><a class="link-arrow" href="' + BASE + 'medicine.html">All traditions</a></div><div class="grid grid-4">' + data.medicine.map(medCard).join('') + '</div>' +
      '<div class="callout warn" style="margin-top:24px"><strong>Not medical advice.</strong> DIVINITY does not provide diagnosis or treatment. If you have symptoms, seek qualified medical care. Historical and traditional remedies may be ineffective, unsafe or interact with medicines.</div></div></section>';
    DV.setTitle('Healing & Health'); DV.initReveal(root);
  };
  P.disease = function (root, data) {
    var id = param('id'); var x = data.diseases.find(function (d) { return d.id === id; });
    if (!x) return notFound(root, 'Disease page', BASE + 'healing.html', 'Healing & health');
    var key = 'diseases:' + x.id; DV.recordHistory(key);
    var plants = (x.relatedPlants || []).map(function (pid) { return data.plants.find(function (p) { return p.id === pid; }); }).filter(Boolean);
    var rel = DV.relatedByConnections(key);
    root.innerHTML = '<div class="wrap" style="padding-top:20px">' + DV.crumbs([{ label: 'Home', href: BASE }, { label: 'Healing & Health', href: BASE + 'healing.html' }, { label: x.name }]) + '</div>' +
      '<div class="wrap detail-hero"><div><p class="eyebrow">Disease research page</p><h1>' + esc(x.name) + '</h1>' + C.actions(key) + '<p class="lede">' + esc(x.modern) + '</p></div>' +
      '<div class="detail-art"><div>' + DV.art.emblem('disease-' + x.id) + '</div><div class="art-note">Original DIVINITY emblem illustration.</div></div></div>' +
      '<div class="wrap detail-grid"><div class="prose">' +
      '<div class="grid grid-2"><div class="panel"><h3>Historical understanding</h3><p>' + esc(x.historical) + '</p></div><div class="panel"><h3>Modern understanding</h3><p>' + esc(x.modern) + '</p></div></div>' +
      '<h2>Evidence classification</h2><p><span class="tag">' + esc(x.evidence) + '</span></p>' +
      '<h2>Safety &amp; red flags</h2><div class="callout warn"><strong>Seek medical care</strong> for: <ul style="margin:8px 0 0">' + (x.redFlags || []).map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul></div><p>' + esc(x.safety) + '</p>' +
      (plants.length ? '<h2>Related medicinal plants</h2><div class="grid grid-3">' + plants.map(DV.plantCard).join('') + '</div>' : '') +
      '<h2>References</h2>' + DV.sourceList(x.sources) + '<p style="margin-top:10px">' + DV.confidence(x) + '</p>' +
      '</div><aside class="side"><div class="panel"><h3>At a glance</h3><dl class="meta-list"><div><dt>Evidence</dt><dd>' + esc(x.evidence) + '</dd></div><div><dt>Related plants</dt><dd>' + (plants.length ? plants.map(function (p) { return esc(p.name); }).join(', ') : '—') + '</dd></div><div><dt>Sources</dt><dd>' + (x.sources || []).length + ' cited</dd></div></dl></div>' + C.noteEditor(key) + '</aside></div>' +
      (rel.length ? '<div class="wrap">' + DV.relatedBlock(rel, 'Connected entries') + '</div>' : '');
    C.wireNote(root, key);
    DV.setTitle(x.name + ' — Historical & Modern Perspectives'); DV.setDescription(x.modern);
  };

  /* ======================= PLANTS EXPLORER ======================= */
  P.plants = function (root, data) {
    var fam = {}, reg = {}, part = {};
    data.plants.forEach(function (p) { fam[p.family] = 1; (p.regions || []).forEach(function (r) { reg[r] = 1; }); (p.parts || []).forEach(function (r) { part[r] = 1; }); });
    function opts(o) { return Object.keys(o).sort().map(function (k) { return '<option value="' + attr(k) + '">' + esc(k) + '</option>'; }).join(''); }
    var evOpts = Object.keys(DV.EVIDENCE_LABEL).map(function (k) { return '<option value="' + attr(k) + '">' + esc(DV.EVIDENCE_LABEL[k]) + '</option>'; }).join('');
    root.innerHTML = DV.pageHead({ eyebrow: 'Medicinal plant explorer', title: 'A botanical encyclopedia with evidence labels', lede: 'Original botanical illustrations, scientific and traditional names, active compounds, modern research, safety notes and evidence quality for every plant.' }) +
      '<div class="wrap section" style="padding-top:26px"><div class="filters"><div class="field" style="flex:2 1 200px"><label for="plantSearch">Search plants</label><input id="plantSearch" type="search" placeholder="Name, scientific name, Malayalam, Sanskrit…" autocomplete="off"></div>' +
      '<div class="field"><label for="plantFamily">Plant family</label><select id="plantFamily"><option value="">All families</option>' + opts(fam) + '</select></div>' +
      '<div class="field"><label for="plantRegion">Region</label><select id="plantRegion"><option value="">All regions</option>' + opts(reg) + '</select></div>' +
      '<div class="field"><label for="plantPart">Plant part used</label><select id="plantPart"><option value="">All parts</option>' + opts(part) + '</select></div>' +
      '<div class="field"><label for="plantEvidence">Evidence level</label><select id="plantEvidence"><option value="">All evidence levels</option>' + evOpts + '</select></div>' +
      '<button type="button" class="filter-reset" id="plantReset">Reset</button></div>' +
      '<div class="filter-meta"><span id="plantCount" role="status" aria-live="polite"></span><span>Illustrations are original and stylised — not a field identification guide.</span></div><div class="grid grid-3" id="plantGrid"></div>' +
      '<div class="callout warn" style="margin-top:26px"><strong>Safety notice.</strong> Medicinal plants can cause harm: allergies, toxicity, interactions with medicines and effects in pregnancy. Evidence labels describe specific uses only. Never self-treat serious conditions or replace prescribed treatment.</div></div>';
    var els = { q: DV.qs('#plantSearch', root), fam: DV.qs('#plantFamily', root), reg: DV.qs('#plantRegion', root), part: DV.qs('#plantPart', root), ev: DV.qs('#plantEvidence', root) };
    var grid = DV.qs('#plantGrid', root), count = DV.qs('#plantCount', root);
    function apply() {
      var q = els.q.value.trim().toLowerCase();
      var list = data.plants.filter(function (p) {
        if (els.fam.value && p.family !== els.fam.value) return false;
        if (els.reg.value && (p.regions || []).indexOf(els.reg.value) === -1) return false;
        if (els.part.value && (p.parts || []).indexOf(els.part.value) === -1) return false;
        if (els.ev.value && (p.evidenceTags || []).indexOf(els.ev.value) === -1) return false;
        if (q && (p.name + ' ' + p.scientific + ' ' + (p.common || []).join(' ') + ' ' + p.malayalam + ' ' + p.sanskrit + ' ' + p.family + ' ' + p.uses + ' ' + p.history).toLowerCase().indexOf(q) === -1) return false;
        return true;
      });
      grid.innerHTML = list.length ? list.map(DV.plantCard).join('') : '<div class="empty-state" style="grid-column:1/-1">No plants match these filters. <button type="button" class="filter-reset" id="plantReset2">Reset filters</button></div>';
      count.textContent = list.length + ' of ' + data.plants.length + ' plants';
      var r2 = DV.qs('#plantReset2', grid); if (r2) r2.addEventListener('click', reset);
      DV.initReveal(grid);
    }
    function reset() { els.q.value = ''; els.fam.value = ''; els.reg.value = ''; els.part.value = ''; els.ev.value = ''; apply(); }
    els.q.addEventListener('input', DV.debounce(apply, 120)); ['fam', 'reg', 'part', 'ev'].forEach(function (k) { els[k].addEventListener('change', apply); });
    DV.qs('#plantReset', root).addEventListener('click', reset);
    apply();
    DV.setTitle('Medicinal Plant Explorer'); DV.initReveal(root);
  };

  /* ======================= PLANT DETAIL ======================= */
  P.plant = function (root, data) {
    var id = param('id'); var p = data.plants.find(function (x) { return x.id === id; });
    if (!p) return notFound(root, 'Plant', BASE + 'plants.html', 'Plant explorer');
    var key = 'plants:' + p.id; DV.recordHistory(key);
    var rel = DV.relatedByConnections(key);
    var relatedPlants = data.plants.filter(function (x) { return x.id !== p.id && (x.family === p.family || rel.indexOf('plants:' + x.id) !== -1); });
    if (!relatedPlants.length) relatedPlants = data.plants.filter(function (x) { return x.id !== p.id; }).slice(0, 3);
    var relKeys = rel.concat(relatedPlants.map(function (x) { return 'plants:' + x.id; })).filter(function (k, i, arr) { return arr.indexOf(k) === i; });
    root.innerHTML = '<div class="wrap" style="padding-top:20px">' + DV.crumbs([{ label: 'Home', href: BASE }, { label: 'Medicinal Plants', href: BASE + 'plants.html' }, { label: p.name }]) + '</div>' +
      '<div class="wrap detail-hero"><div><p class="eyebrow">Medicinal plant · ' + esc(p.family) + '</p><h1>' + esc(p.name) + '</h1><p class="plant-latin" style="font-size:1.3rem">' + esc(p.scientific) + '</p>' +
      '<div class="kv" style="margin:10px 0 12px"><span><strong>മലയാളം</strong> <span lang="ml">' + esc(p.malayalam) + '</span></span><span><strong>संस्कृतम्</strong> <span lang="sa">' + esc(p.sanskrit) + '</span></span><span><strong>Common</strong> ' + esc((p.common || []).join(', ')) + '</span></div>' +
      '<div class="ev-list" style="margin-bottom:14px">' + (p.evidenceTags || []).map(DV.evidenceChip).join('') + '</div>' + C.actions(key) + '<p class="lede">' + esc(p.uses) + '</p></div>' +
      '<div class="detail-art"><div>' + DV.art.plant(p.id) + '</div><div class="art-note">Original stylised botanical illustration created for DIVINITY — not to scale and not a field identification guide.</div></div></div>' +
      '<div class="wrap detail-grid"><div class="prose">' +
      '<h2>Distribution &amp; overview</h2><p>' + esc(p.distribution) + '</p>' +
      '<h2>Traditional uses</h2><p>' + esc(p.uses) + '</p>' +
      '<h2>Historical references</h2><p>' + esc(p.history) + '</p>' +
      '<h2>Religious significance</h2><p>' + esc(p.religious) + '</p>' +
      '<h2>Active compounds</h2><p>' + esc(p.compounds) + '</p>' +
      '<h2>Modern research</h2><p>' + esc(p.research) + '</p>' +
      '<h2>Evidence quality</h2><div class="callout"><strong>Evidence summary:</strong> ' + esc(p.evidence) + '<br><span class="small">Evidence labels describe the strength of evidence for specific uses. They are not a verdict on the plant as a whole or on the traditions that use it.</span></div>' +
      '<h2>Safety information</h2><div class="callout warn">' + esc(p.safety) + '</div>' +
      '<h2>References</h2>' + DV.sourceList(p.sources) + '<p style="margin-top:10px">' + DV.confidence(p) + '</p>' +
      '</div><aside class="side"><div class="panel"><h3>At a glance</h3><dl class="meta-list"><div><dt>Scientific name</dt><dd><em>' + esc(p.scientific) + '</em></dd></div><div><dt>Family</dt><dd>' + esc(p.family) + '</dd></div><div><dt>Malayalam</dt><dd lang="ml">' + esc(p.malayalam) + '</dd></div><div><dt>Sanskrit</dt><dd lang="sa">' + esc(p.sanskrit) + '</dd></div><div><dt>Regions</dt><dd>' + esc((p.regions || []).join(', ')) + '</dd></div><div><dt>Parts used</dt><dd>' + esc((p.parts || []).join(', ')) + '</dd></div><div><dt>Evidence</dt><dd>' + esc(p.evidence) + '</dd></div></dl></div>' + C.noteEditor(key) +
      (relatedPlants.length ? '<div class="panel"><h3>Related plants</h3><ul class="source-list">' + relatedPlants.slice(0, 4).map(function (x) { return '<li><a href="' + BASE + 'plant.html?id=' + encodeURIComponent(x.id) + '">' + esc(x.name) + '</a></li>'; }).join('') + '</ul></div>' : '') + '</aside></div>' +
      (relKeys.length ? '<div class="wrap">' + DV.relatedBlock(relKeys, 'Related manuscripts, traditions & research') + '</div>' : '');
    C.wireNote(root, key);
    DV.setTitle(p.name + ' (' + p.scientific + ')'); DV.setDescription(p.uses);
  };

  /* ======================= PHILOSOPHY ======================= */
  P.philosophy = function (root, data) {
    root.innerHTML = DV.pageHead({ eyebrow: 'Philosophy & divinity', title: 'Questions that outlast empires', lede: 'Schools of thought on reality, knowledge, ethics, self and freedom — alongside central concepts of divinity across traditions.' }) +
      '<section class="section"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Philosophy</p><h2>Schools &amp; traditions</h2></div></div><div class="grid grid-3">' + data.philosophySchools.map(function (p) { return topicCard('philosophySchools', p, 'Philosophy'); }).join('') + '</div></div></section>' +
      '<section class="section" style="padding-top:0"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Divinity &amp; God</p><h2>Concepts of the sacred</h2><p class="lede">Different traditions describe ultimate reality in different ways — often with internal debate. These summaries are starting points, with sources.</p></div><a class="link-arrow" href="' + BASE + 'category.html?cat=divinity">Divinity category</a></div><div class="grid grid-3">' + data.concepts.map(function (c) { return topicCard('concepts', c, 'Divinity concept'); }).join('') + '</div></div></section>' +
      '<section class="section" style="padding-top:0"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Wisdom across traditions</p><h2>Compare approaches to a question</h2></div></div>' + C.wisdom(data) + '</div></section>' +
      '<div class="wrap" style="padding-bottom:40px"><div class="callout info"><strong>A note on comparison.</strong> Similar wording across traditions does not mean identical meaning. Compare goals, metaphysics and practices before treating ideas as equivalent.</div></div>';
    C.wireWisdom(root, data);
    DV.setTitle('Philosophy & Divinity'); DV.initReveal(root);
  };

  /* ======================= HISTORY ======================= */
  function tlPreview(data, n) {
    return data.timeline.slice().sort(function (a, b) { return a.sort - b.sort; }).slice(0, n).map(function (t) {
      return '<div class="card" style="padding:16px 18px"><div class="tl-year">' + esc(t.year) + '</div><h3 style="font-size:1.15rem;margin-bottom:4px">' + esc(t.title) + '</h3><p class="small" style="margin:0">' + esc(t.region) + ' · ' + esc(t.subject) + '</p></div>';
    }).join('');
  }
  P.history = function (root, data) {
    root.innerHTML = DV.pageHead({ eyebrow: 'History & archaeology', title: 'How people lived, wrote, healed and believed', lede: 'Ancient civilizations, manuscripts, trade routes and cultural exchange — connected to a living timeline of people, texts and discoveries.' }) +
      '<section class="section"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Ancient civilizations</p><h2>Cradles of knowledge</h2></div></div><div class="grid grid-3">' + data.civilizations.map(function (c) { return topicCard('civilizations', c, 'Civilization'); }).join('') + '</div></div></section>' +
      '<section class="section" style="padding-top:0"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Living timeline</p><h2>Milestones across centuries</h2><p class="lede">Filter the full timeline by century, civilization, religion, subject and period.</p></div><a class="link-arrow" href="' + BASE + 'timeline.html">Open the full timeline</a></div><div class="grid grid-3">' + tlPreview(data, 6) + '</div></div></section>';
    DV.setTitle('History & Archaeology'); DV.initReveal(root);
  };

  /* ======================= SCIENCE ======================= */
  P.science = function (root, data) {
    root.innerHTML = DV.pageHead({ eyebrow: 'Science & nature', title: 'How the universe and the body work', lede: 'Modern scientific discoveries, the study of consciousness and the history of anatomy — placed alongside the historical traditions that asked these questions first.' }) +
      '<section class="section"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Science &amp; nature</p><h2>Discoveries that changed medicine and biology</h2></div></div><div class="grid grid-3">' + data.scienceTopics.map(function (s) { return topicCard('scienceTopics', s, 'Science & nature'); }).join('') + '</div></div></section>' +
      '<section class="section" style="padding-top:0"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Consciousness</p><h2>Mind, self and experience</h2><p class="lede">Philosophical and scientific approaches to consciousness — with their open questions.</p></div><a class="link-arrow" href="' + BASE + 'article.html?id=consciousness-contemplative">Read the article</a></div><div class="grid grid-3">' + data.consciousness.map(function (s) { return topicCard('consciousness', s, 'Consciousness'); }).join('') + '</div></div></section>' +
      '<section class="section" style="padding-top:0"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Human anatomy</p><h2>The body through history</h2></div></div><div class="grid grid-3">' + data.anatomy.map(function (s) { return topicCard('anatomy', s, 'Anatomy & surgery'); }).join('') + '</div></div></section>' +
      '<div class="wrap" style="padding-bottom:40px"><div class="callout info"><strong>How science is covered.</strong> Scientific entries summarise consensus where it exists and name open debates where it does not. They are educational summaries with reference links, not clinical or technical guidance.</div></div>';
    DV.setTitle('Science, Nature & Consciousness'); DV.initReveal(root);
  };

  /* ======================= CATEGORY ======================= */
  P.category = function (root, data) {
    var id = param('cat'); var c = data.categories.find(function (x) { return x.id === id; });
    if (!c) {
      root.innerHTML = DV.pageHead({ eyebrow: 'Knowledge universe', title: 'All categories', lede: 'Choose an area to explore.' }) + '<div class="wrap section"><div class="grid grid-3">' + data.categories.map(function (x) { return '<a class="related-card" href="' + attr(BASE + (DV.CAT_PAGE[x.id] || ('category.html?cat=' + x.id))) + '"><span class="rc-ico">' + icon('layers') + '</span><span><strong>' + esc(x.title) + '</strong><span>' + x.count + ' entries</span></span></a>'; }).join('') + '</div></div>';
      DV.setTitle('Categories'); return;
    }
    var body = '';
    if (id === 'divinity') {
      body = '<div class="grid grid-3">' + data.concepts.map(function (x) { return topicCard('concepts', x, 'Divinity concept'); }).join('') + '</div><h2 style="margin-top:40px">Wisdom across traditions</h2>' + C.wisdom(data);
    } else if (id === 'religions') {
      body = '<div class="grid grid-3">' + data.traditions.map(traditionCard).join('') + '</div>';
    } else if (id === 'saints') {
      body = '<div class="grid grid-4">' + data.figures.map(DV.figureCard).join('') + '</div>';
    } else if (id === 'scriptures') {
      body = '<div class="grid grid-3">' + data.scriptures.map(scriptureCard).join('') + '</div>';
    } else if (id === 'medicine') {
      body = '<div class="grid grid-4">' + data.medicine.map(medCard).join('') + '</div>';
    } else if (id === 'plants') {
      body = '<div class="grid grid-3">' + data.plants.map(DV.plantCard).join('') + '</div>';
    } else if (id === 'healing') {
      body = '<div class="grid grid-2">' + data.diseases.map(function (x) { return '<article class="card linkable"><h3><a class="card-title-link" href="' + BASE + 'disease.html?id=' + encodeURIComponent(x.id) + '">' + esc(x.name) + '</a></h3><p>' + esc(x.modern) + '</p></article>'; }).join('') + '</div><h2 style="margin-top:36px">Then and now</h2>' + C.thenNow(data);
    } else if (id === 'anatomy') {
      body = '<div class="grid grid-3">' + data.anatomy.map(function (x) { return topicCard('anatomy', x, 'Anatomy & surgery'); }).join('') + '</div>';
    } else if (id === 'philosophy') {
      body = '<div class="grid grid-3">' + data.philosophySchools.map(function (x) { return topicCard('philosophySchools', x, 'Philosophy'); }).join('') + '</div><h2 style="margin-top:36px">Divinity concepts</h2><div class="grid grid-3">' + data.concepts.map(function (x) { return topicCard('concepts', x, 'Divinity concept'); }).join('') + '</div>';
    } else if (id === 'civilizations') {
      body = '<div class="grid grid-3">' + data.civilizations.map(function (x) { return topicCard('civilizations', x, 'Civilization'); }).join('') + '</div>';
    } else if (id === 'spirituality') {
      body = '<div class="grid grid-2">' + data.spirituality.map(function (x) { return topicCard('spirituality', x, 'Spiritual practice'); }).join('') + '</div>';
    } else if (id === 'science') {
      body = '<div class="grid grid-3">' + data.scienceTopics.map(function (x) { return topicCard('scienceTopics', x, 'Science & nature'); }).join('') + '</div>';
    } else if (id === 'consciousness') {
      body = '<div class="grid grid-3">' + data.consciousness.map(function (x) { return topicCard('consciousness', x, 'Consciousness'); }).join('') + '</div>';
    } else if (id === 'history') {
      body = '<div class="grid grid-3">' + data.civilizations.map(function (x) { return topicCard('civilizations', x, 'Civilization'); }).join('') + '</div><h2 style="margin-top:36px">Timeline</h2><div class="grid grid-3">' + tlPreview(data, 9) + '</div>';
    }
    root.innerHTML = DV.pageHead({ crumbs: [{ label: 'Home', href: BASE }, { label: 'Discover', href: BASE + 'discover.html' }, { label: c.title }], eyebrow: 'Knowledge category', title: c.title, lede: c.desc, extra: '<div class="chips" style="margin-top:14px">' + (c.subs || []).map(function (s) { return '<span class="chip">' + esc(s) + '</span>'; }).join('') + '</div><div class="kv" style="margin-top:12px"><span><strong>' + c.count + '</strong> documented entries</span><span><strong>' + (DV.CAT_PAGE[c.id] ? 'Dedicated hub' : 'Category view') + '</strong></span></div>' }) +
      '<div class="wrap section" style="padding-top:28px">' + body + '</div>';
    if (id === 'divinity') C.wireWisdom(root, data);
    if (id === 'healing') C.wireWisdom(root, data);
    DV.setTitle(c.title); DV.initReveal(root);
  };

  /* ======================= TOPIC DETAIL (generic) ======================= */
  var TOPIC = {
    concepts: { label: 'Divinity concept', cat: 'divinity', catTitle: 'Divinity & God' },
    philosophySchools: { label: 'Philosophy', cat: 'philosophy', catTitle: 'Philosophy' },
    anatomy: { label: 'Anatomy & surgery', cat: 'anatomy', catTitle: 'Human Anatomy' },
    civilizations: { label: 'Civilization', cat: 'civilizations', catTitle: 'Ancient Civilizations' },
    spirituality: { label: 'Spiritual practice', cat: 'spirituality', catTitle: 'Spirituality' },
    scienceTopics: { label: 'Science & nature', cat: 'science', catTitle: 'Science & Nature' },
    consciousness: { label: 'Consciousness', cat: 'consciousness', catTitle: 'Consciousness' }
  };
  P.topic = function (root, data) {
    var type = param('type'), id = param('id'); var meta = TOPIC[type]; var item = meta ? (data[type] || []).find(function (x) { return x.id === id; }) : null;
    if (!item) return notFound(root, 'Topic', BASE + 'discover.html', 'Explore DIVINITY');
    var key = type + ':' + item.id; DV.recordHistory(key);
    var rel = (item.related || []).concat(DV.relatedByConnections(key)).filter(function (k, i, arr) { return DV.nodes[k] && arr.indexOf(k) === i; });
    var figs = (item.figures || []).filter(function (k) { return DV.nodes['saints:' + k]; });
    root.innerHTML = '<div class="wrap" style="padding-top:20px">' + DV.crumbs([{ label: 'Home', href: BASE }, { label: meta.catTitle, href: BASE + (DV.CAT_PAGE[meta.cat] || ('category.html?cat=' + meta.cat)) }, { label: item.title }]) + '</div>' +
      '<div class="wrap detail-hero"><div><p class="eyebrow">' + esc(meta.label) + '</p><h1>' + esc(item.title) + '</h1>' + (item.evidence ? '<div style="margin-bottom:12px">' + DV.evidenceChip('historical-record') + ' <span class="tag">' + esc(item.evidence) + '</span></div>' : '') + C.actions(key) + '<p class="lede">' + esc(item.summary) + '</p>' +
      (item.keyIdeas ? '<div class="chips" style="margin-top:14px">' + item.keyIdeas.map(function (k) { return '<span class="chip">' + esc(k) + '</span>'; }).join('') + '</div>' : '') + '</div>' +
      '<div class="detail-art"><div>' + DV.art.emblem(type + '-' + item.id) + '</div><div class="art-note">Original DIVINITY emblem illustration.</div></div></div>' +
      '<div class="wrap detail-grid"><div class="prose"><h2>Overview</h2><p>' + esc(item.summary) + '</p>' +
      (figs.length ? '<h2>Key figures</h2><div class="related-grid">' + figs.map(function (k) { var n = DV.nodes['saints:' + k]; return '<a class="related-card" href="' + attr(n.url) + '"><span class="rc-ico">' + icon('user') + '</span><span><strong>' + esc(n.title) + '</strong><span>' + esc(n.subtitle || 'Biography') + '</span></span></a>'; }).join('') + '</div>' : '') +
      '<h2>References</h2>' + DV.sourceList(item.sources) + '<p style="margin-top:10px">' + DV.confidence(item) + '</p></div>' +
      '<aside class="side"><div class="panel"><h3>At a glance</h3><dl class="meta-list"><div><dt>Category</dt><dd><a href="' + attr(BASE + (DV.CAT_PAGE[meta.cat] || ('category.html?cat=' + meta.cat))) + '">' + esc(meta.catTitle) + '</a></dd></div><div><dt>Type</dt><dd>' + esc(meta.label) + '</dd></div>' + (item.evidence ? '<div><dt>Evidence</dt><dd>' + esc(item.evidence) + '</dd></div>' : '') + '<div><dt>Sources</dt><dd>' + (item.sources || []).length + ' cited</dd></div></dl></div>' + C.noteEditor(key) + '</aside></div>' +
      (rel.length ? '<div class="wrap">' + DV.relatedBlock(rel, 'Connected entries') + '</div>' : '');
    C.wireNote(root, key);
    DV.setTitle(item.title); DV.setDescription(item.summary);
  };
})();
