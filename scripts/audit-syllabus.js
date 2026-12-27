#!/usr/bin/env node
/*
 * audit-syllabus.js - report syllabus topics a course's lessons do not mention.
 *
 * The blueprint (data/syllabus-blueprint.json) lists, per course directory, the
 * official paper/topic structure and a set of keyword keys for each topic. This
 * script concatenates the course's lesson text and flags every topic no keyword
 * matches, so a missing topic (e.g. Gas Dynamics in a Mechanical optional) shows
 * up instead of hiding behind a generic "Core Topics" page.
 *
 *   node scripts/audit-syllabus.js                 # audit every blueprinted course
 *   node scripts/audit-syllabus.js upsc/course/opt-mechanical-engineering
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const BLUEPRINT = path.join(ROOT, 'data', 'syllabus-blueprint.json');
const OUT = path.join(ROOT, 'data', 'syllabus-audit.json');

const strip = (html) => String(html || '').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').toLowerCase();

function courseText(dir) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return null;
  const files = fs.readdirSync(abs).filter((f) => /\.html$/.test(f));
  const parts = [];
  for (const f of files) { try { parts.push(strip(fs.readFileSync(path.join(abs, f), 'utf8'))); } catch (e) {} }
  return parts.join(' ');
}

function audit(dir, spec) {
  const text = courseText(dir);
  if (text == null) return { dir, title: spec.title, error: 'course directory not found', missing: [], present: [] };
  const missing = [], present = [];
  for (const paper of spec.papers || []) {
    for (const t of paper.topics || []) {
      const keys = (t.keys || []).map((k) => String(k).toLowerCase());
      const hit = keys.length ? keys.some((k) => text.indexOf(k) >= 0) : text.indexOf(String(t.name).toLowerCase()) >= 0;
      (hit ? present : missing).push(paper.name + ' · ' + t.name);
    }
  }
  return { dir, title: spec.title, total: present.length + missing.length, present: present.length, missing };
}

function main() {
  let bp;
  try { bp = JSON.parse(fs.readFileSync(BLUEPRINT, 'utf8')); } catch (e) { console.error('no blueprint: ' + e.message); process.exit(1); }
  const only = process.argv[2];
  const results = [];
  for (const dir of Object.keys(bp)) {
    if (only && dir !== only) continue;
    results.push(audit(dir, bp[dir]));
  }
  let bad = 0;
  for (const r of results) {
    if (r.error) { console.log('SKIP ' + r.dir + ' (' + r.error + ')'); continue; }
    const ok = r.missing.length === 0;
    if (!ok) bad++;
    console.log((ok ? 'OK   ' : 'GAPS ') + r.title + ' — ' + r.present + '/' + r.total + ' topics present');
    r.missing.forEach((m) => console.log('      missing: ' + m));
  }

  // Structural sweep: every course directory is inventoried, and a course with
  // very few lessons is flagged as likely thin (the Mechanical optional had only
  // an overview + paper1 + paper2 while its syllabus needs a dozen topics).
  const inventory = sweepCourses();
  fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), results, inventory }, null, 1) + '\n');
  console.log('syllabus-audit: ' + bad + ' blueprinted course(s) with gaps; ' + inventory.thin.length + '/' + inventory.courses.length + ' course(s) thin (<6 lessons)');
  console.log('inventory written to ' + path.relative(ROOT, OUT));
}

function findCourseDirs() {
  const out = [];
  const top = fs.readdirSync(ROOT, { withFileTypes: true });
  for (const e of top) {
    if (!e.isDirectory() || e.name.startsWith('.') || ['node_modules', 'data', 'scripts', 'js', 'css'].includes(e.name)) continue;
    const course = path.join(ROOT, e.name, 'course');
    if (!fs.existsSync(course)) continue;
    out.push(e.name + '/course');
    for (const sub of fs.readdirSync(course, { withFileTypes: true })) {
      if (sub.isDirectory()) out.push(e.name + '/course/' + sub.name);
    }
  }
  return out;
}

function sweepCourses() {
  const courses = [];
  const thin = [];
  for (const dir of findCourseDirs()) {
    const abs = path.join(ROOT, dir);
    let files;
    try { files = fs.readdirSync(abs).filter((f) => /^lesson-.*\.html$/.test(f)); } catch (e) { continue; }
    if (!files.length) continue;
    const titles = files.slice(0, 40).map((f) => {
      try {
        const s = fs.readFileSync(path.join(abs, f), 'utf8');
        const m = s.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || s.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        return strip((m && m[1]) || f).replace(/\s+/g, ' ').trim().slice(0, 90);
      } catch (e) { return f; }
    });
    const rec = { dir, lessons: files.length, titles };
    courses.push(rec);
    if (files.length < 6) thin.push({ dir, lessons: files.length, titles });
  }
  courses.sort((a, b) => a.lessons - b.lessons);
  thin.sort((a, b) => a.lessons - b.lessons);
  return { courses, thin };
}
main();