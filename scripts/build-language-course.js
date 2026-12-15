#!/usr/bin/env node
/*
 * build-language-course.js - a start-to-end course in an Indian language for
 * the compulsory Paper A, written for someone who does not know the language.
 *
 * Why: the Paper A lesson offered 22 language cards and every one linked to a
 * page that did not exist. A candidate who picks Malayalam (or any of them) had
 * nothing to learn from: the optional pages teach the literature syllabus, not
 * the language.
 *
 * The course is generated one lesson per run (model-written prose), except the
 * script lesson, whose alphabet tables are authored here rather than generated:
 * a wrong vowel sign is worse than no lesson.
 *
 *   node scripts/build-language-course.js --lang malayalam            # next lesson
 *   node scripts/build-language-course.js --lang malayalam --id 03   # one lesson
 *   node scripts/build-language-course.js --lang malayalam --index    # index only
 *
 * Output: upsc/course/<lang>/lesson-NN-slug.html and index.html
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const LANGS = {
  malayalam: { name: 'Malayalam', native: 'മലയാളം', script: 'Malayalam', range: '\\u0D00-\\u0D7F' },
  hindi: { name: 'Hindi', native: 'हिन्दी', script: 'Devanagari', range: '\\u0900-\\u097F' },
  marathi: { name: 'Marathi', native: 'मराठी', script: 'Devanagari', range: '\\u0900-\\u097F' },
  sanskrit: { name: 'Sanskrit', native: 'संस्कृतम्', script: 'Devanagari', range: '\\u0900-\\u097F' },
  tamil: { name: 'Tamil', native: 'தமிழ்', script: 'Tamil', range: '\\u0B80-\\u0BFF' },
  telugu: { name: 'Telugu', native: 'తెలుగు', script: 'Telugu', range: '\\u0C00-\\u0C7F' },
  kannada: { name: 'Kannada', native: 'ಕನ್ನಡ', script: 'Kannada', range: '\\u0C80-\\u0CFF' },
  bengali: { name: 'Bengali', native: 'বাংলা', script: 'Bengali', range: '\\u0980-\\u09FF' },
  assamese: { name: 'Assamese', native: 'অসমীয়া', script: 'Bengali', range: '\\u0980-\\u09FF' },
  gujarati: { name: 'Gujarati', native: 'ગુજરાતી', script: 'Gujarati', range: '\\u0A80-\\u0AFF' },
  odia: { name: 'Odia', native: 'ଓଡ଼ିଆ', script: 'Odia', range: '\\u0B00-\\u0B7F' },
  punjabi: { name: 'Punjabi', native: 'ਪੰਜਾਬੀ', script: 'Gurmukhi', range: '\\u0A00-\\u0A7F' },
  urdu: { name: 'Urdu', native: 'اردو', script: 'Perso-Arabic', range: '\\u0600-\\u06FF' },
};

const args = process.argv.slice(2);
function arg(name, fallback) {
  const i = args.indexOf('--' + name);
  if (i === -1) return fallback;
  const next = args[i + 1];
  return next && !next.startsWith('--') ? next : true;
}
const LANG = String(arg('lang', 'malayalam'));
const ONLY = arg('id', '');
const INDEX_ONLY = args.includes('--index');
const DEADLINE_MIN = Math.max(1, parseInt(process.env.LANG_COURSE_DEADLINE_MIN || '30', 10) || 30);

const SPEC = [
  { id: '01', slug: 'script', title: 'The script: vowels, consonants and signs', focus: 'the Malayalam aksharamala: independent vowels, consonants, vowel signs (matras), chillu letters, and how conjuncts are written. Include the full tables and a reading exercise with transliteration.' },
  { id: '02', slug: 'sounds', title: 'Sounds and pronunciation', focus: 'pronunciation of the sounds that English lacks, aspiration, retroflex vs dental, vowel length, gemination, and how to read aloud correctly. Give minimal pairs with transliteration.' },
  { id: '03', slug: 'first-words', title: 'Your first 300 words and everyday phrases', focus: 'high-frequency vocabulary by theme (family, food, numbers, time, places, verbs), greetings, politeness, and 40 everyday sentences with English gloss.' },
  { id: '04', slug: 'nouns-cases', title: 'Nouns, gender, number and case', focus: 'noun classes, plurals, the eight cases (vibhakti) with endings, postpositions, and 40 example sentences.' },
  { id: '05', slug: 'verbs', title: 'Verbs: tense, aspect and negation', focus: 'verb roots, past/present/future, aspect, negation, imperative, and the copula. 40 conjugated examples.' },
  { id: '06', slug: 'sentences', title: 'Sentence structure and questions', focus: 'SOV order, agreement, question formation, relative clauses, comparatives, and 40 model sentences.' },
  { id: '07', slug: 'reading', title: 'Reading practice: short passages', focus: 'five graded passages (60-120 words) with vocabulary glosses and comprehension questions.' },
  { id: '08', slug: 'comprehension', title: 'Paper A: comprehension of a passage', focus: 'how the Paper A comprehension question is marked, how to answer in Malayalam, and three worked passages.' },
  { id: '09', slug: 'precis', title: 'Paper A: precis writing', focus: 'condensing a Malayalam passage to one-third, keeping the argument, with three worked examples and model precis.' },
  { id: '10', slug: 'translation', title: 'Paper A: translation', focus: 'translating English passages into Malayalam and Malayalam into English, with 20 graded sentences and common pitfalls.' },
  { id: '11', slug: 'grammar', title: 'Grammar for the paper: sandhi, samasa and usage', focus: 'sandhi rules, compound words (samasa), case government, common grammatical errors, and 30 exercises.' },
  { id: '12', slug: 'vocabulary', title: 'Vocabulary for the paper', focus: 'synonyms (paryayapadham), opposites, idioms (vakyashaili), one-word substitutes, and 100 items with answers.' },
  { id: '13', slug: 'essay', title: 'Paper A: essay and letter writing', focus: 'essay structure in Malayalam, letter and report formats, useful connectors, and two model answers.' },
  { id: '14', slug: 'mock', title: 'A full Paper A mock with answers', focus: 'a complete practice paper in the UPSC Paper A pattern (comprehension, precis, translation, grammar, essay) with a model answer key and timing plan.' },
];

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

const meta = LANGS[LANG];
if (!meta) { console.error('unknown language: ' + LANG); process.exit(2); }
const DIR = path.join(ROOT, 'upsc', 'course', LANG);

/* ---------- the script lesson is authored, not generated ---------- */
function scriptLesson() {
  const vowels = [
    ['അ', 'a'], ['ആ', 'ā'], ['ഇ', 'i'], ['ഈ', 'ī'], ['ഉ', 'u'], ['ഊ', 'ū'],
    ['ഋ', 'ṛ'], ['എ', 'e'], ['ഏ', 'ē'], ['ഐ', 'ai'], ['ഒ', 'o'], ['ഓ', 'ō'], ['ഔ', 'au'],
  ];
  const signs = [
    ['ാ', 'ā'], ['ി', 'i'], ['ീ', 'ī'], ['ു', 'u'], ['ൂ', 'ū'], ['ൃ', 'ṛ'],
    ['െ', 'e'], ['േ', 'ē'], ['ൈ', 'ai'], ['ൊ', 'o'], ['ോ', 'ō'], ['ൌ', 'au'],
  ];
  const consonants = [
    ['ക', 'ka'], ['ഖ', 'kha'], ['ഗ', 'ga'], ['ഘ', 'gha'], ['ങ', 'ṅa'],
    ['ച', 'ca'], ['ഛ', 'cha'], ['ജ', 'ja'], ['ഝ', 'jha'], ['ഞ', 'ña'],
    ['ട', 'ṭa'], ['ഠ', 'ṭha'], ['ഡ', 'ḍa'], ['ഢ', 'ḍha'], ['ണ', 'ṇa'],
    ['ത', 'ta'], ['ഥ', 'tha'], ['ദ', 'da'], ['ധ', 'dha'], ['ന', 'na'],
    ['പ', 'pa'], ['ഫ', 'pha'], ['ബ', 'ba'], ['ഭ', 'bha'], ['മ', 'ma'],
    ['യ', 'ya'], ['ര', 'ra'], ['ല', 'la'], ['വ', 'va'],
    ['ശ', 'śa'], ['ഷ', 'ṣa'], ['സ', 'sa'], ['ഹ', 'ha'], ['ള', 'ḷa'], ['ഴ', 'ḻa'], ['റ', 'ṟa'],
  ];
  const chillu = [['ൺ', 'ṇ'], ['ൻ', 'n'], ['ർ', 'r'], ['ൽ', 'l'], ['ൾ', 'ḷ'], ['ൿ', 'k']];
  const table = (rows, head) =>
    '<table><thead><tr><th>' + head[0] + '</th><th>' + head[1] + '</th></tr></thead><tbody>' +
    rows.map((r) => '<tr><td style="font-size:1.5em" lang="ml">' + r[0] + '</td><td>' + r[1] + '</td></tr>').join('') +
    '</tbody></table>';

  return [
    '<h2>1. What you are learning</h2>',
    '<p>Malayalam is written in a syllabic script: each consonant sign carries an inherent vowel <em>a</em>, and a vowel sign (matra) replaces it. Learn the shapes first, then the sounds, then words. Do not try to read sentences before the alphabet is automatic; the script is regular, so two or three days of drill is enough to read slowly.</p>',
    '<h2>2. Independent vowels</h2>',
    '<p>These thirteen letters stand alone at the start of a word. Elsewhere their sound is written with a sign on a consonant.</p>',
    table(vowels, ['Letter', 'Sound']),
    '<h2>3. Vowel signs</h2>',
    '<p>A sign attaches to a consonant and replaces its inherent <em>a</em>. Example: ക (ka) + ാ = കാ (kā); ക + ി = കി (ki).</p>',
    table(signs, ['Sign', 'Sound']),
    '<h2>4. Consonants</h2>',
    '<p>Malayalam keeps the Sanskrit five-by-five arrangement (velar, palatal, retroflex, dental, labial), each row going unaspirated, aspirated, voiced, voiced-aspirated, nasal. The last rows are the liquids and sibilants.</p>',
    table(consonants, ['Letter', 'Sound']),
    '<h2>5. Chillu letters</h2>',
    '<p>A chillu is a consonant with no vowel at all — the pure consonant sound at the end of a syllable.</p>',
    table(chillu, ['Letter', 'Sound']),
    '<h2>6. Conjuncts</h2>',
    '<p>Two consonants with no vowel between them are joined, usually with a ⟨ ് ⟩ (virama, the "chandrakkala") under the first: ക് + ക = ക്ക (kka), ന് + ത = ന്ത (nta). The virama also marks a final consonant: അവൻ (avaṉ, "he").</p>',
    '<h2>7. Read these now</h2>',
    '<p>Sound each word out loud, then check the transliteration.</p>',
    '<ul><li lang="ml">അമ്മ — amma — mother</li><li lang="ml">അച്ഛൻ — acchan — father</li><li lang="ml">വീട് — vīṭŭ — house</li><li lang="ml">വെള്ളം — veḷḷaṁ — water</li><li lang="ml">പുസ്തകം — pustakaṁ — book</li><li lang="ml">മലയാളം — malayāḷaṁ — Malayalam</li></ul>',
    '<h2>8. Practice</h2>',
    '<ol><li>Write each vowel five times and say its sound.</li><li>Write ക with every vowel sign (കാ കി കീ കു കൂ കൃ കെ കേ കൈ കൊ കോ കൌ).</li><li>Read the six words above without the transliteration.</li><li>Copy these conjuncts: ക്ക ന്ത ക്ക ണ്ട സ്റ്റ ഞ്ഞ.</li></ol>',
    '<div class="tip-box"><div class="tip-title">Exam note</div><div class="tip-text">Paper A does not test handwriting, but it does test reading speed: the comprehension and precis sections are timed. Aim to read a 120-word passage in under ninety seconds before you attempt the writing sections.</div></div>',
  ].join('\n');
}

