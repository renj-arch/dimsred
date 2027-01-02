/* DIVINITY — core: state, i18n, index, search, chrome interactions, library storage */
(function () {
  'use strict';
  var DV = window.DV = window.DV || {};
  var BASE = '/divinity/';
  DV.BASE = BASE;

  /* ---------- tiny DOM helpers ---------- */
  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function attr(s) { return esc(s).replace(/\n/g, ' '); }
  function debounce(fn, ms) { var t; return function () { var a = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, a); }, ms || 180); }; }
  function todayISO() { return new Date().toISOString().slice(0, 10); }
  function uid() { return Math.random().toString(36).slice(2, 9); }
  DV.qs = qs; DV.qsa = qsa; DV.esc = esc; DV.attr = attr; DV.debounce = debounce; DV.todayISO = todayISO;
  DV.site = 'https://vlymbooq.qzz.io';

  /* ---------- i18n (interface chrome only; content remains in English) ---------- */
  var I18N = {
    en: {},
    ml: {
      'nav.discover': 'കണ്ടെത്തുക', 'nav.religions': 'മതങ്ങൾ', 'nav.saints': 'സന്യാസിമാർ', 'nav.scriptures': 'വേദഗ്രന്ഥങ്ങൾ', 'nav.medicine': 'പ്രാചീന വൈദ്യം', 'nav.healing': 'സൗഖ്യവും ആരോഗ്യവും', 'nav.plants': 'ഔഷധസസ്യങ്ങൾ', 'nav.philosophy': 'ദർശനം', 'nav.history': 'ചരിത്രം', 'nav.science': 'ശാസ്ത്രം', 'nav.library': 'ഗ്രന്ഥശാല',
      'search.placeholder': 'ഒരു സന്യാസിയെയോ വേദഗ്രന്ഥത്തെയോ ഔഷധത്തെയോ സസ്യത്തെയോ ഉപദേശത്തെയോ കണ്ടുപിടിത്തത്തെയോ തിരയുക...', 'search.button': 'തിരയുക', 'search.try': 'ശ്രമിക്കുക',
      'action.begin': 'പര്യവേക്ഷണം ആരംഭിക്കുക', 'action.wisdom': 'പ്രാചീന ജ്ഞാനം കണ്ടെത്തുക', 'action.explore': 'പര്യവേക്ഷണം ചെയ്യുക', 'action.read': 'വായിക്കുക', 'action.bookmark': 'സൂക്ഷിക്കുക', 'action.saved': 'സൂക്ഷിച്ചു', 'action.share': 'പങ്കിടുക', 'action.copy': 'ഉദ്ധരണി പകർത്തുക', 'action.note': 'കുറിപ്പ്', 'action.collection': 'ശേഖരത്തിൽ ചേർക്കുക', 'action.viewAll': 'എല്ലാം കാണുക',
      'label.sources': 'സ്രോതസ്സുകൾ', 'label.evidence': 'തെളിവ്', 'label.related': 'ബന്ധപ്പെട്ടവ', 'label.all': 'എല്ലാം', 'label.results': 'ഫലങ്ങൾ', 'label.library': 'നിങ്ങളുടെ ഗ്രന്ഥശാല', 'label.theme': 'തീം മാറ്റുക', 'label.language': 'ഭാഷ', 'label.profile': 'പ്രൊഫൈൽ', 'label.menu': 'മെനു', 'label.close': 'അടയ്ക്കുക', 'label.search': 'തിരയുക',
      'label.interfaceBeta': 'സമ്പർക്ക ഭാഷ (ബീറ്റ) — ഉള്ളടക്കം ഇംഗ്ലീഷിൽ തുടരുന്നു', 'label.skip': 'ഉള്ളടക്കത്തിലേക്ക് പോകുക', 'label.home': 'ഹോം',
      'footer.note': 'DIVINITY ഒരു വിദ്യാഭ്യാസ വേദിയാണ്. ചരിത്രപരവും പാരമ്പര്യപരവുമായ വിവരങ്ങൾ ഉറവിടങ്ങളോടെ ലേബൽ ചെയ്തിരിക്കുന്നു; ഇത് വൈദ്യപരമായോ മതപരമായോ ഉള്ള അധികാരമല്ല.'
    },
    hi: {
      'nav.discover': 'खोजें', 'nav.religions': 'धर्म', 'nav.saints': 'संत', 'nav.scriptures': 'शास्त्र', 'nav.medicine': 'प्राचीन चिकित्सा', 'nav.healing': 'उपचार और स्वास्थ्य', 'nav.plants': 'औषधीय पौधे', 'nav.philosophy': 'दर्शन', 'nav.history': 'इतिहास', 'nav.science': 'विज्ञान', 'nav.library': 'पुस्तकालय',
      'search.placeholder': 'किसी संत, शास्त्र, औषधि, पौधे, उपदेश या खोज को खोजें...', 'search.button': 'खोजें', 'search.try': 'आज़माएँ',
      'action.begin': 'अन्वेषण शुरू करें', 'action.wisdom': 'प्राचीन ज्ञान खोजें', 'action.explore': 'अन्वेषण करें', 'action.read': 'पढ़ें', 'action.bookmark': 'सहेजें', 'action.saved': 'सहेजा गया', 'action.share': 'साझा करें', 'action.copy': 'उद्धरण कॉपी करें', 'action.note': 'टिप्पणी', 'action.collection': 'संग्रह में जोड़ें', 'action.viewAll': 'सभी देखें',
      'label.sources': 'स्रोत', 'label.evidence': 'प्रमाण', 'label.related': 'संबंधित', 'label.all': 'सभी', 'label.results': 'परिणाम', 'label.library': 'आपका पुस्तकालय', 'label.theme': 'थीम बदलें', 'label.language': 'भाषा', 'label.profile': 'प्रोफ़ाइल', 'label.menu': 'मेन्यू', 'label.close': 'बंद करें', 'label.search': 'खोजें',
      'label.interfaceBeta': 'इंटरफ़ेस भाषा (बीटा) — सामग्री अंग्रेज़ी में रहती है', 'label.skip': 'सामग्री पर जाएँ', 'label.home': 'होम',
      'footer.note': 'DIVINITY एक शैक्षिक ज्ञान मंच है। ऐतिहासिक और पारंपरिक सामग्री स्रोतों के साथ चिह्नित है; यह चिकित्सकीय या धार्मिक प्राधिकार नहीं है।'
    }
  };
  DV.t = function (key, fallback) {
    var lang = DV.state ? DV.state.lang : 'en';
    if (I18N[lang] && I18N[lang][key]) return I18N[lang][key];
    return fallback || '';
  };
  DV.applyI18n = function (root) {
    qsa('[data-i18n]', root || document).forEach(function (el) {
      var k = el.getAttribute('data-i18n'); var v = DV.t(k, '');
      if (!v) return;
      if (el.hasAttribute('data-i18n-attr')) el.setAttribute(el.getAttribute('data-i18n-attr'), v); else el.textContent = v;
    });
    qsa('[data-i18n-placeholder]', root || document).forEach(function (el) { var v = DV.t(el.getAttribute('data-i18n-placeholder'), ''); if (v) el.setAttribute('placeholder', v); });
  };

  /* ---------- persistent state ---------- */
  var KEY = 'divinity:v1';
  var DEFAULT_STATE = { theme: null, lang: 'en', profile: { name: 'Guest Scholar' }, bookmarks: [], notes: {}, history: [], collections: [], citations: [], journey: {}, readProgress: {} };
  function loadState() {
    try { var raw = localStorage.getItem(KEY); if (!raw) return JSON.parse(JSON.stringify(DEFAULT_STATE)); var s = JSON.parse(raw); Object.keys(DEFAULT_STATE).forEach(function (k) { if (s[k] == null) s[k] = JSON.parse(JSON.stringify(DEFAULT_STATE[k])); }); return s; } catch (e) { return JSON.parse(JSON.stringify(DEFAULT_STATE)); }
  }
  DV.state = loadState();
  DV.save = function () { try { localStorage.setItem(KEY, JSON.stringify(DV.state)); } catch (e) { /* storage may be unavailable */ } };
  DV.resetState = function () { DV.state = JSON.parse(JSON.stringify(DEFAULT_STATE)); DV.save(); };
  DV.exportState = function () {
    var blob = new Blob([JSON.stringify(DV.state, null, 2)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'divinity-library-' + todayISO() + '.json'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  };
  DV.importState = function (file, done) {
    var r = new FileReader();
    r.onload = function () {
      try {
        var s = JSON.parse(r.result); if (!s || typeof s !== 'object') throw new Error('bad');
        Object.keys(DEFAULT_STATE).forEach(function (k) { if (s[k] != null) DV.state[k] = s[k]; });
        DV.save(); if (done) done(true);
      } catch (e) { if (done) done(false); }
    };
    r.readAsText(file);
  };

  /* ---------- theme ---------- */
  DV.initTheme = function () {
    var pref = DV.state.theme;
    var mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
    var theme = pref || (mq && mq.matches ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', theme);
    DV.updateThemeButtons();
    if (mq && mq.addEventListener) mq.addEventListener('change', function () { if (!DV.state.theme) { document.documentElement.setAttribute('data-theme', mq.matches ? 'dark' : 'light'); } });
  };
  DV.setTheme = function (theme) { DV.state.theme = theme; DV.save(); document.documentElement.setAttribute('data-theme', theme); DV.updateThemeButtons(); };
  DV.updateThemeButtons = function () {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    qsa('[data-action="theme"]').forEach(function (b) {
      b.setAttribute('aria-pressed', dark ? 'true' : 'false');
      b.setAttribute('aria-label', (dark ? 'Switch to light theme' : 'Switch to dark theme'));
      b.innerHTML = DV.icon(dark ? 'sun' : 'moon');
    });
  };

  /* ---------- toast ---------- */
  var toastTimer;
  DV.toast = function (msg) {
    var t = qs('#dvToast'); if (!t) { t = document.createElement('div'); t.id = 'dvToast'; t.className = 'toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2400);
  };
  DV.copy = function (text, okMsg) {
    function fallback() { var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); DV.toast(okMsg || 'Copied'); } catch (e) { DV.toast('Copy failed — select and copy manually'); } ta.remove(); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { DV.toast(okMsg || 'Copied'); }, fallback); else fallback();
  };

  /* ---------- modal ---------- */
  var lastFocus = null;
  DV.openModal = function (title, html, onMount) {
    DV.closeModal();
    lastFocus = document.activeElement;
    var ov = document.createElement('div'); ov.className = 'overlay'; ov.id = 'dvModalOverlay';
    ov.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="dvModalTitle"><button type="button" class="icon-btn modal-close" data-action="close-modal" aria-label="Close dialog">' + DV.icon('close') + '</button><h2 id="dvModalTitle">' + esc(title) + '</h2><div class="modal-body">' + html + '</div></div>';
    document.body.appendChild(ov); document.body.classList.add('no-scroll');
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) DV.closeModal(); });
    var focusable = qsa('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', ov).filter(function (el) { return !el.disabled; });
    if (focusable.length) focusable[0].focus();
    ov.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { DV.closeModal(); }
      if (e.key === 'Tab' && focusable.length) { var first = focusable[0], last = focusable[focusable.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
    });
    if (onMount) onMount(ov);
  };
  DV.closeModal = function () { var ov = qs('#dvModalOverlay'); if (ov) ov.remove(); document.body.classList.remove('no-scroll'); if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} } lastFocus = null; };

  /* ---------- data & index ---------- */
  DV.data = null; DV.nodes = {}; DV.docs = []; DV.connections = []; DV.loadError = null;
  var dataPromise = null;
  DV.loadData = function () {
    if (dataPromise) return dataPromise;
    dataPromise = fetch('/data/divinity-content.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (d) { DV.data = d; DV.buildIndex(d); return d; }).catch(function (e) { DV.loadError = e; throw e; });
    return dataPromise;
  };

  var TYPE = {
    saints: { label: 'Saint / Figure', icon: 'user' }, plants: { label: 'Medicinal Plant', icon: 'leaf' }, scriptures: { label: 'Scripture', icon: 'book' },
    medicine: { label: 'Medical Tradition', icon: 'flask' }, diseases: { label: 'Disease & Healing', icon: 'shield' }, articles: { label: 'Article', icon: 'note' },
    traditions: { label: 'Religion / Tradition', icon: 'globe' }, concepts: { label: 'Divinity Concept', icon: 'sparkle' }, philosophySchools: { label: 'Philosophy', icon: 'compass' },
    anatomy: { label: 'Anatomy & Surgery', icon: 'shield' }, civilizations: { label: 'Civilization', icon: 'layers' }, spirituality: { label: 'Spiritual Practice', icon: 'sparkle' },
    scienceTopics: { label: 'Science & Nature', icon: 'flask' }, consciousness: { label: 'Consciousness', icon: 'eye' }, thenNow: { label: 'Then & Now', icon: 'clock' },
    wisdom: { label: 'Wisdom Question', icon: 'quote' }, journeys: { label: 'Knowledge Journey', icon: 'compass' }, timeline: { label: 'Timeline Event', icon: 'clock' },
    passages: { label: 'Scripture Passage', icon: 'book' }, category: { label: 'Category', icon: 'layers' }
  };
  DV.TYPE = TYPE;
  var EVIDENCE_LABEL = {
    'historical-record': 'Historical record', 'traditional-use': 'Traditional use', 'preliminary-research': 'Preliminary research',
    'clinically-supported': 'Clinically supported', 'unsupported-claim': 'Unsupported claim', 'safety-concern': 'Known safety concern'
  };
  DV.EVIDENCE_LABEL = EVIDENCE_LABEL;
  var EVIDENCE_CLASS = {
    'historical-record': 'ev-historical', 'traditional-use': 'ev-traditional', 'preliminary-research': 'ev-preliminary',
    'clinically-supported': 'ev-clinical', 'unsupported-claim': 'ev-unsupported', 'safety-concern': 'ev-safety'
  };
  DV.evidenceChip = function (key) { return '<span class="ev ' + (EVIDENCE_CLASS[key] || 'ev-historical') + '">' + esc(EVIDENCE_LABEL[key] || key) + '</span>'; };
  DV.evidenceChips = function (keys) { return '<span class="ev-list">' + (keys || []).map(DV.evidenceChip).join('') + '</span>'; };

  DV.buildIndex = function (d) {
    var nodes = DV.nodes = {}; var docs = DV.docs = [];
    function add(type, item, o) {
      var key = type + ':' + item.id;
      var node = Object.assign({ key: key, type: type, id: item.id, typeLabel: TYPE[type] ? TYPE[type].label : type, title: item.name || item.title || item.q || item.topic, sources: item.sources || [] }, o || {});
      nodes[key] = node; return node;
    }
    d.figures.forEach(function (f) { add('saints', f, { title: f.name, subtitle: [f.period, f.tradition, f.region].filter(Boolean).join(' · '), summary: f.bio || f.teachings, url: BASE + 'saint.html?id=' + encodeURIComponent(f.id), aliases: f.aliases, meta: { tradition: f.tradition, region: f.region, period: f.period, group: f.tradition }, body: [f.alt, f.teachings, f.healing, (f.works || []).join(' '), (f.quotes || []).join(' ')].join(' ') }); });
    d.plants.forEach(function (p) { add('plants', p, { title: p.name, subtitle: p.scientific + ' · ' + p.family, summary: p.uses, url: BASE + 'plant.html?id=' + encodeURIComponent(p.id), aliases: p.aliases, evidence: p.evidenceTags || [], meta: { family: p.family, region: (p.regions || []).join(', '), evidenceTags: p.evidenceTags || [], group: p.family, kerala: p.kerala }, body: [p.common.join(' '), p.malayalam, p.sanskrit, p.distribution, p.history, p.religious, p.compounds, p.research, p.safety, p.evidence].join(' ') }); });
    d.scriptures.forEach(function (s) { add('scriptures', s, { title: s.name, subtitle: s.language + ' · ' + s.tradition, summary: s.summary, url: BASE + 'scripture.html?id=' + encodeURIComponent(s.id), aliases: s.aliases, meta: { tradition: s.tradition, language: s.language, group: s.tradition }, body: [s.originalName, s.date, s.context, s.commentary, (s.chapters || []).join(' '), (s.passages || []).map(function (p) { return p.ref + ' ' + p.original + ' ' + p.translations.map(function (t) { return t.text; }).join(' '); }).join(' ')].join(' ') }); });
    d.medicine.forEach(function (m) { add('medicine', m, { title: m.name, subtitle: m.region + ' · ' + m.period, summary: m.summary, url: BASE + 'medicine-detail.html?id=' + encodeURIComponent(m.id), aliases: m.aliases, evidence: [], meta: { region: m.region, group: 'Medicine' }, body: [m.evidence, m.safety, (m.texts || []).join(' '), m.aliases.join(' ')].join(' ') }); });
    d.diseases.forEach(function (x) { add('diseases', x, { title: x.name, subtitle: 'Historical and modern perspectives', summary: x.historical, url: BASE + 'disease.html?id=' + encodeURIComponent(x.id), aliases: [x.name], meta: { group: 'Healing' }, body: [x.historical, x.modern, x.evidence, x.safety, (x.redFlags || []).join(' ')].join(' ') }); });
    d.articles.forEach(function (a) { add('articles', a, { title: a.title, subtitle: a.read + ' read · ' + a.category, summary: a.intro, url: BASE + 'article.html?id=' + encodeURIComponent(a.id), aliases: a.aliases, meta: { group: 'Article' }, body: [a.intro, (a.sections || []).map(function (s) { return s.h + ' ' + s.p; }).join(' ')].join(' ') }); });
    d.traditions.forEach(function (t) { add('traditions', t, { title: t.name, subtitle: t.region + ' · ' + t.timeframe, summary: t.summary, url: BASE + 'religion.html?id=' + encodeURIComponent(t.id), aliases: t.aliases, meta: { region: t.region, group: t.name }, body: [(t.texts || []).join(' '), (t.practices || []).join(' ')].join(' ') }); });
    d.concepts.forEach(function (c) { add('concepts', c, { title: c.title, subtitle: 'Divinity & God', summary: c.summary, url: BASE + 'topic.html?type=concepts&id=' + encodeURIComponent(c.id), aliases: c.aliases || [c.title], meta: { group: 'Divinity' }, body: c.summary }); });
    d.philosophySchools.forEach(function (p) { add('philosophySchools', p, { title: p.title, subtitle: 'Philosophy', summary: p.summary, url: BASE + 'topic.html?type=philosophySchools&id=' + encodeURIComponent(p.id), aliases: p.aliases || [p.title], meta: { group: 'Philosophy' }, body: [p.summary, (p.keyIdeas || []).join(' ')].join(' ') }); });
    d.anatomy.forEach(function (x) { add('anatomy', x, { title: x.title, subtitle: 'Human Anatomy · ' + (x.evidence || 'Historical record'), summary: x.summary, url: BASE + 'topic.html?type=anatomy&id=' + encodeURIComponent(x.id), aliases: x.aliases || [x.title], meta: { group: 'Anatomy' }, body: x.summary }); });
    d.civilizations.forEach(function (x) { add('civilizations', x, { title: x.title, subtitle: 'Ancient Civilizations', summary: x.summary, url: BASE + 'topic.html?type=civilizations&id=' + encodeURIComponent(x.id), aliases: x.aliases || [x.title], meta: { group: 'Civilizations' }, body: x.summary }); });
    d.spirituality.forEach(function (x) { add('spirituality', x, { title: x.title, subtitle: 'Spirituality', summary: x.summary, url: BASE + 'topic.html?type=spirituality&id=' + encodeURIComponent(x.id), aliases: x.aliases || [x.title], meta: { group: 'Spirituality' }, body: x.summary }); });
    d.scienceTopics.forEach(function (x) { add('scienceTopics', x, { title: x.title, subtitle: 'Science & Nature', summary: x.summary, url: BASE + 'topic.html?type=scienceTopics&id=' + encodeURIComponent(x.id), aliases: x.aliases || [x.title], meta: { group: 'Science' }, body: x.summary }); });
    d.consciousness.forEach(function (x) { add('consciousness', x, { title: x.title, subtitle: 'Consciousness', summary: x.summary, url: BASE + 'topic.html?type=consciousness&id=' + encodeURIComponent(x.id), aliases: x.aliases || [x.title], meta: { group: 'Consciousness' }, body: x.summary }); });
    d.thenNow.forEach(function (x) { add('thenNow', x, { title: 'Then & Now: ' + x.topic, subtitle: 'Historical and modern comparison', summary: x.then, url: BASE + 'healing.html#thennow-' + encodeURIComponent(x.id), aliases: [x.topic], evidence: x.evidence || [], meta: { group: 'Then & Now', evidenceTags: x.evidence || [] }, body: [x.then, x.now, x.caution].join(' ') }); });
    d.wisdomQuestions.forEach(function (x) { add('wisdom', x, { title: x.q, subtitle: 'Wisdom across traditions', summary: x.traditions.map(function (t) { return t.name; }).join(' · '), url: BASE + 'discover.html#wisdom-' + encodeURIComponent(x.id), aliases: [x.q], meta: { group: 'Wisdom' }, body: x.traditions.map(function (t) { return t.name + ' ' + t.view; }).join(' ') }); });
    d.journeys.forEach(function (x) { add('journeys', x, { title: x.title, subtitle: 'Knowledge Journey · ' + x.steps.length + ' steps', summary: x.intro, url: BASE + 'discover.html#journey-' + encodeURIComponent(x.id), aliases: [x.title], meta: { group: 'Journey' }, body: x.intro + ' ' + x.steps.map(function (s) { return s.note; }).join(' ') }); });
    d.categories.forEach(function (c) { nodes[c.id] = { key: c.id, type: 'category', id: c.id, typeLabel: 'Category', title: c.title, subtitle: 'Knowledge universe', summary: c.desc, url: BASE + (DV.CAT_PAGE[c.id] || ('category.html?cat=' + encodeURIComponent(c.id))), sources: [], aliases: [c.title], meta: { group: 'Category' }, body: c.desc + ' ' + (c.subs || []).join(' ') }; });
    d.timeline.forEach(function (t, i) { var id = 'tl-' + i; nodes['timeline:' + id] = { key: 'timeline:' + id, type: 'timeline', id: id, typeLabel: TYPE.timeline.label, title: t.title, subtitle: t.year + ' · ' + t.region, summary: t.desc, url: BASE + 'timeline.html#' + id, sources: t.sources || [], aliases: [t.title, t.year], meta: { group: t.subject, year: t.year, sort: t.sort, region: t.region, religion: t.religion, subject: t.subject }, body: [t.title, t.desc, t.region, t.religion, t.subject].join(' ') }; });
    d.scriptures.forEach(function (s) { (s.passages || []).forEach(function (p, i) { var id = s.id + '-' + i; nodes['passages:' + id] = { key: 'passages:' + id, type: 'passages', id: id, typeLabel: 'Scripture Passage', title: p.ref, subtitle: s.name + ' · ' + s.language, summary: p.translations && p.translations[0] ? p.translations[0].text : p.context, url: BASE + 'scripture.html?id=' + encodeURIComponent(s.id) + '#passage-' + i, sources: s.sources || [], aliases: [p.ref, s.name], meta: { group: s.tradition, scripture: s.id }, body: [p.ref, p.original, p.translit, (p.translations || []).map(function (t) { return t.text; }).join(' '), p.context, p.commentary].join(' ') }; }); });

    DV.connections = (d.connections || []).map(function (c) {
      return { a: c.a, b: c.b, label: c.label, sources: c.sources || [] };
    }).filter(function (c) { return nodes[c.a] && nodes[c.b]; });

    /* add connection titles to node keywords for search */
    DV.connections.forEach(function (c) {
      var na = nodes[c.a], nb = nodes[c.b];
      if (na) { na.connKeys = (na.connKeys || []).concat([c.b]); na.bodyExtra = (na.bodyExtra || '') + ' ' + nb.title + ' ' + c.label; }
      if (nb) { nb.connKeys = (nb.connKeys || []).concat([c.a]); nb.bodyExtra = (nb.bodyExtra || '') + ' ' + na.title + ' ' + c.label; }
    });

    Object.keys(nodes).forEach(function (key) {
      var n = nodes[key];
      var srcTitles = (n.sources || []).map(function (s) { return s.title; }).join(' ');
      var aliasText = (n.aliases || []).join(' ');
      var text = [n.title, n.subtitle, aliasText, n.summary, n.body, n.bodyExtra, srcTitles, n.meta && n.meta.group, n.meta && n.meta.region].filter(Boolean).join(' ');
      docs.push({
        key: key, type: n.type, typeLabel: n.typeLabel, title: n.title, subtitle: n.subtitle || '', summary: n.summary || '', url: n.url,
        text: foldText(text), titleFold: foldText(n.title), aliasFold: foldText(aliasText), subtitleFold: foldText(n.subtitle || ''), summaryFold: foldText(n.summary || ''),
        sourceCount: (n.sources || []).length, sources: n.sources || [], evidence: n.evidence || [], meta: n.meta || {}, aliases: n.aliases || []
      });
    });
    DV.docs = docs;
  };

  DV.CAT_PAGE = { religions: 'religions.html', saints: 'saints.html', scriptures: 'scriptures.html', medicine: 'medicine.html', plants: 'plants.html', healing: 'healing.html', philosophy: 'philosophy.html', history: 'history.html', science: 'science.html' };
  DV.node = function (key) { return DV.nodes[key] || null; };
  DV.urlFor = function (key) { var n = DV.nodes[key]; return n ? n.url : null; };
  DV.link = function (key, label, cls) { var n = DV.nodes[key]; if (!n) return '<span class="tag">' + esc(label || key) + '</span>'; return '<a class="' + (cls || '') + '" href="' + attr(n.url) + '">' + esc(label || n.title) + '</a>'; };
  DV.confidence = function (n) {
    var c = n && n.sources ? n.sources.length : 0;
    if (c >= 2) return '<span class="confidence">High — ' + c + ' cited sources</span>';
    if (c === 1) return '<span class="confidence">Standard — 1 cited source</span>';
    return '<span class="confidence low">Unverified — no source listed</span>';
  };
  DV.sourceList = function (sources) {
    if (!sources || !sources.length) return '<p class="small muted">No source listed.</p>';
    return '<ul class="source-list">' + sources.map(function (s) { return '<li><span><a href="' + attr(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title) + '</a>' + (s.note ? '<span class="src-note">' + esc(s.note) + '</span>' : '') + '</span></li>'; }).join('') + '</ul>';
  };
  DV.connectionTitles = function (key) {
    return (DV.connections || []).filter(function (c) { return c.a === key || c.b === key; });
  };
  DV.relatedBlock = function (keys, title) {
    var items = (keys || []).map(function (k) { return DV.nodes[k]; }).filter(Boolean);
    if (!items.length) return '';
    return '<section class="section" style="padding-block:28px"><div class="section-head"><div><p class="eyebrow">' + esc(title || 'Connections') + '</p><h2>Follow the thread</h2></div></div><div class="related-grid">' + items.map(function (n) {
      return '<a class="related-card" href="' + attr(n.url) + '"><span class="rc-ico">' + DV.icon(TYPE[n.type] ? TYPE[n.type].icon : 'sparkle') + '</span><span><strong>' + esc(n.title) + '</strong><span>' + esc(n.typeLabel) + '</span></span></a>';
    }).join('') + '</div></section>';
  };
  DV.relatedByConnections = function (key, exclude) {
    var seen = {}; var out = [];
    DV.connectionTitles(key).forEach(function (c) { var other = c.a === key ? c.b : c.a; if (other !== key && other !== exclude && !seen[other] && DV.nodes[other]) { seen[other] = 1; out.push(other); } });
    return out;
  };

  /* ---------- search engine ---------- */
  var STOP = ('what did does do about of the in to a an how why is are was were and or for on with by from tell me show explain please which who whom when where can could would should i you my your it its this that these those there their into as at be been being have has had will shall may might must than then so such but if not no yes also very just some any ').split(' ');
  var EXPAND = {
    saint: ['saint', 'saints', 'sage', 'mystic', 'figure'], saints: ['saint', 'saints', 'sage', 'mystic'], sage: ['sage', 'saint', 'mystic'], sages: ['sage', 'saint', 'mystic'],
    teaching: ['teaching', 'teachings', 'works', 'doctrine', 'sermon', 'analects', 'commentary', 'taught'], teachings: ['teaching', 'teachings', 'works', 'doctrine', 'sermon', 'analects', 'commentary'], teach: ['teaching', 'teachings', 'works', 'doctrine'], taught: ['teaching', 'teachings', 'works', 'doctrine'],
    medicinal: ['plant', 'plants', 'herb', 'herbal', 'medicine', 'medicinal'], plant: ['plant', 'plants', 'herb', 'herbal', 'botanical', 'medicinal'], plants: ['plant', 'plants', 'herb', 'herbal', 'botanical', 'medicinal'], herb: ['herb', 'herbal', 'plant', 'plants', 'medicinal'], herbs: ['herb', 'herbal', 'plant', 'plants', 'medicinal'], herbal: ['herbal', 'herb', 'plant', 'plants'],
    healing: ['healing', 'heal', 'medicine', 'medical', 'health', 'care', 'remedy', 'treatment'], heal: ['healing', 'heal', 'medicine', 'medical', 'health', 'care'], healing_: ['healing'], medicine: ['medicine', 'medical', 'healing', 'health'], medical: ['medical', 'medicine', 'healing', 'health'], health: ['health', 'healing', 'medicine', 'medical'],
    ancient: ['ancient', 'history', 'historical', 'classical', 'old'], history: ['history', 'historical', 'ancient', 'timeline'], historical: ['historical', 'history', 'ancient'],
    reference: ['reference', 'source', 'text', 'manuscript'], references: ['reference', 'source', 'text', 'manuscript'], source: ['source', 'reference', 'text'], sources: ['source', 'reference', 'text'],
    scripture: ['scripture', 'scriptures', 'text', 'texts', 'manuscript', 'bible', 'quran', 'vedas', 'torah'], scriptures: ['scripture', 'scriptures', 'text', 'texts', 'manuscript', 'bible', 'quran', 'vedas', 'torah'], manuscript: ['manuscript', 'manuscripts', 'text', 'scripture'], manuscripts: ['manuscript', 'manuscripts', 'text', 'scripture'],
    god: ['divinity', 'god', 'divine', 'brahman', 'monotheism', 'tao', 'sacred'], divinity: ['divinity', 'god', 'divine', 'brahman', 'monotheism', 'tao', 'sacred'], divine: ['divine', 'god', 'divinity', 'sacred'],
    kerala: ['kerala', 'malayalam'], malayalam: ['malayalam', 'kerala'],
    ayurveda: ['ayurveda', 'ayurvedic', 'ayush'], ayurvedic: ['ayurveda', 'ayurvedic', 'ayush'],
    mind: ['consciousness', 'mind', 'self', 'meditation', 'neuroscience'], consciousness: ['consciousness', 'mind', 'self', 'neuroscience', 'meditation'], self: ['self', 'atman', 'anatta', 'consciousness', 'identity'], soul: ['soul', 'atman', 'self', 'consciousness'],
    suffering: ['suffering', 'dukkha', 'four noble truths'], wisdom: ['wisdom', 'philosophy', 'teaching', 'proverb'], death: ['death', 'mortality', 'immortality', 'liberation'],
    avicenna: ['avicenna', 'ibn sina'], sina: ['sina', 'avicenna', 'ibn'], ibn: ['ibn sina', 'avicenna'],
    hildegard: ['hildegard', 'sibyl'], jesus: ['jesus', 'christianity', 'bible', 'gospel'], buddha: ['buddha', 'buddhism', 'tripitaka', 'dhammapada'], muhammad: ['muhammad', 'islam', 'quran'], nanak: ['nanak', 'sikhism', 'guru granth'], shankara: ['shankara', 'advaita', 'vedanta'], rumi: ['rumi', 'sufi', 'masnavi'],
    remedy: ['remedy', 'remedies', 'medicine', 'healing', 'plant'], remedies: ['remedy', 'remedies', 'medicine', 'healing', 'plant'],
    philosophy: ['philosophy', 'darshan', 'thought', 'ethics'], consciousness_: ['consciousness'],
    meditation: ['meditation', 'contemplation', 'mindfulness', 'prayer'], prayer: ['prayer', 'devotion', 'worship'], pilgrimage: ['pilgrimage', 'journey', 'sacred']
  };
  var TYPE_HINT = { saint: 'saints', saints: 'saints', scripture: 'scriptures', scriptures: 'scriptures', plant: 'plants', plants: 'plants', medicine: 'medicine', medicine_: 'medicine', religion: 'traditions', religions: 'traditions', philosopher: 'philosophySchools', philosophy: 'philosophySchools' };
  var GENERIC = {};
  ('saint saints sage sages teaching teachings teach taught ancient history historical reference references scripture scriptures text texts manuscript manuscripts plant plants herb herbs herbal medicinal medicine medical healing heal health god divine divinity sacred wisdom meditation prayer philosophy religion religions tradition traditions traditional work works life story stories about').split(' ').forEach(function (w) { GENERIC[w] = 1; });
  var STOP_SET = {}; STOP.forEach(function (w) { STOP_SET[w] = 1; });
  function foldText(s) { return String(s == null ? '' : s).toLowerCase(); }
  function stripLatin(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function tokenize(q) {
    var raw = foldText(q).replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ').split(/\s+/).filter(Boolean);
    return raw.map(function (t) { return { raw: t, folded: stripLatin(t) }; });
  }
  function lev(a, b) {
    if (a === b) return 0; var m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    if (Math.abs(m - n) > 2) return 3;
    var prev = new Array(n + 1), cur = new Array(n + 1), i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) { cur[0] = i; for (j = 1; j <= n; j++) { var cost = a[i - 1] === b[j - 1] ? 0 : 1; cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost); } var tmp = prev; prev = cur; cur = tmp; }
    return prev[n];
  }
  function hasWord(text, word) {
    if (!text || !word) return false;
    var idx = text.indexOf(word);
    while (idx !== -1) {
      var before = idx === 0 ? ' ' : text[idx - 1], after = idx + word.length >= text.length ? ' ' : text[idx + word.length];
      if (!/[\p{L}\p{N}\p{M}]/u.test(before) && !/[\p{L}\p{N}\p{M}]/u.test(after)) return true;
      idx = text.indexOf(word, idx + 1);
    }
    return false;
  }
  function scoreToken(doc, tok) {
    var f = tok.folded, raw = tok.raw;
    var best = 0, matched = false;
    function m(text, w) { if (!text) return 0; if (hasWord(text, f) || (raw !== f && hasWord(text, raw))) return w; if (f.length >= 3 && text.indexOf(f) !== -1) return w * 0.55; return 0; }
    var s = m(doc.titleFold, 10); if (s) { best = Math.max(best, s); matched = true; }
    s = m(doc.aliasFold, 8); if (s) { best = Math.max(best, s); matched = true; }
    s = m(doc.subtitleFold, 4); if (s) { best = Math.max(best, s); matched = true; }
    s = m(doc.summaryFold, 2.6); if (s) { best = Math.max(best, s); matched = true; }
    s = m(doc.text, 1.6); if (s) { best = Math.max(best, s); matched = true; }
    if (!matched && f.length >= 4) {
      var words = doc.titleFold.split(/[^\p{L}\p{N}\p{M}]+/u).concat(doc.aliasFold.split(/[^\p{L}\p{N}\p{M}]+/u));
      for (var i = 0; i < words.length; i++) { var w = words[i]; if (!w || Math.abs(w.length - f.length) > 2) continue; var lim = f.length >= 7 ? 2 : 1; if (lev(f, stripLatin(w)) <= lim) { best = Math.max(best, 3.5); matched = true; break; } }
    }
    return { score: best, matched: matched };
  }
  function searchAll(query, opts) {
    opts = opts || {};
    var toks = tokenize(query);
    var words = toks.filter(function (t) { return !STOP_SET[t.folded]; });
    if (!words.length) words = toks.slice();
    var qfold = stripLatin(words.map(function (t) { return t.folded; }).join(' '));
    var typeHints = {};
    words.forEach(function (t) { var h = TYPE_HINT[t.folded] || TYPE_HINT[t.raw]; if (h) typeHints[h] = (typeHints[h] || 0) + 1; });
    var hasSpecific = words.some(function (t) { return !GENERIC[t.folded] && !GENERIC[t.raw]; });
    var results = [];
    DV.docs.forEach(function (doc) {
      var total = 0, matchedCount = 0, specificMatched = 0;
      words.forEach(function (tok) {
        var isGen = !!(GENERIC[tok.folded] || GENERIC[tok.raw]);
        var r = scoreToken(doc, tok); var best = r.score; var matched = r.matched;
        if (!matched) {
          var ex = EXPAND[tok.folded] || EXPAND[tok.raw];
          if (ex) {
            var bestEx = 0;
            ex.forEach(function (e) { if (e === tok.folded) return; var er = scoreToken(doc, { raw: e, folded: stripLatin(e) }); if (er.score > bestEx) bestEx = er.score; });
            if (bestEx > 0) { matched = true; best = bestEx * 0.42; }
          }
        }
        if (matched) { matchedCount++; if (!isGen) specificMatched++; }
        total += best;
      });
      if (qfold && words.length > 1 && doc.text.indexOf(qfold) !== -1) total += 5;
      if (typeHints[doc.type]) total += 1.5 * typeHints[doc.type];
      if (doc.type === 'passages' && typeHints.scriptures) total += 2;
      var coverage = words.length ? matchedCount / words.length : 0;
      if (hasSpecific) {
        if (specificMatched === 0) return;
        if (coverage < 0.4 && specificMatched < 2) return;
      } else {
        if (coverage < 0.6) return;
      }
      total += coverage * 6 + specificMatched * 2.5;
      if (total <= 0.5) return;
      if (opts.type && doc.type !== opts.type) return;
      if (opts.evidence && !(doc.evidence || []).some(function (e) { return e === opts.evidence; }) && !(doc.meta.evidenceTags || []).some(function (e) { return e === opts.evidence; })) return;
      if (opts.group && (doc.meta.group || '') !== opts.group) return;
      results.push({ doc: doc, score: total, matched: matchedCount });
    });
    results.sort(function (a, b) { return b.score - a.score || a.doc.title.localeCompare(b.doc.title); });
    return { results: results, words: words, qfold: qfold, total: results.length };
  }
  DV.searchAll = searchAll;

  function suggest(q, limit) {
    if (!q || q.trim().length < 2) return { items: [], suggestion: null };
    var res = searchAll(q).results.slice(0, limit || 7).map(function (r) { return r.doc; });
    return { items: res, suggestion: didYouMean(q, res.length) };
  }
  DV.suggest = suggest;
  function didYouMean(q, nResults) {
    if (nResults >= 3) return null;
    var toks = tokenize(q).filter(function (t) { return !STOP_SET[t.folded] && t.folded.length >= 4; });
    if (!toks.length) return null;
    var vocab = {}; DV.docs.forEach(function (d) { d.titleFold.split(/[^\p{L}\p{N}\p{M}]+/u).forEach(function (w) { if (w.length >= 4) vocab[w] = (vocab[w] || 0) + 1; }); });
    var vlist = Object.keys(vocab), changed = false, out = tokenize(q).map(function (t) { return t.raw; });
    toks.forEach(function (tok) {
      if (vocab[tok.folded]) return;
      var best = null, bestD = 3;
      for (var i = 0; i < vlist.length; i++) { var w = vlist[i]; if (Math.abs(w.length - tok.folded.length) > 2) continue; var d = lev(tok.folded, w); if (d < bestD || (d === bestD && best && vocab[w] > vocab[best])) { bestD = d; best = w; } }
      if (best && bestD <= (tok.folded.length >= 7 ? 2 : 1)) { var idx = out.indexOf(tok.raw); if (idx !== -1) { out[idx] = best; changed = true; } }
    });
    return changed ? out.join(' ') : null;
  }
  DV.didYouMean = didYouMean;
  DV.highlight = function (text, words) {
    var s = esc(text || '');
    (words || []).forEach(function (w) {
      if (!w || w.length < 3) return;
      try { var re = new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'); s = s.replace(re, '<mark>$1</mark>'); } catch (e) {}
    });
    return s;
  };

  /* ---------- library helpers ---------- */
  DV.isBookmarked = function (key) { return DV.state.bookmarks.some(function (b) { return b.key === key; }); };
  DV.toggleBookmark = function (key) {
    var n = DV.nodes[key]; var i = DV.state.bookmarks.findIndex(function (b) { return b.key === key; });
    if (i >= 0) { DV.state.bookmarks.splice(i, 1); DV.toast('Removed from library'); }
    else { DV.state.bookmarks.unshift({ key: key, title: n ? n.title : key, type: n ? n.typeLabel : 'Entry', url: n ? n.url : '#', added: Date.now() }); DV.toast('Saved to your library'); }
    DV.save(); DV.syncBookmarkButtons();
  };
  DV.syncBookmarkButtons = function () {
    qsa('[data-bookmark]').forEach(function (b) {
      var k = b.getAttribute('data-bookmark'); var on = DV.isBookmarked(k);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      var lbl = b.querySelector('.bm-label'); if (lbl) lbl.textContent = on ? DV.t('action.saved', 'Saved') : DV.t('action.bookmark', 'Save');
      var ico = b.querySelector('.bm-ico'); if (ico) ico.innerHTML = DV.icon(on ? 'bookmarkFill' : 'bookmark');
    });
    var badge = qs('#bookmarkBadge'); if (badge) { var c = DV.state.bookmarks.length; badge.textContent = c; badge.hidden = !c; }
  };
  DV.bookmarkButton = function (key, cls) {
    var on = DV.isBookmarked(key);
    return '<button type="button" class="btn btn-ghost btn-sm action-toggle ' + (cls || '') + '" data-bookmark="' + attr(key) + '" aria-pressed="' + (on ? 'true' : 'false') + '"><span class="bm-ico">' + DV.icon(on ? 'bookmarkFill' : 'bookmark') + '</span><span class="bm-label">' + (on ? DV.t('action.saved', 'Saved') : DV.t('action.bookmark', 'Save')) + '</span></button>';
  };
  DV.recordHistory = function (key) {
    var n = DV.nodes[key]; if (!n) return;
    DV.state.history = DV.state.history.filter(function (h) { return h.key !== key; });
    DV.state.history.unshift({ key: key, title: n.title, url: n.url, type: n.typeLabel, ts: Date.now() });
    if (DV.state.history.length > 80) DV.state.history.length = 80;
    DV.save();
  };
  DV.noteFor = function (key) { return DV.state.notes[key] || ''; };
  DV.saveNote = function (key, text) { if (text && text.trim()) DV.state.notes[key] = text.trim(); else delete DV.state.notes[key]; DV.save(); DV.toast(text && text.trim() ? 'Note saved' : 'Note removed'); };
  DV.createCollection = function (name) { var c = { id: 'col-' + uid(), name: name || 'Untitled collection', items: [], created: Date.now() }; DV.state.collections.push(c); DV.save(); return c; };
  DV.toggleCollectionItem = function (colId, key) {
    var c = DV.state.collections.find(function (x) { return x.id === colId; }); if (!c) return false;
    var i = c.items.indexOf(key); if (i >= 0) { c.items.splice(i, 1); } else { c.items.push(key); } DV.save(); return i < 0;
  };
  DV.citationText = function (key) {
    var n = DV.nodes[key]; if (!n) return '';
    var srcs = (n.sources || []).map(function (s) { return s.title + ' (' + s.url + ')'; }).join('; ');
    return '“' + n.title + '.” DIVINITY, vlymbooq, accessed ' + todayISO() + '. ' + DV.site + n.url + (srcs ? ' Sources: ' + srcs : '');
  };
  DV.addCitation = function (key) {
    var text = DV.citationText(key); if (!text) return;
    if (!DV.state.citations.some(function (c) { return c.key === key; })) { DV.state.citations.unshift({ key: key, text: text, added: Date.now() }); DV.save(); }
    DV.copy(text, 'Citation copied and added to your library');
  };
  DV.openCollectionsModal = function (key) {
    var n = DV.nodes[key]; var html = '<p class="small muted">Organise saved entries into research folders. Collections are stored in this browser only.</p><div id="colList" class="stack" style="margin:14px 0"></div><div style="display:flex;gap:8px;flex-wrap:wrap"><input class="input" id="newColName" placeholder="New collection name" aria-label="New collection name" style="flex:1;min-width:180px"><button type="button" class="btn btn-primary" id="newColBtn">' + DV.icon('plus') + ' Create & add</button></div>';
    DV.openModal('Add to collection', html, function (ov) {
      function draw() {
        var list = qs('#colList', ov); var cols = DV.state.collections;
        list.innerHTML = cols.length ? cols.map(function (c) { var has = c.items.indexOf(key) >= 0; return '<label style="display:flex;align-items:center;gap:10px;padding:9px 11px;border:1px solid var(--line);border-radius:8px;cursor:pointer"><input type="checkbox" data-col="' + attr(c.id) + '" ' + (has ? 'checked' : '') + '><span>' + esc(c.name) + ' <span class="small muted">(' + c.items.length + ')</span></span></label>'; }).join('') : '<p class="small muted">No collections yet. Create one below.</p>';
        qsa('input[data-col]', list).forEach(function (cb) { cb.addEventListener('change', function () { DV.toggleCollectionItem(cb.getAttribute('data-col'), key); DV.toast(cb.checked ? 'Added to collection' : 'Removed from collection'); }); });
      }
      draw();
      qs('#newColBtn', ov).addEventListener('click', function () { var inp = qs('#newColName', ov); var name = inp.value.trim(); if (!name) { inp.focus(); return; } var c = DV.createCollection(name); c.items.push(key); DV.save(); inp.value = ''; draw(); DV.toast('Collection created and entry added'); });
    });
  };

  /* ---------- search overlay ---------- */
  function openSearchOverlay(prefill) {
    if (qs('#dvSearchOverlay')) return;
    var ov = document.createElement('div'); ov.id = 'dvSearchOverlay'; ov.className = 'overlay search-overlay';
    ov.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-label="Global search"><div class="so-head">' + DV.icon('search') + '<input id="soInput" type="search" autocomplete="off" spellcheck="false" placeholder="' + attr(DV.t('search.placeholder', 'Search a saint, scripture, medicine, plant, teaching or discovery...')) + '" aria-label="Search DIVINITY" aria-controls="soResults"><button type="button" class="icon-btn" data-action="close-search" aria-label="Close search">' + DV.icon('close') + '</button></div><div class="so-body" id="soResults"></div><div class="so-foot"><span><kbd>Enter</kbd> search all</span><span><kbd>Esc</kbd> close</span><span>Spelling, multilingual names and historical terms supported</span></div></div>';
    document.body.appendChild(ov); document.body.classList.add('no-scroll');
    var input = qs('#soInput', ov), body = qs('#soResults', ov);
    function draw() {
      var q = input.value.trim();
      if (q.length < 2) {
        body.innerHTML = '<div class="sp-label">' + DV.t('search.try', 'Try') + '</div>' + DV.EXAMPLES.map(function (ex) { return '<a href="' + BASE + 'search.html?q=' + encodeURIComponent(ex) + '"><span class="sp-ico">' + DV.icon('search') + '</span><span class="sp-title">' + esc(ex) + '</span></a>'; }).join('');
        return;
      }
      var s = suggest(q, 8);
      var html = '';
      if (s.suggestion) html += '<div class="sp-label">Did you mean <button type="button" class="chip" id="soDym">' + esc(s.suggestion) + '</button>?</div>';
      if (!s.items.length) html += '<div class="sp-empty">No direct matches. Press Enter to search everything, or try fewer words.</div>';
      else {
        html += '<div class="sp-label">Suggestions</div>' + s.items.map(function (d) { return '<a href="' + attr(d.url) + '"><span class="sp-ico">' + DV.icon(TYPE[d.type] ? TYPE[d.type].icon : 'search') + '</span><span><span class="sp-title">' + esc(d.title) + '</span><span class="sp-meta">' + esc(d.typeLabel) + (d.subtitle ? ' · ' + esc(d.subtitle) : '') + '</span></span></a>'; }).join('');
        html += '<a href="' + BASE + 'search.html?q=' + encodeURIComponent(q) + '"><span class="sp-ico">' + DV.icon('arrow') + '</span><span class="sp-title">See all results for “' + esc(q) + '”</span></a>';
      }
      body.innerHTML = html;
      var dym = qs('#soDym', body); if (dym) dym.addEventListener('click', function () { input.value = s.suggestion; draw(); input.focus(); });
    }
    function go() { var q = input.value.trim(); if (q) window.location.href = BASE + 'search.html?q=' + encodeURIComponent(q); }
    input.addEventListener('input', debounce(draw, 110));
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) closeSearchOverlay(); });
    ov.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSearchOverlay(); });
    qs('[data-action="close-search"]', ov).addEventListener('click', closeSearchOverlay);
    if (prefill) input.value = prefill;
    draw(); input.focus();
  }
  function closeSearchOverlay() { var ov = qs('#dvSearchOverlay'); if (ov) ov.remove(); document.body.classList.remove('no-scroll'); }
  DV.openSearchOverlay = openSearchOverlay;
  DV.EXAMPLES = ['What did Saint Hildegard teach about medicinal plants?', 'Ancient references to healing', 'History of Ayurveda', 'Teachings of Saint Augustine', 'Medicinal plants of Kerala'];

  /* ---------- header / chrome bindings ---------- */
  DV.initChrome = function () {
    DV.applyI18n();
    qsa('[data-action="theme"]').forEach(function (b) { b.addEventListener('click', function () { DV.setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); }); });
    qsa('[data-action="open-search"]').forEach(function (b) { b.addEventListener('click', function (e) { e.preventDefault(); openSearchOverlay(); }); });
    var langSel = qs('#langSelect'); if (langSel) { langSel.value = DV.state.lang || 'en'; langSel.addEventListener('change', function () { DV.state.lang = langSel.value; DV.save(); window.location.reload(); }); }
    var drawer = qs('#mobileDrawer'), openBtn = qs('#mobileToggle'), closeBtn = qs('#mobileClose');
    function setDrawer(open) { if (!drawer) return; drawer.classList.toggle('open', open); drawer.hidden = !open; document.body.classList.toggle('no-scroll', open); if (openBtn) openBtn.setAttribute('aria-expanded', open ? 'true' : 'false'); if (open) { var f = drawer.querySelector('a, button'); if (f) f.focus(); } else if (openBtn) openBtn.focus(); }
    if (openBtn && drawer) { drawer.hidden = true; openBtn.addEventListener('click', function () { setDrawer(true); }); if (closeBtn) closeBtn.addEventListener('click', function () { setDrawer(false); }); drawer.addEventListener('keydown', function (e) { if (e.key === 'Escape') setDrawer(false); }); }
    var profBtn = qs('#profileBtn'), pop = qs('#profilePop');
    if (profBtn && pop) {
      pop.hidden = true;
      profBtn.addEventListener('click', function (e) { e.stopPropagation(); pop.hidden = !pop.hidden; profBtn.setAttribute('aria-expanded', pop.hidden ? 'false' : 'true'); if (!pop.hidden) DV.fillProfilePopover(); });
      document.addEventListener('click', function (e) { if (!pop.hidden && !pop.contains(e.target) && e.target !== profBtn) { pop.hidden = true; profBtn.setAttribute('aria-expanded', 'false'); } });
      pop.addEventListener('keydown', function (e) { if (e.key === 'Escape') { pop.hidden = true; profBtn.focus(); } });
    }
    document.addEventListener('click', function (e) {
      var bm = e.target.closest ? e.target.closest('[data-bookmark]') : null; if (bm) { e.preventDefault(); DV.toggleBookmark(bm.getAttribute('data-bookmark')); return; }
      var cl = e.target.closest ? e.target.closest('[data-collection]') : null; if (cl) { e.preventDefault(); DV.openCollectionsModal(cl.getAttribute('data-collection')); return; }
      var ct = e.target.closest ? e.target.closest('[data-cite]') : null; if (ct) { e.preventDefault(); DV.addCitation(ct.getAttribute('data-cite')); return; }
      var sh = e.target.closest ? e.target.closest('[data-share]') : null; if (sh) {
        e.preventDefault(); var url = DV.site + (sh.getAttribute('data-share') || location.pathname + location.search);
        if (navigator.share) { navigator.share({ title: 'DIVINITY', url: url }).catch(function () {}); } else DV.copy(url, 'Link copied'); return;
      }
      var cs = e.target.closest ? e.target.closest('[data-copy]') : null; if (cs) { e.preventDefault(); var txt = cs.getAttribute('data-copy'); if (txt === 'url') txt = DV.site + location.pathname + location.search; DV.copy(txt, 'Copied'); return; }
      if (e.target.closest && e.target.closest('[data-action="close-modal"]')) DV.closeModal();
      var demo = e.target.closest ? e.target.closest('[data-demo-action]') : null; if (demo) { e.preventDefault(); DV.toast(demo.getAttribute('data-demo-action')); }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.activeElement.isContentEditable) { e.preventDefault(); openSearchOverlay(); }
    });
    DV.syncBookmarkButtons();
    if (DV.state.lang === 'ml' || DV.state.lang === 'hi') document.documentElement.lang = DV.state.lang;
    DV.initReveal();
  };
  DV.fillProfilePopover = function () {
    var pop = qs('#profilePop'); if (!pop) return;
    var name = DV.state.profile.name || 'Guest Scholar';
    pop.innerHTML = '<h3>' + esc(name) + '</h3><p class="small muted" style="margin-bottom:10px">Your research space is stored privately in this browser.</p>' +
      '<div class="popover-row"><span>Saved entries</span><strong>' + DV.state.bookmarks.length + '</strong></div>' +
      '<div class="popover-row"><span>Notes</span><strong>' + Object.keys(DV.state.notes).length + '</strong></div>' +
      '<div class="popover-row"><span>Collections</span><strong>' + DV.state.collections.length + '</strong></div>' +
      '<div class="popover-row"><span>Reading history</span><strong>' + DV.state.history.length + '</strong></div>' +
      '<label class="small muted" for="profileName" style="display:block;margin:12px 0 4px">Display name</label><div style="display:flex;gap:6px"><input class="input" id="profileName" value="' + attr(name) + '" maxlength="40"><button type="button" class="btn btn-primary btn-sm" id="profileSave">Save</button></div>' +
      '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><a class="btn btn-ghost btn-sm" href="' + BASE + 'library.html">' + DV.icon('library') + ' Open library</a><button type="button" class="btn btn-ghost btn-sm" data-action="theme">' + DV.icon(document.documentElement.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon') + ' Theme</button></div>';
    var btn = qs('#profileSave', pop); if (btn) btn.addEventListener('click', function () { var v = qs('#profileName', pop).value.trim() || 'Guest Scholar'; DV.state.profile.name = v; DV.save(); DV.fillProfilePopover(); DV.toast('Profile name saved'); });
    qs('[data-action="theme"]', pop).addEventListener('click', function () { DV.setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); DV.fillProfilePopover(); });
  };

  /* ---------- reveal on scroll ---------- */
  DV.initReveal = function (root) {
    var els = qsa('.reveal:not(.in)', root || document);
    if (!('IntersectionObserver' in window) || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) { els.forEach(function (el) { el.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (entries) { entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }); }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    els.forEach(function (el) { io.observe(el); });
  };

  /* ---------- shared render helpers ---------- */
  DV.pageHead = function (o) {
    return '<header class="page-head"><div class="wrap">' + (o.crumbs ? DV.crumbs(o.crumbs) : '') + (o.eyebrow ? '<p class="eyebrow">' + esc(o.eyebrow) + '</p>' : '') + '<h1>' + (o.titleHtml || esc(o.title)) + '</h1>' + (o.lede ? '<p class="lede">' + esc(o.lede) + '</p>' : '') + (o.extra || '') + '</div></header>';
  };
  DV.crumbs = function (items) {
    return '<nav class="breadcrumb" aria-label="Breadcrumb"><ol>' + items.map(function (it, i) { if (i === items.length - 1) return '<li aria-current="page">' + esc(it.label) + '</li>'; return '<li><a href="' + attr(it.href) + '">' + esc(it.label) + '</a></li>'; }).join('') + '</ol></nav>';
  };
  DV.setTitle = function (t) { document.title = t + ' | DIVINITY'; };
  DV.setDescription = function (d) { var m = qs('meta[name="description"]'); if (m) m.setAttribute('content', d); };
  DV.errorBlock = function (msg) {
    return '<div class="wrap section"><div class="empty-state"><h2>This page could not load its content</h2><p>' + esc(msg || 'The knowledge data could not be loaded. Check your connection and try again.') + '</p><p><a class="btn btn-primary" href="' + BASE + 'discover.html">Explore DIVINITY</a></p></div></div>';
  };
  DV.articleCard = function (a) {
    return '<article class="card linkable reveal"><a class="card-art" href="' + BASE + 'article.html?id=' + encodeURIComponent(a.id) + '" tabindex="-1" aria-hidden="true" style="display:block">' + DV.art.emblem('article-' + a.id) + '</a><div class="entry-kicker"><span>Article</span><span class="dot"></span><span>' + esc(a.read) + ' read</span></div><h3><a class="card-title-link" href="' + BASE + 'article.html?id=' + encodeURIComponent(a.id) + '">' + esc(a.title) + '</a></h3><p class="clamp-3">' + esc(a.intro) + '</p><div class="card-foot"><span>' + (a.sources ? a.sources.length + ' source' + (a.sources.length === 1 ? '' : 's') : '') + '</span><span class="link-arrow">Read</span></div></article>';
  };
  DV.figureCard = function (f) {
    return '<article class="card linkable reveal"><div class="person-head"><span class="medallion">' + DV.art.medallion(f) + '</span><div><div class="entry-kicker" style="margin-bottom:2px">' + esc(f.tradition) + '</div><h3 style="margin:0;font-size:1.35rem"><a class="card-title-link" href="' + BASE + 'saint.html?id=' + encodeURIComponent(f.id) + '">' + esc(f.name) + '</a></h3></div></div><p class="small muted" style="margin-bottom:8px">' + esc(f.period) + ' · ' + esc(f.region) + '</p><p class="clamp-3">' + esc(f.bio || f.teachings) + '</p><div class="card-foot"><span>' + (f.sources ? f.sources.length : 0) + ' source' + (f.sources && f.sources.length === 1 ? '' : 's') + '</span><span class="link-arrow">Biography</span></div></article>';
  };
  DV.plantCard = function (p) {
    return '<article class="card linkable reveal"><a class="plant-thumb" href="' + BASE + 'plant.html?id=' + encodeURIComponent(p.id) + '" tabindex="-1" aria-hidden="true" style="display:block">' + DV.art.plant(p.id) + '</a><div class="entry-kicker"><span>' + esc(p.family) + '</span></div><h3 style="margin-bottom:2px"><a class="card-title-link" href="' + BASE + 'plant.html?id=' + encodeURIComponent(p.id) + '">' + esc(p.name) + '</a></h3><p class="plant-latin" style="margin-bottom:8px">' + esc(p.scientific) + '</p><p class="small muted" style="margin-bottom:8px">' + esc(p.malayalam) + ' · ' + esc(p.sanskrit) + '</p><div class="ev-list" style="margin-bottom:10px">' + (p.evidenceTags || []).map(DV.evidenceChip).join('') + '</div><div class="card-foot"><span>' + esc(p.evidence) + '</span></div></article>';
  };
  DV.evidenceLegend = function () {
    var rows = [
      ['historical-record', 'A documented practice or idea from historical sources. It describes what people did or believed, not whether it works.'],
      ['traditional-use', 'Long-standing use within a medical or cultural tradition. Traditional use is not the same as clinical proof.'],
      ['preliminary-research', 'Early laboratory, animal or small human studies. Findings are suggestive, not established.'],
      ['clinically-supported', 'Supported by clinical evidence for a defined use, under appropriate medical guidance.'],
      ['unsupported-claim', 'A claim not supported by reliable evidence, or contradicted by it.'],
      ['safety-concern', 'Known risks, toxicity, interactions or contraindications that deserve attention.']
    ];
    return '<div class="grid grid-3">' + rows.map(function (r) { return '<div class="card" style="padding:16px 18px"><div style="margin-bottom:8px">' + DV.evidenceChip(r[0]) + '</div><p class="small" style="margin:0">' + esc(r[1]) + '</p></div>'; }).join('') + '</div>';
  };
  DV.timelinePeriod = function (sort) { if (sort < 500) return 'Ancient'; if (sort < 1500) return 'Medieval'; if (sort < 1800) return 'Early modern'; return 'Modern'; };
  DV.centuryOf = function (sort) { var c = Math.floor(Math.abs(sort) / 100) + 1; return (sort < 0 ? c + ' BCE' : c + ' CE'); };
  DV.loading = function () { var m = qs('#app'); if (m) m.innerHTML = '<div class="wrap section"><p class="muted" role="status">Loading the knowledge universe…</p></div>'; };
})();
