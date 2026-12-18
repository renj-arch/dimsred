#!/usr/bin/env node
/**
 * research-invented.js — an original method for each freshly invented question.
 *
 * The papers show a "Research Team" method under the solution. Invented
 * questions served by mental.html (Grand Slam, topic drills) had only the
 * standard solution. This lane writes a second, independent route to the same
 * answer and an independent verifier must confirm it reaches the key.
 *
 * Output: data/research-invented.json, keyed by the normalised question text so
 * the browser can attach it without a paper slug.
 *
 *   node scripts/research-invented.js
 *   RESEARCH_INVENT_COUNT=20 node scripts/research-invented.js
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROUTES = { NVAPI: 'NVIDIA_API_KEY', GROQ: 'GROQ_API_KEY', OPENROUTER: 'OPENROUTER_API_KEY', GH_MODELS: 'GH_MODELS_TOKEN' };
for (const flag of Object.keys(ROUTES)) {
  if (process.env[ROUTES[flag]] && process.env[flag] !== '0') process.env[flag] = '1';
}
const hosted = require('./lib/hosted');

const ROOT = path.resolve(__dirname, '..');
const POOL = path.join(ROOT, 'data', 'invented', 'questions.json');
const OUT = path.join(ROOT, 'data', 'research-invented.json');
const COUNT = parseInt(process.env.RESEARCH_INVENT_COUNT || '12', 10) || 12;
const DEADLINE_MIN = parseInt(process.env.RESEARCH_INVENT_DEADLINE_MIN || '25', 10) || 25;
const MAX = parseInt(process.env.RESEARCH_INVENT_MAX || '3000', 10) || 3000;

const keyOf = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 160);
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

function load(p, fb) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fb; } }
function save() {
  store.updatedAt = new Date().toISOString();
  fs.writeFileSync(OUT, JSON.stringify(store, null, 1) + '\n', 'utf8');
}

const store = load(OUT, { updatedAt: null, note: 'Original alternative methods for invented questions. Each is checked against the key by an independent call.', methods: {} });
if (!store.methods || typeof store.methods !== 'object') store.methods = {};

function extractJson(text) {
  const i = String(text || '').indexOf('{');
  if (i < 0) return null;
  let depth = 0, inStr = false, esc = false;
  for (let j = i; j < text.length; j++) {
    const c = text[j];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) { try { return JSON.parse(text.slice(i, j + 1)); } catch (e) { return null; } } }
  }
  return null;
}

const SYSTEM = 'You are writing the tightest VALID shortcut for an exam question. The reader ALREADY knows the standard route, so do NOT coin a brand name or relabel the textbook steps. ' +
  'Your job: find the shortest identity or recognition rule that provably reaches the exact answer, or state that none exists. ' +
  'HARD RULES: (1) If the shortest route is the standard route, you MUST reply noShortcut \u2014 never restate the standard solution in different words. ' +
  '(2) A shortcut must be genuinely shorter (fewer steps/operations). ' +
  '(3) Every step must be checkable arithmetic or a named identity. ' +
  '(4) SELF-CHECK: run the shortcut on the question and confirm it reaches the EXACT correct answer; if not, reply noShortcut. ' +
  'Reply JSON only, one of: ' +
  '{"shortcut":true,"name":"<=5 words, descriptive","shortcut":"one line <=120 chars","steps":["step 1","step 2"],"why":"why it is valid (<=160 chars)","faster":"standard: N steps / ~Ms; this: K steps / ~Ls","seconds":10} ' +
  'or {"noShortcut":true,"proof":"why no shortcut exists for this class (<=200 chars)","why":"the structural reason (<=160 chars)","seconds":10}';
const VERIFY = 'You are an independent verifier. Given the question, the options, the correct answer and a proposed shortcut, ' +
  'does the shortcut actually reach the correct answer with no wrong step, AND is it genuinely shorter than the standard route rather than the standard solution renamed? ' +
  'Reply JSON only: {"ok":true|false,"reason":"<=160 chars"}';

// Content-word Jaccard: catches a "shortcut" that is just the published
// solution reworded. Kept conservative so a real shortcut is not rejected.
const STOP = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'from', 'then', 'than', 'into', 'are', 'was', 'were', 'has', 'have', 'not', 'but', 'you', 'your', 'its', 'his', 'her', 'their', 'they', 'them', 'can', 'will', 'would', 'should', 'which', 'when', 'where', 'what', 'how', 'why', 'who', 'also', 'each', 'both', 'such', 'only', 'more', 'most', 'less', 'very', 'just', 'used', 'using', 'use', 'given', 'find', 'value', 'answer', 'option', 'options', 'correct', 'question']);
function contentTokens(s) {
  const out = new Set();
  for (const w of String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(/\s+/)) {
    if (w.length > 2 && !STOP.has(w)) out.add(w);
  }
  return out;
}
function jaccard(a, b) {
  const A = contentTokens(a), B = contentTokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}
const REBRAND_JACCARD = parseFloat(process.env.REBRAND_JACCARD || '0.72') || 0.72;

(async function main() {
  if (!hosted.enabled()) { console.error('no model route configured'); process.exitCode = 1; return; }
  // Hard watchdog: a slow model call can stall past the deadline; never let the
  // job hang. Save and exit cleanly a couple of minutes after the deadline.
  setTimeout(function () {
    try { save(); } catch (e) {}
    console.log('research-invented: hard deadline — exiting');
    process.exit(0);
  }, (DEADLINE_MIN + 2) * 60000).unref();
  const pool = (function () {
  const inv = load(POOL, { questions: [] }).questions || [];
  // Course-lesson questions are served in current-affairs too; they had only
  // the standard working, so the Research Team method was missing exactly where
  // a student answers most questions. Include them in the same store.
  const course = load(path.join(ROOT, 'data', 'course-questions.json'), { questions: [] }).questions || [];
  const all = inv.concat(course.map((q) => ({
    stem: q.q,
    answer: q.a,
    options: q.opts,
    solution: q.solution || '',
    section: q._exam || 'course',
    topic: q.subject || '',
    difficulty: ''
  }))).concat((function () {
    // The exam question banks back the mock tests and papers; include them so
    // the Research Team and the quick trick appear where students sit papers.
    const out = [];
    try {
      const dir = path.join(ROOT, 'question-bank');
      for (const f of fs.readdirSync(dir)) {
        if (!/\.json$/.test(f) || /-meta\.json$/.test(f)) continue;
        const b = load(path.join(dir, f), { questions: [] });
        for (const q of (b.questions || [])) {
          const correct = (q.options || []).filter((o) => o && o.correct === true)[0];
          if (!correct || !q.text) continue;
          out.push({ stem: q.text, answer: correct.text, options: (q.options || []).map((o) => o.text), solution: q.solution || '', section: f.replace(/\.json$/, ''), topic: q.section || '', difficulty: '' });
        }
      }
    } catch (e) { /* no bank checkout */ }
    return out;
  })()).concat((function () {
    // Generated mock papers (papers-data/*.json) — the /mock-test runner. Include
    // them so the Research Team method appears on paper questions too.
    const out = [];
    try {
      const dir = path.join(ROOT, 'papers-data');
      for (const f of fs.readdirSync(dir)) {
        if (!/\.json$/.test(f)) continue;
        const d = load(path.join(dir, f), null);
        const arr = Array.isArray(d) ? d : ((d && d.questions) || []);
        for (const q of arr) {
          const text = q.text || q.question || q.q;
          const opts = (q.options || []).map((o) => (typeof o === 'string' ? o : (o && (o.text || o.t || o.label)) || ''));
          let ans = q.answer;
          if (Array.isArray(q.options)) { const c = q.options.findIndex((o) => o && o.correct === true); if (c >= 0) ans = opts[c]; }
          if (q.correct != null) ans = opts[q.correct];
          if (typeof q.answer === 'number') ans = opts[q.answer];
          if (text && ans && opts.length >= 2) out.push({ stem: text, answer: ans, options: opts, solution: q.solution || '', section: q.section || 'paper', topic: q.section || '', difficulty: '' });
        }
      }
    } catch (e) { /* no papers checkout */ }
    return out;
  })()).concat((function () {
    // Lesson-invented questions (any subject) — include so quant/reasoning/
    // english questions written from lessons get a method too.
    const out = [];
    try {
      const inv = load(path.join(ROOT, 'data', 'lesson-invented.json'), { questions: [] }).questions || [];
      for (const q of inv) { if (q.q && q.a && Array.isArray(q.opts) && q.opts.length >= 2) out.push({ stem: q.q, answer: q.a, options: q.opts, solution: q.solution || '', section: q.section || 'lesson', topic: q.section || '', difficulty: '' }); }
    } catch (e) {}
    return out;
  })()).concat((function () {
    // EVERY other question bank under data/questions and data/topics — topic
    // banks, curated, rewritten, topics/*.json, the CA store — so Quant /
    // Reasoning / English / Math questions get a method wherever they live.
    // Size-guarded; deduped downstream by normalised stem.
    const out = [];
    const SKIP = /archive|search-index|ask-index|papers\.json|-meta\.json$/i;
    function walk(dir, depth) {
      if (depth > 3) return;
      let es; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
      for (const e of es) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) { walk(full, depth + 1); continue; }
        if (!/\.json$/.test(e.name) || SKIP.test(e.name)) continue;
        try { if (fs.statSync(full).size > 25000000) continue; } catch (x) { continue; }
        let d; try { d = JSON.parse(fs.readFileSync(full, 'utf8').replace(/^\uFEFF/, '')); } catch (x) { continue; }
        const stack = [d];
        while (stack.length) {
          const o = stack.pop();
          if (Array.isArray(o)) { for (const x of o) stack.push(x); continue; }
          if (!o || typeof o !== 'object') continue;
          const text = o.text || o.question || o.q;
          const opts = Array.isArray(o.options) ? o.options : (Array.isArray(o.opts) ? o.opts : null);
          if (text && opts && opts.length >= 2) {
            const os = opts.map((x) => (typeof x === 'string' ? x : (x && (x.text || x.t || x.label)) || ''));
            let ans = o.answer; if (o.a != null) ans = o.a;
            if (Array.isArray(o.options)) { const c = o.options.findIndex((x) => x && x.correct === true); if (c >= 0) ans = os[c]; }
            if (o.correct != null) ans = os[o.correct];
            if (typeof o.answer === 'number') ans = os[o.answer];
            if (ans && String(ans).trim()) out.push({ stem: text, answer: String(ans), options: os, solution: o.solution || '', section: o.subject || o.category || 'bank', topic: o.topic || '', difficulty: '' });
          }
          for (const k of Object.keys(o)) if (o[k] && typeof o[k] === 'object') stack.push(o[k]);
        }
      }
    }
    walk(path.join(ROOT, 'data', 'questions'), 0);
    walk(path.join(ROOT, 'data', 'topics'), 0);
    return out;
  })());
  const seen = new Set();
  return all.filter((q) => {
    if (!q || !q.stem || !q.answer) return false;
    const k = keyOf(q.stem);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
})();
  const todo = pool.filter((q) => q && q.stem && q.answer && q.options && q.options.length >= 4 && !store.methods[keyOf(q.stem)]);
  console.log('pool ' + pool.length + ', already researched ' + Object.keys(store.methods).length + ', to do ' + todo.length);
  const startedAt = Date.now();
  let done = 0;
  for (const q of todo) {
    if (done >= COUNT) break;
    if ((Date.now() - startedAt) / 60000 > DEADLINE_MIN) { console.log('deadline reached'); break; }
    const opts = q.options.map((o, i) => (i + 1) + '. ' + (typeof o === 'string' ? o : o.text));
    const user = 'QUESTION: ' + q.stem + '\n\nOPTIONS:\n' + opts.join('\n') + '\n\nCORRECT ANSWER: ' + q.answer;
    let m;
    try {
      m = extractJson(await hosted.chat(SYSTEM, user, { numPredict: 5000, temperature: 0.3, timeoutMs: 60000 }));
    } catch (e) { console.log('  propose failed: ' + e.message); continue; }
    if (!m) continue;
    // A falsified claim of "no shortcut" is a result, not a failure.
    if (m.noShortcut === true && m.proof) {
      store.methods[keyOf(q.stem)] = {
        name: 'No shortcut exists',
        status: 'no_shortcut',
        seconds: parseInt(m.seconds, 10) || 10,
        shortcut: clean(m.proof).slice(0, 220),
        steps: [clean(m.why || '')].filter(Boolean),
        answer: String(q.answer),
        verified: false,
        generatedAt: new Date().toISOString(),
        model: 'hosted'
      };
      done++;
      save();
      console.log('  ~ no shortcut: ' + q.stem.slice(0, 60));
      continue;
    }
    if (!m.name || !Array.isArray(m.steps) || m.steps.length < 2) continue;
    const steps = m.steps.map(clean).filter(Boolean).slice(0, 6);
    if (steps.length < 2) continue;
    // Rebrand guard: a reworded published solution is not a shortcut.
    if (q.solution && jaccard([m.name, m.shortcut, steps.join(' ')].join(' '), q.solution) >= REBRAND_JACCARD) {
      console.log('  rebrand rejected (overlaps published solution) for: ' + q.stem.slice(0, 60));
      continue;
    }
    let ok = false;
    try {
      const v = extractJson(await hosted.chat(VERIFY, user + '\n\nPROPOSED SHORTCUT (' + m.name + '):\n' + steps.map((s, i) => (i + 1) + '. ' + s).join('\n') + (q.solution ? '\n\nSTANDARD SOLUTION:\n' + q.solution : ''), { numPredict: 4000, temperature: 0, timeoutMs: 90000 }));
      ok = !!(v && v.ok === true);
    } catch (e) { console.log('  verify failed: ' + e.message); continue; }
    if (!ok) { console.log('  method rejected for: ' + q.stem.slice(0, 60)); continue; }
    store.methods[keyOf(q.stem)] = {
      status: 'verified',
      why: clean(m.why || '').slice(0, 200),
      name: clean(m.name).slice(0, 80),
      seconds: parseInt(m.seconds, 10) || 10,
      shortcut: clean(m.shortcut || '').slice(0, 140),
      visual: String(m.visual || '').slice(0, 600),
      faster: clean(m.faster || '').slice(0, 180),
      novel: clean(m.novel || '').slice(0, 200),
      steps,
      answer: String(q.answer),
      verified: true,
      generatedAt: new Date().toISOString(),
      model: 'hosted'
    };
    done++;
    save();
    console.log('  + ' + clean(m.name) + ' :: ' + q.stem.slice(0, 60));
  }
  // Keep the store bounded.
  const keys = Object.keys(store.methods);
  if (keys.length > MAX) {
    for (const k of keys.slice(0, keys.length - MAX)) delete store.methods[k];
  }
  save();
  console.log('added ' + done + '; store now ' + Object.keys(store.methods).length);
})().catch((e) => { console.error('FAIL ' + e.message); process.exitCode = 1; });