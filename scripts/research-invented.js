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
// Prune previously-stored entries that are actually known techniques (copies).
const KNOWN_TECH = /vedic|japanese|line multipl|lattice|successive discount|cross-?multipl|unit ?digit|cyclicit|quadratic difference|synthetic division|alligation|rule of three|bodmas|trachtenberg|abacus|casting out nines/i;
let _pruned = 0;
for (const _k of Object.keys(store.methods)) {
  const _v = store.methods[_k] || {};
  const _blob = (String(_v.name || '') + ' ' + String(_v.shortcut || '') + ' ' + (_v.steps || []).join(' ')).toLowerCase();
  if (KNOWN_TECH.test(_blob)) { delete store.methods[_k]; _pruned++; }
}
if (_pruned) console.log('pruned ' + _pruned + ' known-method entr(y/ies) from the store');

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

const SYSTEM = 'You are an inventing mathematician for an Indian exam site. Given an MCQ, its options and the correct answer, INVENT a brand-new method that comes from SEEING the problem, not from a formula. ' +
  'WORK VISUALLY FIRST: before any numbers, describe the picture you draw in your head — the figure, the parts you break it into, what cancels, what stays. Break the problem into simple visual pieces the way one splits a triangle to find its area, or drops a height to turn a slanted distance into a right angle. The steps must refer to that picture. ' +
  'HARD RULES: (1) Do NOT use, restate, or rename any known/named technique or formula — no Vedic maths, no lattice/line multiplication, no successive-discount, no cross-multiplication, no unit-digit cyclicity, no "quadratic difference", and do NOT write the standard formula for the topic. If the only route is a known formula, STOP and find the visual angle. ' +
  '(2) The method must exploit the SPECIFIC numbers/options in THIS question. (3) Coin a new name. (4) Reach the answer in 2-4 short steps. ' +
  '(5) Give a "visual": a short line describing the figure to draw, OR an inline <svg> (viewBox 0 0 200 140) if a diagram genuinely helps — simple lines/shapes, dark strokes on a light box. ' +
  'Also give a "shortcut": one line (<=120 chars). Reply JSON only: ' +
  '{"name":"3-5 words you coined","seconds":10,"shortcut":"<=120 chars","visual":"figure description or <svg>","steps":["step 1","step 2","step 3"],"novel":"why this is not a known method"}.';
const VERIFY = 'You are an independent verifier. Given the question, the options, the correct answer and a proposed method, ' +
  'does the method actually reach the correct answer, with no wrong step? Reply JSON only: {"ok":true|false,"reason":"<=160 chars"}';

(async function main() {
  if (!hosted.enabled()) { console.error('no model route configured'); process.exitCode = 1; return; }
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
          out.push({ stem: q.text, answer: correct.text, options: (q.options || []).map((o) => o.text), section: f.replace(/\.json$/, ''), topic: q.section || '', difficulty: '' });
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
          if (text && ans && opts.length >= 2) out.push({ stem: text, answer: ans, options: opts, section: q.section || 'paper', topic: q.section || '', difficulty: '' });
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
      for (const q of inv) { if (q.q && q.a && Array.isArray(q.opts) && q.opts.length >= 2) out.push({ stem: q.q, answer: q.a, options: q.opts, section: q.section || 'lesson', topic: q.section || '', difficulty: '' }); }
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
            if (ans && String(ans).trim()) out.push({ stem: text, answer: String(ans), options: os, section: o.subject || o.category || 'bank', topic: o.topic || '', difficulty: '' });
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
      m = extractJson(await hosted.chat(SYSTEM, user, { numPredict: 5000, temperature: 0.3, timeoutMs: 120000 }));
    } catch (e) { console.log('  propose failed: ' + e.message); continue; }
    if (!m || !m.name || !Array.isArray(m.steps) || m.steps.length < 2) continue;
    const steps = m.steps.map(clean).filter(Boolean).slice(0, 6);
    if (steps.length < 2) continue;
    let ok = false;
    try {
      const v = extractJson(await hosted.chat(VERIFY, user + '\n\nPROPOSED METHOD (' + m.name + '):\n' + steps.map((s, i) => (i + 1) + '. ' + s).join('\n'), { numPredict: 4000, temperature: 0, timeoutMs: 90000 }));
      ok = !!(v && v.ok === true);
    } catch (e) { console.log('  verify failed: ' + e.message); continue; }
    if (!ok) { console.log('  method rejected for: ' + q.stem.slice(0, 60)); continue; }
    // Novelty gate: reject anything that is a renamed known technique.
    const KNOWN = /vedic|japanese|line multipl|lattice|successive discount|cross-?multipl|unit ?digit|cyclicit|quadratic difference|synthetic division|alligation|rule of three|bodmas|trachtenberg|abacus|casting out nines/i;
    const nov = (String(m.name || '') + ' ' + String(m.shortcut || '') + ' ' + (m.steps || []).join(' ')).toLowerCase();
    if (KNOWN.test(nov)) { console.log('  rejected (known method): ' + String(m.name || '').slice(0, 50)); continue; }
    store.methods[keyOf(q.stem)] = {
      name: clean(m.name).slice(0, 80),
      seconds: parseInt(m.seconds, 10) || 10,
      shortcut: clean(m.shortcut || '').slice(0, 140),
      visual: String(m.visual || '').slice(0, 600),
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