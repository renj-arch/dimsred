/* DIVINITY — page renderers: home, discover, search, library, timeline, graph, about, sources, article */
(function () {
  'use strict';
  var DV = window.DV;
  var P = DV.pages = DV.pages || {};
  var C = DV.components;
  var esc = DV.esc, attr = DV.attr, icon = DV.icon, BASE = DV.BASE;

  function sourceStats() {
    var map = C.allSources(); var urls = Object.keys(map);
    return { sources: urls.length, map: map };
  }
  P._sourceStats = sourceStats;

  /* ======================= HOME ======================= */
  P.home = function (root, data) {
    var ss = sourceStats();
    var catLayout = ['wide tone-forest', 'third tone-parchment', 'third tone-sage', 'third', 'half tone-lavender', 'half tone-mist', 'third tone-parchment', 'third', 'third tone-sage', 'half tone-sage', 'third', 'third tone-lavender', 'half tone-parchment', 'third tone-mist'];
    var catCards = data.categories.map(function (c, i) {
      var url = BASE + (DV.CAT_PAGE[c.id] || ('category.html?cat=' + encodeURIComponent(c.id)));
      return '<a class="cat-card reveal ' + catLayout[i % catLayout.length] + '" href="' + attr(url) + '">' +
        '<span class="cat-art" aria-hidden="true">' + DV.art.category(c.id) + '</span>' +
        '<span class="cat-num">' + String(i + 1).padStart(2, '0') + '</span>' +
        '<h3>' + esc(c.title) + '</h3><p>' + esc(c.desc) + '</p>' +
        '<span class="cat-subs">' + (c.subs || []).slice(0, 3).map(function (s) { return '<span>' + esc(s) + '</span>'; }).join('') + '</span>' +
        '<span class="cat-foot"><span>' + c.count + ' documented entries</span><span>Explore →</span></span></a>';
    }).join('');

    var featuredFigures = data.figures.slice(0, 4).map(DV.figureCard).join('');
    var featuredPlants = data.plants.slice(0, 3).map(DV.plantCard).join('');
    var featuredScriptures = data.scriptures.slice(0, 4).map(function (s) {
      return '<article class="card linkable reveal"><a class="card-art" href="' + BASE + 'scripture.html?id=' + encodeURIComponent(s.id) + '" tabindex="-1" aria-hidden="true" style="display:block">' + DV.art.emblem('scr-' + s.id, { r: 46 }) + '</a><div class="entry-kicker"><span>' + esc(s.tradition) + '</span><span class="dot"></span><span>' + esc(s.language.split(',')[0]) + '</span></div><h3><a class="card-title-link" href="' + BASE + 'scripture.html?id=' + encodeURIComponent(s.id) + '">' + esc(s.name) + '</a></h3><p class="small muted" style="margin-bottom:6px">' + esc(s.date) + '</p><p class="clamp-3">' + esc(s.summary) + '</p><div class="card-foot"><span>' + (s.passages ? s.passages.length : 0) + ' passage' + (s.passages && s.passages.length === 1 ? '' : 's') + ' · ' + (s.sources ? s.sources.length : 0) + ' sources</span><span class="link-arrow">Read</span></div></article>';
    }).join('');
    var tlPreview = data.timeline.slice().sort(function (a, b) { return a.sort - b.sort; }).filter(function (t, i, arr) { return [3, 5, 6, 12, 20, 27].indexOf(i) !== -1; }).map(function (t, i) {
      return '<div class="card" style="padding:16px 18px"><div class="tl-year">' + esc(t.year) + '</div><h3 style="font-size:1.2rem;margin-bottom:4px">' + esc(t.title) + '</h3><p class="small" style="margin:0">' + esc(t.region) + ' · ' + esc(t.subject) + '</p></div>';
    }).join('');

    root.innerHTML =
      '<section class="hero"><div class="wrap hero-inner">' +
        '<div class="hero-copy"><p class="hero-kicker">A universal knowledge experience</p>' +
        '<h1 class="hero-title">Explore the <em>Wisdom</em> of Humanity.</h1>' +
        '<p class="hero-sub">Discover the stories, teachings, traditions, medicines and ideas that have shaped human understanding of life, nature and existence.</p>' +
        '<div class="hero-actions"><a class="btn btn-primary" href="' + BASE + 'discover.html">' + esc(DV.t('action.begin', 'Begin Exploring')) + icon('arrow') + '</a><a class="btn btn-ghost" href="#wisdomSection">' + esc(DV.t('action.wisdom', 'Discover Ancient Wisdom')) + '</a></div>' +
        C.searchBox('heroSearch', { hero: true }) +
        '</div><div class="hero-art">' + DV.art.hero() + '<span class="hero-art-caption">Original illustration · manuscript, botanical, celestial and geometric motifs</span></div>' +
      '</div></section>' +

      '<div class="wrap" style="padding-top:18px"><div class="kv" style="justify-content:center;text-align:center;gap:8px 26px">' +
        '<span><strong>' + data.categories.length + '</strong> knowledge categories</span><span><strong>' + (data.connections || []).length + '</strong> sourced connections</span><span><strong>' + data.timeline.length + '</strong> timeline milestones</span><span><strong>' + ss.sources + '</strong> cited reference sources</span><span><strong>' + data.figures.length + '</strong> biographies</span>' +
      '</div></div>' +

      '<section class="section" id="universe"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Discover the knowledge universe</p><h2>Fourteen ways into a world of wisdom</h2><p class="lede">From the idea of the divine to the chemistry of a leaf — every area is documented, labelled and connected to its sources.</p></div><a class="link-arrow" href="' + BASE + 'discover.html">Open the full map</a></div>' +
        '<div class="cat-grid">' + catCards + '</div></div></section>' +

      '<section class="section" id="journeys"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Knowledge journey</p><h2>Follow a guided path</h2><p class="lede">Step through interconnected topics at your own pace. Your progress is remembered in your library.</p></div></div>' + C.journey(data) + '</div></section>' +

      '<section class="section"><div class="wrap"><div class="two-col" style="align-items:center;gap:24px">' + C.serendipity() + '</div></div></section>' +

      '<section class="section"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Medicine &amp; healing</p><h2>History, tradition and evidence — clearly labelled</h2><p class="lede">Every historical treatment carries a visible evidence classification. Traditional use is never presented as proven medical treatment.</p></div><a class="link-arrow" href="' + BASE + 'medicine.html">Explore ancient medicine</a></div>' +
        DV.evidenceLegend() +
        '<div class="grid grid-3" style="margin-top:24px">' + featuredPlants + '</div></div></section>' +

      '<section class="section"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Saints &amp; sages</p><h2>Lives that shaped how we think and care</h2><p class="lede">Mystics, healers, philosophers and teachers — with their writings, historical context and sources.</p></div><a class="link-arrow" href="' + BASE + 'saints.html">All biographies</a></div>' +
        '<div class="grid grid-4">' + featuredFigures + '</div></div></section>' +

      '<section class="section"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Scriptures &amp; manuscripts</p><h2>Read with context</h2><p class="lede">Original-language passages, parallel translations, historical context and commentary in a calm reading environment.</p></div><a class="link-arrow" href="' + BASE + 'scriptures.html">All scriptures</a></div>' +
        '<div class="grid grid-4">' + featuredScriptures + '</div></div></section>' +

      '<section class="section"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Living timeline</p><h2>One story, many centuries</h2><p class="lede">Explore civilizations, founders, manuscripts, medical pioneers and scientific discoveries across time.</p></div><a class="link-arrow" href="' + BASE + 'timeline.html">Open the timeline</a></div>' +
        '<div class="grid grid-3">' + tlPreview + '</div></div></section>' +

      '<section class="section" id="wisdomSection"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Wisdom across traditions</p><h2>One question, many ways of seeing</h2><p class="lede">Compare how traditions approach a shared human question — without ranking one above another.</p></div><a class="link-arrow" href="' + BASE + 'discover.html#wisdom">More comparisons</a></div>' + C.wisdom(data) + '</div></section>' +

      '<section class="section"><div class="wrap"><div class="card" style="background:var(--forest);color:#F4EFE2;border-color:transparent;padding:clamp(24px,4vw,48px);display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,.8fr);gap:24px;align-items:center">' +
        '<div><p class="eyebrow" style="color:#E4CE9D">Personal knowledge library</p><h2 style="color:#F4EFE2">Build your own research space</h2><p style="color:rgba(244,239,226,.84);max-width:52ch">Save entries, keep notes, create collections, follow reading progress and collect citations. Everything stays private in this browser.</p><div class="actions-row"><a class="btn btn-gold" href="' + BASE + 'library.html">' + icon('library') + ' Open your library</a><a class="btn btn-ghost" style="color:#F4EFE2;border-color:rgba(244,239,226,.4)" href="' + BASE + 'sources.html">How sources work</a></div></div>' +
        '<div style="display:grid;gap:10px"><div class="kv" style="color:rgba(244,239,226,.78)"><span><strong style="color:#F4EFE2">Saved entries</strong> ' + DV.state.bookmarks.length + '</span><span><strong style="color:#F4EFE2">Notes</strong> ' + Object.keys(DV.state.notes).length + '</span><span><strong style="color:#F4EFE2">Collections</strong> ' + DV.state.collections.length + '</span><span><strong style="color:#F4EFE2">History</strong> ' + DV.state.history.length + '</span></div><p class="small" style="color:rgba(244,239,226,.65);margin:0">Saved counts update as you explore.</p></div>' +
      '</div></div></section>';

    C.wireSearchBoxes(root); C.wireJourney(root, data); C.wireSerendipity(root); C.wireWisdom(root, data);
    DV.setTitle('Explore the Wisdom of Humanity');
    DV.initReveal(root);
  };

  /* ======================= DISCOVER ======================= */
  P.discover = function (root, data) {
    var catCards = data.categories.map(function (c, i) {
      var url = BASE + (DV.CAT_PAGE[c.id] || ('category.html?cat=' + encodeURIComponent(c.id)));
      var tone = ['tone-parchment', 'tone-sage', 'tone-lavender', 'tone-mist', ''][i % 5];
      return '<a class="cat-card reveal ' + tone + '" style="grid-column:span 4" href="' + attr(url) + '"><span class="cat-art" aria-hidden="true">' + DV.art.category(c.id) + '</span><span class="cat-num">' + String(i + 1).padStart(2, '0') + '</span><h3>' + esc(c.title) + '</h3><p>' + esc(c.desc) + '</p><span class="cat-subs">' + (c.subs || []).slice(0, 3).map(function (s) { return '<span>' + esc(s) + '</span>'; }).join('') + '</span><span class="cat-foot"><span>' + c.count + ' entries</span><span>Explore →</span></span></a>';
    }).join('');
    root.innerHTML = DV.pageHead({ eyebrow: 'Discover', title: 'The knowledge universe', lede: 'Fourteen interconnected areas, one curated library of human understanding. Explore the map, follow a journey, compare traditions and see where every claim comes from.' }) +
      '<section class="section" id="map"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Knowledge map</p><h2>Browse by area</h2></div><a class="link-arrow" href="' + BASE + 'graph.html">Open the connection graph</a></div><div class="cat-grid" style="grid-auto-flow:dense">' + catCards + '</div></div></section>' +
      '<section class="section" id="journeys"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Knowledge journey</p><h2>Guided journeys</h2><p class="lede">Follow a thread through people, texts, plants and ideas.</p></div></div>' + C.journey(data) + '</div></section>' +
      '<section class="section"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Serendipity</p><h2>Discover something new</h2></div></div>' + C.serendipity() + '</div></section>' +
      '<section class="section" id="wisdom"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Wisdom across traditions</p><h2>Compare how traditions approach a question</h2><p class="lede">Short, attributed summaries — each tradition is internally diverse and no summary replaces its sources.</p></div></div>' + C.wisdom(data) + '</div></section>' +
      '<section class="section" id="thennow"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Then and now</p><h2>Historical knowledge beside modern science</h2><p class="lede">What people observed and practised, placed honestly beside what modern evidence says — with safety notes.</p></div></div>' + C.thenNow(data) + '</div></section>' +
      '<section class="section" id="tracker"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Research completeness tracker</p><h2>What is documented — and what needs more work</h2><p class="lede">Transparent coverage of every category, updated with the content data.</p></div><a class="link-arrow" href="' + BASE + 'sources.html">Original source explorer</a></div>' + C.tracker(data) + '</div></section>';
    C.wireJourney(root, data); C.wireSerendipity(root); C.wireWisdom(root, data);
    DV.setTitle('Discover the Knowledge Universe'); DV.initReveal(root);
  };

  /* ======================= SEARCH ======================= */
  P.search = function (root, data) {
    var params = new URLSearchParams(location.search);
    var st = { q: params.get('q') || '', type: params.get('type') || '', evidence: params.get('evidence') || '', group: params.get('group') || '', sort: params.get('sort') || 'relevance' };
    var groups = {}; DV.docs.forEach(function (d) { var g = d.meta && d.meta.group; if (g) groups[g] = 1; });
    var groupOpts = Object.keys(groups).sort().map(function (g) { return '<option value="' + attr(g) + '">' + esc(g) + '</option>'; }).join('');
    var evOpts = Object.keys(DV.EVIDENCE_LABEL).map(function (k) { return '<option value="' + attr(k) + '">' + esc(DV.EVIDENCE_LABEL[k]) + '</option>'; }).join('');
    root.innerHTML = '<section class="search-hero"><div class="wrap"><p class="eyebrow">Global search</p><h1>Search the knowledge universe</h1>' +
      C.searchBox('searchPageInput', { value: st.q, suggestions: false }) +
      '<div class="search-suggests" style="margin-top:12px"><span class="lbl">' + esc(DV.t('search.try', 'Try')) + '</span>' + DV.EXAMPLES.map(function (ex) { return '<button type="button" data-related="' + attr(ex) + '">' + esc(ex) + '</button>'; }).join('') + '</div></div></section>' +
      '<div class="wrap search-layout"><aside class="facets" aria-label="Search filters">' +
        '<div class="panel"><h3>Result type</h3><div class="facet-list" id="facetTypes"></div></div>' +
        '<div class="panel"><h3>Refine</h3><div class="field" style="margin-bottom:10px"><label for="facetEvidence">Evidence label</label><select id="facetEvidence"><option value="">Any evidence level</option>' + evOpts + '</select></div><div class="field" style="margin-bottom:10px"><label for="facetGroup">Tradition / region / group</label><select id="facetGroup"><option value="">Any group</option>' + groupOpts + '</select></div><div class="field"><label for="facetSort">Sort</label><select id="facetSort"><option value="relevance">Relevance</option><option value="title">Title A–Z</option></select></div><button type="button" class="filter-reset" id="facetReset" style="margin-top:10px">Reset filters</button></div>' +
      '</aside><div id="searchResults" aria-live="polite"></div></div>';

    C.wireSearchBoxes(root);
    var input = DV.qs('#searchPageInput', root);
    var form = DV.qs('form', root);
    var evSel = DV.qs('#facetEvidence', root), grSel = DV.qs('#facetGroup', root), sortSel = DV.qs('#facetSort', root);
    evSel.value = st.evidence; grSel.value = st.group; sortSel.value = st.sort;

    function updateURL() {
      var p = new URLSearchParams(); if (st.q) p.set('q', st.q); if (st.type) p.set('type', st.type); if (st.evidence) p.set('evidence', st.evidence); if (st.group) p.set('group', st.group); if (st.sort && st.sort !== 'relevance') p.set('sort', st.sort);
      var qs = p.toString(); history.replaceState(null, '', location.pathname + (qs ? '?' + qs : ''));
    }
    function run() {
      var out = DV.qs('#searchResults', root), typesEl = DV.qs('#facetTypes', root);
      updateURL();
      if (!st.q.trim()) {
        typesEl.innerHTML = '<p class="small muted" style="padding:6px 9px">Type a query to see result types.</p>';
        out.innerHTML = '<div class="panel"><h2 style="font-size:var(--step-2)">What would you like to discover?</h2><p>Search across biographies, scriptures, medicinal plants, medical traditions, philosophies, timelines and articles. Try a full question, a historical name, a Malayalam or Sanskrit plant name, or a misspelling — suggestions and corrections are built in.</p><div class="chips" style="margin:14px 0">' + DV.EXAMPLES.map(function (ex) { return '<button type="button" class="chip" data-related="' + attr(ex) + '">' + esc(ex) + '</button>'; }).join('') + '</div><div class="grid grid-3" style="margin-top:18px">' + data.categories.slice(0, 6).map(function (c) { return '<a class="related-card" href="' + attr(BASE + (DV.CAT_PAGE[c.id] || ('category.html?cat=' + c.id))) + '"><span class="rc-ico">' + icon('layers') + '</span><span><strong>' + esc(c.title) + '</strong><span>' + c.count + ' entries</span></span></a>'; }).join('') + '</div></div>';
        wireRelated(out); return;
      }
      var base = DV.searchAll(st.q, { evidence: st.evidence, group: st.group });
      var typeCounts = {}, typeOrder = [];
      base.results.forEach(function (r) { var t = r.doc.type; if (!typeCounts[t]) { typeCounts[t] = 0; typeOrder.push(t); } typeCounts[t]++; });
      typeOrder.sort(function (a, b) { return typeCounts[b] - typeCounts[a]; });
      if (st.type && !typeCounts[st.type]) st.type = '';
      var filtered = base.results.filter(function (r) { return !st.type || r.doc.type === st.type; });
      if (st.sort === 'title') filtered = filtered.slice().sort(function (a, b) { return a.doc.title.localeCompare(b.doc.title); });
      typesEl.innerHTML = '<button type="button" class="facet-btn" data-type="" aria-pressed="' + (!st.type ? 'true' : 'false') + '"><span>' + esc(DV.t('label.all', 'All')) + '</span><span class="n">' + base.results.length + '</span></button>' + typeOrder.map(function (t) { return '<button type="button" class="facet-btn" data-type="' + attr(t) + '" aria-pressed="' + (st.type === t ? 'true' : 'false') + '"><span>' + esc(DV.TYPE[t] ? DV.TYPE[t].label : t) + '</span><span class="n">' + typeCounts[t] + '</span></button>'; }).join('');
      DV.qsa('[data-type]', typesEl).forEach(function (b) { b.addEventListener('click', function () { st.type = b.getAttribute('data-type'); run(); }); });
      var dym = DV.didYouMean(st.q, filtered.length);
      var words = base.words.map(function (t) { return t.folded; });
      var html = '';
      if (dym) html += '<p class="did-you-mean">Did you mean <button type="button" id="dymBtn">' + esc(dym) + '</button>?</p>';
      html += '<div class="filter-meta"><span role="status"><strong>' + filtered.length + '</strong> ' + esc(DV.t('label.results', 'results')) + ' for “' + esc(st.q) + '”' + (st.type ? ' in ' + esc(DV.TYPE[st.type] ? DV.TYPE[st.type].label : st.type) : '') + '</span><span>Confidence reflects the number of cited reference sources.</span></div>';
      if (!filtered.length) {
        html += '<div class="no-results"><h2>No matches yet</h2><p>Check the spelling, try fewer or broader words, or remove a filter. ' + (dym ? 'You can also try the suggested correction above.' : '') + '</p><div class="chips">' + ['healing', 'Hildegard', 'Ayurveda', 'Tulsi', 'Kerala', 'Bible', 'meditation'].map(function (s) { return '<button type="button" class="chip" data-related="' + attr(s) + '">' + esc(s) + '</button>'; }).join('') + '</div></div>';
      } else {
        html += filtered.map(function (r) {
          var d = r.doc, n = DV.nodes[d.key] || d;
          var ev = (d.evidence || d.meta.evidenceTags || []);
          return '<article class="result"><div class="result-head"><span class="result-type">' + esc(d.typeLabel) + '</span>' + (ev.length ? DV.evidenceChips(ev.slice(0, 3)) : '') + '</div>' +
            '<h3><a href="' + attr(d.url) + '">' + DV.highlight(d.title, words) + '</a></h3>' +
            (d.subtitle ? '<p class="small muted" style="margin-bottom:4px">' + DV.highlight(d.subtitle, words) + '</p>' : '') +
            '<p>' + DV.highlight(d.summary, words) + '</p>' +
            '<div class="result-meta"><span>' + DV.confidence({ sources: d.sources }) + '</span><span>' + (d.sourceCount || 0) + ' source' + (d.sourceCount === 1 ? '' : 's') + '</span>' + (d.meta && d.meta.group ? '<span>' + esc(d.meta.group) + '</span>' : '') + '<span style="margin-left:auto">' + DV.bookmarkButton(d.key) + '</span></div></article>';
        }).join('');
      }
      out.innerHTML = html;
      DV.syncBookmarkButtons();
      var db = DV.qs('#dymBtn', out); if (db) db.addEventListener('click', function () { st.q = dym; input.value = dym; st.type = ''; run(); });
      wireRelated(out);
    }
    function wireRelated(scope) {
      DV.qsa('[data-related]', scope).forEach(function (b) { b.addEventListener('click', function () { st.q = b.getAttribute('data-related'); input.value = st.q; st.type = ''; run(); window.scrollTo({ top: 0, behavior: 'smooth' }); }); });
    }
    form.addEventListener('submit', function (e) { e.preventDefault(); st.q = input.value.trim(); st.type = ''; run(); });
    DV.qsa('[data-related]', root).forEach(function (b) { if (b.closest('.search-hero')) b.addEventListener('click', function () { st.q = b.getAttribute('data-related'); input.value = st.q; st.type = ''; run(); }); });
    evSel.addEventListener('change', function () { st.evidence = evSel.value; run(); });
    grSel.addEventListener('change', function () { st.group = grSel.value; run(); });
    sortSel.addEventListener('change', function () { st.sort = sortSel.value; run(); });
    DV.qs('#facetReset', root).addEventListener('click', function () { st.type = ''; st.evidence = ''; st.group = ''; st.sort = 'relevance'; evSel.value = ''; grSel.value = ''; sortSel.value = 'relevance'; run(); });
    run();
    DV.setTitle(st.q ? 'Search: ' + st.q : 'Search');
  };

  /* ======================= LIBRARY ======================= */
  P.library = function (root, data) {
    var params = new URLSearchParams(location.search);
    var active = params.get('tab') || 'bookmarks';
    var tabs = [['bookmarks', 'Saved'], ['history', 'Reading history'], ['notes', 'Notes'], ['collections', 'Collections'], ['citations', 'Citations']];
    root.innerHTML = DV.pageHead({ eyebrow: 'Personal knowledge library', title: 'Your research space', lede: 'Saved entries, reading history, notes, collections and citations — stored privately in this browser. Nothing is uploaded.' }) +
      '<div class="wrap section" style="padding-top:26px">' +
      '<div class="filters" style="align-items:center"><div class="kv" style="flex:1;gap:6px 20px" id="libStats"></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn btn-ghost btn-sm" id="libExport">' + icon('download') + ' Export library</button><label class="btn btn-ghost btn-sm" for="libImport" tabindex="0">' + icon('upload') + ' Import</label><input type="file" id="libImport" accept="application/json" class="sr-only"></div></div>' +
      '<div class="lib-tabs" role="tablist" aria-label="Library sections" id="libTabs"></div><div id="libPanel" role="tabpanel" aria-live="polite"></div></div>';

    var tabsEl = DV.qs('#libTabs', root), panel = DV.qs('#libPanel', root);
    function counts() { return { bookmarks: DV.state.bookmarks.length, history: DV.state.history.length, notes: Object.keys(DV.state.notes).length, collections: DV.state.collections.length, citations: DV.state.citations.length }; }
    function fmt(ts) { try { return new Date(ts).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); } catch (e) { return ''; } }
    function drawTabs() {
      var c = counts();
      tabsEl.innerHTML = tabs.map(function (t) { return '<button type="button" role="tab" aria-selected="' + (active === t[0] ? 'true' : 'false') + '" data-tab="' + t[0] + '">' + esc(t[1]) + '<span class="count">' + c[t[0]] + '</span></button>'; }).join('');
      DV.qsa('[data-tab]', tabsEl).forEach(function (b) { b.addEventListener('click', function () { active = b.getAttribute('data-tab'); history.replaceState(null, '', '?tab=' + active); draw(); }); });
      var ss = sourceStats();
      DV.qs('#libStats', root).innerHTML = '<span><strong>' + c.bookmarks + '</strong> saved</span><span><strong>' + c.notes + '</strong> notes</span><span><strong>' + c.collections + '</strong> collections</span><span><strong>' + c.history + '</strong> in history</span><span><strong>' + c.citations + '</strong> citations</span><span><strong>' + ss.sources + '</strong> sources in the knowledge base</span>';
    }
    function empty(msg, link) { return '<div class="empty-state"><p style="margin-bottom:10px">' + esc(msg) + '</p>' + (link ? '<a class="btn btn-primary" href="' + attr(link) + '">' + icon('compass') + ' Explore DIVINITY</a>' : '') + '</div>'; }
    function drawPanel() {
      var c = counts();
      if (active === 'bookmarks') {
        panel.innerHTML = c.bookmarks ? DV.state.bookmarks.map(function (b) { return '<div class="lib-item"><div class="li-main"><a href="' + attr(b.url) + '">' + esc(b.title) + '</a><div class="li-meta">' + esc(b.type) + ' · saved ' + fmt(b.added) + '</div></div><div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn btn-ghost btn-sm" data-collection="' + attr(b.key) + '">Collections</button><button type="button" class="btn btn-ghost btn-sm" data-lib-remove="bookmark" data-key="' + attr(b.key) + '">Remove</button></div></div>'; }).join('') : empty('Nothing saved yet. Use the Save button on any entry to keep it here.', BASE + 'discover.html');
      } else if (active === 'history') {
        panel.innerHTML = c.history ? '<div style="display:flex;justify-content:flex-end;margin-bottom:8px"><button type="button" class="btn btn-ghost btn-sm" id="clearHistory">' + icon('trash') + ' Clear history</button></div>' + DV.state.history.map(function (h) { return '<div class="lib-item"><div class="li-main"><a href="' + attr(h.url) + '">' + esc(h.title) + '</a><div class="li-meta">' + esc(h.type) + ' · ' + fmt(h.ts) + '</div></div><button type="button" class="btn btn-ghost btn-sm" data-lib-remove="history" data-key="' + attr(h.key) + '">Remove</button></div>'; }).join('') : empty('Your reading history will appear here as you explore entries.', BASE + 'discover.html');
      } else if (active === 'notes') {
        var keys = Object.keys(DV.state.notes);
        panel.innerHTML = keys.length ? keys.map(function (k) { var n = DV.nodes[k]; var title = n ? n.title : k; var url = n ? n.url : '#'; return '<div class="note-card" style="margin-bottom:12px"><div class="nc-target">Note on <a href="' + attr(url) + '">' + esc(title) + '</a></div><p>' + esc(DV.state.notes[k]) + '</p><div style="display:flex;gap:6px"><button type="button" class="btn btn-ghost btn-sm" data-lib-edit-note="' + attr(k) + '">Edit</button><button type="button" class="btn btn-ghost btn-sm" data-lib-remove="note" data-key="' + attr(k) + '">Delete</button></div></div>'; }).join('') : empty('No notes yet. Open any entry and use the note panel to write a private annotation.', BASE + 'discover.html');
      } else if (active === 'collections') {
        panel.innerHTML = '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px"><input class="input" id="libNewCol" placeholder="New collection name" aria-label="New collection name" style="flex:1;min-width:200px;max-width:340px"><button type="button" class="btn btn-primary" id="libAddCol">' + icon('plus') + ' Create collection</button></div>' +
          (DV.state.collections.length ? '<div class="grid grid-3">' + DV.state.collections.map(function (col) { return '<div class="collection-card"><h3>' + esc(col.name) + '</h3><div class="small muted">' + col.items.length + ' item' + (col.items.length === 1 ? '' : 's') + ' · created ' + fmt(col.created) + '</div>' + (col.items.length ? '<ul style="list-style:none;padding:0;margin:4px 0;display:grid;gap:6px">' + col.items.map(function (k) { var n = DV.nodes[k]; return '<li style="display:flex;justify-content:space-between;gap:8px;align-items:center;font-size:.88rem"><a href="' + attr(n ? n.url : '#') + '">' + esc(n ? n.title : k) + '</a><button type="button" class="btn btn-ghost btn-sm" data-col-remove="' + attr(col.id) + '" data-key="' + attr(k) + '" aria-label="Remove ' + attr(n ? n.title : k) + ' from ' + attr(col.name) + '">×</button></li>'; }).join('') + '</ul>' : '<p class="small muted">Empty — add entries using the “Add to collection” button on any entry page.</p>') + '<div class="cc-actions"><button type="button" class="btn btn-ghost btn-sm" data-col-rename="' + attr(col.id) + '">Rename</button><button type="button" class="btn btn-ghost btn-sm" data-col-delete="' + attr(col.id) + '">Delete</button></div></div>'; }).join('') + '</div>' : empty('No collections yet. Create one above, then add entries from any page.'));
      } else if (active === 'citations') {
        panel.innerHTML = c.citations ? '<div style="display:flex;justify-content:flex-end;margin-bottom:8px"><button type="button" class="btn btn-primary btn-sm" id="copyAllCites">' + icon('copy') + ' Copy all citations</button></div>' + DV.state.citations.map(function (ct) { return '<div class="lib-item"><div class="li-main"><div class="li-meta" style="margin-bottom:4px">' + fmt(ct.added) + '</div><div class="li-note">' + esc(ct.text) + '</div></div><div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn btn-ghost btn-sm" data-copy-cite="' + attr(ct.key) + '">Copy</button><button type="button" class="btn btn-ghost btn-sm" data-lib-remove="citation" data-key="' + attr(ct.key) + '">Remove</button></div></div>'; }).join('') : empty('No citations collected yet. Use “Copy citation” on any entry page to copy and collect its citation.', BASE + 'discover.html');
      }
      drawTabs();
    }
    function draw() { drawPanel(); }
    panel.addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t) return;
      var a;
      if ((a = t.getAttribute('data-lib-remove'))) {
        var key = t.getAttribute('data-key');
        if (a === 'bookmark') DV.state.bookmarks = DV.state.bookmarks.filter(function (b) { return b.key !== key; });
        if (a === 'history') DV.state.history = DV.state.history.filter(function (h) { return h.key !== key; });
        if (a === 'note') delete DV.state.notes[key];
        if (a === 'citation') DV.state.citations = DV.state.citations.filter(function (c) { return c.key !== key; });
        DV.save(); DV.toast('Removed'); drawPanel();
      } else if (t.id === 'clearHistory') { DV.state.history = []; DV.save(); drawPanel(); DV.toast('Reading history cleared'); }
      else if (t.id === 'libAddCol') { var inp = DV.qs('#libNewCol', panel); var name = inp.value.trim(); if (!name) { inp.focus(); return; } DV.createCollection(name); drawPanel(); DV.toast('Collection created'); }
      else if ((a = t.getAttribute('data-col-remove'))) { DV.toggleCollectionItem(a, t.getAttribute('data-key')); drawPanel(); }
      else if ((a = t.getAttribute('data-col-delete'))) { var col = DV.state.collections.find(function (x) { return x.id === a; }); DV.openModal('Delete collection', '<p>Delete “' + esc(col ? col.name : '') + '”? Saved entries themselves are not removed.</p><div class="actions-row"><button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button><button type="button" class="btn btn-primary" id="confirmDelCol" style="background:var(--terracotta)">Delete collection</button></div>', function (ov) { DV.qs('#confirmDelCol', ov).addEventListener('click', function () { DV.state.collections = DV.state.collections.filter(function (x) { return x.id !== a; }); DV.save(); DV.closeModal(); drawPanel(); DV.toast('Collection deleted'); }); }); }
      else if ((a = t.getAttribute('data-col-rename'))) { var c2 = DV.state.collections.find(function (x) { return x.id === a; }); DV.openModal('Rename collection', '<label class="small muted" for="renCol">Collection name</label><input class="input" id="renCol" value="' + attr(c2 ? c2.name : '') + '" style="margin:6px 0 14px"><div class="actions-row"><button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button><button type="button" class="btn btn-primary" id="confirmRenCol">Save name</button></div>', function (ov) { DV.qs('#confirmRenCol', ov).addEventListener('click', function () { var v = DV.qs('#renCol', ov).value.trim(); if (v && c2) { c2.name = v; DV.save(); } DV.closeModal(); drawPanel(); }); }); }
      else if ((a = t.getAttribute('data-lib-edit-note'))) { var old = DV.state.notes[a] || ''; DV.openModal('Edit note', '<label class="small muted" for="editNote">Note text</label><textarea class="input" id="editNote" style="margin:6px 0 14px">' + esc(old) + '</textarea><div class="actions-row"><button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button><button type="button" class="btn btn-primary" id="confirmEditNote">Save note</button></div>', function (ov) { DV.qs('#confirmEditNote', ov).addEventListener('click', function () { DV.saveNote(a, DV.qs('#editNote', ov).value); DV.closeModal(); drawPanel(); }); }); }
      else if (t.id === 'copyAllCites') { DV.copy(DV.state.citations.map(function (c) { return c.text; }).join('\n\n'), 'All citations copied'); }
      else if ((a = t.getAttribute('data-copy-cite'))) { var cc = DV.state.citations.find(function (c) { return c.key === a; }); if (cc) DV.copy(cc.text, 'Citation copied'); }
    });
    DV.qs('#libExport', root).addEventListener('click', function () { DV.exportState(); DV.toast('Library exported'); });
    DV.qs('#libImport', root).addEventListener('change', function (e) { var f = e.target.files && e.target.files[0]; if (!f) return; DV.importState(f, function (ok) { if (ok) { DV.toast('Library imported'); draw(); } else DV.toast('That file could not be imported'); e.target.value = ''; }); });
    draw();
    DV.setTitle('Your Library');
  };

  /* ======================= TIMELINE ======================= */
  P.timeline = function (root, data) {
    var items = data.timeline.slice().sort(function (a, b) { return a.sort - b.sort; });
    var centuries = {}, regions = {}, religions = {}, subjects = {};
    items.forEach(function (t) { centuries[DV.centuryOf(t.sort)] = 1; regions[t.region] = 1; religions[t.religion] = 1; subjects[t.subject] = 1; });
    function opts(obj) { return Object.keys(obj).sort().map(function (k) { return '<option value="' + attr(k) + '">' + esc(k) + '</option>'; }).join(''); }
    root.innerHTML = DV.pageHead({ eyebrow: 'Living timeline', title: 'A world history of wisdom', lede: 'Civilizations, founders, saints, philosophers, manuscripts, medical pioneers and scientific discoveries — filter by century, region, tradition, subject or period.' }) +
      '<div class="wrap section" style="padding-top:26px">' +
      '<div class="filters"><div class="field" style="flex:2 1 220px"><label for="tlSearch">Search events</label><input id="tlSearch" type="search" placeholder="e.g. Ayurveda, DNA, Nāgārjuna" autocomplete="off"></div>' +
      '<div class="field"><label for="tlPeriod">Period</label><select id="tlPeriod"><option value="">All periods</option><option>Ancient</option><option>Medieval</option><option>Early modern</option><option>Modern</option></select></div>' +
      '<div class="field"><label for="tlCentury">Century</label><select id="tlCentury"><option value="">All centuries</option>' + opts(centuries) + '</select></div>' +
      '<div class="field"><label for="tlRegion">Civilization / region</label><select id="tlRegion"><option value="">All regions</option>' + opts(regions) + '</select></div>' +
      '<div class="field"><label for="tlReligion">Religion / tradition</label><select id="tlReligion"><option value="">All traditions</option>' + opts(religions) + '</select></div>' +
      '<div class="field"><label for="tlSubject">Subject</label><select id="tlSubject"><option value="">All subjects</option>' + opts(subjects) + '</select></div>' +
      '<button type="button" class="filter-reset" id="tlReset">Reset</button></div>' +
      '<div class="filter-meta"><span id="tlCount" role="status" aria-live="polite"></span><span>Dates for ancient material are approximate and debated.</span></div>' +
      '<div class="tl" id="tlList"></div></div>';

    var listEl = DV.qs('#tlList', root), countEl = DV.qs('#tlCount', root);
    function render(list) {
      if (!list.length) { listEl.innerHTML = '<div class="empty-state">No events match these filters. <button type="button" class="filter-reset" id="tlReset2">Reset filters</button></div>'; var r2 = DV.qs('#tlReset2', listEl); if (r2) r2.addEventListener('click', reset); countEl.textContent = '0 events'; return; }
      listEl.innerHTML = list.map(function (t) {
        var i = items.indexOf(t);
        return '<article class="tl-item" id="tl-' + i + '"><div class="tl-card"><div class="tl-year">' + esc(t.year) + '</div><div class="tl-meta"><span class="tag">' + esc(DV.timelinePeriod(t.sort)) + '</span><span class="tag">' + esc(t.region) + '</span><span class="tag">' + esc(t.subject) + '</span>' + (t.religion && t.religion !== '—' ? '<span class="tag">' + esc(t.religion) + '</span>' : '') + '</div><h3>' + esc(t.title) + '</h3><p>' + esc(t.desc) + '</p>' + (t.sources && t.sources.length ? '<div class="small">' + t.sources.map(function (s) { return '<a href="' + attr(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title) + ' ↗</a>'; }).join(' · ') + '</div>' : '') + '</div></article>';
      }).join('');
      countEl.textContent = list.length + ' of ' + items.length + ' events shown';
    }
    var els = { search: DV.qs('#tlSearch', root), period: DV.qs('#tlPeriod', root), century: DV.qs('#tlCentury', root), region: DV.qs('#tlRegion', root), religion: DV.qs('#tlReligion', root), subject: DV.qs('#tlSubject', root) };
    function apply() {
      var q = els.search.value.trim().toLowerCase();
      var list = items.filter(function (t) {
        if (els.period.value && DV.timelinePeriod(t.sort) !== els.period.value) return false;
        if (els.century.value && DV.centuryOf(t.sort) !== els.century.value) return false;
        if (els.region.value && t.region !== els.region.value) return false;
        if (els.religion.value && t.religion !== els.religion.value) return false;
        if (els.subject.value && t.subject !== els.subject.value) return false;
        if (q && (t.title + ' ' + t.desc + ' ' + t.year + ' ' + t.region + ' ' + t.subject).toLowerCase().indexOf(q) === -1) return false;
        return true;
      });
      render(list);
    }
    function reset() { Object.keys(els).forEach(function (k) { els[k].value = ''; }); apply(); }
    Object.keys(els).forEach(function (k) { els[k].addEventListener(k === 'search' ? 'input' : 'change', apply); });
    DV.qs('#tlReset', root).addEventListener('click', reset);
    render(items);
    if (location.hash && /^#tl-\d+$/.test(location.hash)) { var target = DV.qs(location.hash); if (target) target.scrollIntoView({ block: 'center' }); }
    DV.setTitle('Living Timeline');
  };

  /* ======================= KNOWLEDGE GRAPH ======================= */
  P.graph = function (root, data) {
    var COLORS = { saints: '#B06A4A', plants: '#5F8A5A', scriptures: '#B99A60', medicine: '#3F6F7A', diseases: '#9A5B7A', traditions: '#6A5D8A', articles: '#6C8296', category: '#183D35', concepts: '#8C6F45', philosophySchools: '#5F7A8C', anatomy: '#A35B5B', civilizations: '#9A7B4F', spirituality: '#8A6FA8', scienceTopics: '#3F7F7A', consciousness: '#5C6E9A' };
    var conns = DV.connections.slice();
    var nodes = [], nodeByKey = {}, edges = [], neighbors = {};
    conns.forEach(function (c, i) {
      [c.a, c.b].forEach(function (k) { if (!nodeByKey[k]) { var n = DV.nodes[k]; nodeByKey[k] = { key: k, label: n.title, type: n.type, typeLabel: n.typeLabel, color: COLORS[n.type] || '#8C6F45', x: 0, y: 0, deg: 0 }; nodes.push(nodeByKey[k]); neighbors[k] = {}; } });
      nodeByKey[c.a].deg++; nodeByKey[c.b].deg++; neighbors[c.a][c.b] = 1; neighbors[c.b][c.a] = 1;
      edges.push({ a: c.a, b: c.b, label: c.label, sources: c.sources || [], i: i });
    });
    var types = []; nodes.forEach(function (n) { if (types.indexOf(n.type) < 0) types.push(n.type); });
    types.sort(function (a, b) { return (DV.TYPE[a] ? DV.TYPE[a].label : a).localeCompare(DV.TYPE[b] ? DV.TYPE[b].label : b); });
    /* deterministic force layout */
    (function layout() {
      var r = (function (seed) { var t = seed; return function () { t += 0x6D2B79F5; var x = Math.imul(t ^ (t >>> 15), 1 | t); x ^= x + Math.imul(x ^ (x >>> 7), 61 | x); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; })(20270102);
      var cx = 450, cy = 300;
      nodes.forEach(function (n, i) { var a = (i / nodes.length) * Math.PI * 2 + r() * .3, rad = 150 + r() * 110; n.x = cx + Math.cos(a) * rad; n.y = cy + Math.sin(a) * rad * .68; });
      for (var it = 0; it < 260; it++) {
        for (var i = 0; i < nodes.length; i++) {
          var a = nodes[i];
          for (var j = i + 1; j < nodes.length; j++) {
            var b = nodes[j], dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy + 1;
            if (d2 > 90000) continue;
            var d = Math.sqrt(d2), f = 3600 / d2; var fx = dx / d * f, fy = dy / d * f;
            a.x -= fx; a.y -= fy; b.x += fx; b.y += fy;
          }
        }
        edges.forEach(function (e) {
          var a = nodeByKey[e.a], b = nodeByKey[e.b]; var dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1; var want = 104; var f = (d - want) * 0.012;
          var fx = dx / d * f, fy = dy / d * f; a.x += fx; a.y += fy; b.x -= fx; b.y -= fy;
        });
        nodes.forEach(function (n) { n.x += (cx - n.x) * 0.006; n.y += (cy - n.y) * 0.008; n.x = Math.max(46, Math.min(854, n.x)); n.y = Math.max(40, Math.min(560, n.y)); });
      }
    })();

    var enabled = {}; types.forEach(function (t) { enabled[t] = true; });
    root.innerHTML = DV.pageHead({ eyebrow: 'Knowledge connection graph', title: 'Everything is connected', lede: 'An interactive relationship map linking saints, teachings, scriptures, medicinal plants, medical traditions and modern research. Every connection is supported by cited references.' }) +
      '<div class="wrap graph-layout"><div><div class="graph-stage">' +
      '<div class="graph-toolbar"><label class="sr-only" for="graphSearch">Find a node</label><input class="input" id="graphSearch" type="search" placeholder="Find a person, plant, text…" autocomplete="off"><button type="button" class="btn btn-ghost btn-sm" id="gZoomIn" aria-label="Zoom in">' + icon('zoomIn') + '</button><button type="button" class="btn btn-ghost btn-sm" id="gZoomOut" aria-label="Zoom out">' + icon('zoomOut') + '</button><button type="button" class="btn btn-ghost btn-sm" id="gReset">' + icon('reset') + ' Reset view</button></div>' +
      '<div class="graph-toolbar" id="gTypes" role="group" aria-label="Filter by type"></div>' +
      '<svg id="graphSvg" viewBox="0 0 900 600" role="img" aria-label="Interactive connection graph of ' + nodes.length + ' entries and ' + edges.length + ' sourced relationships. A text list of every connection follows below."><g id="gRoot"><g id="gEdges"></g><g id="gNodes"></g></g></svg>' +
      '<div class="graph-legend" id="gLegend"></div></div>' +
      '<section class="section" style="padding-block:30px 0"><div class="section-head"><div><p class="eyebrow">Accessible connection index</p><h2>Every connection, with its sources</h2></div></div><div id="graphList" class="conn-list"></div></section></div>' +
      '<aside class="graph-panel" aria-live="polite"><div class="panel" id="graphPanel"></div><div class="panel"><h3>How to read this map</h3><p class="small">Each node is a documented entry; each line is a relationship supported by a cited source. Select a node with a click, tap, or the Enter key to highlight its neighbourhood and read the evidence. Drag nodes to rearrange; use the zoom buttons for detail. The connection index below lists everything in text form.</p></div></aside></div>';

    var svg = DV.qs('#graphSvg', root), gEdges = DV.qs('#gEdges', root), gNodes = DV.qs('#gNodes', root), gRoot = DV.qs('#gRoot', root), panel = DV.qs('#graphPanel', root), listEl = DV.qs('#graphList', root);
    var nodeEls = {}, edgeEls = [];
    gEdges.innerHTML = edges.map(function (e) { var a = nodeByKey[e.a], b = nodeByKey[e.b]; return '<line class="graph-edge" x1="' + a.x.toFixed(1) + '" y1="' + a.y.toFixed(1) + '" x2="' + b.x.toFixed(1) + '" y2="' + b.y.toFixed(1) + '"><title>' + esc(a.label + ' — ' + e.label + ' → ' + b.label) + '</title></line>'; }).join('');
    edgeEls = DV.qsa('.graph-edge', gEdges);
    gNodes.innerHTML = nodes.map(function (n) {
      var r = 7 + Math.min(n.deg, 6) * 1.5;
      var short = n.label.length > 20 ? n.label.slice(0, 19) + '…' : n.label;
      return '<g class="graph-node" data-key="' + attr(n.key) + '" tabindex="0" role="button" aria-label="' + attr(n.label + ' — ' + n.typeLabel + '. Press Enter to inspect connections.') + '" transform="translate(' + n.x.toFixed(1) + ' ' + n.y.toFixed(1) + ')"><circle r="' + r.toFixed(1) + '" fill="' + n.color + '" stroke="var(--surface)" stroke-width="2"/><text y="' + (r + 13).toFixed(1) + '" text-anchor="middle">' + esc(short) + '</text></g>';
    }).join('');
    DV.qsa('.graph-node', gNodes).forEach(function (el) { nodeEls[el.getAttribute('data-key')] = el; });

    var selected = null, view = { k: 1, x: 0, y: 0 }, searchTerm = '';
    function setView() { gRoot.setAttribute('transform', 'translate(' + view.x.toFixed(1) + ' ' + view.y.toFixed(1) + ') scale(' + view.k.toFixed(3) + ')'); }
    setView();
    function syncPositions() {
      nodes.forEach(function (n) { var el = nodeEls[n.key]; if (el) el.setAttribute('transform', 'translate(' + n.x.toFixed(1) + ' ' + n.y.toFixed(1) + ')'); });
      edges.forEach(function (e, i) { var a = nodeByKey[e.a], b = nodeByKey[e.b], line = edgeEls[i]; line.setAttribute('x1', a.x.toFixed(1)); line.setAttribute('y1', a.y.toFixed(1)); line.setAttribute('x2', b.x.toFixed(1)); line.setAttribute('y2', b.y.toFixed(1)); });
    }
    function panelHome() {
      var top = nodes.slice().sort(function (a, b) { return b.deg - a.deg; }).slice(0, 8);
      panel.innerHTML = '<h3>Explore the map</h3><p class="small">Select a node or choose one of the most connected entries below.</p><ul class="conn-list">' + top.map(function (n) { return '<li><button type="button" data-select="' + attr(n.key) + '">' + esc(n.label) + '</button><span class="cl-src">' + esc(n.typeLabel) + ' · ' + n.deg + ' connection' + (n.deg === 1 ? '' : 's') + '</span></li>'; }).join('') + '</ul>';
      bindPanelButtons();
    }
    function panelFor(key) {
      var n = DV.nodes[key], gn = nodeByKey[key];
      var list = edges.filter(function (e) { return e.a === key || e.b === key; });
      panel.innerHTML = '<div class="entry-kicker"><span>' + esc(n.typeLabel) + '</span></div><h3 style="margin-bottom:6px">' + esc(n.title) + '</h3><p class="small">' + esc(n.summary || '') + '</p><p>' + DV.confidence(n) + '</p><p><a class="btn btn-primary btn-sm" href="' + attr(n.url) + '">Open full entry ' + icon('arrow') + '</a></p>' +
        '<h3 style="font-size:1rem;margin-top:14px">Connections (' + list.length + ')</h3><ul class="conn-list">' + list.map(function (e) { var other = e.a === key ? e.b : e.a; var on = DV.nodes[other]; return '<li><button type="button" data-select="' + attr(other) + '">' + esc(on.title) + '</button> — ' + esc(e.label) + '<span class="cl-src">' + (e.sources || []).map(function (s) { return '<a href="' + attr(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title) + ' ↗</a>'; }).join(' · ') + '</span></li>'; }).join('') + '</ul>';
      bindPanelButtons();
    }
    function bindPanelButtons() { DV.qsa('[data-select]', panel).forEach(function (b) { b.addEventListener('click', function () { selectNode(b.getAttribute('data-select')); }); }); }
    function applyVisual() {
      var q = searchTerm.toLowerCase();
      var vis = {};
      nodes.forEach(function (n) {
        var visible = enabled[n.type] !== false && (!q || n.label.toLowerCase().indexOf(q) !== -1 || n.typeLabel.toLowerCase().indexOf(q) !== -1);
        vis[n.key] = visible;
        var el = nodeEls[n.key]; if (!el) return;
        el.style.display = visible ? '' : 'none';
        var rel = !selected || n.key === selected || !!neighbors[selected][n.key];
        el.classList.toggle('dim', visible && !rel);
        el.classList.toggle('hi', visible && !!selected && (n.key === selected || !!neighbors[selected][n.key]));
        el.setAttribute('tabindex', visible ? '0' : '-1');
      });
      edges.forEach(function (e, i) {
        var line = edgeEls[i]; var visible = vis[e.a] && vis[e.b];
        line.style.display = visible ? '' : 'none';
        var rel = !selected || e.a === selected || e.b === selected;
        line.classList.toggle('dim', visible && !rel);
        line.classList.toggle('hi', visible && !!selected && rel);
      });
      renderList();
    }
    function renderList() {
      var q = searchTerm.toLowerCase();
      var list = edges.filter(function (e) { return enabled[nodeByKey[e.a].type] !== false && enabled[nodeByKey[e.b].type] !== false && (!q || (nodeByKey[e.a].label + ' ' + nodeByKey[e.b].label + ' ' + e.label).toLowerCase().indexOf(q) !== -1); });
      listEl.innerHTML = list.length ? list.map(function (e) { var a = DV.nodes[e.a], b = DV.nodes[e.b]; return '<li><button type="button" data-select="' + attr(e.a) + '">' + esc(a.title) + '</button> — ' + esc(e.label) + ' → <button type="button" data-select="' + attr(e.b) + '">' + esc(b.title) + '</button><span class="cl-src">' + (e.sources || []).map(function (s) { return '<a href="' + attr(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title) + ' ↗</a>'; }).join(' · ') + '</span></li>'; }).join('') : '<li>No connections match this filter.</li>';
      DV.qsa('[data-select]', listEl).forEach(function (b) { b.addEventListener('click', function () { selectNode(b.getAttribute('data-select')); var stage = DV.qs('.graph-stage', root); if (stage && stage.scrollIntoView) stage.scrollIntoView({ block: 'center', behavior: 'smooth' }); }); });
    }
    function selectNode(key) { selected = key; applyVisual(); panelFor(key); }
    gNodes.addEventListener('click', function (e) { var g = e.target.closest('.graph-node'); if (g) selectNode(g.getAttribute('data-key')); });
    gNodes.addEventListener('keydown', function (e) { var g = e.target.closest('.graph-node'); if (!g) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectNode(g.getAttribute('data-key')); } });
    svg.addEventListener('click', function (e) { if (e.target === svg) { selected = null; applyVisual(); panelHome(); } });
    /* drag nodes */
    var drag = null;
    gNodes.addEventListener('pointerdown', function (e) {
      var g = e.target.closest('.graph-node'); if (!g) return;
      var key = g.getAttribute('data-key'); var n = nodeByKey[key]; var pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; var m = svg.getScreenCTM().inverse(); var p = pt.matrixTransform(m);
      drag = { key: key, dx: n.x - p.x, dy: n.y - p.y, moved: false };
      try { g.setPointerCapture(e.pointerId); } catch (err) {}
    });
    gNodes.addEventListener('pointermove', function (e) {
      if (!drag) return; var pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; var p = pt.matrixTransform(svg.getScreenCTM().inverse()); var n = nodeByKey[drag.key];
      n.x = Math.max(30, Math.min(870, p.x + drag.dx)); n.y = Math.max(24, Math.min(580, p.y + drag.dy)); drag.moved = true; syncPositions();
    });
    function endDrag() { drag = null; }
    gNodes.addEventListener('pointerup', endDrag); gNodes.addEventListener('pointercancel', endDrag);
    /* type filters + legend */
    var gTypes = DV.qs('#gTypes', root), gLegend = DV.qs('#gLegend', root);
    gTypes.innerHTML = '<button type="button" class="chip active" data-gtype="all" aria-pressed="true">All types</button>' + types.map(function (t) { return '<button type="button" class="chip" data-gtype="' + attr(t) + '" aria-pressed="true">' + esc(DV.TYPE[t] ? DV.TYPE[t].label : t) + '</button>'; }).join('');
    DV.qsa('[data-gtype]', gTypes).forEach(function (b) { b.addEventListener('click', function () {
      var t = b.getAttribute('data-gtype');
      if (t === 'all') { types.forEach(function (x) { enabled[x] = true; }); } else { enabled[t] = !enabled[t]; }
      DV.qsa('[data-gtype]', gTypes).forEach(function (x) { var k = x.getAttribute('data-gtype'); if (k === 'all') { x.classList.toggle('active', types.every(function (y) { return enabled[y]; })); x.setAttribute('aria-pressed', types.every(function (y) { return enabled[y]; }) ? 'true' : 'false'); } else { x.classList.toggle('active', !!enabled[k]); x.setAttribute('aria-pressed', enabled[k] ? 'true' : 'false'); } });
      applyVisual();
    }); });
    gLegend.innerHTML = types.map(function (t) { return '<span><i style="background:' + (COLORS[t] || '#8C6F45') + '"></i>' + esc(DV.TYPE[t] ? DV.TYPE[t].label : t) + '</span>'; }).join('') + '<span>Drag to rearrange · scroll buttons to zoom</span>';
    DV.qs('#graphSearch', root).addEventListener('input', DV.debounce(function (e) { searchTerm = e.target.value.trim(); applyVisual(); }, 140));
    function zoom(f) { view.k = Math.max(0.5, Math.min(2.6, view.k * f)); setView(); }
    DV.qs('#gZoomIn', root).addEventListener('click', function () { zoom(1.2); });
    DV.qs('#gZoomOut', root).addEventListener('click', function () { zoom(1 / 1.2); });
    DV.qs('#gReset', root).addEventListener('click', function () { view = { k: 1, x: 0, y: 0 }; setView(); selected = null; searchTerm = ''; DV.qs('#graphSearch', root).value = ''; types.forEach(function (t) { enabled[t] = true; }); DV.qsa('[data-gtype]', gTypes).forEach(function (x) { x.classList.add('active'); x.setAttribute('aria-pressed', 'true'); }); applyVisual(); panelHome(); });
    panelHome(); applyVisual();
    DV.setTitle('Knowledge Connection Graph');
  };

  /* ======================= ABOUT ======================= */
  P.about = function (root, data) {
    var ss = sourceStats();
    root.innerHTML = DV.pageHead({ eyebrow: 'About DIVINITY', title: 'A world of wisdom, one discovery at a time', lede: 'DIVINITY is an original, educational knowledge platform covering religions, saints, scriptures, ancient medicine, medicinal plants, philosophy, science, history and consciousness — with evidence labels and cited sources at every step.' }) +
      '<div class="wrap section"><div class="two-col"><div class="prose">' +
      '<h2>What DIVINITY is</h2><p>DIVINITY is a calm, premium digital library for exploring how human communities have understood the divine, the body, nature, time, the self and the good life. It brings together historical records, living traditions, philosophical arguments and modern scientific research — and keeps them distinct.</p>' +
      '<p>It is <strong>not</strong> a conventional religious website, a medical advice service, or a substitute for qualified teachers, clinicians or peer-reviewed scholarship. It is an editorial and educational project that aims to be accurate, respectful and transparent about its limits.</p>' +
      '<h2>Editorial principles</h2><ul><li><strong>No fabricated facts.</strong> Entries summarise documented history, texts, traditions and research, with reference links for verification.</li><li><strong>Evidence labels on health content.</strong> Every plant and medical tradition carries labels such as historical record, traditional use, preliminary research, clinically supported, unsupported claim or known safety concern.</li><li><strong>No ranking of traditions.</strong> Traditions are presented as living, internally diverse and worthy of respectful study. Summaries never replace primary texts.</li><li><strong>Translations are interpretations.</strong> Working glosses are marked as editorial aids; public-domain translations are credited; readers are pointed to scholarly editions.</li><li><strong>Connections require references.</strong> Every edge in the knowledge graph carries one or more cited sources.</li><li><strong>Original art and code.</strong> All illustrations, icons, layouts and styles were created for DIVINITY. No copyrighted scans, photographs or third-party layouts are used.</li></ul>' +
      '<h2>How content is organised</h2><p>The knowledge base lives in a structured data file (<code>/data/divinity-content.json</code>) separate from the interface. Fourteen categories hold biographies, scriptures with original-language passages, medicinal plants, medical traditions, diseases, philosophical concepts, civilizations, timeline events, comparisons and articles. The interface reads this data and renders every page consistently.</p>' +
      '<h2>Evidence classification</h2><p>Health-related entries use six visible labels. A label describes the strength of evidence for a specific claim or use — it is not a judgement on a whole tradition or on the people who practise it.</p>' +
      '</div><aside class="stack">' +
      '<div class="panel"><h3>At a glance</h3><div class="kv" style="flex-direction:column;gap:8px"><span><strong>' + data.categories.length + '</strong> categories</span><span><strong>' + data.figures.length + '</strong> biographies</span><span><strong>' + data.scriptures.length + '</strong> scriptures · ' + DV.docs.filter(function (d) { return d.type === 'passages'; }).length + ' passages</span><span><strong>' + data.plants.length + '</strong> medicinal plants</span><span><strong>' + data.timeline.length + '</strong> timeline events</span><span><strong>' + (data.connections || []).length + '</strong> sourced connections</span><span><strong>' + ss.sources + '</strong> distinct reference sources</span></div></div>' +
      '<div class="panel"><h3>Accessibility</h3><p class="small">DIVINITY aims to meet WCAG 2.2 AA: semantic landmarks, skip links, visible focus indicators, keyboard-operable controls, accessible names, reduced-motion support, sufficient contrast and responsive layouts. Content loads with JavaScript; a no-script message explains this. If you meet a barrier, the limitation is noted in the project record.</p></div>' +
      '<div class="panel"><h3>Licensing &amp; assets</h3><p class="small">Fonts: Cormorant Garamond, Inter and Noto script fonts via Google Fonts (SIL Open Font License). Illustrations and icons: original SVG created for DIVINITY. Public-domain translations: KJV Bible (1611), Griffith (1889), Legge (1891). Ancient original-language texts are shown with editorial working glosses.</p><p class="small"><a href="' + BASE + 'ASSETS.md">Read the asset and source log →</a></p></div>' +
      '<div class="panel"><h3>Limitations &amp; corrections</h3><p class="small">Coverage is intentionally growing. Dates for ancient texts are approximate and debated; translations vary; research summaries cannot capture every clinical nuance. Areas needing further work are shown in the Research Completeness Tracker. Corrections should be supported by a citable source.</p></div>' +
      '</aside></div>' +
      '<h2 style="margin-top:40px">Evidence labels used across DIVINITY</h2>' + DV.evidenceLegend() +
      '<div class="callout info" style="margin-top:24px"><strong>Educational disclaimer.</strong> Nothing on DIVINITY is medical advice, diagnosis or treatment. Consult qualified clinicians for health decisions and qualified teachers or communities for religious and scriptural study.</div>' +
      '<p class="small muted" style="margin-top:20px">Part of the <a href="/">vlymbooq</a> learning network. The earlier Divinity &amp; Mythology study hub is preserved at <a href="' + BASE + 'classic.html">/divinity/classic.html</a>.</p>' +
      '</div>';
    DV.setTitle('About & Methodology');
  };

  /* ======================= SOURCES ======================= */
  P.sources = function (root, data) {
    var ss = sourceStats(); var urls = Object.keys(ss.map).sort(function (a, b) { return ss.map[b].entries.length - ss.map[a].entries.length || ss.map[a].title.localeCompare(ss.map[b].title); });
    root.innerHTML = DV.pageHead({ eyebrow: 'Original source explorer', title: 'Where the knowledge comes from', lede: 'Every entry and every connection in DIVINITY cites its reference sources. This page lists each source, how many entries rely on it, and exactly which entries they support.' }) +
      '<div class="wrap section"><div class="filters" style="align-items:center"><div class="kv" style="flex:1"><span><strong>' + urls.length + '</strong> distinct sources</span><span><strong>' + DV.docs.length + '</strong> indexed entries</span><span><strong>' + (data.connections || []).length + '</strong> sourced connections</span></div><div class="field" style="flex:1 1 240px;max-width:340px"><label for="sourceSearch">Filter sources</label><input id="sourceSearch" type="search" placeholder="e.g. NCCIH, Ayurveda, Quran" autocomplete="off"></div></div>' +
      '<div id="sourceList">' + urls.map(function (u) { var s = ss.map[u]; return '<details class="panel source-item" style="margin-bottom:10px" data-text="' + attr((s.title + ' ' + s.url + ' ' + s.entries.map(function (e) { return e.title; }).join(' ')).toLowerCase()) + '"><summary style="cursor:pointer;display:flex;justify-content:space-between;gap:12px;align-items:baseline;flex-wrap:wrap"><strong>' + esc(s.title) + '</strong><span class="small muted">' + s.entries.length + ' linked entr' + (s.entries.length === 1 ? 'y' : 'ies') + ' · <a href="' + attr(s.url) + '" target="_blank" rel="noopener noreferrer">Open source ↗</a></span></summary><div style="margin-top:12px"><p class="small muted" style="overflow-wrap:anywhere">' + esc(s.url) + '</p><div class="chips">' + s.entries.slice(0, 40).map(function (e) { return '<a class="chip" href="' + attr(e.url) + '">' + esc(e.title) + '</a>'; }).join('') + (s.entries.length > 40 ? '<span class="small muted">+' + (s.entries.length - 40) + ' more</span>' : '') + '</div></div></details>'; }).join('') + '</div>' +
      '<div class="callout" style="margin-top:22px"><strong>How to read citations.</strong> Reference links lead to encyclopedic overviews (Wikipedia), official health information (NCCIH, WHO, Ministry of Ayush), UNESCO heritage records and the Stanford Encyclopedia of Philosophy. For academic work, follow these to the primary texts, critical editions and peer-reviewed literature they cite. Wikipedia and encyclopedia entries are starting points, not final authorities.</div>' +
      '<section class="section" style="padding-bottom:0"><div class="section-head"><div><p class="eyebrow">Research completeness tracker</p><h2>Coverage at a glance</h2></div></div>' + C.tracker(data) + '</section>' +
      '<p class="small muted" style="margin-top:18px"><a href="' + BASE + 'ASSETS.md">Asset, licence and source log →</a></p></div>';
    var inp = DV.qs('#sourceSearch', root);
    inp.addEventListener('input', DV.debounce(function () {
      var q = inp.value.trim().toLowerCase(); var shown = 0;
      DV.qsa('.source-item', root).forEach(function (el) { var ok = !q || el.getAttribute('data-text').indexOf(q) !== -1; el.hidden = !ok; if (ok) shown++; });
      var n = DV.qs('#sourceCount', root); if (n) n.textContent = shown + ' sources shown';
    }, 120));
    DV.setTitle('Sources & Methodology');
  };

  /* ======================= ARTICLE ======================= */
  P.article = function (root, data) {
    var id = new URLSearchParams(location.search).get('id');
    var a = data.articles.find(function (x) { return x.id === id; });
    if (!a) { root.innerHTML = DV.pageHead({ title: 'Article not found', crumbs: [{ label: 'Home', href: BASE }, { label: 'Article' }] }) + '<div class="wrap section"><div class="empty-state"><p>That article does not exist.</p><a class="btn btn-primary" href="' + BASE + 'discover.html">Browse all topics</a></div></div>'; return; }
    var key = 'articles:' + a.id;
    DV.recordHistory(key);
    var rel = (a.related || []).filter(function (k) { return DV.nodes[k]; });
    var relatedArticles = data.articles.filter(function (x) { return x.id !== a.id && x.category === a.category; }).slice(0, 3);
    var catNode = DV.nodes[a.category];
    root.innerHTML = '<div class="read-progress" id="readProgress" aria-hidden="true"></div>' +
      '<header class="page-head"><div class="wrap narrow" style="margin-left:max(var(--gutter), calc((100% - 760px)/2))">' + DV.crumbs([{ label: 'Home', href: BASE }, { label: 'Articles', href: BASE + 'discover.html' }, { label: a.title }]) +
      '<div class="entry-kicker"><span>Article</span><span class="dot"></span><span>' + esc(a.read) + ' read</span><span class="dot"></span><span>' + esc(catNode ? catNode.title : a.category) + '</span></div><h1>' + esc(a.title) + '</h1><p class="lede">' + esc(a.intro) + '</p>' +
      '<p class="small muted" style="margin-top:12px">Research note: compiled from the cited reference works below. DIVINITY articles are educational syntheses, not peer-reviewed papers.</p></header>' +
      '<div class="wrap article-layout"><aside class="article-toc" aria-label="Table of contents"><h2>On this page</h2><ol>' + (a.sections || []).map(function (s, i) { return '<li><a href="#sec-' + i + '">' + esc(s.h) + '</a></li>'; }).join('') + '<li><a href="#refs">References</a></li></ol><div style="margin-top:14px"><div class="small muted" style="margin-bottom:4px">Reading progress: <span id="rpText">0%</span></div><div class="progress-track" role="progressbar" aria-label="Article reading progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" id="rpBar"><span style="width:0%"></span></div></div></aside>' +
      '<article class="article-body" id="articleBody">' +
      '<div class="detail-art" style="margin-bottom:26px"><div style="padding:0">' + DV.art.emblem('article-' + a.id) + '</div><div class="art-note">Original DIVINITY emblem illustration.</div></div>' +
      (a.sections || []).map(function (s, i) { return '<h2 id="sec-' + i + '">' + esc(s.h) + '</h2><p' + (i === 0 ? ' class="dropcap"' : '') + '>' + esc(s.p) + '</p>'; }).join('') +
      '<div class="divider-orn" aria-hidden="true"><span class="diamond" style="width:8px;height:8px;transform:rotate(45deg);background:var(--gold);display:inline-block"></span></div>' +
      '<section id="refs"><h2 style="font-size:var(--step-2)">References &amp; notes</h2>' + DV.sourceList(a.sources) + '<p style="margin-top:10px">' + DV.confidence({ sources: a.sources }) + '</p></section>' +
      C.actions(key) + C.noteEditor(key) +
      (rel.length ? '<section style="margin-top:28px"><h2 style="font-size:var(--step-2)">Related entries</h2><div class="related-grid">' + rel.map(function (k) { var n = DV.nodes[k]; return '<a class="related-card" href="' + attr(n.url) + '"><span class="rc-ico">' + icon(DV.TYPE[n.type] ? DV.TYPE[n.type].icon : 'sparkle') + '</span><span><strong>' + esc(n.title) + '</strong><span>' + esc(n.typeLabel) + '</span></span></a>'; }).join('') + '</div></section>' : '') +
      '</article></div>' +
      (relatedArticles.length ? '<section class="section"><div class="wrap"><div class="section-head"><div><p class="eyebrow">Continue reading</p><h2>More articles</h2></div><a class="link-arrow" href="' + BASE + 'discover.html">Discover more</a></div><div class="grid grid-3">' + relatedArticles.map(DV.articleCard).join('') + '</div></div></section>' : '');
    C.wireNote(root, key); DV.initReveal(root);
    var bar = DV.qs('#readProgress', root), rpBar = DV.qs('#rpBar', root), rpText = DV.qs('#rpText', root);
    function onScroll() {
      var body = DV.qs('#articleBody', root); var rect = body.getBoundingClientRect(); var total = body.offsetHeight - window.innerHeight * 0.55; var passed = Math.max(0, Math.min(1, (window.innerHeight * 0.55 - rect.top) / (total || 1)));
      var pct = Math.round(passed * 100);
      bar.style.width = pct + '%'; if (rpBar) { rpBar.setAttribute('aria-valuenow', pct); rpBar.firstElementChild.style.width = pct + '%'; } if (rpText) rpText.textContent = pct + '%';
      var old = DV.state.readProgress[a.id] || 0; if (pct > old) { DV.state.readProgress[a.id] = pct; if (pct === 100 || pct - old >= 10) DV.save(); }
    }
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
    DV.setTitle(a.title); DV.setDescription(a.intro);
  };
})();
