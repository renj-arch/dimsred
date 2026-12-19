#!/usr/bin/env node
'use strict';
/*
 * invent-timeline.js — the model writes a COMPLETE chronology for a topic.
 *
 * The Timeline Map (map.html) is built deterministically from year-mentions in
 * the corpus, so topics whose facts lack years show no chronology ("undated").
 * This lane asks the model for the full chronology of a topic — every
 * well-documented event, smallest included, earliest to latest — and stores it
 * per lesson so the map can attach it.
 *
 *   node scripts/invent-timeline.js --limit 8 --dry
 *   node scripts/invent-timeline.js --limit 8
 */
const fs = require('fs');
const path = require('path');
const hosted = require('./lib/hosted');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'timeline-events.json');
const STATE = path.join(ROOT, 'data', 'timeline-events-state.json');
function arg(n, d) { const i = process.argv.indexOf('--' + n); return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d; }
const LIMIT = Math.max(1, parseInt(arg('limit', '8'), 10) || 8);
const DIR = arg('dir', '');
const DRY = process.argv.includes('--dry');
const DEADLINE_MIN = parseInt(process.env.TIMELINE_DEADLINE_MIN || '35', 10) || 35;
const CALL_MS = parseInt(process.env.TIMELINE_CALL_MS || '150000', 10) || 150000;
const clean = (s) => String(s == null ? '' : s).replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const readJson = (p, fb) => { try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { return fb; } };
function extractJson(t) { const i = String(t || '').indexOf('{'); if (i < 0) return null; let d = 0, str = false, esc = false; for (let j = i; j < t.length; j++) { const c = t[j]; if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; } if (c === '"') str = true; else if (c === '{') d++; else if (c === '}') { d--; if (!d) { try { return JSON.parse(t.slice(i, j + 1)); } catch (e) { return null; } } } } return null; }

const SYSTEM = 'You are a history consultant for an Indian civil-services exam. For the given topic, write a COMPLETE chronology: ' +
  'EVERY well-documented event with its year, from the earliest to the latest, including the smallest ones an exam might ask ' +
  '(acts, battles, treaties, firsts, founding dates, amendments, discoveries). Do not omit minor dated events; be exhaustive. ' +
  'Use only historically established events — never invent or guess a date. year is a number (negative for BCE). ' +
  'Reply JSON only: {"events":[{"year":1857,"label":"short event name","desc":"one line"}]}';

function topicOf(html, rel) {
  var m = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || html.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i) || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return clean(m ? m[1] : rel).slice(0, 120);
}

async function chronology(topic) {
  let json = null;
  try {
    const out = await Promise.race([
      hosted.chat(SYSTEM, 'TOPIC: ' + topic, { numPredict: 3000, temperature: 0.2 }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), CALL_MS)),
    ]);
    json = extractJson(out);
  } catch (e) { return null; }
  if (!json || !Array.isArray(json.events)) return null;
  const events = json.events.map((e) => ({ year: Number(e && e.year), label: clean(e && e.label), desc: clean(e && e.desc) }))
    .filter((e) => Number.isFinite(e.year) && e.year > -5000 && e.year < 2200 && e.label);
  if (events.length < 3) return null;
  events.sort((a, b) => a.year - b.year);
  return events;
}

function walk(dir, out) {
  let es = []; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of es) { const f = path.join(dir, e.name); if (e.isDirectory()) { if (e.name !== 'node_modules' && e.name !== '.git') walk(f, out); } else if (/lesson-[A-Za-z0-9_-]+\.html$/.test(e.name)) out.push(f); }
  return out;
}

(async () => {
  if (!hosted.enabled()) { console.error('no model route'); process.exit(1); }
  const store = readJson(OUT, {}); const state = readJson(STATE, { done: {} }); state.done = state.done || {};
  const files = walk(ROOT, []);
  files.sort((a, b) => { let ma = 0, mb = 0; try { ma = fs.statSync(a).mtimeMs; } catch (e) {} try { mb = fs.statSync(b).mtimeMs; } catch (e) {} return mb - ma; });
  const started = Date.now();
  let done = 0, lessons = 0;
  for (const f of files) {
    if (lessons >= LIMIT) break;
    if ((Date.now() - started) / 60000 > DEADLINE_MIN) break;
    const rel = path.relative(ROOT, f).replace(/\\/g, '/');
    if (state.done[rel]) continue;
    let html; try { html = fs.readFileSync(f, 'utf8'); } catch (e) { continue; }
    if (html.indexOf('lesson-body') === -1) continue;
    const topic = topicOf(html, rel);
    if (!topic || topic.length < 4) continue;
    const ev = await chronology(topic);
    if (!ev) continue;
    store[rel] = { topic: topic, events: ev, generatedAt: new Date().toISOString() };
    state.done[rel] = true; done += ev.length; lessons++;
    console.log('  + ' + ev.length + ' events  ' + rel + '  (' + topic.slice(0, 50) + ')');
  }
  if (!DRY) { fs.writeFileSync(OUT, JSON.stringify(store)); fs.writeFileSync(STATE, JSON.stringify(state)); }
  console.log('invent-timeline: ' + done + ' event(s) across ' + lessons + ' topic(s)');
  console.log('LANE_DONE=' + lessons);
  process.exit(0);
})().catch((e) => { console.error('FAIL ' + e.message); process.exit(1); });