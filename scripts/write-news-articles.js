#!/usr/bin/env node
'use strict';
/*
 * write-news-articles.js — turn each news item's headline+summary into a DETAILED,
 * well-structured report (a standfirst + several paragraphs), the way a wire
 * correspondent files a story. Grounded strictly on the item's own text: the
 * model may expand the writing, never invent a name, number, quote or cause.
 *
 * Output: adds `standfirst` + `body` to items in data/news.json.
 *   node scripts/write-news-articles.js --limit 6 --dry
 *   node scripts/write-news-articles.js --limit 6
 */
const fs = require('fs');
const path = require('path');
const hosted = require('./lib/hosted');

const ROOT = path.resolve(__dirname, '..');
const NEWS = path.join(ROOT, 'data', 'news.json');
const STATE = path.join(ROOT, 'data', 'news-articles-state.json');
function arg(n, d) { const i = process.argv.indexOf('--' + n); return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d; }
const LIMIT = Math.max(1, parseInt(arg('limit', '6'), 10) || 6);
const DRY = process.argv.includes('--dry');
const DEADLINE_MIN = parseInt(process.env.NEWS_ARTICLES_DEADLINE_MIN || '30', 10) || 30;
const CALL_MS = parseInt(process.env.NEWS_ARTICLES_CALL_MS || '120000', 10) || 120000;
const clean = (s) => String(s == null ? '' : s).replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const readJson = (p, fb) => { try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { return fb; } };
function extractJson(t) { const i = String(t || '').indexOf('{'); if (i < 0) return null; let d = 0, str = false, esc = false; for (let j = i; j < t.length; j++) { const c = t[j]; if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; } if (c === '"') str = true; else if (c === '{') d++; else if (c === '}') { d--; if (!d) { try { return JSON.parse(t.slice(i, j + 1)); } catch (e) { return null; } } } } return null; }

const SYSTEM = 'You are a veteran wire-service correspondent filing for a national daily. ' +
  'Given a headline, the source, and a short summary, write a DETAILED, factual news report: a one-line standfirst ("dek") and 4-5 tight paragraphs — ' +
  'the lede (most important fact first, in one sentence), context/background, why it matters, and what happens next. ' +
  'Attribute to the named source. Use ONLY facts present in the given text: never invent a name, number, date, quotation, figure or cause. ' +
  'Neutral, precise, active voice, no opinion, no clickbait. Reply JSON only: {"standfirst":"...","body":["para 1","para 2","para 3"]}';

async function write(item) {
  const user = 'HEADLINE: ' + clean(item.title) + '\nSOURCE: ' + clean(item.source || item.domain || '') +
    '\nSECTION: ' + clean(item.section || '') + '\nSUMMARY: ' + clean(item.summary || '');
  let json = null;
  try {
    const out = await Promise.race([
      hosted.chat(SYSTEM, user, { numPredict: 2000, temperature: 0.4 }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), CALL_MS)),
    ]);
    json = extractJson(out);
  } catch (e) { return null; }
  if (!json) return null;
  const standfirst = clean(json.standfirst);
  const body = (Array.isArray(json.body) ? json.body : []).map(clean).filter((p) => p.length >= 40);
  if (!standfirst || body.length < 2) return null;
  return { standfirst, body };
}

async function main() {
  if (!hosted.enabled()) { console.error('no model route'); process.exit(1); }
  const news = readJson(NEWS, null);
  if (!news || !Array.isArray(news.sections)) { console.error('no data/news.json'); process.exit(1); }
  const state = readJson(STATE, { done: {} }); state.done = state.done || {};
  const started = Date.now();
  let written = 0;
  for (const sec of news.sections) {
    for (const item of (sec.items || [])) {
      if (written >= LIMIT) break;
      if ((Date.now() - started) / 60000 > DEADLINE_MIN) break;
      if (item.body && item.body.length) continue;
      if (state.done[item.id]) continue;
      const r = await write(item);
      if (!r) continue;
      item.standfirst = r.standfirst; item.body = r.body;
      state.done[item.id] = new Date().toISOString().slice(0, 10);
      written++;
      console.log('  + ' + clean(item.title).slice(0, 70));
    }
  }
  if (!DRY) { news.articlesUpdatedAt = new Date().toISOString(); fs.writeFileSync(NEWS, JSON.stringify(news)); fs.writeFileSync(STATE, JSON.stringify(state)); }
  console.log('news-articles: ' + written + ' detailed report(s) written');
  console.log('LANE_DONE=' + written);
  process.exit(0);
}
main().catch((e) => { console.error('FAIL ' + e.message); process.exit(1); });