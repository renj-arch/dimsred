#!/usr/bin/env node
/**
 * generate-daily-ca.js — turn the day's PIB items into a dated current-affairs
 * quiz (MCQ + bilingual one-liner), with the model writing its own questions.
 *
 * Grounding is the whole point: each question must be answerable solely from
 * that item's own title + description, and the model may not add a name, date,
 * number, scheme, designation or statistic the item does not contain. Items
 * with no testable fact are skipped, not padded with invention.
 *
 * Output:
 *   data/questions/generated/daily-ca.json          (dated MCQs; read by build-ca-quiz)
 *   data/ca-oneliners.json                          (en + hi one-liners, merged)
 *   data/ca-daily-state.json                        (which PIB items were used)
 *
 *   node scripts/generate-daily-ca.js                # latest PIB date, all items (batched)
 *   node scripts/generate-daily-ca.js --date 2026-12-07 --count 60 --batch 8
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROUTES = { NVAPI: 'NVIDIA_API_KEY', GROQ: 'GROQ_API_KEY', OPENROUTER: 'OPENROUTER_API_KEY', GH_MODELS: 'GH_MODELS_TOKEN', GEMINI: 'GEMINI_API_KEY' };
for (const f of Object.keys(ROUTES)) if (process.env[ROUTES[f]] && process.env[f] !== '0') process.env[f] = '1';
const hosted = require('./lib/hosted');
const { isMetaQuestion, hasLeakedReasoning } = require('./lib/question-quality');

const ROOT = path.resolve(__dirname, '..');
const FEED = path.join(ROOT, 'data', 'pib-feed.json');
// Its OWN file: data/questions/rewritten/current-affairs.json is the
// archive-rewrite lane's output, and that lane overwrote the daily questions
// when they shared a path.
const OUT_Q = path.join(ROOT, 'data', 'questions', 'generated', 'daily-ca.json');
const OUT_OL = path.join(ROOT, 'data', 'ca-oneliners.json');
const STATE = path.join(ROOT, 'data', 'ca-daily-state.json');

function arg(name, fb) { const i = process.argv.indexOf('--' + name); return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fb; }
const COUNT = Math.max(1, parseInt(arg('count', '60'), 10) || 60);
const BATCH = Math.max(3, parseInt(arg('batch', '8'), 10) || 8);
const WANT_DATE = arg('date', '');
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

const SYSTEM = 'You are a current-affairs question setter for an Indian civil-services / government-exam site. ' +
  'You receive numbered news items (title + description) from PIB. For each usable item, write ONE multiple-choice ' +
  'question whose correct answer is stated in that item\'s own text. Four options, exactly one correct, three ' +
  'plausible but wrong; write a one-line explanation that quotes the item, plus a one-line factual summary in ' +
  'English and its Hindi translation. ' +
  'STRICT GROUNDING: use only facts present in that item. Never add a name, number, date, scheme, mission, ' +
  'designation or statistic the item does not contain. This is the rule that matters most: a plausible invented ' +
  'specific is a failure. If an item has no testable/factual content, list its number under "skip" rather than ' +
  'inventing one. Do not ask about the exam or how to study. ' +
  'Also give natural Hindi (Devanagari) versions: question_hi, options_hi (four, same order as options), explanation_hi. ' +
  'Also give "relevance" ("high"|"medium"|"low") for how likely a government exam is to ask the item, a short "topic" label and 2-4 digest bullets (parallel bullets_en / bullets_hi) for the item. ' +
  'Reply with JSON only: {"questions":[{"n":<item number>,"question":"...","question_hi":"...","options":["...","...","...","..."],' +
  '"options_hi":["...","...","...","..."],"answer":<0-3>,"explanation":"...","explanation_hi":"...","oneline_en":"...","oneline_hi":"...",' +
  '"relevance":"high|medium|low","topic":"short topic label","bullets_en":["...","..."],"bullets_hi":["...","..."]}],"skip":[<item numbers>]}';

async function generate(items) {
  const user = items.map((it, i) => (i + 1) + '. TITLE: ' + it.title + '\n   DESCRIPTION: ' + it.description).join('\n\n');
  const text = await withTimeout(hosted.chat(SYSTEM, user, { numPredict: 7000, temperature: 0.2 }), CALL_MS, 'generate');
  return extractJson(text);
}

async function main() {
  if (!hosted.enabled()) { console.error('no model route configured'); process.exitCode = 1; return; }
  const feed = readJson(FEED, null);
  if (!feed || !Array.isArray(feed.items)) { console.error('no PIB feed at ' + FEED); process.exitCode = 1; return; }

  const dates = {};
  for (const it of feed.items) { const d = String(it.pubDate || '').slice(0, 10); if (/^\d{4}-\d{2}-\d{2}$/.test(d)) (dates[d] = dates[d] || []).push(it); }
  // Recent-window backfill: with no explicit --date, walk the newest day first
  // and then any day within BACKFILL_DAYS that still has unprocessed items, so a
  // missed recent day is filled while it is still in the feed. Bounded by COUNT
  // items, so it never burns the whole run on the archive.
  const anchor = Object.keys(dates).sort().reverse()[0];
  let targets;
  if (WANT_DATE) {
    targets = [WANT_DATE];
  } else {
    const BACKFILL_DAYS = Math.max(0, parseInt(arg('backfill', '21'), 10) || 21);
    const cut = Date.parse(anchor) - BACKFILL_DAYS * 86400000;
    targets = Object.keys(dates).filter(function (d) { return Date.parse(d) >= cut; }).sort().reverse();
  }
  if (!targets.length) { console.error('no dated items in the feed'); process.exitCode = 1; return; }

  const state = readJson(STATE, { items: {} }); state.items = state.items || {};
  const store = readJson(OUT_Q, { questions: [] }); if (!Array.isArray(store.questions)) store.questions = [];
  const ol = readJson(OUT_OL, { days: {} }); ol.days = ol.days || {};
  const seenQ = new Set(store.questions.map((q) => clean(q.question).toLowerCase().slice(0, 120)));

  let added = 0, dup = 0, weak = 0, calls = 0, budgetLeft = COUNT;
  const touched = [];
  for (const target of targets) {
    if (budgetLeft <= 0) break;
    if (!dates[target] || !dates[target].length) { console.log('generate-daily-ca: no PIB items for ' + target); continue; }
    const todo = dates[target].filter((it) => it && it.title && !state.items[hash(it.link || it.title)]);
    if (!todo.length) continue;
    const olSeen = new Set((ol.days[target] || []).map((l) => clean(l.en).toLowerCase()));
    ol.days[target] = ol.days[target] || [];
    const lim = Math.min(todo.length, budgetLeft);

    // FULL COVERAGE: walk the day's unprocessed items in small batches, asking
    // for ONE grounded question per item, until they are exhausted (or the
    // shared budget is hit). A single big call used to truncate a busy day.
    for (let start = 0; start < lim; start += BATCH) {
      const slice = todo.slice(start, Math.min(start + BATCH, lim));
      const items = slice.map((it) => ({ title: clean(it.title), description: clean(it.description || it.summary || '').slice(0, 500), category: clean(it.category || 'Current Affairs'), raw: it }));
      let res;
      try { res = await generate(items); }
      catch (e) { console.error('model failed (batch ' + calls + ', ' + target + '): ' + e.message); continue; }
      calls++;
      const qs = (res && Array.isArray(res.questions)) ? res.questions : [];
      const skip = new Set(((res && res.skip) || []).map(Number));

      for (const q of qs) {
        const n = Number(q && q.n); if (!(n >= 1 && n <= items.length)) continue;
        const it = items[n - 1];
        const question = clean(q.question); const opts = Array.isArray(q.options) ? q.options.map(clean) : [];
        const ans = Number(q.answer); const expl = clean(q.explanation);
        if (!question || question.length < 20 || opts.length !== 4 || !(ans >= 0 && ans <= 3) || expl.length < 10) { weak++; continue; }
        if (new Set(opts.map((o) => o.toLowerCase())).size !== 4) { weak++; continue; }
        if (isMetaQuestion(question) || hasLeakedReasoning(expl)) { weak++; continue; }
        const key = question.toLowerCase().slice(0, 120);
        if (seenQ.has(key)) { dup++; continue; }
        seenQ.add(key);
        store.questions.push({
          id: 'pib-' + hash(it.raw.link || it.raw.title + '|' + question),
          question,
          question_hi: clean(q.question_hi),
          answer: opts[ans],
          options: opts,
          options_hi: Array.isArray(q.options_hi) ? q.options_hi.map(clean) : [],
          pubDate: target,
          fact: expl,
          explanation_hi: clean(q.explanation_hi),
          category: it.category,
          hint: '',
          source: 'PIB',
          lesson: '',
          relevance: /^(high|medium|low)$/.test(String(q.relevance || '').toLowerCase()) ? String(q.relevance).toLowerCase() : '',
        });
        state.items[hash(it.raw.link || it.raw.title)] = target;
        added++;
        const en = clean(q.oneline_en) || expl;
        const hi = clean(q.oneline_hi);
        const topic = clean(q.topic) || '';
        const bEn = Array.isArray(q.bullets_en) ? q.bullets_en.map(clean).filter(Boolean) : [];
        const bHi = Array.isArray(q.bullets_hi) ? q.bullets_hi.map(clean) : [];
        const bullets = bEn.map(function (e, k) { return { en: e, hi: bHi[k] || '' }; });
        if (en && !olSeen.has(en.toLowerCase())) { olSeen.add(en.toLowerCase()); ol.days[target].push({ en, hi, cat: it.category, topic, bullets }); }
      }
      for (const it of items) { const n = items.indexOf(it) + 1; if (skip.has(n)) state.items[hash(it.raw.link || it.raw.title)] = target; }
    }
    budgetLeft -= lim;
    touched.push(target + '=' + lim);
  }

  fs.mkdirSync(path.dirname(OUT_Q), { recursive: true });
  store.generatedAt = new Date().toISOString();
  fs.writeFileSync(OUT_Q, JSON.stringify(store), 'utf8');
  fs.writeFileSync(OUT_OL, JSON.stringify(ol), 'utf8');
  fs.writeFileSync(STATE, JSON.stringify(state), 'utf8');
  console.log('daily-ca: ' + (touched.join(' ') || 'nothing new') + ' -> ' + added + ' question(s), ' + dup + ' dup, ' + weak + ' weak/skipped');
  console.log('LANE_DONE=' + added);
}

main().catch((e) => { console.error('FAIL ' + (e && e.message)); process.exitCode = 1; });