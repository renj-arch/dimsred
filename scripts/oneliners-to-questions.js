#!/usr/bin/env node
/*
 * oneliners-to-questions.js - close the coverage gap in the daily CA quiz.
 *
 * generate-daily-ca.js writes ONE question per PIB item and a matching
 * one-liner. But the one-liners panel also merges items from the other CA feeds
 * (economy, environment, ...), and those items never became questions — so the
 * quiz for a day showed fewer topics than the one-liners list. This script walks
 * the day's one-liners and, for any that no question already covers, asks the
 * model to write one grounded MCQ. The result is appended to the same
 * data/questions/generated/daily-ca.json that build-ca-quiz.js reads, so the
 * deployed quiz carries every important item of the day.
 *
 *   node scripts/oneliners-to-questions.js [--days 3] [--max 60] [--date YYYY-MM-DD]
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROUTES = { NVAPI: 'NVIDIA_API_KEY', GROQ: 'GROQ_API_KEY', OPENROUTER: 'OPENROUTER_API_KEY', GH_MODELS: 'GH_MODELS_TOKEN', GEMINI: 'GEMINI_API_KEY', TOKENROUTER: 'TOKENROUTER_API_KEY', FASTROUTER: 'FASTROUTER_API_KEY' };
for (const f of Object.keys(ROUTES)) if (process.env[ROUTES[f]] && process.env[f] !== '0') process.env[f] = '1';
const hosted = require('./lib/hosted');
const { isMetaQuestion, hasLeakedReasoning } = require('./lib/question-quality');

const ROOT = path.resolve(__dirname, '..');
const OL = process.env.OL_PATH || path.join(ROOT, 'data', 'ca-oneliners.json');
const OUT_Q = process.env.OUT_Q_PATH || path.join(ROOT, 'data', 'questions', 'generated', 'daily-ca.json');

function arg(name, fb) { const i = process.argv.indexOf('--' + name); return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fb; }
const DAYS = Math.max(1, parseInt(arg('days', '3'), 10) || 3);
const MAX = Math.max(1, parseInt(arg('max', '60'), 10) || 60);
const WANT_DATE = arg('date', '');
const BATCH = Math.max(3, parseInt(arg('batch', '8'), 10) || 8);
const CALL_MS = 240000;

const hash = (s) => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 16);
const clean = (s) => String(s == null ? '' : s).replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const readJson = (p, fb) => { try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { return fb; } };
function withTimeout(p, ms, label) { return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout:' + label)), ms))]); }

function extractJson(text) {
  const s = String(text || ''); const i = s.indexOf('{'); if (i < 0) return null;
  let d = 0, str = false, esc = false;
  for (let j = i; j < s.length; j++) { const c = s[j]; if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; } if (c === '"') str = true; else if (c === '{') d++; else if (c === '}') { d--; if (!d) { try { return JSON.parse(s.slice(i, j + 1)); } catch (e) { return null; } } } }
  return null;
}

const STOP = new Set(['the','and','for','with','from','that','this','these','those','are','was','were','has','have','had','not','its','their','there','which','will','been','into','over','after','before','under','about','them','they','also','more','than','then','when','where','what','while','such','only','other','whose','said','says','will','been','being','between','among','during','were','may','can','new','india','indian','first','second','third','two','three','four','five','state','states','union','million','billion','crore','lakh','year','years','this','day']);
function toks(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9\u0900-\u097F]+/g, ' ').split(' ').filter((w) => w.length >= 4 && !STOP.has(w));
}

const SYSTEM = 'You are a current-affairs question setter for an Indian government-exam site. ' +
  'You receive numbered current-affairs items (a headline and, sometimes, digest bullets). For each item write ONE ' +
  'multiple-choice question whose correct answer is stated in that item itself. Four options, exactly one correct; the ' +
  'three wrong options must be plausible but clearly wrong. STRICT GROUNDING: use only facts present in the item. Never ' +
  'add a name, number, date, scheme, mission, designation or statistic the item does not contain — a plausible invented ' +
  'specific is a failure. If an item has no testable fact, list its number under "skip" instead of inventing one. Do not ' +
  'ask about the exam or how to study. Also give natural Hindi (Devanagari) versions: question_hi and options_hi (four, ' +
  'same order as options) and explanation_hi, plus "relevance" ("high"|"medium"|"low") for exam importance. Reply with JSON only: {"questions":[{"n":<item number>,"question":"...",' +
  '"options":["...","...","...","..."],"answer":<0-3>,"explanation":"...","question_hi":"...","options_hi":["...","...","...","..."],"explanation_hi":"...","relevance":"high|medium|low"}],"skip":[<item numbers>]}';

async function generate(items) {
  const user = items.map((it, i) => (i + 1) + '. TITLE: ' + it.title + (it.points ? '\n   POINTS: ' + it.points : '')).join('\n\n');
  const text = await withTimeout(hosted.chat(SYSTEM, user, { numPredict: 4000, temperature: 0.2 }), CALL_MS, 'oneliners');
  return extractJson(text);
}

async function main() {
  if (!hosted.enabled()) { console.error('no model route configured'); process.exitCode = 1; return; }
  const ol = readJson(OL, null);
  if (!ol || !ol.days) { console.error('no one-liners at ' + OL); process.exitCode = 1; return; }

  const store = readJson(OUT_Q, { questions: [] }); if (!Array.isArray(store.questions)) store.questions = [];
  const seenQ = new Set(store.questions.map((q) => clean(q.question).toLowerCase().slice(0, 120)));

  // Per-date token coverage from the questions that already exist. A one-liner
  // whose words are already mostly present in a question for that day is
  // considered covered, so we never ask the model for a near-duplicate.
  const covered = {};
  for (const q of store.questions) {
    const d = String(q.pubDate || '').slice(0, 10); if (!d) continue;
    (covered[d] = covered[d] || new Set());
    for (const t of toks(q.question + ' ' + q.answer + ' ' + (q.options || []).join(' '))) covered[d].add(t);
  }
  function isCovered(date, text) {
    const set = covered[date]; if (!set || !set.size) return false;
    const ts = toks(text); if (!ts.length) return false;
    let hit = 0; for (const t of ts) if (set.has(t)) hit++;
    return hit / ts.length >= 0.6;
  }

  let dates = Object.keys(ol.days).sort().reverse();
  if (WANT_DATE) dates = dates.filter((d) => d === WANT_DATE);
  else dates = dates.slice(0, DAYS);

  let added = 0, coveredN = 0, weak = 0, calls = 0, budget = MAX;
  const touched = [];
  for (const date of dates) {
    if (budget <= 0) break;
    const lines = (ol.days[date] || []).filter((l) => l && l.en);
    const todo = [];
    for (const l of lines) {
      const points = Array.isArray(l.bullets) ? l.bullets.map((b) => clean((b && b.en) || '')).filter(Boolean).join('; ') : '';
      const text = clean(l.en) + (points ? ' ' + points : '');
      if (isCovered(date, text)) { coveredN++; continue; }
      todo.push({ en: clean(l.en), points, cat: clean(l.cat || l.category || 'Current Affairs'), bulletHi: Array.isArray(l.bullets) ? l.bullets.map((b) => clean((b && b.hi) || '')) : [] });
    }
    const lim = Math.min(todo.length, budget);
    touched.push(date + '=' + lim);
    for (let start = 0; start < lim; start += BATCH) {
      const slice = todo.slice(start, Math.min(start + BATCH, lim));
      const items = slice.map((l) => ({ title: l.en, points: l.points }));
      let res;
      try { res = await generate(items); } catch (e) { console.error('model failed (' + date + '): ' + e.message); continue; }
      calls++;
      const qs = (res && Array.isArray(res.questions)) ? res.questions : [];
      for (const q of qs) {
        const n = Number(q && q.n); if (!(n >= 1 && n <= slice.length)) continue;
        const l = slice[n - 1];
        const question = clean(q.question); const opts = Array.isArray(q.options) ? q.options.map(clean) : [];
        const ans = Number(q.answer); const expl = clean(q.explanation);
        if (!question || question.length < 20 || opts.length !== 4 || !(ans >= 0 && ans <= 3) || expl.length < 10) { weak++; continue; }
        if (new Set(opts.map((o) => o.toLowerCase())).size !== 4) { weak++; continue; }
        if (isMetaQuestion(question) || hasLeakedReasoning(expl)) { weak++; continue; }
        const key = question.toLowerCase().slice(0, 120);
        if (seenQ.has(key)) { weak++; continue; }
        seenQ.add(key);
        store.questions.push({
          id: 'ol-' + hash(date + '|' + l.en + '|' + question),
          question,
          question_hi: clean(q.question_hi),
          answer: opts[ans],
          options: opts,
          options_hi: Array.isArray(q.options_hi) ? q.options_hi.map(clean) : [],
          pubDate: date,
          fact: expl,
          explanation_hi: clean(q.explanation_hi),
          category: l.cat,
          hint: '',
          source: 'oneliners',
          lesson: '',
          relevance: /^(high|medium|low)$/.test(String(q.relevance || '').toLowerCase()) ? String(q.relevance).toLowerCase() : '',
        });
        // Make the day's coverage set aware of what we just added so a later
        // one-liner in the same run does not duplicate it.
        const set = (covered[date] = covered[date] || new Set());
        for (const t of toks(question + ' ' + opts.join(' '))) set.add(t);
        added++;
      }
    }
    budget -= lim;
  }

  store.generatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(OUT_Q), { recursive: true });
  fs.writeFileSync(OUT_Q, JSON.stringify(store), 'utf8');
  console.log('oneliners-to-questions: ' + (touched.join(' ') || 'nothing new') + ' -> ' + added +
    ' new question(s), ' + coveredN + ' already covered, ' + weak + ' weak/skipped');
  console.log('LANE_DONE=' + added);
}

main().catch((e) => { console.error('FAIL ' + (e && e.message)); process.exitCode = 1; });
