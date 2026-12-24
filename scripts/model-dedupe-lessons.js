#!/usr/bin/env node
// DISABLED by owner request (2026-12-24): this script deletes or removes content.
// It exits without changing anything unless ALLOW_CLEANUP=1 is explicitly set.
if (process.env.ALLOW_CLEANUP !== '1') { console.log('[disabled] ' + require('path').basename(__filename) + ': deletion/cleanup skipped'); process.exit(0); }
'use strict';
/*
 * model-dedupe-lessons.js — use the model to find REWORDED duplicate sections
 * within a lesson and drop the repeats.
 *
 * The heuristic pass (dedupe-lesson-sections.js) only catches sections that
 * share many exact words. It misses a scheme or event explained three times
 * under three different headings with different numbers (Operation Greens x3).
 * Here the model reads the section headings + bodies and returns, for each
 * earlier section, the later sections that merely restate it.
 *
 *   node scripts/model-dedupe-lessons.js upsc/course/mains-gs3/lesson-food-processing.html
 *   node scripts/model-dedupe-lessons.js --dir upsc/course --limit 20
 */
const fs = require('fs');
const path = require('path');
const hosted = require('./lib/hosted');

// Pages listed in content-baseline.json carry deploy-gated markers (for
// example id="chemistry" / id="biology" on lesson-general-science.html).
// The model dedupe once dropped those sections; never touch these pages.
const BASELINE_PROTECTED = {};
try {
  const _bl = JSON.parse(fs.readFileSync(path.join(__dirname, 'content-baseline.json'), 'utf8'));
  (_bl.pages || []).forEach(function (pg) { BASELINE_PROTECTED[String(pg.path).replace(/\\/g, '/')] = 1; });
} catch (e) { /* no baseline */ }

const ROOT = path.resolve(__dirname, '..');
function arg(n, d) { const i = process.argv.indexOf('--' + n); return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d; }
const LIMIT = Math.max(1, parseInt(arg('limit', '20'), 10) || 20);
const DIR = arg('dir', '');
const DRY = process.argv.includes('--dry');
const FILES = process.argv.slice(2).filter((a) => !a.startsWith('--') && a.endsWith('.html'));

function stripTags(s) { return String(s).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&lt;|&gt;/g, ' ').replace(/\s+/g, ' ').trim(); }
function extractJson(text) { const i = text.indexOf('{'); if (i < 0) return null; let d = 0, str = false, esc = false; for (let j = i; j < text.length; j++) { const c = text[j]; if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; } if (c === '"') str = true; else if (c === '{') d++; else if (c === '}') { d--; if (!d) { try { return JSON.parse(text.slice(i, j + 1)); } catch (e) { return null; } } } } return null; }

const SYSTEM = 'You are a meticulous editor of exam study material. You receive numbered lesson sections (heading + body). ' +
  'Identify sections that state the SAME facts as an EARLIER section — reworded duplicates about the same topic (same scheme, ' +
  'event, person or concept), even when the headings and the numbers differ slightly. Do NOT flag sections that add genuinely ' +
  'new facts. Reply JSON only: {"duplicates":[{"keep":<number>,"drop":[<numbers>]}]} where "keep" is the fullest earlier ' +
  'section and "drop" lists later sections that merely restate it. If none, {"duplicates":[]}.';