function page(spec, bodyHtml, prev, next) {
  const title = meta.name + ' for UPSC — ' + spec.title;
  const nav = (p, label) => p ? '<a class="btn" href="lesson-' + p.id + '-' + p.slug + '.html">' + label + '</a>' : '';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + title + ' | vlymbooq</title>' +
    '<meta name="description" content="Learn ' + meta.name + ' from the beginning: ' + spec.title + '. Part of the UPSC compulsory Paper A course.">' +
    '<style>' +
    'body{margin:0;background:#0a0a0b;color:#e5e7eb;font-family:Inter,system-ui,-apple-system,sans-serif;line-height:1.75}' +
    '.wrap{max-width:820px;margin:0 auto;padding:32px 20px 80px}' +
    'a{color:#93c5fd}h1{font-size:1.7em;line-height:1.2;margin:8px 0 4px}' +
    '.kicker{font-size:.75em;letter-spacing:.14em;text-transform:uppercase;color:#9ca3af}' +
    '.meta{color:#6b7280;font-size:.85em;margin-bottom:20px}' +
    'h2{font-size:1.15em;color:#c4b5fd;margin:28px 0 8px}' +
    'p{margin:0 0 12px;color:#d1d5db}ul,ol{padding-left:22px;color:#d1d5db}' +
    'table{width:100%;border-collapse:collapse;margin:12px 0 18px;font-size:.92em}' +
    'th,td{border:1px solid #1f2937;padding:6px 10px;text-align:left;vertical-align:top}' +
    'th{background:#111827;color:#9ca3af}' +
    '.tip-box{background:rgba(52,211,153,.06);border:1px solid rgba(52,211,153,.2);border-radius:12px;padding:14px;margin:18px 0}' +
    '.tip-title{font-size:.72em;font-weight:700;color:#34d399;text-transform:uppercase;letter-spacing:1px;margin-bottom:4px}' +
    '.nav{display:flex;justify-content:space-between;gap:10px;margin-top:36px;padding-top:18px;border-top:1px solid #1f2937}' +
    '.btn{display:inline-block;padding:8px 14px;border-radius:8px;border:1px solid #374151;text-decoration:none;color:#e5e7eb;font-size:.85em}' +
    '</style></head><body><div class="wrap">' +
    '<div class="kicker">' + meta.name + ' from the beginning · Paper A</div>' +
    '<h1>' + spec.title + '</h1>' +
    '<div class="meta">Lesson ' + spec.id + ' of ' + SPEC.length + ' · <a href="index.html">course index</a></div>' +
    '<div class="lesson-body">' + bodyHtml + '</div>' +
    '<div class="nav">' + nav(prev, '&larr; Previous') + '<a class="btn" href="index.html">All lessons</a>' + nav(next, 'Next &rarr;') + '</div>' +
    '</div><script src="/js/ml-gloss.js" defer></script></body></html>\n';
}

