#!/usr/bin/env node
/**
 * audit-lesson-facts.js — read lesson prose and flag claims that are wrong.
 *
 * The reader found this in a mains lesson:
 *
 *   "launched on 1 August 1920, coinciding with the first anniversary of the
 *    death of Bal Gangadhar Tilak"
 *
 * Tilak died on 1 August 1920, so that was the day of his death, not an
 * anniversary. One wrong word turns a correct paragraph into a trap, and there
 * is no way to find these by grep: the sentence is grammatical, the date is
 * right, only the relation between them is wrong.
 *
 * This reads a lesson the way a careful editor would and records every claim it
 * cannot stand behind, with the quote, the problem, and the correction. With
 * --apply it fixes the ones it is sure about, but only when the quote appears
 * verbatim, so a stale line can never be replaced by the wrong text.
 *
 *   node scripts/audit-lesson-facts.js --file upsc/course/mains-gs1/lesson-x.html
 *   node scripts/audit-lesson-facts.js --all --limit 20
 *   node scripts/audit-lesson-facts.js --all --limit 20 --apply
 *   node scripts/audit-lesson-facts.js --report data/fact-audit.json
 */

'use strict';

const fs = require('fs');
const path = require('path');

const ROUTES = {
  NVAPI: 'NVIDIA_API_KEY',
  GROQ: 'GROQ_API_KEY',
  OPENROUTER: 'OPENROUTER_API_KEY',
  GH_MODELS: 'GH_MODELS_TOKEN'
};
for (const flag of Object.keys(ROUTES)) {
  if (process.env[ROUTES[flag]] && process.env[flag] !== '0') process.env[flag] = '1';
}
const hosted = require('./lib/hosted');
const { parseLesson } = require('./lib/lesson-doc');

const ROOT = path.resolve(__dirname, '..');

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fallback;
}
const has = (n) => process.argv.indexOf('--' + n) !== -1;

const LIMIT = parseInt(arg('limit', '0'), 10) || 0;
const APPLY = has('apply');
const REPORT = arg('report', 'data/fact-audit.json');
const PARAS_PER_CALL = parseInt(arg('chunk', '20'), 10) || 20;
// Stop before the job timeout and still publish what was read. The old lane
// wrote its report only after every lesson, so a 90-minute cancellation threw
// away the entire run - which is why the corpus never advanced past one file.
const DEADLINE_MIN = parseInt(process.env.AUDIT_DEADLINE_MIN || '75', 10) || 75;
// A single lesson must not block a worker forever: a hung model call used to
// push the whole job past its timeout, so the run was cancelled BEFORE it could
// publish (the report and the re-queue step never ran). Cap each lesson.
const LESSON_TIMEOUT_MS = Math.max(60000, (parseInt(process.env.AUDIT_LESSON_TIMEOUT_SEC || '150', 10) || 150) * 1000);
const STATE = arg('state', 'data/fact-audit-state.json');
// AUDIT_PRIORITY: an optional regex on the lesson path. Matching lessons are
// audited first (e.g. the space/defence/science pages, which invent the most
// plausible-looking fabricated detail). Everything else still follows.
const PRIORITY = process.env.AUDIT_PRIORITY || '';
const priorityRe = PRIORITY ? new RegExp(PRIORITY, 'i') : null;

function loadJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(path.resolve(ROOT, file), 'utf8')); } catch (e) { return fallback; }
}
function saveJson(file, obj) {
  const p = path.resolve(ROOT, file);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(obj, null, 1) + '\n', 'utf8');
}

function walk(dir, out) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of entries) {
    if (e.name === '.git' || e.name === 'node_modules' || e.name === 'data') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (e.name.endsWith('.html')) out.push(full);
  }
  return out;
}