async function dedupeFile(fp) {
  const _rel = path.relative(ROOT, fp).replace(/\\/g, '/');
  if (BASELINE_PROTECTED[_rel]) return 'protected';
  let html; try { html = fs.readFileSync(fp, 'utf8'); } catch (e) { return 'skip'; }
  if (html.indexOf('lesson-body') === -1) return 'skip';
  if (html.indexOf('<!-- depth-enrich:start -->') !== -1) return 'protected-enrich';
  // strip the lesson-toc block so the TOC lane can rebuild it.
  html = html.replace(/<!-- lesson-toc --><style>[\s\S]*?<\/style><nav class="lesson-toc">[\s\S]*?<\/nav>\s*/g, '');
  const lb = html.indexOf('<div class="lesson-body"'); if (lb < 0) return 'skip';
  const bounds = [html.indexOf('Practice Questions', lb), html.indexOf('id="practice-qs"', lb), html.indexOf('<script>', lb)].filter((x) => x > lb);
  const scopeEnd = bounds.length ? Math.min.apply(null, bounds) : html.length;
  const head = html.slice(0, lb), scope = html.slice(lb, scopeEnd), tail = html.slice(scopeEnd);
  const h3re = /<h3\b[^>]*>[\s\S]*?<\/h3>/g; const marks = []; let m;
  while ((m = h3re.exec(scope)) !== null) marks.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
  if (marks.length < 2) return 'no-sections';
  const secs = [];
  marks.forEach((s, i) => {
    const e = i + 1 < marks.length ? marks[i + 1].start : scope.length;
    const heading = stripTags(s.text.replace(/<\/?h3[^>]*>/g, ''));
    const body = stripTags(scope.slice(s.end, e));
    if (!heading || heading === 'learning objectives' || heading === 'key concepts') return;
    secs.push({ heading, body, start: s.start, end: e });
  });
  if (secs.length < 2) return 'no-sections';
  const user = secs.map((s, k) => '(' + (k + 1) + ') HEADING: ' + s.heading + '\nBODY: ' + s.body.slice(0, 700)).join('\n\n');
  let json = null;
  try { json = extractJson(await hosted.chat(SYSTEM, user, { numPredict: 3000, temperature: 0 })); } catch (e) { return 'model-fail'; }
  const dups = (json && Array.isArray(json.duplicates)) ? json.duplicates : [];
  const drop = [];
  dups.forEach((d) => { (d.drop || []).forEach((n) => { const idx = Number(n) - 1; if (idx >= 0 && idx < secs.length && idx !== Number(d.keep) - 1 && secs[idx].body.length <= secs[Number(d.keep) - 1].body.length) drop.push([secs[idx].start, secs[idx].end]); }); });
  if (!drop.length) return 'clean';
  drop.sort((a, b) => b[0] - a[0]);
  let sc = scope; drop.forEach((d) => { sc = sc.slice(0, d[0]) + sc.slice(d[1]); });
  // Safety guard: never let a model over-drop. If the plan removes more than
  // 30% of the editable body, refuse and leave the page intact.
  const removedBytes = scope.length - sc.length;
  if (scope.length && removedBytes > scope.length * 0.30) return 'refused-guard';
  if (!DRY) fs.writeFileSync(fp, head + sc + tail, 'utf8');
  return 'deduped(' + drop.length + ')';
}

async function main() {
  if (!hosted.enabled()) { console.error('no model route'); process.exitCode = 1; return; }
  let list = FILES;
  if (DIR) {
    list = [];
    (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (/lesson-.*\.html$/.test(e.name)) list.push(f); } })(path.join(ROOT, DIR));
    list = list.slice(0, LIMIT);
  }
  if (!list.length) { console.error('usage: node scripts/model-dedupe-lessons.js <file.html ...> | --dir DIR --limit N'); process.exitCode = 2; return; }
  const stats = {};
  for (const f of list) {
    const rel = path.relative(ROOT, f).replace(/\\/g, '/');
    const res = await dedupeFile(f);
    stats[res.split('(')[0]] = (stats[res.split('(')[0]] || 0) + 1;
    if (res.startsWith('deduped')) console.log('  ' + res + '  ' + rel);
  }
  console.log('model-dedupe: ' + list.length + ' lesson(s)');
  Object.keys(stats).forEach((k) => console.log('  ' + k + ': ' + stats[k]));
  process.exit(0); // force exit: a slow hosted call must not hang the lane
}
main().catch((e) => { console.error('FAIL ' + e.message); process.exit(1); });
