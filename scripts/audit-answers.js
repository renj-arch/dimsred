#!/usr/bin/env node
/*
 * audit-answers.js - catch wrong answer keys.
 *
 * A model writes the CA / lesson questions AND their key, so a plausible but
 * wrong key can ship. This lane re-asks the model to solve each question
 * independently (it is NOT shown the stored key) and flags every disagreement
 * for human/model review. It is advisory: it writes data/answer-audit.json and
 * never edits the bank itself.
 *
 *   node scripts/audit-answers.js [--source quiz|lesson|both] [--limit 60]
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROUTES = { NVAPI: 'NVIDIA_API_KEY', GROQ: 'GROQ_API_KEY', OPENROUTER: 'OPENROUTER_API_KEY', GH_MODELS: 'GH_MODELS_TOKEN', GEMINI: 'GEMINI_API_KEY', TOKENROUTER: 'TOKENROUTER_API_KEY', FASTROUTER: 'FASTROUTER_API_KEY' };
for (const f of Object.keys(ROUTES)) if (process.env[ROUTES[f]] && process.env[f] !== '0') process.env[f] = '1';
const hosted = require('./lib/hosted');

const ROOT = path.resolve(__dirname, '..');
const QUIZ = path.join(ROOT, 'data', 'current-affairs-quiz.json');
const LESSON = path.join(ROOT, 'data', 'lesson-invented.json');
const PAPERS_DIR = path.join(ROOT, 'papers-data');
const OUT = path.join(ROOT, 'data', 'answer-audit.json');

function arg(name, fb) { const i = process.argv.indexOf('--' + name); return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fb; }
const SOURCE = String(arg('source', 'both'));
const LIMIT = Math.max(1, parseInt(arg('limit', '60'), 10) || 60);
const BATCH = Math.max(1, parseInt(arg('batch', '6'), 10) || 6);
const CALL_MS = 240000;

const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const hash = (s) => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 16);
const readJson = (p, fb) => { try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { return fb; } };
function withTimeout(p, ms, label) { return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout:' + label)), ms))]); }
function extractJson(text) {
  const s = String(text || ''); const i = s.indexOf('{'); if (i < 0) return null; let d = 0, str = false, esc = false;
  for (let j = i; j < s.length; j++) { const c = s[j]; if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; } if (c === '"') str = true; else if (c === '{') d++; else if (c === '}') { d--; if (!d) { try { return JSON.parse(s.slice(i, j + 1)); } catch (e) { return null; } } } }
  return null;
}

function letterOf(q) {
  const opts = (q.options || []).map(String);
  const ans = String(q.answer == null ? '' : q.answer).trim();
  let idx = opts.indexOf(ans);
  if (idx < 0) idx = opts.findIndex((o) => o.trim().toLowerCase() === ans.toLowerCase());
  return idx >= 0 ? 'ABCD'.charAt(idx) : '';
}

async function solve(batch) {
  const user = batch.map((q, i) => {
    const opts = (q.options || []).map((o, j) => 'ABCD'.charAt(j) + ') ' + clean(o)).join('\n   ');
    return (i + 1) + '. ' + clean(q.q) + '\n   ' + opts;
  }).join('\n\n');
  const system = 'You are an expert examiner for Indian competitive exams. For each numbered multiple-choice question, choose the single correct option. Work it out yourself; do not assume any option is correct because it is listed. Reply with JSON only: {"answers":[{"n":<number>,"answer":"A|B|C|D","why":"one line"}]}.';
  const text = await withTimeout(hosted.chat(system, user, { numPredict: 3000, temperature: 0 }), CALL_MS, 'audit');
  return extractJson(text);
}

async function main() {
  if (!hosted.enabled()) { console.error('no model route configured'); process.exitCode = 1; return; }
  const items = [];
  if (SOURCE === 'quiz' || SOURCE === 'both') {
    const d = readJson(QUIZ, { questions: [] });
    for (const q of (d.questions || [])) if (q.question && Array.isArray(q.options) && q.options.length >= 3 && q.answer != null) items.push({ src: 'quiz', q: clean(q.question), options: q.options.map(clean), answer: q.answer });
  }
  if (SOURCE === 'lesson' || SOURCE === 'both') {
    const d = readJson(LESSON, { questions: [] });
    for (const q of (d.questions || [])) if (q.q && Array.isArray(q.opts) && q.opts.length >= 3 && q.a != null) items.push({ src: 'lesson', q: clean(q.q), options: q.opts.map(clean), answer: q.a });
  }
  // Mock-test papers (papers-data/*.json) — the /mock-test runner. Audit these
  // too so a wrong key in a generated paper is caught, not just the CA quiz.
  if (SOURCE === 'paper' || SOURCE === 'both' || SOURCE === 'all') {
    try {
      const files = fs.readdirSync(PAPERS_DIR).filter((f) => /\.json$/.test(f)).sort().slice(-60);
      for (const f of files) {
        const d = readJson(path.join(PAPERS_DIR, f), null); if (!d) continue;
        const arr = Array.isArray(d) ? d : (d.questions || []);
        for (const q of arr) {
          const text = q.text || q.question || q.q;
          const opts = (q.options || []).map(function (o) { return typeof o === 'string' ? o : (o && (o.text || o.t || o.label)) || ''; });
          let ans = q.answer;
          if (Array.isArray(q.options)) { const ci = q.options.findIndex(function (o) { return o && o.correct === true; }); if (ci >= 0) ans = opts[ci]; }
          if (q.correct != null) ans = opts[q.correct];
          if (typeof q.answer === 'number') ans = opts[q.answer];
          if (text && opts.length >= 3 && ans != null) items.push({ src: 'paper', q: clean(text), options: opts.map(clean), answer: ans });
        }
      }
    } catch (e) {}
  }
  if (!items.length) { console.error('no questions to audit'); process.exitCode = 1; return; }

  // Sample deterministically across the pool (spread, not just the newest).
  const step = Math.max(1, Math.floor(items.length / LIMIT));
  const sample = [];
  for (let i = 0; i < items.length && sample.length < LIMIT; i += step) sample.push(items[i]);

  let checked = 0, agree = 0; const flagged = [];
  for (let s = 0; s < sample.length; s += BATCH) {
    const batch = sample.slice(s, s + BATCH);
    let res;
    try { res = await solve(batch); } catch (e) { console.error('model failed: ' + e.message); continue; }
    const answers = (res && Array.isArray(res.answers)) ? res.answers : [];
    for (const a of answers) {
      const n = Number(a && a.n); if (!(n >= 1 && n <= batch.length)) continue;
      const q = batch[n - 1];
      const stored = letterOf({ options: q.options, answer: q.answer });
      const model = String(a.answer || '').trim().toUpperCase().charAt(0);
      if (!'ABCD'.includes(model) || !stored) continue;
      checked++;
      if (model === stored) agree++;
      else flagged.push({ id: hash(q.src + '|' + q.q), source: q.src, question: q.q.slice(0, 200), options: q.options, stored, storedText: q.answer, model, why: clean(a.why).slice(0, 200) });
    }
  }

  const report = { generatedAt: new Date().toISOString(), checked, agree, disagree: flagged.length, accuracy: checked ? Math.round((agree / checked) * 100) : 0, flagged };
  fs.writeFileSync(OUT, JSON.stringify(report, null, 1) + '\n');
  console.log('answer-audit: checked ' + checked + ', agree ' + agree + ', disagree ' + flagged.length + ' (' + report.accuracy + '% agreement)');
  flagged.slice(0, 10).forEach((f) => console.log('  FLAG ' + f.stored + '->' + f.model + '  ' + f.question.slice(0, 80)));
  console.log('LANE_DONE=' + checked);
}

main().catch((e) => { console.error('FAIL ' + (e && e.message)); process.exitCode = 1; });