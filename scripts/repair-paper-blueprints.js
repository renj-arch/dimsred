#!/usr/bin/env node
'use strict';
// Repair stale marks/duration fields on generated papers so they match their
// exam blueprint. Older generator runs stored totalMarks = question count
// (1 mark/Q) while the blueprint (and the paper's own meta line) used the
// real per-question marks. This only fixes metadata fields; it never changes
// questions. Question-count/section mismatches and bad questions are left to
// the blueprint audit baseline.
//
// Usage:
//   node scripts/repair-paper-blueprints.js --dry
//   node scripts/repair-paper-blueprints.js

const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'papers-data');
const BP = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'exam-blueprints.json'), 'utf8'));
const EXAMS = BP.exams || {};

function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
function sectionCounts(data) {
  const counts = {};
  for (const q of (data.questions || [])) {
    const k = norm(q.section || '');
    if (k) counts[k] = (counts[k] || 0) + 1;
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
  const names = new Set(Object.keys(sectionCounts(data)));
  if (data.sectionsMeta) for (const sm of data.sectionsMeta) names.add(norm(sm.name));
  let best = null, bestScore = 0;
  for (const p of exam.papers) {
    let score = 0;
    for (const s of (p.sections || [])) if (names.has(norm(s.name))) score++;
    if (score > bestScore) { best = p; bestScore = score; }
  }
  return bestScore >= 1 ? best : null;
}

function main() {
  const dry = process.argv.includes('--dry');
  if (!fs.existsSync(DATA_DIR)) { console.log('[repair-blueprint] no papers-data'); return; }
  const files = fs.readdirSync(DATA_DIR).filter((f) => f.endsWith('.json')).sort();
  let changed = 0;
  for (const f of files) {
    const fp = path.join(DATA_DIR, f);
    let data;
    try { data = JSON.parse(fs.readFileSync(fp, 'utf8')); } catch (e) { continue; }
    const isFull = data.kind === 'full' || /-full-/.test(String(data.slug || ''));
    const hasPlan = data.blueprint && Array.isArray(data.blueprint.sections) && data.blueprint.sections.length > 0;
    if (!isFull && !hasPlan) continue;
    const examKey = data.folder || '';
    const pattern = matchPattern(examKey, data);
    if (!pattern) continue;
    const qCount = (data.questions || []).length;
    let expMarks = null, expMin = null;
    if (isFull) {
      if (pattern.marks != null) expMarks = Number(pattern.marks);
      if (pattern.duration != null) expMin = Number(pattern.duration);
    } else {
      const bp = data.blueprint;
      if (bp.total && bp.marks) expMarks = Math.round(bp.marks * qCount / bp.total);
      if (bp.total && bp.duration) expMin = Math.max(1, Math.round(bp.duration * qCount / bp.total));
    }
    let touched = false;
    if (expMarks != null && data.totalMarks != null && Number(data.totalMarks) !== expMarks) {
      data.totalMarks = expMarks; touched = true;
    }
    if (expMin != null && data.timerMinutes != null && Number(data.timerMinutes) !== expMin) {
      data.timerMinutes = expMin; touched = true;
    }
    if (touched && typeof data.meta === 'string') {
      let m = data.meta;
      if (expMarks != null) m = m.replace(/\b\d+\s*marks\b/, expMarks + ' marks');
      if (expMin != null) m = m.replace(/\b\d+\s*min\b/, expMin + ' min');
      data.meta = m;
    }
    if (touched) {
      changed++;
      console.log('  fixed ' + f + ' -> marks=' + data.totalMarks + ' min=' + data.timerMinutes);
      if (!dry) fs.writeFileSync(fp, JSON.stringify(data, null, 2) + '\n', 'utf8');
    }
  }
  console.log('[repair-blueprint] ' + (dry ? 'would fix ' : 'fixed ') + changed + ' paper(s)');
}

if (require.main === module) main();