// Prose only: the body paragraphs, not the contents list, nav, practice block or
// figure labels. Those carry no claims a reader can be misled by.
function lessonParagraphs(html) {
  let body;
  const start = html.indexOf('<div class="lesson-body"');
  if (start !== -1) {
    body = html.slice(start);
    const endMarkers = ['id="practice-qs"', '<!-- lesson-nav -->', 'class="lesson-nav"'];
    for (const m of endMarkers) {
      const i = body.indexOf(m);
      if (i > 0) body = body.slice(0, i);
    }
  } else {
    // Root content pages (legal.html, divinity.html, ...) have no lesson-body;
    // read their prose, minus nav/footer/scripts.
    body = html
      .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
      .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ');
  }
  body = body.replace(/<div class="lesson-toc"[\s\S]*?<\/div>\s*<\/div>/g, '');
  body = body.replace(/<svg[\s\S]*?<\/svg>/g, ' ');
  body = body.replace(/<figcaption[\s\S]*?<\/figcaption>/g, ' ');

  const paras = [];
  const re = /<p[^>]*>([\s\S]*?)<\/p>/g;
  let m;
  while ((m = re.exec(body)) !== null) {
    const text = m[1].replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();
    if (text.length < 120) continue;
    if (/^(this lesson|last updated|source)/i.test(text)) continue;
    paras.push(text);
  }
  return paras;
}

// Deployed pages are the committed file plus the addon section injected at
// deploy time. Those sections were never audited, so a whole class of generated
// prose sat outside the fact check; read them here and audit them with the page.
const addonParagraphsByFile = (() => {
  const byFile = {};
  try {
    const addons = require('./lib/course-addons').load();
    for (const entry of Object.values(addons.keys || {})) {
      if (!entry) continue;
      for (const f of entry.files || []) {
        const rel = String(f).replace(/\\/g, '/');
        (byFile[rel] = byFile[rel] || []).push(String(entry.html || ''));
      }
    }
  } catch { /* no addon store: audit the page alone */ }
  return byFile;
})();

function addonParagraphs(rel) {
  const blocks = addonParagraphsByFile[String(rel).replace(/\\/g, '/')] || [];
  const out = [];
  const re = /<p[^>]*>([\s\S]*?)<\/p>/g;
  for (const block of blocks) {
    let m;
    while ((m = re.exec(block)) !== null) {
      const text = m[1].replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();
      if (text.length >= 120) out.push(text);
    }
  }
  return out;
}

function practiceArray(html) {
  const i = String(html).indexOf('practiceQs');
  if (i < 0) return null;
  const bs = String(html).indexOf('[', i);
  if (bs < 0) return null;
  let d = 0, str = false, esc = false;
  for (let k = bs; k < html.length; k++) {
    const c = html[k];
    if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; }
    if (c === '"') str = true;
    else if (c === '[' || c === '{') d++;
    else if (c === ']' || c === '}') { d--; if (d === 0) return html.slice(bs, k + 1); }
  }
  return null;
}

// The practice block (question, options, answer, explanation) carries claims a
// reader is graded on. Some pages store it as slightly malformed JSON (raw
// quotes from an injected <span>, unquoted keys), and the old JSON.parse-only
// reader silently returned [] for all of them, so a whole class of graded
// claims was never audited. Parse the well-formed ones; for the rest, pull the
// string values out tolerantly. This block is flag-only (nothing is applied to
// it), so a best-effort extraction is safe.
function questionParagraphs(html) {
  const raw = practiceArray(html);
  if (!raw) return [];
  let list = null;
  try { list = JSON.parse(raw); } catch (e) { list = null; }
  if (Array.isArray(list)) {
    const out = [];
    for (const q of list) {
      if (!q || typeof q !== 'object') continue;
      const opts = Array.isArray(q.options) ? q.options.map((o) => String((o && o.t) || o)).join(' / ') : '';
      const marked = Array.isArray(q.options) ? q.options.find((o) => o && o.c) : null;
      const answer = String(q.answer || (marked && marked.t) || '');
      const explain = String(q.fact || q.explanation || q.sol || '');
      const text = ['[practice question] ' + String(q.text || q.question || ''), opts, 'Answer: ' + answer, 'Explanation: ' + explain]
        .filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
      if (text.length >= 80) out.push(text);
    }
    return out;
  }
  // Malformed: extract each JSON string value tolerantly.
  const out = [];
  const unescape = (s) => s.replace(/\\"/g, '"').replace(/\\n/g, ' ').replace(/\\t/g, ' ').replace(/\\\\/g, '\\');
  const reQ = /"(?:text|question)"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  const reS = /"(?:sol|explanation|fact)"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  let m;
  while ((m = reQ.exec(raw)) !== null) { const t = unescape(m[1]).replace(/\s+/g, ' ').trim(); if (t.length >= 20) out.push('[practice question] ' + t); }
  while ((m = reS.exec(raw)) !== null) { const t = unescape(m[1]).replace(/\s+/g, ' ').trim(); if (t.length >= 40) out.push('[practice explanation] ' + t); }
  return out;
}

function extractJson(text) {
  const first = String(text || '').indexOf('{');
  if (first < 0) return null;
  let depth = 0, inStr = false, esc = false;
  for (let i = first; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) { try { return JSON.parse(text.slice(first, i + 1)); } catch (e) { return null; } }
    }
  }
  return null;
}

