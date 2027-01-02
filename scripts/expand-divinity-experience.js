#!/usr/bin/env node
'use strict';
/**
 * expand-divinity-experience.js — grow data/divinity-content.json with a few
 * verified entries each run (figures, articles, timeline events, concepts).
 *
 * Safety model:
 *   - a model drafts strict JSON for one curated seed topic at a time;
 *   - an independent model reviews accuracy and balance and must return ok:true;
 *   - every reference source comes from the seed's pre-checked allowlisted URLs
 *     and is re-verified live (HTTP 200) before the entry is accepted;
 *   - schema/length checks reject malformed output; ids are unique;
 *   - category counts and meta.updated are recomputed after each append.
 *
 *   node scripts/expand-divinity-experience.js --count 2
 *   node scripts/expand-divinity-experience.js --count 1 --dry
 *   node scripts/expand-divinity-experience.js --remaining
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data', 'divinity-content.json');
const STATE = path.join(ROOT, 'data', 'divinity-experience-state.json');
const ROUTES = { NVAPI: 'NVIDIA_API_KEY', GROQ: 'GROQ_API_KEY', OPENROUTER: 'OPENROUTER_API_KEY', GH_MODELS: 'GH_MODELS_TOKEN', GEMINI: 'GEMINI_API_KEY' };
for (const f of Object.keys(ROUTES)) if (process.env[ROUTES[f]] && process.env[f] !== '0') process.env[f] = '1';

const DRY = process.argv.includes('--dry');
const COUNT = Math.max(1, parseInt((process.argv[process.argv.indexOf('--count') + 1] || '2'), 10) || 2);
const ALLOWED_HOSTS = new Set(['en.wikipedia.org', 'www.nccih.nih.gov', 'www.who.int', 'www.unesco.org', 'ich.unesco.org', 'ayush.gov.in', 'plato.stanford.edu']);

const wp = (title, slug) => ({ title: 'Wikipedia — ' + title, url: 'https://en.wikipedia.org/wiki/' + slug });
const sep = (title, slug) => ({ title: 'Stanford Encyclopedia of Philosophy — ' + title, url: 'https://plato.stanford.edu/entries/' + slug + '/' });
const nccih = (title, slug) => ({ title: 'NCCIH (NIH) — ' + title, url: 'https://www.nccih.nih.gov/health/' + slug });
const UNESCO_VEDIC = { title: 'UNESCO — Traditional Vedic chanting (Intangible Cultural Heritage)', url: 'https://ich.unesco.org/en/RL/traditional-vedic-chanting-00062' };

const SEEDS = [
  { key: 'figure:francis-assisi', type: 'figures', id: 'francis-assisi', topic: 'Francis of Assisi (c. 1181–1226), Catholic friar and founder of the Franciscan orders, known for poverty, care for the poor and peacemaking', hints: [wp('Francis of Assisi', 'Francis_of_Assisi')] },
  { key: 'figure:mirabai', type: 'figures', id: 'mirabai', topic: 'Mirabai (c. 1498–c. 1547), Rajput princess and bhakti poet devoted to Krishna; her songs are sung across India', hints: [wp('Mirabai', 'Mirabai')] },
  { key: 'figure:guru-arjan', type: 'figures', id: 'guru-arjan', topic: 'Guru Arjan (1563–1606), fifth Sikh Guru, who compiled the Adi Granth and was executed under Mughal authority', hints: [wp('Guru Arjan', 'Guru_Arjan'), wp('Guru Granth Sahib', 'Guru_Granth_Sahib')] },
  { key: 'figure:al-ghazali', type: 'figures', id: 'al-ghazali', topic: 'Al-Ghazali (c. 1058–1111), Persian Islamic theologian, jurist and philosopher, author of The Revival of the Religious Sciences (Ihya Ulum al-Din)', hints: [wp('Al-Ghazali', 'Al-Ghazali'), wp('Islamic philosophy', 'Islamic_philosophy')] },
  { key: 'figure:catherine-siena', type: 'figures', id: 'catherine-siena', topic: 'Catherine of Siena (1347–1380), Dominican tertiary, mystic, letter-writer and Doctor of the Church', hints: [wp('Catherine of Siena', 'Catherine_of_Siena')] },
  { key: 'figure:basava', type: 'figures', id: 'basava', topic: 'Basava (12th century), statesman, poet and social reformer associated with the Lingayat tradition and the vachana literature in Kannada', hints: [wp('Basava', 'Basava')] },
  { key: 'figure:akka-mahadevi', type: 'figures', id: 'akka-mahadevi', topic: 'Akka Mahadevi (12th century), Kannada saint-poet of the Lingayat/Siva-sharana tradition, known for her vachanas and devotion to Shiva', hints: [wp('Akka Mahadevi', 'Akka_Mahadevi')] },
  { key: 'figure:andal', type: 'figures', id: 'andal', topic: 'Andal (c. 8th century), Tamil Alvar saint and poet, author of Tiruppavai, devoted to Vishnu', hints: [wp('Andal', 'Andal')] },
  { key: 'figure:thomas-aquinas', type: 'figures', id: 'thomas-aquinas', topic: 'Thomas Aquinas (c. 1225–1274), Dominican friar and scholastic philosopher-theologian, author of the Summa Theologiae', hints: [wp('Thomas Aquinas', 'Thomas_Aquinas')] },
  { key: 'article:sushruta-surgery-history', type: 'articles', id: 'sushruta-surgery-history', category: 'medicine', topic: 'Sushruta and the history of surgery: the Sushruta Samhita, its surgical descriptions, textual layers and historians’ cautions about dating and reception', hints: [wp('History of surgery', 'History_of_surgery'), wp('Sushruta', 'Sushruta'), wp('Sushruta Samhita', 'Sushruta_Samhita')] },
  { key: 'article:canonical-medicine-ibn-sina', type: 'articles', id: 'canonical-medicine-ibn-sina', category: 'medicine', topic: 'The Canon of Medicine by Ibn Sina (Avicenna): its structure, humoral framework, transmission to Europe and its place in medical history', hints: [wp('Canon of Medicine', 'Canon_of_Medicine'), wp('Avicenna', 'Avicenna')] },
  { key: 'article:monastic-medicine', type: 'articles', id: 'monastic-medicine', category: 'healing', topic: 'Monastic medicine in medieval Europe: infirmaries, herb gardens, care of the sick, and figures such as Hildegard of Bingen; historical record with safety caveats', hints: [wp('Hildegard of Bingen', 'Hildegard_of_Bingen'), wp('History of medicine', 'History_of_medicine')] },
  { key: 'article:sufi-poetry', type: 'articles', id: 'sufi-poetry', category: 'saints', topic: 'Sufi poetry and the language of longing: Rumi, the Masnavi, and how Sufi poets used love, music and story to speak of the divine', hints: [wp('Rumi', 'Rumi'), wp('Sufi poetry', 'Sufi_poetry'), wp('Masnavi', 'Masnavi')] },
  { key: 'article:oral-vedic-transmission', type: 'articles', id: 'oral-vedic-transmission', category: 'scriptures', topic: 'How oral traditions preserved the Vedas: recitation, memory, UNESCO recognition and the relationship between oral and written transmission', hints: [UNESCO_VEDIC, wp('Vedas', 'Vedas')] },
  { key: 'article:dead-sea-scrolls', type: 'articles', id: 'dead-sea-scrolls', category: 'scriptures', topic: 'The Dead Sea Scrolls and the study of the Hebrew Bible: discovery, contents, textual significance and what they do and do not show', hints: [wp('Dead Sea Scrolls', 'Dead_Sea_Scrolls'), wp('Masoretic Text', 'Masoretic_Text')] },
  { key: 'article:yoga-sutras', type: 'articles', id: 'yoga-sutras', category: 'philosophy', topic: 'Patanjali’s Yoga Sutras: the text, its eight limbs, historical context and debates about dating and interpretation', hints: [wp('Yoga Sutras', 'Yoga_Sutras'), wp('Yoga', 'Yoga')] },
  { key: 'timeline:florence-nightingale', type: 'timeline', topic: 'Florence Nightingale and the rise of modern nursing during and after the Crimean War (around 1860)', year: '1860 CE', sort: 1860, region: 'Europe', subject: 'Medical pioneer', religion: '—', hints: [wp('Florence Nightingale', 'Florence_Nightingale')] },
  { key: 'timeline:micrographia', type: 'timeline', topic: 'Robert Hooke publishes Micrographia, coining the word “cell” for cork structures he observed (1665)', year: '1665 CE', sort: 1665, region: 'Europe', subject: 'Scientific discovery', religion: '—', hints: [wp('Micrographia', 'Micrographia')] },
  { key: 'timeline:tutankhamun', type: 'timeline', topic: 'Howard Carter and the discovery of Tutankhamun’s tomb in the Valley of the Kings (1922)', year: '1922 CE', sort: 1922, region: 'Egypt', subject: 'Archaeology', religion: 'Ancient Egyptian religion', hints: [wp('Howard Carter', 'Howard_Carter'), wp('Tutankhamun', 'Tutankhamun')] },
  { key: 'timeline:vivekananda', type: 'timeline', topic: 'Swami Vivekananda speaks at the Parliament of the World’s Religions in Chicago (1893)', year: '1893 CE', sort: 1893, region: 'United States / India', subject: 'Religious teacher', religion: 'Hinduism', hints: [wp('Swami Vivekananda', 'Swami_Vivekananda'), wp("Parliament of the World's Religions", 'Parliament_of_the_World%27s_Religions')] },
  { key: 'timeline:udhr', type: 'timeline', topic: 'The United Nations adopts the Universal Declaration of Human Rights (1948)', year: '1948 CE', sort: 1948, region: 'Global', subject: 'Ethics & law', religion: '—', hints: [wp('Universal Declaration of Human Rights', 'Universal_Declaration_of_Human_Rights')] },
  { key: 'timeline:undrip', type: 'timeline', topic: 'The United Nations adopts the Declaration on the Rights of Indigenous Peoples (2007)', year: '2007 CE', sort: 2007, region: 'Global', subject: 'Ethics & law', religion: '—', hints: [wp('United Nations Declaration on the Rights of Indigenous Peoples', 'United_Nations_Declaration_on_the_Rights_of_Indigenous_Peoples')] },
  { key: 'concept:karma', type: 'concepts', id: 'karma', topic: 'Karma across Hindu, Buddhist and Jain traditions: action and consequence, differing explanations and the rejection of fatalism', hints: [wp('Karma', 'Karma'), wp('Hinduism', 'Hinduism'), wp('Buddhism', 'Buddhism')] },
  { key: 'concept:dharma', type: 'concepts', id: 'dharma', topic: 'Dharma in Indian traditions: a polyvalent term meaning duty, order, righteousness and teaching, with different senses in Hindu, Buddhist and Jain contexts', hints: [wp('Dharma', 'Dharma'), wp('Buddhism', 'Buddhism')] },
  { key: 'concept:nirvana', type: 'concepts', id: 'nirvana', topic: 'Nirvana (nibbāna) in Buddhism: the goal of liberation from suffering, with different emphases across Theravada and Mahayana traditions', hints: [wp('Nirvana', 'Nirvana'), wp('Buddhism', 'Buddhism')] },
  { key: 'concept:mysticism', type: 'concepts', id: 'mysticism', topic: 'Mysticism as a comparative category: direct experience of the divine or ultimate reality across Christian, Islamic, Jewish, Hindu and Buddhist traditions, and scholarly debates about the category', hints: [wp('Mysticism', 'Mysticism'), sep('Religious Experience', 'religious-experience')] },
  { key: 'concept:ahimsa', type: 'concepts', id: 'ahimsa', topic: 'Ahiṃsā (non-harm) in Hindu, Buddhist and Jain ethics, especially Jain emphasis on non-violence and its limits in practice', hints: [wp('Ahimsa', 'Ahimsa'), wp('Jainism', 'Jainism')] }
];
SEEDS.forEach((s, i) => { s.order = i; });

function loadState() { try { const s = JSON.parse(fs.readFileSync(STATE, 'utf8')); return { done: Array.isArray(s.done) ? s.done : [] }; } catch (e) { return { done: [] }; } }
function saveState(s) { fs.writeFileSync(STATE, JSON.stringify(s, null, 1) + '\n', 'utf8'); }
function extractJson(t) {
  t = String(t || '').replace(/```json?/gi, '').replace(/```/g, '').trim();
  const i = t.indexOf('{'); if (i < 0) return null;
  let d = 0, inStr = false, esc = false;
  for (let j = i; j < t.length; j++) {
    const c = t[j];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true; else if (c === '{') d++; else if (c === '}') { d--; if (!d) { try { return JSON.parse(t.slice(i, j + 1)); } catch (e) { return null; } } }
  }
  return null;
}
function clean(v, max) { return String(v == null ? '' : v).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 600); }
function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
async function urlOk(url) {
  try {
    const u = new URL(url); if (u.protocol !== 'https:' || !ALLOWED_HOSTS.has(u.hostname)) return false;
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
    const r = await fetch(url, { redirect: 'follow', signal: ctl.signal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; DIVINITY-source-check/1.0)' } });
    clearTimeout(t); return r.status === 200;
  } catch (e) { return false; }
}
async function verifySources(hints) {
  const out = [];
  for (const h of hints) { if (!h || !h.url) continue; if (ALLOWED_HOSTS.has(new URL(h.url).hostname) && await urlOk(h.url)) { if (!out.some((x) => x.url === h.url)) out.push({ title: clean(h.title, 160), url: h.url }); } }
  return out;
}
function sysFor(type) {
  const base = 'You write accurate, neutral, concise reference entries for DIVINITY, an educational knowledge platform on religions, history, medicine, philosophy and science. Never invent facts, dates, names, numbers or quotations. Use only well-established knowledge supported by the provided reference sources. Do not reproduce copyrighted text. Write in English. Reply with strict JSON only — no markdown fences, no commentary.';
  if (type === 'figures') return base + ' Schema: {"id":"seed id","name":"","alt":"alternative names or empty string","period":"dates","region":"","tradition":"","bio":"2-3 factual sentences","teachings":"1-2 sentences","healing":"empty string unless the figure has a documented link to healing/medicine","works":["titles"],"quotes":[],"aliases":["names"]}';
  if (type === 'articles') return base + ' Schema: {"id":"seed id","title":"","intro":"1-2 sentences","sections":[{"h":"heading","p":"one paragraph"},{"h":"","p":""},{"h":"","p":""}],"read":"5 min"} Provide exactly 3 sections. Keep paragraphs factual, balanced and 60-120 words each. Do not include references in the JSON — they are attached separately.';
  if (type === 'timeline') return base + ' Schema: {"year":"e.g. 1860 CE","sort":1860,"title":"short event title","region":"","subject":"category such as Medical pioneer / Scientific discovery / Archaeology / Religious teacher / Ethics & law","religion":"or em dash —","desc":"1-2 factual sentences"} sort must be a number (negative for BCE).';
  return base + ' Schema: {"id":"seed id","title":"","summary":"2-3 factual, balanced sentences"}';
}
function userFor(seed, sources) {
  return 'Topic: ' + seed.topic + '\n' + (seed.hints && seed.hints.length ? 'Reference sources: ' + sources.map((s) => s.title + ' (' + s.url + ')').join('; ') + '\n' : '') + 'Return JSON only for the requested schema. id must be "' + (seed.id || '') + '".' + (seed.category ? ' category must be "' + seed.category + '".' : '') + (seed.year ? ' Use year "' + seed.year + '" and sort ' + seed.sort + '; region "' + seed.region + '"; subject "' + seed.subject + '"; religion "' + seed.religion + '".' : '');
}
function validate(seed, obj, sources) {
  if (!obj || typeof obj !== 'object') return 'not an object';
  if (seed.type === 'figures') {
    for (const k of ['name', 'period', 'region', 'tradition', 'bio', 'teachings']) { if (typeof obj[k] !== 'string' || clean(obj[k]).length < 3) return 'missing ' + k; }
    if (clean(obj.bio).length < 80 || clean(obj.bio).length > 700) return 'bio length';
    if (clean(obj.teachings).length < 20 || clean(obj.teachings).length > 500) return 'teachings length';
    if (!Array.isArray(obj.works) || !obj.works.length) return 'works missing';
    return '';
  }
  if (seed.type === 'articles') {
    if (clean(obj.title).length < 8) return 'title missing';
    if (clean(obj.intro).length < 40 || clean(obj.intro).length > 500) return 'intro length';
    if (!Array.isArray(obj.sections) || obj.sections.length !== 3) return 'sections != 3';
    for (const s of obj.sections) { if (!s || clean(s.h).length < 3 || clean(s.p).length < 120 || clean(s.p).length > 1400) return 'section length'; }
    return '';
  }
  if (seed.type === 'timeline') {
    if (clean(obj.title).length < 6) return 'title missing';
    if (clean(obj.desc).length < 40 || clean(obj.desc).length > 700) return 'desc length';
    if (typeof obj.sort !== 'number' || !isFinite(obj.sort)) return 'sort not number';
    return '';
  }
  if (seed.type === 'concepts') {
    if (clean(obj.title).length < 3) return 'title missing';
    if (clean(obj.summary).length < 80 || clean(obj.summary).length > 800) return 'summary length';
    return '';
  }
  return 'unknown type';
}
function recount(d) {
  const n = (a) => (Array.isArray(a) ? a.length : 0);
  const map = {
    divinity: n(d.concepts) + n(d.wisdomQuestions), religions: n(d.traditions), saints: n(d.figures), scriptures: n(d.scriptures),
    medicine: n(d.medicine), plants: n(d.plants), healing: n(d.diseases) + n(d.thenNow), anatomy: n(d.anatomy),
    philosophy: n(d.philosophySchools) + n(d.wisdomQuestions), civilizations: n(d.civilizations), spirituality: n(d.spirituality),
    science: n(d.scienceTopics), consciousness: n(d.consciousness), history: n(d.timeline)
  };
  (d.categories || []).forEach((c) => { if (map[c.id] != null) c.count = map[c.id]; });
}
function makeEntry(seed, obj, sources) {
  if (seed.type === 'figures') {
    return { id: seed.id, name: clean(obj.name, 80), alt: clean(obj.alt || '', 120), period: clean(obj.period, 60), region: clean(obj.region, 80), tradition: clean(obj.tradition, 80), teachings: clean(obj.teachings, 480), works: (Array.isArray(obj.works) ? obj.works : []).slice(0, 6).map((w) => clean(w, 140)).filter(Boolean), quotes: [], bio: clean(obj.bio, 680), healing: clean(obj.healing || '', 400) || undefined, aliases: (Array.isArray(obj.aliases) ? obj.aliases : []).slice(0, 6).map((a) => clean(a, 80)).filter(Boolean), related: [], sources, added: new Date().toISOString().slice(0, 10) };
  }
  if (seed.type === 'articles') {
    const title = clean(obj.title, 120);
    return { id: seed.id, title, category: seed.category, read: '5 min', intro: clean(obj.intro, 460), sections: obj.sections.slice(0, 3).map((s) => ({ h: clean(s.h, 100), p: clean(s.p, 1300) })), sources, aliases: [title], related: [] };
  }
  if (seed.type === 'timeline') {
    return { year: seed.year, sort: seed.sort, title: clean(obj.title, 110), region: seed.region, subject: seed.subject, religion: seed.religion, desc: clean(obj.desc, 640), sources };
  }
  if (seed.type === 'concepts') {
    return { id: seed.id, title: clean(obj.title, 80), summary: clean(obj.summary, 760), sources, related: [] };
  }
  return null;
}

async function main() {
  const state = loadState();
  if (process.argv.includes('--remaining')) {
    const done = new Set(state.done);
    console.log('LANE_REMAINING=' + SEEDS.filter((s) => !done.has(s.key)).length);
    return;
  }
  if (!DRY && !require('./lib/hosted').enabled()) { console.error('no model route'); process.exitCode = 1; return; }
  const hosted = DRY ? null : require('./lib/hosted');
  const data = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  const todo = SEEDS.filter((s) => state.done.indexOf(s.key) === -1).slice(0, COUNT);
  if (!todo.length) { console.log('divinity experience: backlog complete'); console.log('LANE_DONE=0 LANE_REMAINING=0'); return; }
  const added = [];
  for (const seed of todo) {
    const arr = data[seed.type];
    if (!Array.isArray(arr)) { console.log('  skip ' + seed.key + ': collection missing'); continue; }
    if (seed.id && arr.some((x) => x.id === seed.id)) { state.done.push(seed.key); saveState(state); continue; }
    if (seed.type === 'timeline' && arr.some((x) => x.title === seed.topic.slice(0, 40))) { state.done.push(seed.key); saveState(state); continue; }
    if (DRY) { console.log('would add ' + seed.key + ' — ' + seed.topic.slice(0, 80)); continue; }
    const sources = await verifySources(seed.hints || []);
    if (!sources.length) { console.log('  rejected ' + seed.key + ': no source verified live'); continue; }
    let entry = null, why = '';
    for (let attempt = 1; attempt <= 2 && !entry; attempt++) {
      let obj = null;
      try {
        const text = await hosted.chat(sysFor(seed.type), userFor(seed, sources) + (attempt > 1 ? '\nYour previous reply was invalid. Return strict JSON only.' : ''), { numPredict: 1600, temperature: 0.25 });
        obj = extractJson(text);
      } catch (e) { why = 'model: ' + e.message; continue; }
      if (!obj) { why = 'unparseable JSON'; continue; }
      const bad = validate(seed, obj, sources);
      if (bad) { why = 'schema: ' + bad; continue; }
      const candidate = makeEntry(seed, obj, sources);
      if (seed.type === 'timeline' && arr.some((x) => x && x.title === candidate.title)) { why = 'duplicate timeline title'; break; }
      let v = null;
      try {
        v = extractJson(await hosted.chat(
          'You are an independent fact-checker for an educational knowledge platform covering religions, history, medicine, philosophy and science. Check the draft entry for accurate, balanced, respectful claims with no invented dates, names, numbers, quotations or citations. Reject if any statement is dubious, one-sided or unsupported. Reply JSON only: {"ok":true|false,"reason":"<=140 chars"}.',
          'TOPIC: ' + seed.topic + '\nSOURCES: ' + sources.map((s) => s.title + ' <' + s.url + '>').join('; ') + '\n\nDRAFT ENTRY:\n' + JSON.stringify(candidate).slice(0, 6000), { numPredict: 900, temperature: 0 }));
      } catch (e) { why = 'verify: ' + e.message; continue; }
      if (v && v.ok === true) entry = candidate; else why = (v && v.reason) || 'not verified';
    }
    if (!entry) { console.log('  rejected ' + seed.key + ': ' + why); continue; }
    arr.push(entry);
    state.done.push(seed.key);
    data.meta.updated = new Date().toISOString().slice(0, 10);
    recount(data);
    fs.writeFileSync(DATA, JSON.stringify(data, null, 1) + '\n', 'utf8');
    saveState(state);
    added.push(seed.key);
    console.log('  + ' + seed.key + ' (' + sources.length + ' verified sources, ' + seed.type.slice(0, -1) + ')');
  }
  console.log('divinity experience: added ' + added.length + ', done ' + state.done.length + '/' + SEEDS.length);
  console.log('LANE_DONE=' + added.length + ' LANE_REMAINING=' + Math.max(0, SEEDS.length - state.done.length));
}
main().catch((e) => { console.error(e && e.stack || e); process.exitCode = 1; });
