#!/usr/bin/env node
'use strict';
/*
 * lesson-clarity.js — make dense lesson paragraphs plain, WITHOUT changing facts.
 *
 * For the longest <p> paragraphs in a lesson, ask the model to rewrite them in
 * simpler English (shorter sentences, plainer words) while keeping every number,
 * date, name and qualifier. A rewrite is applied only when:
 *   - every number in the original still appears in the rewrite,
 *   - it is not bloated (< 1.6x the original length),
 *   - the original paragraph still appears verbatim in the file.
 * Anything that fails is left untouched. Bounded per run.
 *
 *   node scripts/lesson-clarity.js --dir upsc/course --limit 8 --dry
 *   node scripts/lesson-clarity.js --dir upsc/course --limit 8
 */
const fs = require('fs');
const path = require('path');
const hosted = require('./lib/hosted');

const ROOT = path.resolve(__dirname, '..');
function arg(n, d) { const i = process.argv.indexOf('--' + n); return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d; }
const DIR = arg('dir', '');
const LIMIT = Math.max(1, parseInt(arg('limit', '8'), 10) || 8);
const MAXPARA = Math.max(1, parseInt(arg('paras', '3'), 10) || 3);
const DRY = process.argv.includes('--dry');
const DEADLINE_MIN = parseInt(process.env.CLARITY_DEADLINE_MIN || '35', 10) || 35;
const CALL_MS = parseInt(process.env.CLARITY_CALL_MS || '150000', 10) || 150000;

const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const strip = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
function numbers(s) { return (String(s).match(/\b\d+(?:[.,]\d+)?%?\b/g) || []).sort(); }
function words(s) { return strip(s).split(/\s+/).filter(Boolean).length; }
function extractJson(text) { const i = String(text || '').indexOf('{'); if (i < 0) return null; let d = 0, str = false, esc = false; for (let j = i; j < text.length; j++) { const c = text[j]; if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; } if (c === '"') str = true; else if (c === '{') d++; else if (c === '}') { d--; if (!d) { try { return JSON.parse(text.slice(i, j + 1)); } catch (e) { return null; } } } } return null; }

const SYSTEM = 'You are an editor making exam study prose easier to read WITHOUT changing meaning. ' +
  'Rewrite the paragraph in plain, clear English: shorter sentences, simpler words, same facts. ' +
  'You MUST keep every number, date, name, technical term and qualifier exactly. Do not add or remove any fact. ' +
  'Do not summarise or shorten the content. Reply JSON only: {"rewrite":"..."}';

async function simplify(text) {
  if (words(text) < 60) return null;
  let json = null;
  try {
    const out = await Promise.race([
      hosted.chat(SYSTEM, 'PARAGRAPH:\n' + text, { numPredict: 1400, temperature: 0.3 }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), CALL_MS)),
    ]);
    json = extractJson(out);
  } catch (e) { return null; }
  const rw = clean(json && json.rewrite);
  if (!rw || rw.length < 40) return null;
  const a = numbers(text), b = numbers(rw);
  for (const x of a) { if (b.indexOf(x) === -1) return null; } // every number must survive
  if (rw.length > text.length * 1.6) return null; // no bloat
  return rw;
}

async function processFile(fp, remaining) {
  let html; try { html = fs.readFileSync(fp, 'utf8'); } catch (e) { return 0; }
  if (html.indexOf('lesson-body') === -1) return 0;
  const lb = html.indexOf('<div class="lesson-body"'); if (lb < 0) return 0;
  const endMarkers = [html.indexOf('Practice Questions', lb), html.indexOf('id="practice-qs"', lb), html.indexOf('<script>', lb)].filter((x) => x > lb);
  const scopeEnd = endMarkers.length ? Math.min.apply(null, endMarkers) : html.length;
  const scope = html.slice(lb, scopeEnd);
  const re = /<p\b[^>]*>([\s\S]*?)<\/p>/g;
  const cands = []; let m;
  while ((m = re.exec(scope)) !== null) {
    const raw = m[0], inner = m[1];
    const txt = clean(strip(inner));
    if (words(txt) >= 60 && !/^practice|^answer|^question/i.test(txt)) cands.push({ start: m.index, end: m.index + raw.length, raw: raw, txt: txt });
  }
  if (!cands.length) return 0;
  cands.sort((x, y) => words(y.txt) - words(x.txt));
  const picks = cands.slice(0, Math.min(MAXPARA, remaining));
  const repl = [];
  for (const c of picks) {
    const rw = await simplify(c.txt);
    if (rw) repl.push({ raw: c.raw, neu: '<p>' + rw + '</p>' });
  }
  if (!repl.length) return 0;
  if (!DRY) {
    let out = html;
    for (const r of repl) { const at = out.indexOf(r.raw); if (at >= 0) out = out.slice(0, at) + r.neu + out.slice(at + r.raw.length); }
    fs.writeFileSync(fp, out, 'utf8');
  }
  return repl.length;
}

(async () => {
  if (!hosted.enabled()) { console.error('no model route'); process.exit(1); }
  if (!DIR) { console.error('usage: --dir <course dir> [--limit N] [--paras K] [--dry]'); process.exit(2); }
  const files = [];
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (/lesson-.*\.html$/.test(e.name)) files.push(f); } })(path.join(ROOT, DIR));
  const started = Date.now();
  let done = 0, lessons = 0;
  for (const f of files) {
    if (lessons >= LIMIT) break;
    if ((Date.now() - started) / 60000 > DEADLINE_MIN) break;
    const n = await processFile(f, MAXPARA);
    if (n) { lessons++; done += n; console.log('  simplified ' + n + ' para  ' + path.relative(ROOT, f).replace(/\\/g, '/')); }
  }
  console.log('lesson-clarity: ' + done + ' paragraph(s) simplified in ' + lessons + ' lesson(s)' + (DRY ? ' (dry)' : ''));
  process.exit(0);
})();