#!/usr/bin/env node
/**
 * digital-check-questions.js — zero-model eliminator for arithmetic MCQs.
 *
 * For every question whose stem is a bare arithmetic expression ("What is
 * 15% of 300?", "Evaluate 24 x 31"), compute the expression's fingerprint
 * (mod 9 and mod 11, i.e. mod 99) and keep only the options that match it.
 * No language model is involved, so a published entry cannot hallucinate.
 *
 * Output: data/digital-checks.json — keyed by the normalised stem that
 * js/mock-test.js uses, so the runner can show the check next to the solution.
 *
 *   node scripts/digital-check-questions.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const D = require('./lib/digital-check');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'digital-checks.json');

function load(p, fb) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fb; } }
function keyOf(t) { return String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 160); }
function questionsOf(d) { return Array.isArray(d) ? d : ((d && d.questions) || []); }

/** Normalise one option to a number, or null when it is prose/units only. */
function optionValue(text) {
  let t = String(text == null ? '' : text);
  t = t.replace(/[\u20b9$]/g, '');
  t = t.replace(/(\d),(\d{3})/g, '$1$2');
  t = t.replace(/\b(?:rs\.?|rupees?|km\/h|kmph|m\/s|km|cm|mm|kg|litres?|liters?|ml|hours?|hrs?|minutes?|mins?|seconds?|secs?|days?|years?|months?|percent|approx\.?)\b/gi, ' ');
  t = t.replace(/%/g, ' ').replace(/\s+/g, '').trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(t)) return null;
  return parseFloat(t);
}

function correctIndexOf(q, opts) {
  if (Array.isArray(q.options)) {
    const c = q.options.findIndex((o) => o && o.correct === true);
    if (c >= 0) return c;
  }
  if (typeof q.correct === 'number') return q.correct;
  if (typeof q.answer === 'number') return q.answer;
  const ans = q.answer != null ? q.answer : (q.a != null ? q.a : null);
  if (ans != null) {
    const i = opts.findIndex((o) => String(o).trim() === String(ans).trim());
    if (i >= 0) return i;
  }
  return -1;
}

function collect() {
  const out = [];
  const seen = new Set();
  function push(stem, opts, correct, source) {
    if (!stem || !opts || opts.length < 2) return;
    const k = keyOf(stem);
    if (!k || seen.has(k)) return;
    seen.add(k);
    out.push({ stem: String(stem), options: opts.map((o) => (typeof o === 'string' ? o : (o && (o.text || o.t || o.label)) || '')), correct, source });
  }

  try {
    for (const f of fs.readdirSync(path.join(ROOT, 'question-bank'))) {
      if (!/\.json$/.test(f) || /-meta\.json$/.test(f)) continue;
      for (const q of questionsOf(load(path.join(ROOT, 'question-bank', f), null))) {
        const opts = q.options || q.opts || [];
        push(q.text || q.q || q.question, opts, correctIndexOf(q, opts), 'question-bank/' + f);
      }
    }
  } catch (e) { /* not checked out */ }

  try {
    for (const f of fs.readdirSync(path.join(ROOT, 'papers-data'))) {
      if (!/\.json$/.test(f)) continue;
      for (const q of questionsOf(load(path.join(ROOT, 'papers-data', f), null))) {
        const opts = q.options || q.opts || [];
        push(q.text || q.q || q.question, opts, correctIndexOf(q, opts), 'papers-data/' + f);
      }
    }
  } catch (e) { /* not checked out */ }

  for (const [file, src] of [['data/invented/questions.json', 'data/invented'], ['data/course-questions.json', 'data/course-questions'], ['data/lesson-invented.json', 'data/lesson-invented']]) {
    for (const q of questionsOf(load(path.join(ROOT, file), null))) {
      const opts = q.options || q.opts || [];
      const stem = q.stem || q.q || q.text;
      let correct = -1;
      if (q.answer != null) correct = opts.findIndex((o) => String(typeof o === 'string' ? o : (o && (o.text || o.t || o.label)) || '').trim() === String(q.answer).trim());
      if (correct < 0) correct = correctIndexOf(q, opts);
      push(stem, opts, correct, src);
    }
  }
  return out;
}

function main() {
  const questions = collect();
  const items = {};
  let parsed = 0;
  let published = 0;

  for (const q of questions) {
    const ev = D.evalArithmetic(q.stem);
    if (!ev.ok) continue;
    if (ev.fp.m9 == null && ev.fp.m11 == null) continue;
    parsed++;

    const values = q.options.map(optionValue);
    if (values.some((v) => v == null)) continue;
    const fps = values.map((v) => D.fpRat(D.toRational(v)));
    const keep = [];
    for (let i = 0; i < values.length; i++) if (D.matches(ev.fp, fps[i])) keep.push(i);

    // Only publish when the fingerprint actually eliminates something and the
    // known key survives — never contradict the answer key.
    if (!keep.length || keep.length >= values.length) continue;
    if (q.correct >= 0 && keep.indexOf(q.correct) < 0) continue;
    if (q.correct >= 0 && Math.abs(values[q.correct] - ev.value) > Math.max(0.01, Math.abs(ev.value) * 0.001)) continue;

    items[keyOf(q.stem)] = {
      expr: ev.expr,
      value: Math.round(ev.value * 1e6) / 1e6,
      fp: ev.fp,
      options: values.map((v, i) => ({
        text: q.options[i],
        value: v,
        m9: fps[i].m9,
        m11: fps[i].m11,
        keep: keep.indexOf(i) >= 0
      })),
      kept: keep,
      correct: q.correct,
      eliminated: values.length - keep.length,
      source: q.source
    };
    published++;
  }

  const out = {
    updatedAt: new Date().toISOString(),
    note: 'Deterministic fingerprint checks for arithmetic MCQs: the stem is evaluated exactly as a fraction, its residue mod 9 and mod 11 is computed, and options that cannot match are struck out. No model involved.',
    stats: { scanned: questions.length, parsed, published },
    items
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n', 'utf8');
  console.log('digital-checks: scanned ' + questions.length + ', parsed ' + parsed + ', published ' + published);
  console.log('wrote ' + path.relative(ROOT, OUT));
}

if (require.main === module) main();
module.exports = { main, optionValue };