const SYSTEM = 'You are a rigorous fact-checker for an Indian civil-services exam site whose core promise is truth. ' +
  'You are given numbered paragraphs from one lesson. Find claims a reader could be misled by, in two classes. ' +
  '(1) WRONG: the statement is factually false - wrong dates, wrong attributions, wrong relations between two true ' +
  'facts, wrong article numbers, wrong places, wrong order of events, invented quotes. ' +
  '(2) UNSUPPORTED / INVENTED: the statement asserts a highly specific empirical fact you cannot corroborate and ' +
  'that has the shape of a fabrication. Indian space, defence, security and current-affairs prose is heavily prone ' +
  'to these: named government programmes or missions (an agency + a programme + a year), vehicle/satellite/missile ' +
  'designations (for example "GSAT-6A AIS payload", "HET-1.5"), precise technical specifications (units, energy ' +
  'densities, detection ranges, cold temperatures, data rates), exact statistics, budgets, MoUs, and hackathon or ' +
  'roadmap artefacts. If a sentence states such a specific and you are not confident it is real, flag it. ' +
  'Do not report style, wording, simplification, or things that are genuinely debatable. ' +
  'For class (1) give the exact correction. For class (2), when there is no safe correction, set "correction" to ' +
  '"" and say plainly that the specific is unverified. Prefer flagging a suspicious specific over letting it pass: ' +
  'a false "unsupported" flag costs an editor a minute, but a fabricated fact printed as truth costs the site its ' +
  'credibility. ' +
  'Answer with JSON only: {"problems":[{"n":<paragraph number>,"quote":"<the exact wrong or unverified phrase, ' +
  '<=120 chars>","problem":"<what is wrong or unverifiable>","correction":"<corrected phrase, or empty>",' +
  '"kind":"wrong|unsupported","confidence":"high|medium"}]} If there are none, answer {"problems":[]}.';

// A single detect pass misses errors: the reader found real mistakes (a wrong
// year, an invented specification) that one read of the prose walked past. So
// each lesson is read several times with different sampling and the findings
// are UNIONED before verification - independent reads catch different slips.
// AUDIT_PASSES=1 restores the old single-pass behaviour.
const AUDIT_PASSES = Math.max(1, parseInt(process.env.AUDIT_PASSES || '3', 10) || 3);
function problemKey(p) {
  return String((p && p.quote) || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 140);
}
async function auditParagraphs(paras) {
  const user = paras.map((p, i) => '(' + (i + 1) + ') ' + p).join('\n\n');
  // The default hosted model is a reasoning model: at 2,500 tokens the hidden
  // deliberation consumed the whole budget and every call failed with
  // finish_reason=length, which is why the lane stalled on one lesson. 8,000
  // leaves room for the reasoning plus the small JSON answer.
  const seen = new Map();
  const union = [];
  for (let pass = 0; pass < AUDIT_PASSES; pass++) {
    let problems = [];
    try {
      const text = await hosted.chat(SYSTEM, user, { numPredict: 8000, temperature: pass === 0 ? 0.1 : 0.4 });
      const json = extractJson(text);
      problems = json && Array.isArray(json.problems) ? json.problems : [];
    } catch (e) {
      continue; // one bad pass must not lose the passes that did return
    }
    for (const p of problems) {
      const k = problemKey(p);
      if (!k) continue;
      if (seen.has(k)) { union[seen.get(k)].passes = (union[seen.get(k)].passes || 1) + 1; continue; }
      seen.set(k, union.length);
      p.passes = 1;
      union.push(p);
    }
  }
  return union;
}

