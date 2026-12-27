#!/usr/bin/env node
/*
 * build-speed-methods.js - a 10-second method for questions that only have the
 * conventional one.
 *
 * The Research Team page sorts methods by seconds, so a "solve it term by term"
 * write-up labelled 3s wins the slot even though it cannot be done in 3
 * seconds. Under exam pressure the useful method is different: estimate a bound,
 * then eliminate options against it. This asks the model for exactly that and
 * rejects anything that is really the long method in disguise.
 *
 *   node scripts/build-speed-methods.js --max 10
 *   node scripts/build-speed-methods.js --max 40 --force
 *
 * Writes into data/research-solutions.json (kind: "speed", seconds: 12) and
 * leaves every existing method untouched.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FILE = path.join(ROOT, 'data', 'research-solutions.json');
const MAX = Math.max(1, parseInt(arg('max', '10'), 10) || 10);
const DEADLINE_MIN = Math.max(1, parseInt(process.env.SPEED_TIP_DEADLINE_MIN || '25', 10) || 25);
const FORCE = process.argv.includes('--force');

const SIGNAL = /estimat|approx|round|eliminat|rule out|rules out|bound|magnitude|weighted|symmetr|unit|ratio|reverse|plug|shortcut|ballpark|sanity/i;

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return fallback;
  const next = process.argv[i + 1];
  return next && !next.startsWith('--') ? next : true;
}

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

function words(s) { return String(s || '').trim().split(/\s+/).filter(Boolean).length; }

function isQuant(e) {
  return /quant|numer|math|arithmetic|reasoning|data interpret/i.test(String(e.section || '') + ' ' + String(e.exam || ''));
}

function hasSpeed(e) {
  return (e.methods || []).some((m) => String(m.kind || '') === 'speed');
}

/* A conventional write-up is long and arithmetic-heavy; a real shortcut is short
   and reasons about the options. */
function looksConventional(m) {
  const steps = m.steps || [];
  const total = steps.reduce((n, s) => n + words(s), 0);
  return steps.length >= 4 || total > 70;
}

function prompt(e) {
  const opts = (e.options || []).map((o, i) => (String.fromCharCode(65 + i)) + ') ' + (typeof o === 'string' ? o : (o && (o.t || o.text)) || '')).join('\n');
  return [
    'Question: ' + e.question,
    opts ? 'Options:\n' + opts : '',
    'The answer key says: ' + (e.answer || ''),
    '',
    'Write a method a candidate can actually use in 10-15 seconds under exam pressure.',
    'It must NOT restate the full calculation. Instead:',
    '1. Estimate or bound the answer (weighted average, order of magnitude, units, symmetry, a reverse check).',
    '2. State exactly which options that estimate rules out.',
    '3. Finish by confirming the remaining option.',
    '3 to 5 steps, each at most 20 words.',
    'Return JSON only: {"name":"...","idea":"...","steps":["...","..."]}',
  ].filter(Boolean).join('\n');
}

function validate(obj) {
  const problems = [];
  const steps = Array.isArray(obj && obj.steps) ? obj.steps : [];
  if (steps.length < 3 || steps.length > 5) problems.push('needs 3-5 steps, got ' + steps.length);
  if (steps.some((s) => words(s) > 25)) problems.push('a step is longer than 25 words');
  const all = steps.join(' ');
  if (words(all) > 100) problems.push('total over 100 words');
  if (!SIGNAL.test(all)) problems.push('no estimate/elimination language');
  return problems;
}

function extractJson(text) {
  const s = String(text || '');
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

async function main() {
  const doc = readJson(FILE, null);
  if (!doc || !Array.isArray(doc.solutions)) { console.error('no solutions at ' + FILE); return 2; }

  const router = require('./lib/ollama');
  const pool = doc.solutions.filter((e) => {
    if (!e.question || !e.answer) return false;
    if (!isQuant(e)) return false;
    if (!FORCE && hasSpeed(e)) return false;
    const fast = (e.methods || []).slice().sort((a, b) => (a.seconds || 99) - (b.seconds || 99))[0];
    return !fast || looksConventional(fast);
  });

  console.log('candidates: ' + pool.length + ' (quantitative, no real shortcut)');
  const started = Date.now();
  let done = 0, failed = 0;
  for (const e of pool) {
    if (done >= MAX || (Date.now() - started) / 60000 > DEADLINE_MIN) break;
    let obj = null;
    for (let attempt = 1; attempt <= 2 && !obj; attempt++) {
      let text = '';
      try {
        const res = await router.callLLM([
          { role: 'system', content: 'You are an exam speed coach. You write only JSON.' },
          { role: 'user', content: prompt(e) },
        ], { numPredict: 700, temperature: 0.4, timeoutMs: 180000 });
        text = res && res.text;
      } catch (err) {
        console.error('  model failed: ' + String(err.message).slice(0, 100));
        failed++;
        break;
      }
      const cand = extractJson(text);
      const problems = validate(cand);
      if (!problems.length) obj = cand;
      else console.error('  rejected (' + problems.join('; ') + ')');
    }
    if (!obj) { failed++; continue; }
    e.methods = e.methods || [];
    e.methods.push({
      name: String(obj.name || 'Estimate then eliminate').slice(0, 60),
      idea: String(obj.idea || '').slice(0, 120),
      kind: 'speed',
      seconds: 12,
      steps: (obj.steps || []).map((s) => String(s).slice(0, 180)),
    });
    done++;
    console.log('  + ' + (e.section || e.exam) + ' q' + (e.questionNumber || '') + ' -> ' + obj.name);
  }

  if (done) {
    doc.updatedAt = new Date().toISOString();
    fs.writeFileSync(FILE, JSON.stringify(doc, null, 1) + '\n');
  }
  console.log('speed methods added: ' + done + ' | failures: ' + failed);
  console.log('LANE_DONE=' + done + ' LANE_REMAINING=' + Math.max(0, pool.length - done));
}

main().then((rc) => { process.exitCode = rc === 2 ? 2 : 0; })
  .catch((e) => { console.error(e && e.stack || e); process.exitCode = 1; });