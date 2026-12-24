#!/usr/bin/env node
'use strict';
// Blueprint coverage gate for generated papers.
//
// Checks every full-length generated paper and every daily practice set that
// carries blueprint metadata against data/exam-blueprints.json:
//   - total questions, marks and duration match the blueprint
//   - every blueprint section is present with the expected question count
//   - no malformed question (paper-quality.badQuestion)
// Legacy practice sets without blueprint metadata are counted as skipped
// (reported, not failed) so older papers do not block the lane.
//
// Usage:
//   node scripts/audit-paper-blueprints.js
//   node scripts/audit-paper-blueprints.js --recent-days=2   # gate a fresh run
//   node scripts/audit-paper-blueprints.js --update-baseline
//   node scripts/audit-paper-blueprints.js --ratchet

const fs = require('fs');
const path = require('path');
const pq = require('./lib/paper-quality');

const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'papers-data');
const REPORT = path.join(ROOT, 'data', 'paper-blueprint-audit.json');
const BP = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'exam-blueprints.json'), 'utf8'));
const EXAMS = BP.exams || {};

function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
function sectionCounts(data) {
  const counts = {};
  for (const q of (data.questions || [])) {
    const k = norm(q.section || '');
    if (!k) continue;
    counts[k] = (counts[k] || 0) + 1;
  }
  return counts;
}
function matchPattern(examKey, data) {
  const exam = EXAMS[examKey];
  if (!exam || !Array.isArray(exam.papers)) return null;
  if (data.blueprint && data.blueprint.paper) {
    const hit = exam.papers.find((p) => p.id === data.blueprint.paper);
    if (hit) return hit;
  }
  const actualNames = new Set(Object.keys(sectionCounts(data)));
  if (data.sectionsMeta) for (const sm of data.sectionsMeta) actualNames.add(norm(sm.name));
  let best = null, bestScore = 0;
  for (const p of exam.papers) {
    let score = 0;
    for (const s of (p.sections || [])) {
      if (actualNames.has(norm(s.name))) score++;
    }
    if (score > bestScore) { best = p; bestScore = score; }
  }
  return bestScore >= 1 ? best : null;
}

function auditFile(file) {
  let data;
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return { file, skip: 'unreadable' }; }
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const examKey = data.folder || '';
  const isFull = data.kind === 'full' || /-full-/.test(String(data.slug || ''));
  const hasPlan = data.blueprint && Array.isArray(data.blueprint.sections) && data.blueprint.sections.length > 0;
  if (!isFull && !hasPlan) return { file: rel, legacy: true };
  if (!EXAMS[examKey]) return { file: rel, warning: 'no blueprint for exam "' + examKey + '"' };

  const pattern = matchPattern(examKey, data);
  if (!pattern) return { file: rel, warning: 'no matching blueprint paper for ' + examKey };

  const errors = [];
  const warnings = [];
  const qs = data.questions || [];
  const actual = sectionCounts(data);
  const bad = qs.filter((q) => pq.badQuestion(q));
  if (bad.length) errors.push({ code: 'bad-questions', detail: bad.length + ' malformed question(s)' });

  if (isFull) {
    if (qs.length !== pattern.total) errors.push({ code: 'total', detail: 'questions ' + qs.length + ' != blueprint ' + pattern.total });
    if (pattern.marks != null && data.totalMarks != null && Number(data.totalMarks) !== Number(pattern.marks)) {
      errors.push({ code: 'marks', detail: 'totalMarks ' + data.totalMarks + ' != blueprint ' + pattern.marks });
    }
    if (pattern.duration != null && data.timerMinutes != null && Number(data.timerMinutes) !== Number(pattern.duration)) {
      errors.push({ code: 'duration', detail: 'timerMinutes ' + data.timerMinutes + ' != blueprint ' + pattern.duration });
    }
    for (const s of (pattern.sections || [])) {
      const want = s.count || 0;
      const got = actual[norm(s.name)] || 0;
      if (got !== want) errors.push({ code: 'section-count', detail: '"' + s.name + '": ' + got + ' != blueprint ' + want });
    }
    const expectedKeys = new Set((pattern.sections || []).map((s) => norm(s.name)));
    for (const k of Object.keys(actual)) {
      if (!expectedKeys.has(k)) errors.push({ code: 'extra-section', detail: 'unexpected section "' + k + '" (' + actual[k] + ' questions)' });
    }
    if (pattern.provisional) warnings.push('blueprint pattern is provisional');
  } else {
    const plan = data.blueprint.sections;
    const planSum = plan.reduce((a, s) => a + (s.count || 0), 0);
    if (planSum !== qs.length) errors.push({ code: 'total', detail: 'questions ' + qs.length + ' != planned ' + planSum });
    for (const s of plan) {
      const got = actual[norm(s.name)] || 0;
      if (got !== (s.count || 0)) errors.push({ code: 'section-count', detail: '"' + s.name + '": ' + got + ' != planned ' + s.count });
    }
    const expectedKeys = new Set(plan.map((s) => norm(s.name)));
    for (const k of Object.keys(actual)) {
      if (!expectedKeys.has(k)) errors.push({ code: 'extra-section', detail: 'unexpected section "' + k + '" (' + actual[k] + ' questions)' });
    }
    const bp = data.blueprint;
    if (bp.total && bp.marks) {
      const expMarks = Math.round(bp.marks * qs.length / bp.total);
      if (data.totalMarks != null && Math.abs(Number(data.totalMarks) - expMarks) > 1) {
        errors.push({ code: 'marks', detail: 'totalMarks ' + data.totalMarks + ' != expected ~' + expMarks });
      }
      const expMin = Math.max(1, Math.round((bp.duration || 0) * qs.length / bp.total));
      if (bp.duration && data.timerMinutes != null && Math.abs(Number(data.timerMinutes) - expMin) > 1) {
        errors.push({ code: 'duration', detail: 'timerMinutes ' + data.timerMinutes + ' != expected ~' + expMin });
      }
    }
    if (bp.provisional) warnings.push('blueprint pattern is provisional');
  }
  return {
    file: rel, exam: examKey, kind: isFull ? 'full' : 'practice', pattern: pattern.id,
    questions: qs.length, errors, warnings
  };
}