function indexPage(done) {
  const rows = SPEC.map((s) => {
    const exists = done.includes(s.id);
    return '<li style="padding:6px 0">' +
      (exists
        ? '<a href="lesson-' + s.id + '-' + s.slug + '.html">' + s.id + ' · ' + s.title + '</a>'
        : '<span style="color:#6b7280">' + s.id + ' · ' + s.title + ' <em>(in progress)</em></span>') +
      '</li>';
  }).join('');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Learn ' + meta.name + ' for UPSC Paper A | vlymbooq</title>' +
    '<meta name="description" content="A start-to-end ' + meta.name + ' course for the UPSC compulsory language paper, written for beginners.">' +
    '<style>body{margin:0;background:#0a0a0b;color:#e5e7eb;font-family:Inter,system-ui,-apple-system,sans-serif;line-height:1.75}.wrap{max-width:820px;margin:0 auto;padding:32px 20px 80px}a{color:#93c5fd}h1{font-size:1.8em;margin:8px 0}h2{font-size:1.05em;color:#c4b5fd;margin:26px 0 8px}p{color:#9ca3af}.kicker{font-size:.75em;letter-spacing:.14em;text-transform:uppercase;color:#9ca3af}li{padding:6px 0}</style></head><body><div class="wrap">' +
    '<div class="kicker">UPSC compulsory Paper A</div>' +
    '<h1>Learn ' + meta.name + ' from the beginning</h1>' +
    '<p>Fourteen lessons from the script to a full practice paper, written for a candidate who does not know ' + meta.name + ' yet. Each lesson assumes only the one before it.</p>' +
    '<h2>Lessons</h2><ul>' + rows + '</ul>' +
    '<p style="margin-top:26px">Native name: <span lang="ml" style="font-size:1.2em">' + meta.native + '</span></p>' +
    '</div></body></html>\n';
}

