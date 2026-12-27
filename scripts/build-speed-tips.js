#!/usr/bin/env node
/*
 * build-speed-tips.js - replace a conventional "Speed Tip" with a real one.
 *
 * The quiz renders the `hint` field under "Speed Tip". For invented quantitative
 * questions that field was written as the long solution ("compute capital-months
 * for each partner..."), which is exactly what a candidate in a timed paper
 * cannot afford. 189 of 192 invented quant questions were in that state.
 *
 * A real tip does three things: a one-line estimate or ratio, the answer that
 * follows from it, and the distractor that the estimate rules out. It never
 * lists the arithmetic.
 *
 *   node scripts/build-speed-tips.js --max 10
 *   node scripts/build-speed-tips.js --bank invented --max 10
 *
 * Prints LANE_DONE / LANE_REMAINING for the chain.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const BANKS = {
  invented: { file: path.join(ROOT, 'data', 'invented', 'questions.json'), stem: 'stem', answer: 'answer', tip: 'hint', options: 'options' },
};
const MAX = Math.max(1, parseInt(arg('max', '10'), 10) || 10);
const BANK = String(arg('bank', 'invented'));
const DEADLINE_MIN = Math.max(1, parseInt(process.env.SPEED_TIP_DEADLINE_MIN || '25', 10) || 25);
const QUANT = /quant|numer|math|arithmetic|reasoning|data interpret|percentage|ratio|profit|interest|time|work|speed|average|partnership/i;
const SHORTCUT = /estimat|approx|round|eliminat|rule out|rules out|bound|magnitude|weighted|symmetr|unit|ratio|reverse|plug|trap|nearest|closer|sanity/i;

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return fallback;
  const next = process.argv[i + 1];
  return next && !next.startsWith('--') ? next : true;
}
function readJson(f, fb) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fb; } }
function words(s) { return String(s || '').trim().split(/\s+/).filter(Boolean).length; }

function isQuant(q) {
  return QUANT.test(String(q.section || '') + ' ' + String(q.topic || '') + ' ' + String(q.style || '') + ' ' + String(q.stem || '').slice(0, 120));
}
function needsTip(q) {
  const t = String(q.hint || '');
  if (!t) return true;
  if (!SHORTCUT.test(t)) return true;
  // A step list ("1. ... 2. ... 3. ...") is the long method in disguise.
  return /(^|\s)1\.\s/.test(t) && words(t) > 30;
}

function prompt(q) {
  const opts = Array.isArray(q.options) ? q.options.map((o, i) => String.fromCharCode(65 + i) + ') ' + (typeof o === 'string' ? o : (o && (o.t || o.text)) || '')).join('\n') : '';
  return [
    'Question: ' + (q.stem || ''),
    opts ? 'Options:\n' + opts : '',
    'Correct answer: ' + (q.answer || ''),
    '',
    'Write the "speed tip" a topper would use in a timed paper. It must NOT work the sum step by step.',
    'Instead:',
    '1. One line that fixes the value or a tight bound (a ratio, a weighted share, a round number, a magnitude).',
    '2. The answer that follows, in at most one short step.',
    '3. Name the trap option an ordinary solver picks, and why the estimate rules it out.',
    'At most 45 words. No numbered steps. No "first, then, next". Return only the sentence(s).',
  ].filter(Boolean).join('\n');
}

function validate(tip, q) {
  const p = [];
  const w = words(tip);
  if (w < 12) p.push('too short');
  if (w > 70) p.push('too long (' + w + ')');
  if (!SHORTCUT.test(tip)) p.push('no estimate/elimination language');
  if (/(^|\s)1\.\s/.test(tip) || /\bstep\s*1\b/i.test(tip)) p.push('numbered steps');
  if (!/\d/.test(tip)) p.push('no numbers');
  if (!/trap|eliminat|rule out|rules out|nearest|closer|bound|approx|round|ratio|weighted|unit/i.test(tip)) p.push('no elimination');
  return p;
}

function clean(text) {
  return String(text || '')
    .replace(/^\s*```[\s\S]*?\n/, '')
    .replace(/```\s*$/, '')
    .replace(/\s+/g, ' ')
    .replace(/^(speed tip|tip)\s*[:\-]\s*/i, '')
    .trim();
}

async function main() {
  const bank = BANKS[BANK];
  if (!bank) { console.error('unknown bank: ' + BANK); return 2; }
  const doc = readJson(bank.file, null);
  if (!doc) { console.error('missing ' + bank.file); return 2; }
  const list = Array.isArray(doc) ? doc : (doc.questions || []);
  const pool = list.filter((q) => isQuant(q) && needsTip(q) && q[bank.answer]);
  console.log(BANK + ': ' + list.length + ' question(s), ' + pool.length + ' need a real speed tip');

  const router = require('./lib/ollama');
  const { invent } = require('./lib/invent-method');
  const started = Date.now();
  let done = 0, failed = 0;
  for (const q of pool) {
    if (done >= MAX || (Date.now() - started) / 60000 > DEADLINE_MIN) break;
    let tip = '', invented = null;
    for (let attempt = 1; attempt <= 2 && !tip; attempt++) {
      try {
        invented = await invent({ router, question: { text: q.stem || q.question || '', options: q.options || q.opts || [], answer: q.answer || q.a || '' } });
        tip = invented.name + ': ' + invented.idea + ' — ' + invented.kills + (invented.trap ? ' (trap: ' + invented.trap + ')' : '');
        const problems = validate(tip, q);
        if (problems.length) { console.error('  rejected (' + problems.join('; ') + ')'); tip = ''; }
      } catch (e) {
        console.error('  invent failed: ' + String(e.message).slice(0, 90));
        failed++;
        break;
      }
    }
    if (!tip) { failed++; continue; }
    q[bank.tip] = tip;
    q.methodKind = 'invented';
    if (invented && invented.others && invented.others.length) q.otherMethods = invented.others;
    q.speedTipAt = new Date().toISOString();
    done++;
    console.log('  + ' + String(q.topic || q.section || '').slice(0, 28) + ' :: ' + tip.slice(0, 110));
  }

  if (done) {
    if (!Array.isArray(doc) && doc.updatedAt !== undefined) doc.updatedAt = new Date().toISOString();
    fs.writeFileSync(bank.file, JSON.stringify(doc, null, 0) + '\n');
  }
  const remaining = pool.length - done;
  console.log('speed tips written: ' + done + ' | failures: ' + failed);
  console.log('LANE_DONE=' + done + ' LANE_REMAINING=' + Math.max(0, remaining));
  return 0;
}

main().then(() => { process.exitCode = 0; }).catch((e) => { console.error(e && e.stack || e); process.exitCode = 1; });