// A single model pass is not evidence. It called the Ken-Betwa link
// "Madhya Pradesh only" and told the page it does not involve Uttar Pradesh -
// the project spans both states. Corrections are therefore checked by a second,
// independent call that sees only the quote, the claim and the proposed fix,
// and is told to reject anything it cannot confirm. Unverified claims are
// dropped (and never applied), even when the first pass called them
// high-confidence.
const VERIFY_SYSTEM = 'You are an independent fact-checker for an Indian civil-services exam site. ' +
  'A first reviewer flags each numbered quotation as either WRONG (factually false) or UNSUPPORTED/INVENTED ' +
  '(a suspiciously specific claim - an agency + programme + year, a designation, a precise specification or ' +
  'statistic - that is not corroborated by well-known public record). Judge each on your own knowledge; do not ' +
  'defer to the reviewer. Answer "agree": true when the quotation is clearly wrong, OR when it is an unsupported ' +
  'high-specificity claim you cannot corroborate. Answer "agree": false when the quotation is a well-established ' +
  'fact, when the correction would itself introduce an error, or when the matter is genuinely debatable. ' +
  'A missed error is cheaper than a false correction printed on the site, so be strict about a WRONG verdict; ' +
  'but for an UNSUPPORTED verdict, err toward agreeing when the claim is a specific you cannot confirm. ' +
  'Answer with JSON only: {"verdicts":[{"n":<number>,"agree":true|false,"reason":"<=160 chars",' +
  '"source":"url or official document (required when the only change is a date/year)"}]}';

// Manually verified facts that the model must never "correct" again.
var OVERRIDES = (function () {
  try {
    var j = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'fact-overrides.json'), 'utf8'));
    return Array.isArray(j.protected) ? j.protected : [];
  } catch (e) { return []; }
})();
function isProtected(rel, quote) {
  return OVERRIDES.some(function (o) {
    return o && o.match && ((!o.file || o.file === rel) && String(quote).indexOf(o.match) !== -1);
  });
}
function onlyYearDiff(a, b) {
  var ya = a.match(/\b(19|20)\d{2}\b/g) || [];
  var yb = b.match(/\b(19|20)\d{2}\b/g) || [];
  if (!ya.length || !yb.length || ya.join(',') === yb.join(',')) return false;
  return a.replace(/\b(19|20)\d{2}\b/g, 'Y') === b.replace(/\b(19|20)\d{2}\b/g, 'Y');
}
function onlyNumericDiff(a, b) {
  var na = a.match(/\b\d+(?:[.,]\d+)?%?\b/g) || [];
  var nb = b.match(/\b\d+(?:[.,]\d+)?%?\b/g) || [];
  if (!na.length || !nb.length || na.join(',') === nb.join(',')) return false;
  return a.replace(/\b\d+(?:[.,]\d+)?%?\b/g, 'N') === b.replace(/\b\d+(?:[.,]\d+)?%?\b/g, 'N');
}
function isReversalOrChurn(rel, quote, correction) {
  var list = [];
  try { var store = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'fact-corrections.json'), 'utf8')); list = store.corrections || []; } catch (e) { return false; }
  for (var i = 0; i < list.length; i++) {
    var c = list[i];
    if (!c || c.file !== rel) continue;
    if (c.quote === correction) return true;
    if (c.correction === quote) return true;
  }
  return false;
}