function main() {
  const args = process.argv.slice(2);
  const opt = {};
  for (const a of args) {
    const m = /^--([^=]+)(?:=(.*))?$/.exec(a);
    if (m) opt[m[1]] = m[2] === undefined ? true : m[2];
  }
  if (!fs.existsSync(DATA_DIR)) { console.log('[blueprint] no papers-data directory'); process.exit(0); }
  const recentDays = parseInt(opt['recent-days'] || '0', 10) || 0;
  const cutoff = recentDays ? Date.now() - recentDays * 86400000 : 0;
  const files = fs.readdirSync(DATA_DIR).filter((f) => f.endsWith('.json')).map((f) => path.join(DATA_DIR, f)).sort();
  const results = [];
  let skippedRecent = 0;
  for (const f of files) {
    if (cutoff) {
      let d = '';
      try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); d = j.generatedAt || j.createdDate || ''; } catch (e) { continue; }
      const ts = Date.parse(d);
      if (!ts || ts < cutoff) { skippedRecent++; continue; }
    }
    const r = auditFile(f);
    if (r) results.push(r);
  }
  const audited = results.filter((r) => r.errors);
  const failed = audited.filter((r) => r.errors.length);
  const report = {
    generatedAt: new Date().toISOString(),
    recentDays: recentDays || null,
    scanned: files.length,
    audited: audited.length,
    passed: audited.length - failed.length,
    failed: failed.length,
    legacySkipped: results.filter((r) => r.legacy).length,
    warnings: results.filter((r) => r.warning).map((r) => ({ file: r.file, warning: r.warning })),
    failures: failed.map((r) => ({ file: r.file, exam: r.exam, kind: r.kind, pattern: r.pattern, errors: r.errors }))
  };
  const key = (r) => r.file + '|' + r.errors.map((e) => e.code + ':' + e.detail).join(';');
  let baseline = null;
  try { baseline = JSON.parse(fs.readFileSync(REPORT, 'utf8')); } catch (e) { baseline = null; }
  if (opt['update-baseline']) {
    fs.mkdirSync(path.dirname(REPORT), { recursive: true });
    fs.writeFileSync(REPORT, JSON.stringify(report, null, 2) + '\n', 'utf8');
    console.log('[blueprint] baseline updated: audited=' + report.audited + ' failed=' + report.failed + ' legacySkipped=' + report.legacySkipped);
    process.exit(0);
  }
  if (opt.ratchet) {
    if (!baseline) {
      console.log('[blueprint] ratchet advisory: baseline missing - run the audit workflow to establish one');
      process.exit(0);
    }
    const baseSet = new Set((baseline.failures || []).map(key));
    const fresh = failed.filter((r) => !baseSet.has(key(r)));
    console.log('[blueprint] ratchet: audited=' + report.audited + ' failed=' + report.failed + ' new=' + fresh.length);
    for (const r of fresh.slice(0, 20)) console.log('  NEW ' + r.file + ' [' + r.pattern + '] ' + r.errors.map((e) => e.code + ': ' + e.detail).join(' | '));
    if (fresh.length) process.exit(1);
    process.exit(0);
  }
  // Gate runs (e.g. --recent-days=2 in daily-papers) must never overwrite the
  // committed full baseline report; only the dedicated audit workflow writes it.
  if (!recentDays) {
    fs.mkdirSync(path.dirname(REPORT), { recursive: true });
    fs.writeFileSync(REPORT, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }
  console.log('[blueprint] scanned=' + report.scanned + ' audited=' + report.audited + ' passed=' + report.passed + ' failed=' + report.failed + ' legacySkipped=' + report.legacySkipped + (recentDays ? ' recentDays=' + recentDays + ' skippedOld=' + skippedRecent : ''));
  for (const r of failed.slice(0, 30)) {
    console.log('  FAIL ' + r.file + ' [' + r.pattern + '] ' + r.errors.map((e) => e.code + ': ' + e.detail).join(' | '));
  }
  process.exit(failed.length ? 1 : 0);
}

if (require.main === module) main();
module.exports = { auditFile };
