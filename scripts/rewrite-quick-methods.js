#!/usr/bin/env node
/*
 * rewrite-quick-methods.js - replace a fake "Shortcut:" with a real one.
 *
 * The paper generators ask a model for "a shortcut and step-by-step working",
 * and the model answers with algebra under the word Shortcut - e.g. a boats
 * question whose "shortcut" multiplies two equations by 4/3 and 3 and then
 * cancels. That is the conventional method with a faster-sounding label, which
 * is useless in a timed paper.
 *
 * A real shortcut is 20-45 words: it fixes a value or a tight bound, states the
 * answer, and names the trap the bound rules out. This rewrites the "Shortcut:"
 * part of every paper `solution` that is not that, keeps the step-by-step part
 * untouched, and rejects anything that is really the long method in disguise.
 *
 *   node scripts/rewrite-quick-methods.js --max 5
 *
 * Prints LANE_DONE / LANE_REMAINING.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAPERS_DIR = path.join(ROOT, 'papers-data');
const MAX = Math.max(1, parseInt(arg('max', '5'), 10) || 5);
const DEADLINE_MIN = Math.max(1, parseInt(process.env.QUICK_METHOD_DEADLINE_MIN || '25', 10) || 25);

const QUANT = /quant|numer|math|arithmetic|csat|reasoning|data interpret|percentage|ratio|profit|interest|time|work|speed|boat|train|average|partnership|aptitude/i;
const SIGNAL = /estimat|approx|round|eliminat|rule out|rules out|bound|magnitude|weighted|symmetr|ratio|reverse|plug|trap|nearest|closer|check|test the option|option/i;
// The tells of a real-but-labelled shortcut: "Let x", simultaneous equations,
// fractions being cancelled by multiplication.
const ALGEBRA = /^\s*(let|assume)\b|\bmultiply\b.*\bby\b|\bsubtract\b|\bequation\b|\bfrom \((?:i|ii|1|2)\)/i;

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return fallback;
  const next = process.argv[i + 1];
  return next && !next.startsWith('--') ? next : true;
}
function words(s) { return String(s || '').trim().split(/\s+/).filter(Boolean).length; }

function splitSolution(sol) {
  const s = String(sol || '');
  const m = s.match(/^\s*shortcut\s*:\s*([\s\S]*?)(?:\s*step[-\s]?by[-\s]?step\s*:|$)/i);
  const stepM = s.match(/\s*step[-\s]?by[-\s]?step\s*:\s*([\s\S]*)$/i);
  return { shortcut: m ? m[1].trim() : '', rest: stepM ? stepM[1].trim() : '' };
}

function answerOf(q) {
  if (Array.isArray(q.options)) {
    const hit = q.options.find((o) => o && (o.correct === true || o.c === true));
    if (hit) return String(hit.text || hit.t || '');
  }
  return String(q.answer || q.a || '');
}

function needsRewrite(q) {
  const { shortcut } = splitSolution(q.solution);
  if (!shortcut) return false;                       // nothing labelled a shortcut
  if (words(shortcut) > 45) return true;             // too long to be quick
  if (ALGEBRA.test(shortcut)) return true;           // algebra under a nice label
  return !SIGNAL.test(shortcut);
}

function prompt(q) {
  const opts = (q.options || []).map((o) => (o.label ? o.label + '. ' : '') + (o.text || o.t || '')).join('\n');
  return [
    'Question: ' + (q.text || q.stem || ''),
    opts ? 'Options:\n' + opts : '',
    'Correct answer: ' + answerOf(q),
    '',
    'Write the "Shortcut:" a topper uses in a timed exam. 20-45 words. It must NOT solve the equations.',
    'It must: (1) fix a value or a tight bound (ratio, weighted share, round number, plug the option),',
    '(2) state the answer from it, (3) name the trap option an ordinary solver picks and why the bound rules it out.',
    'No "Let x", no simultaneous equations, no numbered steps. Return only the sentence.',
  ].filter(Boolean).join('\n');
}

function validate(text) {
  const p = [];
  const w = words(text);
  if (w < 15) p.push('too short');
  if (w > 60) p.push('too long (' + w + ')');
  if (ALGEBRA.test(text)) p.push('algebra');
  if (!SIGNAL.test(text)) p.push('no estimate/elimination');
  if (!/\d/.test(text)) p.push('no numbers');
  if (/(^|\s)1\.\s/.test(text)) p.push('numbered steps');
  return p;
}

function clean(t) {
  return String(t || '').replace(/^\s*```[\s\S]*?\n/, '').replace(/```\s*$/, '')
    .replace(/^\s*shortcut\s*:\s*/i, '').replace(/\s+/g, ' ').trim();
}

async function main() {
  const router = require('./lib/ollama');
  const files = fs.readdirSync(PAPERS_DIR).filter((f) => f.endsWith('.json') && /upsc|csat|clerk|po|bank|quant|cgl|chsl|gd/i.test(f));
  const pool = [];
  for (const f of files) {
    const doc = JSON.parse(fs.readFileSync(path.join(PAPERS_DIR, f), 'utf8'));
    const list = Array.isArray(doc) ? doc : (doc.questions || []);
    for (const q of list) if (QUANT.test(String(q.section || '') + String(q.topic || '')) && needsRewrite(q)) pool.push({ f, q, list, doc });
  }
  console.log('paper questions with a fake shortcut: ' + pool.length);

  const started = Date.now();
  const touched = new Map();
  let done = 0, failed = 0;
  for (const item of pool) {
    if (done >= MAX || (Date.now() - started) / 60000 > DEADLINE_MIN) break;
    const { q, f, doc } = item;
    let tip = '';
    for (let attempt = 1; attempt <= 2 && !tip; attempt++) {
      try {
        const res = await router.callLLM([
          { role: 'system', content: 'You are a top-rank exam topper. You answer in one short paragraph.' },
          { role: 'user', content: prompt(q) },
        ], { numPredict: 320, temperature: 0.4, timeoutMs: 120000 });
        const cand = clean(res && res.text);
        const problems = validate(cand);
        if (!problems.length) tip = cand;
        else console.error('  rejected (' + problems.join('; ') + ')');
      } catch (e) {
        console.error('  model failed: ' + String(e.message).slice(0, 90));
        failed++;
        break;
      }
    }
    if (!tip) { failed++; continue; }
    const { rest } = splitSolution(q.solution);
    q.solution = 'Shortcut: ' + tip + (rest ? '\n\nStep-by-step: ' + rest : '');
    q.quickMethodAt = new Date().toISOString();
    touched.set(f, doc);
    done++;
    console.log('  + ' + f + ' q' + (q.q || '') + ' :: ' + tip.slice(0, 120));
  }

  for (const [f, doc] of touched) {
    fs.writeFileSync(path.join(PAPERS_DIR, f), JSON.stringify(doc, null, 0) + '\n');
  }
  console.log('quick methods rewritten: ' + done + ' | failures: ' + failed);
  console.log('LANE_DONE=' + done + ' LANE_REMAINING=' + Math.max(0, pool.length - done));
}

main().then(() => { process.exitCode = 0; }).catch((e) => { console.error(e && e.stack || e); process.exitCode = 1; });