function existing() {
  try {
    return fs.readdirSync(DIR).filter((f) => /^lesson-\d\d-/.test(f)).map((f) => f.slice(7, 9));
  } catch { return []; }
}

function extractJson(text) {
  const s = String(text || '');
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

function normalizeBody(html) {
  let s = String(html || '');
  // Some replies reach us JSON-escaped (literal \" and \n) or still wrapped in
  // {"html":"…"}. Undo one level and strip the wrapper so the page never ships
  // escaped text or a stray JSON object.
  if (/\\"|\\n/.test(s)) {
    s = s.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\\t/g, '\t')
      .replace(/\\\//g, '/').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  s = s.replace(/\{?\s*"html"\s*:\s*"/g, '').replace(/"\s*\}\s*$/, '');
  return s.trim();
}

async function generate(spec) {
  const router = require('./lib/ollama');
  let lastErr = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    let res;
    try {
      res = await router.callLLM([
        { role: 'system', content: 'You write a graded language course for an adult beginner preparing for the UPSC compulsory Indian language paper. You return only JSON.' },
        { role: 'user', content:
          'Write lesson "' + spec.title + '" of a ' + meta.name + ' (' + meta.script + ' script) course for beginners.\n' +
          'Focus: ' + String(spec.focus).replace(/Malayalam/g, meta.name) + '\n' +
          'Rules: use <h2> section headings and <p> paragraphs; use <table> for any paradigm or vocabulary list; ' +
          'include Malayalam words in <span lang="ml">…</span> with transliteration and English gloss; ' +
          'include at least two exercises and one exam note in a <div class="tip-box"><div class="tip-title">Exam note</div><div class="tip-text">…</div></div>; ' +
          '700-1000 words; no links, no scripts, no markdown.\n' +
          'Return JSON only: {"html":"<h2>…</h2><p>…</p>"}' },
      ], { numPredict: attempt === 1 ? 2600 : 3200, temperature: attempt === 1 ? 0.35 : 0.2, timeoutMs: 240000 });
    } catch (e) {
      lastErr = e;
      continue;
    }
    const text = String((res && res.text) || '');
    const obj = extractJson(text);
    let html = obj && typeof obj.html === 'string' ? obj.html.trim() : '';
    // Some replies put the section straight in the text instead of JSON.
    if (!html && /<h2/i.test(text)) html = text.replace(/^\s*```(?:html)?\s*/i, '').replace(/```\s*$/, '').trim();
    html = normalizeBody(html);
    const problems = [];
    if (!/<h2/i.test(html)) problems.push('no h2');
    const minParas = /translation|vocabulary|grammar/i.test(spec.focus) ? 3 : 6;
    if ((html.match(/<p\b/gi) || []).length < minParas) problems.push('too few paragraphs');
    if ((html.match(/\w+/g) || []).length < 450) problems.push('too short');
    if (/<script|<a\s|<img/i.test(html)) problems.push('disallowed markup');
    if (!new RegExp('[' + meta.range + ']').test(html)) problems.push('no ' + meta.name + ' (' + meta.script + ') script');
    // A truncated reply leaves an opening tag with no close. Reject it so the
    // lesson is retried instead of shipping a broken page.
    const bal = (t) => (html.match(new RegExp('<' + t + '\\b', 'gi')) || []).length === (html.match(new RegExp('</' + t + '>', 'gi')) || []).length;
    if (!bal('p') || !bal('table') || !bal('div')) problems.push('unbalanced tags');
    if (!problems.length) return html;
    lastErr = new Error(problems.join('; '));
  }
  throw lastErr || new Error('generation failed');
}

function repairNav() {
  // A lesson's "Next" pointed at a lesson the course had not written yet. Rebuild
  // the nav block from the spec each run, so a link appears the moment its page
  // exists and is a disabled label until then.
  for (const f of fs.existsSync(DIR) ? fs.readdirSync(DIR) : []) {
    const m = /^lesson-(\d\d)-/.exec(f);
    if (!m) continue;
    const id = m[1];
    const i = SPEC.findIndex((s) => s.id === id);
    if (i < 0) continue;
    const prev = i > 0 ? SPEC[i - 1] : null;
    const next = i < SPEC.length - 1 ? SPEC[i + 1] : null;
    const link = (s, label, arrow) => {
      if (!s) return '';
      const file = 'lesson-' + s.id + '-' + s.slug + '.html';
      if (s.id !== id && !fs.existsSync(path.join(DIR, file))) {
        return '<span class="btn" style="opacity:.45;cursor:default">' + label + '</span>';
      }
      return '<a class="btn" href="' + file + '">' + label + '</a>';
    };
    const nav = '<div class="nav">' + link(prev, '&larr; Previous') +
      '<a class="btn" href="index.html">All lessons</a>' + link(next, 'Next &rarr;') + '</div>';
    const p = path.join(DIR, f);
    const html = fs.readFileSync(p, 'utf8');
    const out = html.replace(/<div class="nav">[\s\S]*?<\/div>/, nav);
    if (out !== html) fs.writeFileSync(p, out);
  }
}

async function main() {
  fs.mkdirSync(DIR, { recursive: true });
  if (INDEX_ONLY) {
    repairNav();
    fs.writeFileSync(path.join(DIR, 'index.html'), indexPage(existing()));
    console.log('wrote ' + path.join('upsc', 'course', LANG, 'index.html'));
    return 0;
  }

  const done = existing();
  const queue = SPEC.filter((s) => (ONLY ? s.id === ONLY : !done.includes(s.id)));
  if (!queue.length) { console.log(LANG + ': course complete'); console.log('LANE_DONE=0 LANE_REMAINING=0'); return 0; }

  const started = Date.now();
  let made = 0;
  let failed = 0;
  for (const spec of queue) {
    if ((Date.now() - started) / 60000 > DEADLINE_MIN) break;
    let body;
    if (spec.id === '01' && LANG === 'malayalam') body = scriptLesson();
    else {
      try { body = await generate(spec); }
      catch (e) {
        // One stubborn lesson must not stop the course. Record it and move on;
        // the next run retries it, and a lesson that keeps failing no longer
        // blocks lessons 11-14 behind it.
        console.error(LANG + ' ' + spec.id + ': ' + e.message + ' (skipped, continuing)');
        failed++;
        continue;
      }
    }
    const i = SPEC.findIndex((s) => s.id === spec.id);
    const prev = i > 0 ? SPEC[i - 1] : null;
    const next = i < SPEC.length - 1 ? SPEC[i + 1] : null;
    fs.writeFileSync(path.join(DIR, 'lesson-' + spec.id + '-' + spec.slug + '.html'), page(spec, body, prev, next));
    made++;
    console.log(LANG + ': wrote lesson ' + spec.id + ' — ' + spec.title);
  }

  const after = existing();
  repairNav();
  fs.writeFileSync(path.join(DIR, 'index.html'), indexPage(after));
  const remaining = SPEC.length - after.length;
  console.log('LANE_DONE=' + made + ' LANE_REMAINING=' + remaining);
  return 0;
}

main().then(() => { process.exitCode = 0; }).catch((e) => { console.error(e && e.stack || e); process.exitCode = 1; });