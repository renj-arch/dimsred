#!/usr/bin/env node
'use strict';
// Paper-to-lesson gap audit.
//
// Exam seriousness: a single uncovered question is a lost mark. For every
// generated/past paper in papers-data/, compare each knowledge question
// against the matching course's lesson text and report questions whose key
// entities (proper names, schemes, laws, acronyms, years) do not appear in any
// lesson. This is a heuristic triage queue for the expander/human reviewer,
// not proof of teaching quality.
//
// Noise control:
//   - Mathematics / Reasoning / Mental Ability / English sections are skipped:
//     their numbers and vocabulary are question data, not lesson topics.
//   - Numeric quantities (12 cm, 60 km, 2400) are never treated as gaps.
//   - Common question/instruction words are ignored.
//   - A multi-word entity counts as covered when the lesson has the phrase or
//     every content word of the phrase (order/wording can differ in teaching).
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PAPER_DIR = path.join(ROOT, 'papers-data');
const OUT = path.join(ROOT, 'data', 'paper-lesson-gaps.json');
const QUEUE = path.join(ROOT, 'data', 'paper-gap-queue.json');

const SKIP_SECTION = /^(english|mathematics|maths|math|reasoning|mental ability|quantitative aptitude|quant|aptitude|general intelligence|logical reasoning|verbal|verbal ability|numerical ability|csat)\b/i;

const STOP_WORDS = new Set(('the a an and or of in on for to from by with as is are was were be been being that this these those it its their his her they them we our you your which who whom whose what when where why how not no nor but if then than so such can could may might must shall should will would do does did done have has had having into about over under between among during before after above below up down out off again further once here there all any both each few more most other some only own same too very just also if given following consider select choose correct answer question arrange identify read according complete context recent new below above match list pair assertion reason find calculate solve statement statements option options true false regarding described passage extract circular directive ministry government national state supreme court act scheme yojana mission report committee commission india indian year years').split(/\s+/));

// Words that appear capitalized at sentence starts or inside question stems but
// are not knowledge entities. Kept deliberately broad; anything remaining that
// is still missing from the lessons is worth a human look.
const COMMON_CAP = new Set(('which what who whom whose when where why how consider following statement statements select choose correct answer question arrange identify read according complete context recent new given below above match list pair assertion reason find calculate solve true false regarding described passage extract circular directive ministry government national state supreme court act scheme yojana mission report committee commission india indian year years first second third fourth fifth last next previous other another same such these those this that they them their there here also only both each some most many more less few all any no not none one two three four five six seven eight nine ten option options true false not given above below into from with without within about between among during before after under over after before since until while whereas because therefore however moreover further thus hence').split(/\s+/));

const SECTION_PRIORITY = { upsc: 0, apfc: 1 };

// Single capitalised words that are usually ordinary English nouns/adjectives
// or generic exam phrasing, not knowledge entities.
const COMMON_WORD_SUFFIX = /(?:s|es|ed|ing|ly|tion|sion|ment|ness|ity|ence|ance|able|ible|ive|ous|ic|ical|al|ary|ory|ist|ism|ize|ise|ify|ate|ant|ent|er|or|ar|dom|ship|hood|less|ful|ward|wise|ways|man|men|land|work|line|side|time|room|house|field|board|point|level|rate|plan|policy|order|system|report|office|department|ministry|committee|commission|council|court|government|national|state|indian|india)$/i;

function isNoiseSingle(w) {
  if (COMMON_CAP.has(w.toLowerCase()) || STOP_WORDS.has(w.toLowerCase())) return true;
  if (/^(list|statement|option|column|passage|question|section|part|group|case|table|figure)[-–]?[ivx]+$/i.test(w)) return true;
  if (/^[A-Z]\d+$/.test(w)) return true;
  if (COMMON_WORD_SUFFIX.test(w)) return true;
  return false;
}

function htmlText(html) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function walk(dir, out) {
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const e of ents) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, out);
    else if (e.name.endsWith('.html') && /lesson-.*\.html$/.test(e.name)) out.push(f);
  }
}

