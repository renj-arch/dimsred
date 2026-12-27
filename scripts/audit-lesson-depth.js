#!/usr/bin/env node
'use strict';
// Layer 4: automatic lesson-completeness audit.
//
// Reads data/upsc-lesson-framework.json and scores every UPSC lesson against
// the required exam dimensions. Writes:
//   data/upsc-lesson-depth.json   full per-lesson coverage report
//   data/upsc-gap-queue.json      prioritised queue of missing dimensions
//   upsc/depth-report.html        human-readable coverage dashboard
//
// Usage:
//   node scripts/audit-lesson-depth.js
//   node scripts/audit-lesson-depth.js --dirs=upsc/course/gs
//   node scripts/audit-lesson-depth.js --min-words=200

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FRAMEWORK = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'upsc-lesson-framework.json'), 'utf8'));
const OUT_JSON = path.join(ROOT, 'data', 'upsc-lesson-depth.json');
const OUT_QUEUE = path.join(ROOT, 'data', 'upsc-gap-queue.json');
const OUT_HTML = path.join(ROOT, 'upsc', 'depth-report.html');

function walk(dir, out) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const ent of entries) {
    if (ent.name === 'node_modules' || ent.name === '.git') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) { walk(full, out); continue; }
    if (!ent.name.endsWith('.html')) continue;
    const rel = path.relative(ROOT, full).replace(/\\/g, '/');
    if (/\/lesson-.*\.html$/.test(rel)) out.push(rel);
  }
}