async function verifyProblems(problems, rel) {
  if (!problems.length) return [];
  const list = problems.map(function (p, i) {
    return '(' + (i + 1) + ') QUOTE: ' + String(p.quote || '') +
      '\n    CLAIMED PROBLEM: ' + String(p.problem || '') +
      '\n    PROPOSED CORRECTION: ' + String(p.correction || '');
  }).join('\n\n');
  let json = null;
  try {
    const text = await hosted.chat(VERIFY_SYSTEM, list, { numPredict: 6000, temperature: 0 });
    json = extractJson(text);
  } catch (e) {
    console.error('  verifier failed - dropping ' + problems.length + ' unverified claim(s): ' + e.message);
    return [];
  }
  const verdicts = json && Array.isArray(json.verdicts) ? json.verdicts : [];
  const byNumber = {};
  verdicts.forEach(function (v) {
    if (v && v.n) byNumber[String(v.n)] = v;
  });
  return problems.filter(function (p, i) {
    const v = byNumber[String(i + 1)];
    if (!v || v.agree !== true) {
      if (v) console.log('  [disputed] "' + String(p.quote || '').slice(0, 70) + '" - ' + String(v.reason || 'not confirmed'));
      return false;
    }
    if (isProtected(rel, String(p.quote || ''))) {
      console.log('  [protected] "' + String(p.quote || '').slice(0, 70) + '" - a verified fact, not corrected');
      return false;
    }
    if (onlyNumericDiff(String(p.quote || ''), String(p.correction || '')) && !v.source) {
      console.log('  [year change needs a source] "' + String(p.quote || '').slice(0, 70) + '"');
      return false;
    }
    p.verified = true;
    p.verifierReason = String(v.reason || '').slice(0, 200);
    if (v.source) p.source = String(v.source).slice(0, 200);
    return true;
  });
}

function applyCorrection(file, quote, correction, problem, passes) {
  const html = fs.readFileSync(file, 'utf8');
  if (!quote || !html.includes(quote)) return false;
  // A correction made by the model is marked on the page in green, with the
  // reason on hover, so a reader can see what changed and why. Silently
  // rewriting a lesson would make the site's own text unauditable.
  // Strip any HTML from the reason and the corrected text. The model can return
  // markup (and a quote may already sit inside a model-fix span), which produced
  // NESTED green spans and a title="…<span…" quoting disaster that leaked the
  // correction text onto the page as visible repetition. Keep them plain text.
  const safeTitle = String(problem || 'Corrected after a fact check').replace(/<[^>]*>/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\s+/g, ' ').trim();
  const safeCorrection = String(correction || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!safeCorrection) return false;
  const passN = Math.max(1, Math.min(3, parseInt(passes, 10) || 1));
  const auditStyle = passN >= 2
    ? 'color:#f59e0b;border-bottom:2px solid #f59e0b'
    : 'color:#34d399;border-bottom:1px dotted #34d399';
  const marked = '<span class="model-fix" data-audit-pass="' + passN + '" style="' + auditStyle + '" ' +
    'title="' + safeTitle + '">' + safeCorrection + '</span>';
  let at = -1, from = 0, hit;
  while ((hit = html.indexOf(quote, from)) !== -1) {
    const o = html.lastIndexOf('<span class="model-fix"', hit);
    const c = html.lastIndexOf('</span>', hit);
    if (!(o > c)) { at = hit; break; }
    from = hit + quote.length;
  }
  if (at < 0) return false;
  fs.writeFileSync(file, html.slice(0, at) + marked + html.slice(at + quote.length), 'utf8');
  applyToSource(quote, marked);
  // Source stores still get regenerated: a later expand pass can rebuild the
  // page from a different key and drop the fix (the CLAT static-GK correction
  // did exactly that). Record it for the deploy-time overlay, which rewrites
  // the quote on the final deploy tree whatever the generator did.
  recordCorrection(file, quote, correction, problem, passN);
  return true;
}

function recordCorrection(file, quote, correction, problem, passes) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const store = loadJson('data/fact-corrections.json', { corrections: [] });
  if (!Array.isArray(store.corrections)) store.corrections = [];
  const now = new Date().toISOString();
  const prev = store.corrections.find((c) => c.file === rel && c.quote === quote);
  const passN = Math.max(prev ? (prev.passes || 1) : 1, parseInt(passes, 10) || 1);
  const auditCount = prev ? (prev.auditCount || 1) + 1 : 1;
  store.corrections = store.corrections.filter((c) => !(c.file === rel && c.quote === quote));
  store.corrections.push({
    file: rel,
    quote,
    correction,
    problem: String(problem || '').slice(0, 300),
    passes: passN,
    auditCount,
    firstAudit: prev ? (prev.firstAudit || prev.appliedAt || now) : now,
    lastAudit: now,
    appliedAt: now
  });
  store.updatedAt = now;
  saveJson('data/fact-corrections.json', store);
}

