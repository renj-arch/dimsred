#!/usr/bin/env node
/*
 * build-audit-status.js - which lessons have actually been fact-audited?
 *
 * The owner could not tell how far the audit had reached, which is a fair
 * question to ask before trusting a page. The state file already records every
 * lesson's audit time, its prose hash and whether it came back clean; this turns
 * that into a page: per lesson, Verified / Flagged / Not yet audited / Changed
 * since audit, with the date.
 *
 *   node scripts/build-audit-status.js   ->  audit-status.html
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const STATE = path.join(ROOT, 'data', 'fact-audit-state.json');
const CORR = path.join(ROOT, 'data', 'fact-corrections.json');
const OUT = path.join(ROOT, 'audit-status.html');

function readJson(f, fb) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fb; } }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function pretty(iso) { const m = String(iso || '').slice(0, 10); return m || ''; }

const state = readJson(STATE, { lessons: {}, clean: {} });
const lessons = state.lessons || {};
const clean = state.clean || {};

const corrections = readJson(CORR, { corrections: [] }).corrections || [];
const correctedByFile = {};
for (const c of corrections) {
  const f = String(c.file || '');
  if (f) correctedByFile[f] = (correctedByFile[f] || 0) + 1;
}

function walk(dir, out) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/^lesson-.*\.html$/.test(e.name)) out.push(p);
  }
  return out;
}

const files = walk(path.join(ROOT, 'upsc', 'course'), []);
const rows = [];
for (const f of files) {
  const rel = path.relative(ROOT, f).replace(/\\/g, '/');
  const auditedAt = lessons[rel] || '';
  let status;
  if (!auditedAt) status = 'never';
  else if (clean[rel] === false) status = 'flagged';
  else {
    // Changed after the audit? The prose hash is the honest test, but mtime is
    // enough here: a page edited after its audit has not been reviewed.
    let stale = false;
    try { stale = fs.statSync(f).mtimeMs > Date.parse(auditedAt) + 60000; } catch { /* ignore */ }
    status = stale ? 'stale' : 'verified';
  }
  const key = rel.replace(/^upsc\/course\//, '').replace(/^(.+)\/lesson-/, '$1/');
  rows.push({ rel, key, auditedAt, status, corrected: correctedByFile[rel] || 0 });
}

const counts = { verified: 0, flagged: 0, never: 0, stale: 0 };
for (const r of rows) counts[r.status]++;

const byFolder = {};
for (const r of rows) {
  const folder = r.rel.split('/')[2] || 'other';
  const g = byFolder[folder] = byFolder[folder] || { verified: 0, flagged: 0, never: 0, stale: 0, rows: [] };
  g[r.status]++;
  g.rows.push(r);
}

const badge = (s) => {
  const map = {
    verified: ['#064e3b', '#34d399', 'Verified'],
    flagged: ['#3b0d0d', '#f87171', 'Flagged'],
    stale: ['#3b2f00', '#fbbf24', 'Changed since audit'],
    never: ['#1f2937', '#9ca3af', 'Not audited yet'],
  };
  const [bg, fg, label] = map[s] || map.never;
  return '<span style="background:' + bg + ';color:' + fg + ';border-radius:999px;padding:1px 8px;font-size:.72em;font-weight:700">' + label + '</span>';
};

