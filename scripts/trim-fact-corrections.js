#!/usr/bin/env node
'use strict';
/*
 * trim-fact-corrections.js — reduce data/fact-corrections.json to a clean set.
 *
 * The audit lanes accumulated ~16.5k corrections; many are noise:
 *   - malformed (missing file/quote/correction)
 *   - no-ops (quote and correction are the same text)
 *   - trivially short quotes (< 12 chars) that match everywhere
 *   - duplicates (same file+quote)
 *   - corrections that merely repeat the quote with a trivial tail
 *   - absurd density (a single lesson carrying 800+ corrections)
 *
 * Kept entries are de-duplicated and capped per file so a page never carries a
 * wall of green tooltips. The injector (apply-fact-corrections.js) already
 * inserts each one once and non-nested; this just removes the noise feeding it.
 *
 *   node scripts/trim-fact-corrections.js [--dry] [--cap N]
 */
const fs = require('fs');
const path = require('path');
const STORE = path.join(__dirname, '..', 'data', 'fact-corrections.json');
const DRY = process.argv.includes('--dry');
const capArg = process.argv.indexOf('--cap');
const CAP = capArg >= 0 ? parseInt(process.argv[capArg + 1], 10) || 50 : 50;

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const store = JSON.parse(fs.readFileSync(STORE, 'utf8'));
const list = Array.isArray(store.corrections) ? store.corrections : [];
const stats = { total: list.length, malformed: 0, short: 0, noop: 0, trivial: 0, repeated: 0, dup: 0, capped: 0, kept: 0 };

const seen = new Set();
const perFile = {};
const out = [];
for (const c of list) {
  if (!c || !c.file || !c.quote || !c.correction) { stats.malformed++; continue; }
  const q = String(c.quote).trim();
  const cor = String(c.correction).trim();
  if (q.length < 12) { stats.short++; continue; }
  const nq = norm(q), nc = norm(cor);
  if (!nq || !nc) { stats.malformed++; continue; }
  if (nq === nc) { stats.noop++; continue; }
  if (nc.startsWith(nq) && nc.length - nq.length < 12) { stats.trivial++; continue; }
  if ((nc.match(new RegExp(esc(nq), 'g')) || []).length > 1) { stats.repeated++; continue; }
  if (seen.has(c.file + '|' + nq)) { stats.dup++; continue; }
  seen.add(c.file + '|' + nq);
  perFile[c.file] = (perFile[c.file] || 0) + 1;
  if (perFile[c.file] > CAP) { stats.capped++; continue; }
  out.push({ file: c.file, quote: q, correction: cor, problem: String(c.problem || '').replace(/\s+/g, ' ').trim(), passes: c.passes, auditCount: c.auditCount, firstAudit: c.firstAudit, lastAudit: c.lastAudit });
  stats.kept++;
}

const next = { updatedAt: new Date().toISOString(), corrections: out };
if (!DRY) fs.writeFileSync(STORE, JSON.stringify(next, null, 2) + '\n', 'utf8');
console.log('trim-fact-corrections (cap ' + CAP + '):');
console.log('  in ' + stats.total + ' -> out ' + stats.kept + '  (dropped: ' + JSON.stringify({ malformed: stats.malformed, short: stats.short, noop: stats.noop, trivial: stats.trivial, repeated: stats.repeated, duplicate: stats.dup, overCap: stats.capped }) + ')');
console.log('  files: ' + Object.keys(perFile).length + (DRY ? '  (dry run, not written)' : ''));