// The page is the output; scripts/course-data.json and course-addons.json are
// the source the expanders regenerate pages from. Editing only the page means
// the very next expand pass silently drops the correction (observed on the
// Mauryan succession fix). Rewrite the same quote in the source stores so the
// corrected sentence survives every rebuild.
function applyToSource(quote, marked) {
  const addonStore = require('./lib/course-addons');
  for (const rel of ['scripts/course-data.json', 'scripts/course-addons']) {
    let doc;
    if (rel === 'scripts/course-addons') {
      doc = addonStore.load();
    } else {
      try { doc = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')); } catch (e) { continue; }
    }
    let touched = 0;
    if (rel === 'scripts/course-addons') {
      for (const key of Object.keys(doc.keys || {})) {
        const entry = doc.keys[key];
        if (!entry || typeof entry.html !== 'string' || !entry.html.includes(quote)) continue;
        entry.html = entry.html.split(quote).join(marked);
        touched++;
      }
    } else {
      for (const key of Object.keys(doc)) {
        if (typeof doc[key] !== 'string' || !doc[key].includes(quote)) continue;
        doc[key] = doc[key].split(quote).join(marked);
        touched++;
      }
    }
    if (touched) {
      if (rel === 'scripts/course-addons') addonStore.save(doc);
      else fs.writeFileSync(path.join(ROOT, rel), JSON.stringify(doc, null, 2) + '\n', 'utf8');
      console.log('  corrected in ' + rel + ' (' + touched + ' entr' + (touched === 1 ? 'y' : 'ies') + ')');
    }
  }
}

async function main() {
  if (!hosted.enabled()) {
    console.error('no model route: set NVIDIA_API_KEY / GROQ_API_KEY / GH_MODELS_TOKEN');
    process.exitCode = 1;
    return;
  }

  let files;
  if (has('file')) files = [path.resolve(arg('file'))];
  else {
    const lessonFiles = walk(ROOT, [])
      .filter((f) => /\/course\/[^/]*\/lesson-[^/]*\.html$/i.test(f.replace(/\\/g, '/')))
      .filter((f) => {
        try { return fs.readFileSync(f, 'utf8').indexOf('<div class="lesson-body"') !== -1; }
        catch (e) { return false; }
      });
    const ROOT_CONTENT = ['legal.html', 'divinity.html', 'science.html', 'polytechnic.html', 'ssc-je.html'];
    const rootFiles = ROOT_CONTENT
      .map((f) => path.join(ROOT, f))
      .filter((f) => fs.existsSync(f))
      .filter((f) => /<p[\s>]/i.test(fs.readFileSync(f, 'utf8')));
    files = lessonFiles.concat(rootFiles);
  }

  // Least-recently-audited first. Without this the lane re-read the same first
  // N files every day, so the rest of the corpus was never reached.
  const state = loadJson(STATE, { lessons: {} });
  if (!state.lessons || typeof state.lessons !== 'object') state.lessons = {};
  const relOf = (f) => path.relative(ROOT, f).replace(/\\/g, '/');
  files.sort((a, b) => {
    const ra = relOf(a), rb = relOf(b);
    if (priorityRe) {
      const pa = priorityRe.test(ra) ? 0 : 1;
      const pb = priorityRe.test(rb) ? 0 : 1;
      if (pa !== pb) return pa - pb;
    }
    const ta = Date.parse(state.lessons[ra] || '') || 0;
    const tb = Date.parse(state.lessons[rb] || '') || 0;
    // A lesson that changed AFTER its last audit goes first: the expanders keep
    // adding sections, and those new claims have never been read. Only then do
    // we rotate through the untouched corpus, oldest audit first.
    let ma = 0, mb = 0;
    try { ma = fs.statSync(a).mtimeMs; } catch (e) {}
    try { mb = fs.statSync(b).mtimeMs; } catch (e) {}
    const ca = ma > ta + 60000 ? 0 : 1;
    const cb = mb > tb + 60000 ? 0 : 1;
    return ca - cb || ta - tb || ra.localeCompare(rb);
  });
  if (LIMIT) files = files.slice(0, LIMIT);

  const results = [];
  let audited = 0, flagged = 0, applied = 0, callsOk = 0, callsFail = 0;
  const startedAt = Date.now();
  let deadlineHit = false;

  function saveReport() {
    saveJson(REPORT, {
      generatedAt: new Date().toISOString(),
      lessonsAudited: audited,
      flagged,
      applied,
      modelCalls: callsOk,
      modelFailures: callsFail,
      deadlineHit,
      problems: results
    });
  }

  // One lesson at a time was ~5-10 minutes (the hosted model reasons before it
  // answers), so a 75-minute run could never cover 60 lessons. Three lessons in
  // flight, with larger paragraph chunks, is the difference between a sweep
  // that finishes over days and one that never leaves the letter 'a'.
  const WORKERS = Math.max(1, Math.min(6, parseInt(process.env.AUDIT_WORKERS || '3', 10) || 3));

  // Stamp corrections that were already on the page as "re-audited" when this
  // file is audited again. Runs synchronously at the start of a lesson's audit,
  // BEFORE any new correction is applied, so freshly-added fixes stay green
  // (first pass) while pre-existing ones turn amber (re-confirmed) and get a new
  // lastAudit date. Idempotent per run; coarse at file granularity.
  function markReaudited(rel, file, html) {
    const store = loadJson('data/fact-corrections.json', { corrections: [] });
    if (!Array.isArray(store.corrections)) return;
    const now = new Date().toISOString();
    let bumped = 0;
    for (const c of store.corrections) {
      if (c.file !== rel || !c.correction) continue;
      if (html.indexOf(c.correction) === -1) continue;
      c.auditCount = (c.auditCount || 1) + 1;
      c.lastAudit = now;
      bumped++;
    }
    if (!bumped) return;
    const green = 'color:#34d399;border-bottom:1px dotted #34d399';
    const amber = 'color:#f59e0b;border-bottom:2px solid #f59e0b';
    const out = html.split(green).join(amber);
    if (out !== html) { try { fs.writeFileSync(file, out, 'utf8'); } catch (e) {} }
    store.updatedAt = now;
    saveJson('data/fact-corrections.json', store);
  }

  async function auditOne(file) {
    const rel = relOf(file);
    let html;
    try { html = fs.readFileSync(file, 'utf8'); } catch (e) { return; }
    try { markReaudited(rel, file, html); } catch (e) {}
    const paras = lessonParagraphs(html).concat(addonParagraphs(rel));
    const qParas = questionParagraphs(html);
    if (!paras.length && !qParas.length) return;

    audited++;
    let lessonCallsOk = 0;

    async function runChunks(list, allowApply) {
      for (let i = 0; i < list.length; i += PARAS_PER_CALL) {
        const chunk = list.slice(i, i + PARAS_PER_CALL);
        let problems = [];
        try {
          problems = await auditParagraphs(chunk);
          callsOk++;
          lessonCallsOk++;
        } catch (e) {
          callsFail++;
          console.error('  ' + rel + ': model call failed - ' + e.message);
          continue;
        }
        // Nothing is published or applied on one model's word alone.
        problems = await verifyProblems(problems, rel);
        for (const p of problems) {
          if (!p || !p.quote) continue;
          flagged++;
          const record = {
            file: rel,
            quote: String(p.quote).slice(0, 200),
            problem: String(p.problem || '').slice(0, 300),
            correction: String(p.correction || '').slice(0, 200),
            kind: p.kind === 'unsupported' ? 'unsupported' : 'wrong',
            confidence: p.confidence === 'high' ? 'high' : 'medium',
            passes: p.passes || 1,
            verified: true,
            verifierReason: p.verifierReason || ''
          };
          const numericOnly = onlyNumericDiff(record.quote, record.correction);
          if (numericOnly) {
            record.applied = false;
            record.verifierReason = (record.verifierReason ? record.verifierReason + ' ' : '') + 'Numeric/year-only change requires human review; not auto-applied.';
          } else if (isReversalOrChurn(rel, record.quote, record.correction)) {
            record.applied = false;
            record.verifierReason = (record.verifierReason ? record.verifierReason + ' ' : '') + 'Would reverse or churn an earlier correction; needs human review.';
          } else if (APPLY && allowApply && record.confidence === 'high' && record.correction) {
            record.applied = applyCorrection(file, record.quote, record.correction, record.problem, record.passes);
            if (record.applied) applied++;
          }
          results.push(record);
          console.log('  [' + record.confidence + '] ' + rel + '\n      "' + record.quote +
            '"\n      -> ' + record.problem + '\n      fix: ' + record.correction + (record.applied ? '  (applied)' : ''));
        }
      }
    }

    await runChunks(paras, true);
    // Question text and explanations are graded claims, but they live in a JS
    // array: flag them for a human/agent fix instead of rewriting into it.
    if (qParas.length) await runChunks(qParas, false);
    // Mark this lesson done and publish immediately, so a cancellation keeps it.
    state.lessons[rel] = new Date().toISOString();
    // Record the exact prose version that was audited, and whether it is clean,
    // so downstream lanes (lecture video) can require an audit that matches the
    // current content instead of trusting a bare timestamp.
    try {
      if (!state.hashes || typeof state.hashes !== 'object') state.hashes = {};
      if (!state.clean || typeof state.clean !== 'object') state.clean = {};
      const fresh = fs.readFileSync(file, 'utf8');
      const doc = parseLesson(fresh, { rel });
      state.hashes[rel] = doc.proseHash;
      // A lesson is only "clean" if the model actually answered for it and no
      // problem was left unresolved. Zero successful calls means "not checked",
      // never "clean" -- previously a run whose calls all failed still stamped
      // the lesson clean, and one clean pass was treated as proof. Record the
      // pass counts so a single pass is visible as evidence, not a guarantee.
      const isClean = lessonCallsOk > 0 && !results.some((r) => r.file === rel && !r.applied);
      state.clean[rel] = isClean;
      if (!state.passes || typeof state.passes !== 'object') state.passes = {};
      if (!state.cleanPasses || typeof state.cleanPasses !== 'object') state.cleanPasses = {};
      state.passes[rel] = (state.passes[rel] || 0) + 1;
      state.cleanPasses[rel] = (state.cleanPasses[rel] || 0) + (isClean ? 1 : 0);
      if (lessonCallsOk === 0) console.error('  ' + rel + ': no successful model call -- NOT marked clean');
    } catch (e) { console.error('  ' + rel + ': could not record audit hash - ' + e.message); }
    saveJson(STATE, state);
    saveReport();
  }

  let next = 0;
  async function worker() {
    while (next < files.length) {
      if ((Date.now() - startedAt) / 60000 > DEADLINE_MIN) {
        if (!deadlineHit) {
          deadlineHit = true;
          console.log('\ndeadline ' + DEADLINE_MIN + 'min reached - publishing what was read; the next run continues from here');
        }
        return;
      }
      const file = files[next++];
      try {
        await Promise.race([
          auditOne(file),
          new Promise(function (_, rej) { setTimeout(function () { rej(new Error('lesson timeout after ' + (LESSON_TIMEOUT_MS / 1000) + 's')); }, LESSON_TIMEOUT_MS); })
        ]);
      } catch (e) {
        console.error('  ' + file + ': ' + e.message);
      }
    }
  }

  await Promise.all(Array.from({ length: WORKERS }, worker));

  saveReport();
  console.log('\naudited ' + audited + ' lesson(s): ' + flagged + ' claim(s) flagged, ' + applied + ' applied, ' +
    callsOk + ' call(s) ok, ' + callsFail + ' failed');
  console.log('report: ' + REPORT + (deadlineHit ? ' (deadline stop)' : ''));
  // Every route failing is not a clean audit; make the daily run visibly red
  // instead of publishing a report that only means "the model was unreachable".
  if (audited > 0 && callsOk === 0) {
    console.error('FAIL every model call failed - check the hosted route before trusting this report');
    process.exitCode = 1;
  }
  // Abandoned model calls (from the per-lesson timeout) keep the event loop
  // alive, so the process used to hang until the 65-minute step timeout. The
  // report and state are already saved, so exit now.
  process.exit(process.exitCode || 0);
}

main().catch((e) => { console.error('FAIL ' + e.message); process.exitCode = 1; });