const sections = Object.entries(byFolder).sort().map(([folder, g]) => {
  const list = g.rows.sort((a, b) => a.key.localeCompare(b.key)).map((r) => {
    const href = r.rel.replace(/^upsc\//, '');
    return '<tr><td style="padding:6px 10px;border-bottom:1px solid #1f2937"><a href="' + esc(href) + '" style="color:#dbeafe;text-decoration:none">' +
      esc(r.key) + '</a></td><td style="padding:6px 10px;border-bottom:1px solid #1f2937">' + badge(r.status) +
      '</td><td style="padding:6px 10px;border-bottom:1px solid #1f2937;color:#9ca3af;font-size:.82em;white-space:nowrap">' +
      (r.auditedAt ? esc(pretty(r.auditedAt)) : '—') + '</td>' +
      '<td style="padding:6px 10px;border-bottom:1px solid #1f2937;color:#9ca3af;font-size:.82em">' + (r.corrected || '') + '</td></tr>';
  }).join('');
  return '<section style="margin:26px 0"><h2 style="font-size:1.02em;color:#c4b5fd;margin:0 0 6px">' + esc(folder) +
    ' <span style="color:#6b7280;font-size:.8em;font-weight:400">(' + g.verified + ' verified · ' + g.flagged + ' flagged · ' + g.stale + ' changed · ' + g.never + ' never)</span></h2>' +
    '<table style="width:100%;border-collapse:collapse;font-size:.86em"><thead><tr>' +
    '<th style="text-align:left;padding:6px 10px;border-bottom:1px solid #374151;color:#9ca3af">Lesson</th>' +
    '<th style="text-align:left;padding:6px 10px;border-bottom:1px solid #374151;color:#9ca3af">Audit</th>' +
    '<th style="text-align:left;padding:6px 10px;border-bottom:1px solid #374151;color:#9ca3af">Last run</th>' +
    '<th style="text-align:left;padding:6px 10px;border-bottom:1px solid #374151;color:#9ca3af">Corrections</th>' +
    '</tr></thead><tbody>' + list + '</tbody></table></section>';
}).join('');

const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<title>Fact-audit status — vlymbooq</title>' +
  '<meta name="description" content="Which UPSC lessons have been fact-audited, when, and which still carry open flags.">' +
  '</head><body style="margin:0;background:#0a0a0b;color:#e5e7eb;font-family:Inter,system-ui,-apple-system,sans-serif;line-height:1.6">' +
  '<main style="max-width:1000px;margin:0 auto;padding:40px 20px 80px">' +
  '<div style="font-size:.78em;letter-spacing:.14em;color:#9ca3af;text-transform:uppercase">vlymbooq</div>' +
  '<h1 style="font-size:1.9em;margin:6px 0 3px">Fact-audit status</h1>' +
  '<p style="color:#9ca3af;margin:0 0 18px">Every UPSC lesson, with the last time a model read it for factual errors and whether it came back clean. "Changed since audit" means the page was edited after it was read, so the check no longer covers what you are reading.</p>' +
  '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:0 0 20px">' +
  [['verified', counts.verified, '#34d399'], ['flagged', counts.flagged, '#f87171'], ['stale', counts.stale, '#fbbf24'], ['never', counts.never, '#9ca3af']].map(([k, n, c]) =>
    '<div style="background:#111827;border:1px solid #1f2937;border-radius:12px;padding:10px 16px;min-width:110px">' +
    '<div style="font-size:1.7em;font-weight:800;color:' + c + '">' + n + '</div>' +
    '<div style="font-size:.78em;color:#9ca3af;text-transform:uppercase;letter-spacing:.08em">' + k + '</div></div>').join('') +
  '<div style="background:#111827;border:1px solid #1f2937;border-radius:12px;padding:10px 16px;min-width:110px">' +
  '<div style="font-size:1.7em;font-weight:800;color:#93c5fd">' + rows.length + '</div>' +
  '<div style="font-size:.78em;color:#9ca3af;text-transform:uppercase;letter-spacing:.08em">lessons</div></div>' +
  '</div>' + sections +
  '<section style="margin:34px 0 0;padding:16px;border:1px dashed #374151;border-radius:12px;color:#9ca3af;font-size:.84em">' +
  '<strong style="color:#e5e7eb">What the audit does and does not prove.</strong> A model reads the lesson text (now including practice questions and the sections injected at deploy) and reports statements that are factually wrong. Two models must agree before a correction is applied, and a fix is only written if the wrong phrase appears verbatim. It is not a per-claim source check: a plausible statement can pass. "Verified" means it was read and nothing was flagged, not that every sentence was proved.' +
  '</section></main></body></html>\n';

fs.writeFileSync(OUT, html);
console.log('audit-status.html | verified ' + counts.verified + ', flagged ' + counts.flagged + ', stale ' + counts.stale +
  ', never ' + counts.never + ' of ' + rows.length + ' lesson(s)');