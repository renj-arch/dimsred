#!/usr/bin/env node
'use strict';
/**
 * build-curated-archive.js — replace the wiki dump with a curated archive.
 *
 * Source: data/course-questions.json (audited lesson MCQs with explanation).
 * The old archive served ~16M Wikipedia rows (93% flagged, 391k duplicates,
 * every item source:"Wiki"). This builds a proper, exam-categorised archive:
 *
 *   category = exam (UPSC, SSC CGL, NEET, ...)
 *   subject  = the question's subject
 *   topic    = the lesson it came from
 *
 * Writes data/questions/curated/<exam>.json and data/questions/curated-cat-index.json
 * in the exact schema archive.html already reads.
 *
 *   node scripts/build-curated-archive.js
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'data', 'course-questions.json');
const OUTDIR = path.join(ROOT, 'data', 'questions', 'curated');
const INDEX = path.join(ROOT, 'data', 'questions', 'curated-cat-index.json');

const EXAM = {
  upsc: ['UPSC', '🎯'], cgl: ['SSC CGL', '📘'], jee: ['JEE', '⚙️'], neet: ['NEET', '🩺'],
  english: ['English', '📚'], clat: ['CLAT', '⚖️'], agniveer: ['Agniveer', '🪖'],
  'rrb-station-master': ['RRB Station Master', '🚆'], nda: ['NDA', '🎖️'], cds: ['CDS', '🎖️'],
  apfc: ['APFC', '🏛️'], ctet: ['CTET', '🏫'], 'ibps-po': ['IBPS PO', '🏦'], gate: ['GATE', '⚙️'],
  'sbi-clerk': ['SBI Clerk', '🏦'], 'ssc-gd': ['SSC GD', '🪖'], rbi: ['RBI', '🏦'],
};

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const RE = {
  wikiList: /^(list of|economy of|science and technology in|education in|history of|geography of|culture of|outline of|index of|timeline of|politics of|demographics of|transport in|tourism in)\b/i,
  institution: /\b(university|college|institute|academy|laboratory|school of|polytechnic)\b/i,
  census: /\b(census|population of|district of|village in|tehsil|taluk)\b/i,
};
const titleCase = (s) => String(s || '').replace(/[-_/]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).trim();
const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'misc';

function topicOf(lesson) {
  if (!lesson) return 'General';
  const base = String(lesson).split('/').pop().replace(/\.html$/i, '').replace(/^lesson-/, '');
  return titleCase(base);
}

function main() {
  const raw = JSON.parse(fs.readFileSync(SRC, 'utf8'));
  const items = Array.isArray(raw) ? raw : (raw.questions || []);
  const seen = new Set();
  const seenFact = new Set();
  const cats = {}; // examKey -> { name, icon, subs: { subKey: [items] } }
  let kept = 0, dup = 0, bad = 0, filtered = 0;

  for (const q of items) {
    const question = String(q.q || q.question || '').trim();
    const answer = String(q.a || q.answer || '').trim();
    if (!question || !answer || question.length < 12) { bad++; continue; }
    const key = norm(question);
    if (seen.has(key)) { dup++; continue; }
    seen.add(key);

    const fact = String(q.solution || q.explanation || '');
    if (fact && (RE.wikiList.test(fact) || RE.institution.test(fact) || RE.census.test(fact))) { filtered++; continue; }
    const fkey = norm(fact);
    if (fkey && seenFact.has(fkey)) { dup++; continue; }
    if (fkey) seenFact.add(fkey);

    const examKey = String(q._exam || 'general').toLowerCase();
    const [catName, icon] = EXAM[examKey] || [titleCase(examKey) || 'General', '📌'];
    const subject = String(q.subject || 'General').trim() || 'General';
    const topic = topicOf(q._lesson);
    const subKey = subject + ' \u00b7 ' + topic;

    if (!cats[examKey]) cats[examKey] = { name: catName, icon, subs: {} };
    if (!cats[examKey].subs[subKey]) cats[examKey].subs[subKey] = [];
    cats[examKey].subs[subKey].push({
      id: 'cur-' + crypto.createHash('sha1').update(key).digest('hex').slice(0, 10),
      type: String(q.type || 'mcq'),
      category: catName,
      region: '',
      source: 'course',
      pubDate: new Date().toISOString(),
      subject,
      subSubject: subKey,
      emoji: '',
      question,
      answer,
      hint: '',
      fact: fact,
      opts: Array.isArray(q.opts) ? q.opts : [],
      lesson: String(q._lesson || ''),
    });
    kept++;
  }

  fs.mkdirSync(OUTDIR, { recursive: true });
  const index = [];
  for (const examKey of Object.keys(cats).sort()) {
    const c = cats[examKey];
    const subs = c.subs;
    let total = 0;
    const subList = [];
    for (const sk of Object.keys(subs).sort()) {
      total += subs[sk].length;
      subList.push({ name: sk, count: subs[sk].length });
    }
    const file = 'data/questions/curated/' + slug(c.name) + '.json';
    const payload = {};
    payload[c.name] = { subSubjects: subs };
    fs.writeFileSync(path.join(ROOT, file), JSON.stringify(payload) + '\n', 'utf8');
    index.push({
      name: c.name, total, icon: c.icon, file,
      subjects: [{ name: c.name, total, subSubjects: subList }],
    });
  }
  fs.writeFileSync(INDEX, JSON.stringify(index) + '\n', 'utf8');

  console.log('curated archive: kept ' + kept + ' | duplicates ' + dup + ' | filtered ' + filtered + ' | bad ' + bad + ' | categories ' + index.length);
  console.log('index:', path.relative(ROOT, INDEX), '| files:', index.map((x) => x.name + '(' + x.total + ')').join(', '));
}

main();