function cleanPhrase(p) {
  let s = String(p || '').replace(/\s+/g, ' ').trim();
  // strip leading instruction / article words repeatedly
  for (let i = 0; i < 3; i++) {
    const m = /^([A-Za-z][A-Za-z'’-]*)\s+(.*)$/.exec(s);
    if (!m) break;
    const first = m[1].toLowerCase();
    if (STOP_WORDS.has(first) || COMMON_CAP.has(first)) s = m[2];
    else break;
  }
  return s.replace(/^[\s,.;:()]+|[\s,.;:()]+$/g, '');
}

const NUM_WORDS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const ORDINAL_WORDS = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10,
  eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19,
  twentieth: 20, thirtieth: 30, fortieth: 40, fiftieth: 50, sixtieth: 60, seventieth: 70, eightieth: 80, ninetieth: 90,
};

// "Forty-fourth Amendment" -> "44th Amendment", "Hundred and Twenty-Eighth"
// -> "128th". Lessons write digits, question papers often write words.
function normalizeNumbers(s) {
  const ordinal = '(?:st|nd|rd|th)';
  const W = '(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth|nineteenth|twentieth|thirtieth|fortieth|fiftieth|sixtieth|seventieth|eightieth|ninetieth)';
  const re = new RegExp('\\b(' + W + '(?:[\\s-]+(?:and[\\s-]+)?' + W + ')*)((?:st|nd|rd|th)?)\\b', 'gi');
  return String(s || '').replace(re, (full, words, suffix) => {
    const parts = words.toLowerCase().split(/[\s-]+/).filter((w) => w && w !== 'and');
    let total = 0;
    let current = 0;
    let lastOrdinalWord = '';
    for (const p of parts) {
      if (p === 'hundred') { current = (current || 1) * 100; total += current; current = 0; lastOrdinalWord = ''; }
      else if (ORDINAL_WORDS[p]) { current += ORDINAL_WORDS[p]; lastOrdinalWord = p; }
      else if (NUM_WORDS[p]) { current += NUM_WORDS[p]; lastOrdinalWord = ''; }
    }
    total += current;
    if (!total) return full;
    if (suffix) return total + suffix.toLowerCase();
    if (lastOrdinalWord) {
      const om = /(st|nd|rd|th)$/.exec(lastOrdinalWord);
      return total + (om ? om[1] : 'th');
    }
    return String(total);
  });
}

function normSurface(s) {
  return String(s || '')
    .replace(/[’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/'s\b/gi, '')
    .replace(/civilisation/gi, 'civilization')
    .replace(/santhali/gi, 'santali')
    .replace(/\s+/g, ' ');
}

function candidateTerms(text) {
  const s = normalizeNumbers(normSurface(String(text || ''))).replace(/\s+/g, ' ').trim();
  const out = new Set();
  // Ordinal amendments / committees written as digits after normalisation.
  for (const m of s.matchAll(/\b(\d{1,3}(?:st|nd|rd|th)\s+(?:Amendment|Schedule|Plan|Finance Commission|Report))\b/gi)) {
    out.add(m[1]);
  }
  // Years (historical / policy dates) are strong knowledge signals.
  for (const m of s.matchAll(/\b(1[5-9]\d\d|20\d\d)\b/g)) out.add(m[0]);
  // Acronyms / short capitalised codes (BNSS, TPDS, UNESCO, L1...)
  for (const m of s.matchAll(/\b[A-Z][A-Z0-9]{1,7}\b/g)) {
    const t = m[0];
    if (/^(I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII|A|B|C|D|P|Q|R|S|T|U|V|W|X|Y|Z)$/.test(t)) continue;
    if (/^\d+$/.test(t)) continue;
    if (/^[A-Z]\d+$/.test(t)) continue;
    if (t.length >= 3 || /^[A-Z]{2}$/.test(t)) out.add(t);
  }
  // Capitalised phrases, including connector words: "Gateway of India",
  // "National Food Security Act", "Bhanubhakta Acharya".
  const phraseRe = /\b[A-Z][A-Za-z0-9'’-]+(?:\s+(?:(?:of|the|and|for|on|in|de|da|van|von)\s+)?[A-Z][A-Za-z0-9'’-]+)*\b/g;
  for (const m of s.matchAll(phraseRe)) {
    const raw = m[0].replace(/\s+/g, ' ').trim();
    const cleaned = cleanPhrase(raw);
    if (!cleaned) continue;
    const words = cleaned.split(/\s+/);
    if (words.length >= 2) {
      if (words.every((w) => STOP_WORDS.has(w.toLowerCase()) || COMMON_CAP.has(w.toLowerCase()) || GENERIC_WORDS.has(w.toLowerCase()))) continue;
      if (cleaned.length >= 5) out.add(cleaned);
    } else {
      const w = words[0];
      const lw = w.toLowerCase();
      if (w.length < 4) continue;
      if (isNoiseSingle(w)) continue;
      // require an interior capital or a recognisable proper-noun shape
      if (!/^[A-Z][a-z]{2,}/.test(w)) continue;
      out.add(w);
    }
  }
  // Drop numeric-only and pure-unit tokens; drop years that are just part of
  // an arithmetic question would already be skipped by section.
  return [...out].filter((t) => !/^\d+(?:\.\d+)?\s*(?:cm|mm|km|m|kg|g|%|percent|crore|lakh|million|billion|hours?|years?)?$/i.test(t) || /^(1[5-9]\d\d|20\d\d)$/.test(t));
}

const FUNCTION_WORDS = new Set(('the a an and or of in on for to from by with as is are was were be been being that this these those it its their his her they them we our you your which who whom whose what when where why how not no nor but if then than so such can could may might must shall should will would do does did done have has had having into about over under between among during before after above below up down out off again further once here there all any both each few more most other some only own same too very just also').split(/\s+/));

const GENERIC_WORDS = new Set(('national state indian india government act amendment bill scheme yojana mission report committee commission court supreme ministry department council board policy plan programme program system order rule rules law laws rights development welfare service services authority institution institutions bank table figure graph chart question answer option options statement statement-ii passage').split(/\s+/));

function isCovered(term, text) {
  const t = normSurface(term).toLowerCase().trim();
  if (!t) return true;
  if (text.includes(t)) return true;
  const t2 = t.replace(/-/g, ' ');
  if (t2 !== t && text.includes(t2)) return true;
  // Multi-word entity: accept if every distinctive content word appears
  // somewhere in the course text (wording/order may differ in teaching).
  const words = t2.split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !FUNCTION_WORDS.has(w) && !GENERIC_WORDS.has(w));
  if (words.length >= 1 && words.every((w) => text.includes(w))) return true;
  return false;
}

function main() {
  if (!fs.existsSync(PAPER_DIR)) { console.log('[paper-gaps] no papers-data'); process.exit(0); }
  const courseCache = {};
  function courseText(folder) {
    if (courseCache[folder] !== undefined) return courseCache[folder];
    const dir = path.join(ROOT, folder, 'course');
    const files = [];
    walk(dir, files);
    const chunks = [];
    for (const f of files) { try { chunks.push(htmlText(fs.readFileSync(f, 'utf8'))); } catch (e) {} }
    courseCache[folder] = normSurface(chunks.join(' ')).toLowerCase();
    return courseCache[folder];
  }
  const files = fs.readdirSync(PAPER_DIR).filter((f) => f.endsWith('.json')).sort();
  const byExam = {};
  const byTerm = {};
  const gaps = [];
  let questionsScanned = 0;
  for (const f of files) {
    let data;
    try { data = JSON.parse(fs.readFileSync(path.join(PAPER_DIR, f), 'utf8')); } catch (e) { continue; }
    const folder = data.folder || '';
    if (!folder || !fs.existsSync(path.join(ROOT, folder, 'course'))) continue;
    const text = courseText(folder);
    if (!text) continue;
    const qs = Array.isArray(data.questions) ? data.questions : [];
    let flagged = 0;
    for (const q of qs) {
      const section = String(q.section || '');
      if (SKIP_SECTION.test(section)) continue;
      const qtext = String(q.text || q.question || '');
      if (qtext.length < 12) continue;
      // Data-interpretation questions carry their own table/figure data; the
      // table headers are not syllabus topics.
      if (/\b(table below|as per the table|given table|following table|table given|graph below|chart below)\b/i.test(qtext)) continue;
      questionsScanned++;
      const terms = candidateTerms(qtext);
      const missing = terms.filter((t) => !isCovered(t, text));
      // Strong signal: a missing entity with >= 2 words, an acronym, a year,
      // or a single proper noun alongside another missing entity.
      const strong = missing.filter((t) => {
        if (/^(1[5-9]\d\d|20\d\d)$/.test(t)) return true;
        if (/^[A-Z0-9]{2,}$/.test(t) && !/^[A-Z][a-z]/.test(t)) return true;
        if (t.split(/\s+/).length >= 2) return true;
        return true;
      });
      if (strong.length >= 1) {
        flagged++;
        for (const t of strong) byTerm[t] = (byTerm[t] || 0) + 1;
        gaps.push({
          exam: folder,
          paper: f,
          q: q.q || null,
          section,
          text: qtext.replace(/\s+/g, ' ').slice(0, 280),
          missing: strong.slice(0, 6),
        });
      }
    }
    if (flagged) byExam[folder] = (byExam[folder] || 0) + flagged;
  }
  gaps.sort((a, b) => {
    const pa = SECTION_PRIORITY[a.exam] === undefined ? 9 : SECTION_PRIORITY[a.exam];
    const pb = SECTION_PRIORITY[b.exam] === undefined ? 9 : SECTION_PRIORITY[b.exam];
    if (pa !== pb) return pa - pb;
    if (a.exam !== b.exam) return a.exam.localeCompare(b.exam);
    if (a.paper !== b.paper) return a.paper.localeCompare(b.paper);
    return (a.q || 0) - (b.q || 0);
  });
  const topTerms = Object.entries(byTerm).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([term, count]) => ({ term, count }));
  const report = {
    generatedAt: new Date().toISOString(),
    papersScanned: files.length,
    questionsScanned,
    gaps: gaps.length,
    byExam,
    topMissingTerms: topTerms,
    sample: gaps.slice(0, 120),
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2) + '\n', 'utf8');
  fs.writeFileSync(QUEUE, JSON.stringify({ generatedAt: report.generatedAt, count: gaps.length, queue: gaps.slice(0, 500) }, null, 2) + '\n', 'utf8');
  console.log('[paper-gaps] papers=' + files.length + ' questions=' + questionsScanned + ' flagged=' + gaps.length + ' byExam=' + JSON.stringify(byExam).slice(0, 300));
  console.log('[paper-gaps] top missing terms: ' + topTerms.slice(0, 12).map((x) => x.term + '(' + x.count + ')').join(', '));
}

if (require.main === module) main();
module.exports = { candidateTerms, isCovered, normalizeNumbers };
