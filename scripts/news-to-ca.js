#!/usr/bin/env node
/*
 * news-to-ca.js - let the model bring the day's current affairs, grounded in the
 * site's own news wire (data/news.json, the file behind news.html).
 *
 * news.json is 50+ sections / ~2,000 items from ~46 feeds. For each with real
 * reporting, the model writes ONE grounded MCQ whose answer is stated in the
 * item's own title + summary, tagged with the section (category) and a relevance
 * label. Output is appended to the same daily-ca.json build-ca-quiz.js reads.
 *
 *   node scripts/news-to-ca.js [--limit 40] [--batch 6]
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
const NEWS = path.join(ROOT, 'data', 'news.json');
const OUT_Q = path.join(ROOT, 'data', 'questions', 'generated', 'daily-ca.json');

function arg(name, fb) { const i = process.argv.indexOf('--' + name); return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fb; }
const LIMIT = Math.max(1, parseInt(arg('limit', '40'), 10) || 40);
const BATCH = Math.max(1, parseInt(arg('batch', '6'), 10) || 6);
const CALL_MS = 240000;

const hash = (s) => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 16);
const clean = (s) => String(s == null ? '' : s).replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const readJson = (p, fb) => { try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { return fb; } };
function withTimeout(p, ms, label) { return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout:' + label)), ms))]); }
function extractJson(text) {
  const s = String(text || ''); const i = s.indexOf('{'); if (i < 0) return null; let d = 0, str = false, esc = false;
  for (let j = i; j < s.length; j++) { const c = s[j]; if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; } if (c === '"') str = true; else if (c === '{') d++; else if (c === '}') { d--; if (!d) { try { return JSON.parse(s.slice(i, j + 1)); } catch (e) { return null; } } } }
  return null;
}

const SYSTEM = 'You are a current-affairs question setter for an Indian government-exam site. You receive numbered news items (title and summary). ' +
  'For each item with a testable fact, write ONE multiple-choice question whose correct answer is stated in that item\'s own title/summary. Four options, ' +
  'exactly one correct, three plausible but wrong; a one-line explanation quoting the item; a "category" (the subject, e.g. Polity, Economy, Environment) and ' +
  '"relevance" ("high"|"medium"|"low") for exam importance. STRICT GROUNDING: use only facts in the item — never add a name, number, date or place it does ' +
  'not contain; a plausible invented specific is a failure. If an item has no testable fact, list its number under "skip". Also give Hindi (Devanagari) ' +
  'question_hi and options_hi (four, same order). Reply JSON only: {"questions":[{"n":<num>,"question":"...","question_hi":"...","options":["...","...","...","..."],' +
  '"options_hi":["...","...","...","..."],"answer":<0-3>,"explanation":"...","explanation_hi":"...","category":"...","relevance":"high|medium|low"}],"skip":[<nums>]}';

async function generate(items) {
  const user = items.map((it, i) => (i + 1) + '. [' + it.section + '] ' + it.title + (it.summary ? '\n   ' + it.summary : '')).join('\n\n');
  const text = await withTimeout(hosted.chat(SYSTEM, user, { numPredict: 6000, temperature: 0.2 }), CALL_MS, 'news');
  return extractJson(text);
}

async function main() {
  if (!hosted.enabled()) { console.error('no model route configured'); process.exitCode = 1; return; }
  const news = readJson(NEWS, null);
  if (!news || !Array.isArray(news.sections)) { console.error('no news.json'); process.exitCode = 1; return; }
  const day = String(news.generatedAt || new Date().toISOString()).slice(0, 10);

  // National, exam-relevant sections first, then every other national section,
  // then the state sections (state-specific items should become questions too).
  const WANT = ['top', 'national', 'international', 'polity', 'business', 'economy', 'science', 'tech', 'environment', 'defence', 'law', 'health', 'education', 'sports'];
  const all = news.sections.slice();
  const byId = {};
  all.forEach((s) => { byId[s.id] = s; });
  const national = all.filter((s) => s.id.indexOf('state:') !== 0);
  const states = all.filter((s) => s.id.indexOf('state:') === 0);
  const ordered = [];
  WANT.forEach((id) => { const s = national.filter((x) => x.id === id)[0]; if (s) ordered.push(s); });
  national.forEach((s) => { if (ordered.indexOf(s) < 0) ordered.push(s); });
  states.forEach((s) => ordered.push(s));
  const emptyImportant = ['defence', 'law', 'environment', 'economy'].filter((id) => { const s = byId[id]; return s && (s.items || []).length === 0; });
  if (emptyImportant.length) console.warn('news-to-ca: NOTE empty feed section(s): ' + emptyImportant.join(', '));

  const picks = [];
  const seen = new Set();
  for (const s of ordered) {
    for (const it of (s.items || [])) {
      const title = clean(it.title);
      if (!title || title.length < 30) continue;
      const key = title.toLowerCase().slice(0, 80);
      if (seen.has(key)) continue;
      seen.add(key);
      picks.push({ section: s.title || s.id, title, summary: clean(it.summary).slice(0, 400), link: it.link || '' });
      if (picks.length >= LIMIT) break;
    }
    if (picks.length >= LIMIT) break;
  }
  if (!picks.length) { console.error('no news items'); process.exitCode = 1; return; }

  const store = readJson(OUT_Q, { questions: [] }); if (!Array.isArray(store.questions)) store.questions = [];
  const seenQ = new Set(store.questions.map((q) => clean(q.question).toLowerCase().slice(0, 120)));

  let added = 0, weak = 0, calls = 0;
  for (let start = 0; start < picks.length; start += BATCH) {
    const slice = picks.slice(start, start + BATCH);
    let res;
    try { res = await generate(slice); } catch (e) { console.error('model failed: ' + e.message); continue; }
    calls++;
    const qs = (res && Array.isArray(res.questions)) ? res.questions : [];
    for (const q of qs) {
      const n = Number(q && q.n); if (!(n >= 1 && n <= slice.length)) continue;
      const it = slice[n - 1];
      const question = clean(q.question); const opts = Array.isArray(q.options) ? q.options.map(clean) : [];
      const ans = Number(q.answer); const expl = clean(q.explanation);
      if (!question || question.length < 20 || opts.length !== 4 || !(ans >= 0 && ans <= 3) || expl.length < 10) { weak++; continue; }
      if (new Set(opts.map((o) => o.toLowerCase())).size !== 4) { weak++; continue; }
      if (isMetaQuestion(question) || hasLeakedReasoning(expl)) { weak++; continue; }
      const key = question.toLowerCase().slice(0, 120);
      if (seenQ.has(key)) { weak++; continue; }
      seenQ.add(key);
      const rel = String(q.relevance || '').toLowerCase();
      store.questions.push({
        id: 'news-' + hash(day + '|' + it.title + '|' + question),
        question,
        question_hi: clean(q.question_hi),
        answer: opts[ans],
        options: opts,
        options_hi: Array.isArray(q.options_hi) ? q.options_hi.map(clean) : [],
        pubDate: day,
        fact: expl,
        explanation_hi: clean(q.explanation_hi),
        category: clean(q.category) || it.section,
        hint: '',
        source: 'news',
        lesson: '',
        relevance: /^(high|medium|low)$/.test(rel) ? rel : '',
      });
      added++;
    }
  }
  store.generatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(OUT_Q), { recursive: true });
  fs.writeFileSync(OUT_Q, JSON.stringify(store), 'utf8');
  console.log('news-to-ca: ' + picks.length + ' item(s) -> ' + added + ' new question(s), ' + weak + ' weak/skipped (day ' + day + ')');
  console.log('LANE_DONE=' + added);
}
main().catch((e) => { console.error('FAIL ' + (e && e.message)); process.exitCode = 1; });