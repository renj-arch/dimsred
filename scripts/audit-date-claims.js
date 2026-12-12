#!/usr/bin/env node
/*
 * audit-date-claims.js - enforce data/canonical-dates.json against the lessons.
 *
 * The keyword audit compares a lesson with itself, so a lone wrong year passes.
 * This compares the lesson with a canonical record: if a sentence mentions the
 * entity and carries one of its known-wrong values, the lesson is wrong no
 * matter how plausible it reads.
 *
 *   node scripts/audit-date-claims.js            # report
 *   node scripts/audit-date-claims.js --json     # machine-readable
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CANON = path.join(ROOT, 'data', 'canonical-dates.json');
const OUT = path.join(ROOT, 'data', 'date-claims.json');
const COURSE = path.join(ROOT, 'upsc', 'course');
const AS_JSON = process.argv.includes('--json');

function strip(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ');
}
function walk(dir, out) {
  let es = [];
  try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of es) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/^lesson-.*\.html$/.test(e.name)) out.push(p);
  }
  return out;
}
function sentences(text) {
  return text.split(/(?<=[.!?])\s+(?=[A-Z])/).map((s) => s.trim()).filter(Boolean);
}

const canon = JSON.parse(fs.readFileSync(CANON, 'utf8'));
const facts = canon.facts || [];

const violations = [];
const checked = [];

for (const file of walk(COURSE, [])) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const text = strip(fs.readFileSync(file, 'utf8'));
  for (const s of sentences(text)) {
    const lower = s.toLowerCase();
    for (const f of facts) {
      const names = [f.entity].concat(f.aliases || []).map((x) => String(x).toLowerCase());
      if (!names.some((n) => lower.includes(n))) continue;
      for (const bad of f.wrong || []) {
        if (lower.includes(String(bad).toLowerCase())) {
          violations.push({
            lesson: rel,
            entity: f.entity,
            fact: f.fact,
            found: bad,
            correct: f.value,
            source: f.source,
            sentence: s.slice(0, 240),
          });
          break;
        }
      }
      if (String(f.value).length <= 12 && /^\d{4}$/.test(String(f.value))) {
        checked.push({ lesson: rel, entity: f.entity, value: f.value, present: lower.includes(String(f.value)) });
      }
    }
  }
}

// Missing canonical year: the entity is discussed but the correct year never
// appears anywhere in the lesson - a signal to add it, not a violation.
const missing = [];
const byEntity = {};
for (const c of checked) {
  const k = c.lesson + '#' + c.entity;
  byEntity[k] = byEntity[k] || { lesson: c.lesson, entity: c.entity, value: c.value, present: false };
  if (c.present) byEntity[k].present = true;
}
for (const v of Object.values(byEntity)) if (!v.present) missing.push(v);

const doc = {
  generatedAt: new Date().toISOString(),
  note: 'violations = a lesson states a value the canonical record marks wrong. missing = the entity is discussed but the canonical year never appears.',
  canonicalFacts: facts.length,
  violations,
  missingYear: missing,
};
fs.writeFileSync(OUT, JSON.stringify(doc, null, 1) + '\n');

if (AS_JSON) { console.log(JSON.stringify({ violations: violations.length, missingYear: missing.length }, null, 2)); process.exit(0); }
console.log('date claims: ' + violations.length + ' violation(s), ' + missing.length + ' lesson(s) missing a canonical year');
for (const v of violations.slice(0, 20)) {
  console.log('  ' + v.lesson);
  console.log('      ' + v.entity + ' [' + v.fact + ']: found "' + v.found + '", correct "' + v.correct + '"');
}
console.log('report: data/date-claims.json');