function strip(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<figure[\s\S]*?<\/figure>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function countMatches(text, re) {
  const m = text.match(re);
  return m ? m.length : 0;
}

function evaluate(html, words) {
  const t = strip(html);
  const checks = {
    objectives: /Learning Objectives/i.test(t),
    prerequisites: /Prerequisite/i.test(t),
    conceptual: words >= 1200 ? true : (words >= 800 ? 'partial' : false),
    evolution: /(evolution|historical background|history|timeline|origins)/i.test(t) || countMatches(t, /\b(19|20)\d\d\b/g) >= 4,
    legal: /(Article\s+\d+|Act,?\s+20\d\d|Rules,?\s+20\d\d|Supreme Court|Constitution|judgment|verdict)/i.test(t),
    examples: /<table/i.test(html) || /example-box/i.test(html) || /case study/i.test(t),
    challenges: /(challenge|way forward|issues|concerns|solutions?)/i.test(t),
    initiatives: countMatches(t, /\b(Mission|Scheme|Yojana|Programme|Policy)\b/g) >= 2,
    current: /(202[3-6]|recent|current affairs)/i.test(t),
    prelims: /(Prelims|fact traps|prelims facts)/i.test(t),
    mains: /(Mains|answer writing|answer dimensions)/i.test(t),
    pyq: /(Previous[- ]Year|PYQ|PYQs)/i.test(t),
    model_answers: /Model Answer/i.test(t),
    revision: /(Revision Notes|Quick Revision|One-Page Recall|Rapid Revision)/i.test(t),
    mind_map: /Mind Map/i.test(html),
    mcqs: countMatches(html, /class="q-card"/g) >= 3,
    mains_practice: /(Mains Practice|Mains Question|Mains questions)/i.test(t),
    sources: /(Sources|References|PIB|Primary Source)/i.test(t)
  };
  return checks;
}

function main() {
  const opt = {};
  for (const a of process.argv.slice(2)) {
    const m = /^--([^=]+)(?:=(.*))?$/.exec(a);
    if (m) opt[m[1]] = m[2] === undefined ? true : m[2];
  }
  const minWords = parseInt(opt['min-words'] || '0', 10) || 0;
  let files = [];
  if (opt.dirs) {
    for (const d of String(opt.dirs).split(',')) walk(path.join(ROOT, d.trim()), files);
  } else {
    walk(path.join(ROOT, 'upsc'), files);
  }
  files = [...new Set(files)].sort();

  const lessons = [];
  for (const rel of files) {
    const full = path.join(ROOT, rel);
    let html;
    try { html = fs.readFileSync(full, 'utf8'); } catch (e) { continue; }
    if (html.length > 8 * 1024 * 1024) continue;
    const text = strip(html);
    const words = text ? text.split(/\s+/).length : 0;
    if (words < minWords) continue;
    const checks = evaluate(html, words);
    let score = 0;
    const covered = [], partial = [], missing = [];
    for (const d of FRAMEWORK.dimensions) {
      const v = checks[d.id];
      if (v === true) { score += d.weight; covered.push(d.id); }
      else if (v === 'partial') { score += Math.round(d.weight * 0.5); partial.push(d.id); }
      else missing.push(d.id);
    }
    const h1 = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1];
    const title = h1 ? h1.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() : rel;
    lessons.push({ file: rel, title, words, score, covered, partial, missing });
  }

  lessons.sort((a, b) => a.score - b.score || a.file.localeCompare(b.file));
  const target = FRAMEWORK.targetScore || 80;
  const avg = lessons.length ? Math.round(lessons.reduce((s, l) => s + l.score, 0) / lessons.length) : 0;
  const report = {
    generatedAt: new Date().toISOString(),
    framework: 'data/upsc-lesson-framework.json',
    targetScore: target,
    summary: {
      lessons: lessons.length,
      averageScore: avg,
      complete: lessons.filter((l) => l.score >= target).length,
      incomplete: lessons.filter((l) => l.score < target).length,
      missingDimensionCounts: FRAMEWORK.dimensions.reduce((acc, d) => { acc[d.id] = lessons.filter((l) => l.missing.includes(d.id)).length; return acc; }, {})
    },
    lessons
  };
  fs.writeFileSync(OUT_JSON, JSON.stringify(report, null, 2) + '\n', 'utf8');

  const queue = lessons.filter((l) => l.score < target).map((l) => ({
    file: l.file, title: l.title, score: l.score, missing: l.missing, partial: l.partial
  }));
  fs.writeFileSync(OUT_QUEUE, JSON.stringify({ generatedAt: report.generatedAt, targetScore: target, count: queue.length, queue }, null, 2) + '\n', 'utf8');

  // HTML dashboard (static, safe to deploy)
  const dims = FRAMEWORK.dimensions.map((d) => ({ id: d.id, label: d.label, weight: d.weight, missing: report.summary.missingDimensionCounts[d.id] || 0 }));
  const rows = lessons.slice(0, 150).map((l) => '<tr><td><a href="/' + l.file + '">' + esc(l.title) + '</a><div style="color:#71717a;font-size:.75em">' + l.file + '</div></td><td><b>' + l.score + '%</b></td><td>' + l.words + '</td><td>' + (l.missing.map(esc).join(', ') || '—') + '</td></tr>').join('\n');
  const dimRows = dims.map((d) => '<tr><td>' + esc(d.label) + '</td><td>' + d.weight + '</td><td>' + d.missing + '</td></tr>').join('\n');
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>UPSC Lesson Completeness Audit — vlymbooq</title>
<style>body{background:#09090b;color:#fafafa;font-family:-apple-system,Segoe UI,Roboto,sans-serif;line-height:1.55;margin:0;padding:24px}.wrap{max-width:1100px;margin:0 auto}h1{font-size:1.5em;margin:0 0 6px}h2{font-size:1.1em;margin:28px 0 10px;color:#a78bfa}.sub{color:#a1a1aa;font-size:.9em;margin-bottom:18px}.cards{display:flex;gap:12px;flex-wrap:wrap;margin:16px 0}.card{background:#111113;border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:14px 18px;min-width:150px}.card b{display:block;font-size:1.5em;color:#34d399}.card span{color:#a1a1aa;font-size:.8em}table{width:100%;border-collapse:collapse;font-size:.86em;margin:10px 0}th,td{border:1px solid rgba(255,255,255,.08);padding:8px 10px;text-align:left;vertical-align:top}th{background:rgba(255,255,255,.04)}a{color:#a78bfa;text-decoration:none}.warn{color:#f59e0b}.note{background:#111113;border-left:3px solid #a78bfa;padding:10px 14px;border-radius:6px;color:#a1a1aa;font-size:.85em;margin:14px 0}</style></head>
<body><div class="wrap">
<h1>UPSC Lesson Completeness Audit</h1>
<div class="sub">Layer 4 gap detector · generated ${esc(report.generatedAt)} · target score ${target}%</div>
<div class="cards">
<div class="card"><b>${report.summary.lessons}</b><span>lessons scanned</span></div>
<div class="card"><b>${report.summary.averageScore}%</b><span>average completeness</span></div>
<div class="card"><b>${report.summary.complete}</b><span>meet target (≥${target}%)</span></div>
<div class="card"><b class="warn">${report.summary.incomplete}</b><span>below target / in gap queue</span></div>
</div>
<div class="note">A lesson is not complete because its main heading is explained. Each lesson is scored against the UPSC exam dimensions in <code>data/upsc-lesson-framework.json</code>: objectives, prerequisites, conceptual depth, historical evolution, legal/constitutional provisions, examples, challenges and way forward, government initiatives, current affairs, Prelims facts, Mains dimensions, PYQs, model answers, revision notes, mind map, MCQs, Mains practice and sources. The enrichment queue is <code>data/upsc-gap-queue.json</code>.</div>
<h2>Missing dimensions across lessons</h2>
<table><thead><tr><th>Dimension</th><th>Weight</th><th>Lessons missing it</th></tr></thead><tbody>${dimRows}</tbody></table>
<h2>Lowest-scoring lessons (priority gap queue)</h2>
<table><thead><tr><th>Lesson</th><th>Score</th><th>Words</th><th>Missing dimensions</th></tr></thead><tbody>${rows}</tbody></table>
<p class="sub">Showing first 150 of ${lessons.length} lessons. Full report: <code>data/upsc-lesson-depth.json</code>.</p>
</div></body></html>`;
  try {
    fs.mkdirSync(path.dirname(OUT_HTML), { recursive: true });
    fs.writeFileSync(OUT_HTML, html, 'utf8');
  } catch (e) { /* report html optional */ }

  console.log('[depth] lessons=' + lessons.length + ' avg=' + avg + '% complete=' + report.summary.complete + ' incomplete=' + report.summary.incomplete);
  const topMissing = Object.entries(report.summary.missingDimensionCounts).sort((a, b) => b[1] - a[1]).slice(0, 8);
  console.log('[depth] most-missing dimensions: ' + topMissing.map((x) => x[0] + '=' + x[1]).join(', '));
}

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

if (require.main === module) main();
module.exports = { evaluate, strip };
