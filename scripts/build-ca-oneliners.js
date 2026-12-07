#!/usr/bin/env node
/**
 * build-ca-oneliners.js — the day's current-affairs one-liners, English + Hindi.
 *
 * The English line is taken verbatim from the dated current-affairs bank (the
 * `fact` field of data/current-affairs-quiz.json). The model is asked ONLY to
 * translate that line into Hindi: it must not add, drop or change a fact. So
 * the one-liners cannot invent anything the quiz did not already assert.
 *
 * Output: data/ca-oneliners.json  { generatedAt, days: { "YYYY-MM-DD": [ {en, hi, cat} ] } }
 *
 *   node scripts/build-ca-oneliners.js                 # last 30 days, incremental
 *   node scripts/build-ca-oneliners.js --days 60 --per-day 25 --force
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROUTES = { NVAPI: 'NVIDIA_API_KEY', GROQ: 'GROQ_API_KEY', OPENROUTER: 'OPENROUTER_API_KEY', GH_MODELS: 'GH_MODELS_TOKEN', GEMINI: 'GEMINI_API_KEY' };
for (const f of Object.keys(ROUTES)) if (process.env[ROUTES[f]] && process.env[f] !== '0') process.env[f] = '1';
const hosted = require('./lib/hosted');

const ROOT = path.resolve(__dirname, '..');
const IN = path.join(ROOT, 'data', 'current-affairs-quiz.json');
const OUT = path.join(ROOT, 'data', 'ca-oneliners.json');

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fallback;
}
const DAYS = parseInt(arg('days', '30'), 10) || 30;
const PER_DAY = parseInt(arg('per-day', '25'), 10) || 25;
const FORCE = process.argv.includes('--force');
const DEADLINE_MIN = parseInt(process.env.ONELINERS_DEADLINE_MIN || '40', 10) || 40;

function readJson(file, fb) { try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { return fb; } }
const clean = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

function extractLines(text) {
  const s = String(text || '');
  const i = s.indexOf('{');
  if (i < 0) return null;
  let d = 0, str = false, esc = false;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; }
    if (c === '"') str = true;
    else if (c === '{') d++;
    else if (c === '}') { d--; if (!d) { try { return JSON.parse(s.slice(i, j + 1)); } catch (e) { return null; } } }
  }
  return null;
}

const SYSTEM = 'You translate English current-affairs lines for an Indian civil-services exam site. ' +
  'Translate each numbered line into clear, formal Hindi (Devanagari). Rules: do NOT add, drop, alter or ' +
  'explain any fact; keep every number, date, unit and abbreviation accurate; render proper nouns and ' +
  'abbreviations (PIB, ISRO, RBI, GDP, etc.) in their customary Hindi form or transliterate them into ' +
  'Devanagari. Keep each line one sentence. ' +
  'Reply with JSON only: {"lines":[{"hi":"<Hindi line>"}]} in exactly the same order and count as the input.';

async function translateLines(lines) {
  const user = lines.map((l, i) => (i + 1) + '. ' + l).join('\n');
  const text = await hosted.chat(SYSTEM, user, { numPredict: 6000, temperature: 0.1 });
  const j = extractLines(text);
  if (!j || !Array.isArray(j.lines)) return null;
  return j.lines;
}

async function main() {
  if (!FORCE && !hosted.enabled()) { console.error('no model route configured'); process.exitCode = 1; return; }
  const bank = readJson(IN, null);
  if (!bank || !Array.isArray(bank.questions)) { console.error('no dated bank at ' + IN); process.exitCode = 1; return; }

  const byDate = {};
  for (const q of bank.questions) {
    const date = String(q.pubDate || q.date || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    (byDate[date] = byDate[date] || []).push(q);
  }
  const dates = Object.keys(byDate).sort().reverse().slice(0, DAYS);

  const store = readJson(OUT, { generatedAt: null, days: {} });
  store.days = store.days || {};

  const startedAt = Date.now();
  let added = 0, translated = 0;
  for (const date of dates) {
    if ((Date.now() - startedAt) / 60000 > DEADLINE_MIN) { console.log('deadline reached'); break; }
    if (!FORCE && store.days[date] && store.days[date].length) continue; // already done
    const lines = [];
    const seen = new Set();
    for (const q of byDate[date]) {
      const en = clean(q.fact || q.explanation || '');
      if (en.length < 25 || seen.has(en)) continue;
      seen.add(en);
      lines.push({ en, cat: clean(q.category || 'Current Affairs') });
      if (lines.length >= PER_DAY) break;
    }
    if (!lines.length) continue;
    let hi = null;
    try { hi = await translateLines(lines.map((l) => l.en)); }
    catch (e) { console.error('  ' + date + ': translate failed - ' + e.message); continue; }
    if (!hi || hi.length !== lines.length) { console.error('  ' + date + ': bad translation reply, skipped'); continue; }
    store.days[date] = lines.map((l, i) => ({ en: l.en, hi: clean(hi[i] && hi[i].hi), cat: l.cat })).filter((l) => l.hi);
    translated += store.days[date].length;
    added++;
    store.generatedAt = new Date().toISOString();
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, JSON.stringify(store), 'utf8');
    console.log('  ' + date + ': ' + store.days[date].length + ' one-liner(s)');
  }
  store.generatedAt = new Date().toISOString();
  fs.writeFileSync(OUT, JSON.stringify(store), 'utf8');
  console.log('oneliners: ' + added + ' new day(s), ' + translated + ' line(s); file ' +
    (fs.existsSync(OUT) ? (fs.statSync(OUT).size / 1024).toFixed(0) + ' KB' : 'none'));
  console.log('LANE_DONE=' + added);
}

main().catch((e) => { console.error('FAIL ' + (e && e.message)); process.exitCode = 1; });
