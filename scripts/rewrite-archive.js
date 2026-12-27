#!/usr/bin/env node
'use strict';
/**
 * rewrite-archive.js — the continuous audit->rewrite lane for the wiki archive.
 *
 * NO LOSS. The legacy archive is never modified. This lane walks it with a
 * per-category cursor, hands batches of ~6 related facts to the model, which:
 *   1. fact-checks each claim (dubious/list-trivia claims are rejected, not used),
 *   2. merges 3-6 closely related facts into one coherent exam question when it
 *      reads better, otherwise writes separate questions,
 *   3. returns exactly 4 options, one answer and an explanation.
 * Rewritten questions are appended to data/questions/rewritten/<cat>.json and
 * the cursor advances. Daily wiki-fill appends new rows, which the cursor picks
 * up on the next pass.
 *
 *   node scripts/rewrite-archive.js --remaining
 *   node scripts/rewrite-archive.js --next --limit 5 --workers 2
 *   node scripts/rewrite-archive.js --category "Vedic" --limit 3
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const LEGACY_INDEX = path.join(ROOT, 'data', 'questions', 'archive-cat-index.json');
const RW_DIR = path.join(ROOT, 'data', 'questions', 'rewritten');
const RW_INDEX = path.join(ROOT, 'data', 'questions', 'rewritten-cat-index.json');
const STATE = path.join(ROOT, 'data', 'archive-rewrite-state.json');
const STATE_DIR = path.join(ROOT, 'data', 'archive-rewrite-state');

const args = process.argv.slice(2);
const has = (n) => args.includes('--' + n);
const arg = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const LIMIT = parseInt(arg('limit', '5'), 10) || 5;
const WORKERS = Math.max(1, Math.min(4, parseInt(arg('workers', '2'), 10) || 2));
const PER_BATCH = 6;
const DRY = has('dry');
const TAXONOMY = ['Ancient India', 'Medieval India', 'Modern India', 'World History', 'Art & Culture', 'Polity', 'Governance', 'Economy', 'Geography', 'Environment', 'Science & Technology', 'International Relations', 'Current Affairs', 'Awards & Honours', 'Sports', 'Static GK', 'Aptitude', 'Reasoning', 'English'];

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const hash = (s) => crypto.createHash('sha1').update(norm(s)).digest('hex').slice(0, 12);
const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'misc';

function loadJson(p, fb) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fb; } }
function loadCursor(cat) {
  try { const p = path.join(STATE_DIR, slug(cat) + '.json'); if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8')).cursor || 0; } catch (e) {}
  try { const s = JSON.parse(fs.readFileSync(STATE, 'utf8')); return (s.cats && s.cats[cat]) || 0; } catch (e) {}
  return 0;
}
function saveCursor(cat, cursor) {
  try { fs.mkdirSync(STATE_DIR, { recursive: true }); fs.writeFileSync(path.join(STATE_DIR, slug(cat) + '.json'), JSON.stringify({ category: cat, cursor }, null, 1) + '\n', 'utf8'); } catch (e) {}
}

function flatten(catData) {
  const out = [];
  for (const k of Object.keys(catData)) {
    const subs = (catData[k] && catData[k].subSubjects) || {};
    for (const ss of Object.keys(subs)) {
      const arr = subs[ss];
      if (!Array.isArray(arr)) continue;
      for (const it of arr) out.push({ id: it.id || hash(it.fact || it.question), subSubject: ss, claim: String(it.fact || it.question || '').trim(), answer: String(it.answer || '') });
    }
  }
  return out;
}

async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  async function worker() { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
  return out;
}

function prompt(topic, facts) {
  return 'Topic: ' + topic + '\n\nFacts:\n' + JSON.stringify(facts, null, 1) +
    '\n\nAssign each question a category from EXACTLY this list:\n' + TAXONOMY.join(' | ') +
    '\n\nRules:\n' +
    '- Fact-check each claim. Reject dubious or pure list-trivia facts (do not use them).\n' +
    '- IGNORE the source topic label: categorise by what the question is actually about.\n' +
    '- Merge 3-6 closely related facts into ONE coherent exam question when that makes a better question; otherwise write separate questions.\n' +
    '- Each question: exactly 4 options, exactly one correct (answerIndex 0-3).\n' +
    '- The explanation must be justified by the facts; never invent facts.\n' +
    '- Prefer conceptual/analytical questions over isolated date or name trivia.\n' +
    '- Return STRICT JSON only: {"questions":[{"stem":"...","options":["a","b","c","d"],"answerIndex":0,"explanation":"...","category":"<one from the list>","subject":"<short sub-topic>","claims":["id"]}],"rejected":[{"id":"...","reason":"..."}]}';
}

function parseJson(text) {
  let t = String(text || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) t = t.slice(a, b + 1);
  try { return JSON.parse(t); } catch (e) { return null; }
}

async function rewriteBatch(hosted, topic, catName, subject, facts) {
  const res = await hosted.chat(
    'You are a meticulous exam-question editor. You fact-check and never invent. Output strict JSON only.',
    prompt(topic, facts.map((f) => ({ id: f.id, claim: f.claim }))),
    { numPredict: 2200, temperature: 0.3, model: process.env.ARCHIVE_REWRITE_MODEL || '' }
  );
  const j = parseJson(res);
  if (!j || !Array.isArray(j.questions)) return { ok: false, questions: [], rejected: [] };
  const out = [];
  for (const q of j.questions) {
    if (!q || !Array.isArray(q.options) || q.options.length !== 4) continue;
    const ai = parseInt(q.answerIndex, 10);
    if (!(ai >= 0 && ai <= 3)) continue;
    const stem = String(q.stem || '').trim(), expl = String(q.explanation || '').trim();
    if (stem.length < 12 || expl.length < 12) continue;
    const opts = q.options.map((x) => String(x).trim());
    if (opts.some((x) => !x)) continue;
    const cat = TAXONOMY.indexOf(String(q.category || '').trim()) >= 0 ? String(q.category).trim() : 'Static GK';
    const subj = String(q.subject || cat).trim() || cat;
    out.push({
      id: 'rw-' + hash(cat + '|' + stem),
      type: 'mcq', category: '\u2728 ' + cat, region: '', source: 'rewritten',
      pubDate: new Date().toISOString(), subject: subj, subSubject: '\u2728 ' + subj,
      emoji: '', question: stem, answer: opts[ai], opts,
      fact: expl, claims: Array.isArray(q.claims) ? q.claims : facts.map((f) => f.id),
    });
  }
  return { ok: true, questions: out, rejected: (j.rejected || []).map((r) => String(r.id || '')) };
}

function writeRewritten(catName, questions) {
  fs.mkdirSync(RW_DIR, { recursive: true });
  const file = path.join(RW_DIR, slug(catName) + '.json');
  const cur = loadJson(file, null) || {};
  const key = '\u2728 ' + catName;
  if (!cur[key]) cur[key] = { subSubjects: {} };
  const subs = cur[key].subSubjects;
  let added = 0;
  for (const q of questions) {
    const ss = q.subSubject;
    if (!subs[ss]) subs[ss] = [];
    if (subs[ss].some((x) => x.id === q.id)) continue;
    subs[ss].push(q); added++;
  }
  fs.writeFileSync(file, JSON.stringify(cur) + '\n', 'utf8');
  rebuildIndex();
  return added;
}

function rebuildIndex() {
  const files = fs.existsSync(RW_DIR) ? fs.readdirSync(RW_DIR).filter((f) => f.endsWith('.json')) : [];
  const index = [];
  for (const f of files) {
    const j = loadJson(path.join(RW_DIR, f), null);
    if (!j) continue;
    for (const key of Object.keys(j)) {
      const subs = (j[key] && j[key].subSubjects) || {};
      let total = 0; const subList = [];
      for (const ss of Object.keys(subs)) { total += subs[ss].length; subList.push({ name: ss, count: subs[ss].length }); }
      index.push({ name: key, total, icon: '\u2728', file: 'data/questions/rewritten/' + f, subjects: [{ name: key, total, subSubjects: subList }] });
    }
  }
  fs.writeFileSync(RW_INDEX, JSON.stringify(index) + '\n', 'utf8');
  return index;
}

async function main() {
  const idx = loadJson(LEGACY_INDEX, []);

  if (has('reindex')) { const index = rebuildIndex(); console.log('reindexed ' + index.length + ' categor(ies)'); return; }

  if (has('remaining')) {
    let remain = 0;
    for (const c of idx) remain += Math.max(0, (c.total || 0) - loadCursor(c.name));
    console.log('LANE_REMAINING=' + remain);
    return;
  }

  // Pick a specific file, a named category, or the next category with work.
  let catName, files, cursor;
  const fileArg = String(arg('file', ''));
  if (fileArg) {
    const d = loadJson(path.join(ROOT, fileArg), null);
    if (!d) { console.error('no such file ' + fileArg); process.exitCode = 1; return; }
    catName = Object.keys(d)[0];
    files = [fileArg];
    cursor = loadCursor(catName);
  } else {
    const want = String(arg('category', '')).toLowerCase();
    let cat = want ? idx.find((c) => String(c.name).toLowerCase().includes(want)) : idx.find((c) => (c.total || 0) > (state.cats[c.name] || 0));
    if (!cat) { console.log('ALL_CATEGORIES_DONE=1'); console.log('LANE_REMAINING=0'); return; }
    catName = cat.name;
    files = Array.isArray(cat.file) ? cat.file : [cat.file];
    cursor = loadCursor(catName);
  }

  const all = [];
  for (const f of files) {
    const d = loadJson(path.join(ROOT, f), null);
    if (d) all.push.apply(all, flatten(d));
  }
  const todo = all.slice(cursor);
  if (!todo.length) { saveCursor(catName, all.length); console.log('LANE_DONE=0 LANE_REMAINING=0'); return; }

  const hosted = require('./lib/hosted');
  if (!DRY && !hosted.enabled()) { console.error('no model route configured'); process.exitCode = 1; return; }

  const batches = [];
  for (let i = 0; i < todo.length && batches.length < LIMIT; i += PER_BATCH) {
    const slice = todo.slice(i, i + PER_BATCH);
    batches.push({ start: i, items: slice, ss: slice[0] && slice[0].subSubject });
  }

  let added = 0, used = 0;
  if (DRY) {
    console.log('would process ' + batches.length + ' batch(es) in ' + catName + ' (' + todo.length + ' facts left)');
    return;
  }
  for (const b of batches) {
    let ok = false;
    try {
      const r = await rewriteBatch(hosted, b.ss || catName, catName, b.ss || catName, b.items);
      if (r && r.ok) {
        ok = true;
        const byCat = {};
        for (const q of r.questions) {
          const c = String(q.category || 'Static GK').replace(/^\u2728 /, '');
          (byCat[c] = byCat[c] || []).push(q);
        }
        for (const c of Object.keys(byCat)) added += writeRewritten(c, byCat[c]);
        if (r.questions.length) used++;
      }
    } catch (e) { console.error('  batch failed: ' + e.message); }
    if (!ok) { console.error('  not advancing cursor (batch will retry next run)'); break; }
    saveCursor(catName, cursor + b.start + b.items.length);
  }
  const remain = Math.max(0, all.length - loadCursor(catName));
  console.log('rewrote ' + added + ' question(s) from ' + used + ' batch(es) in ' + catName);
  console.log('LANE_DONE=' + added + ' LANE_REMAINING=' + remain);
  console.log('CATEGORY=' + catName);
  console.log('FILE=' + (fileArg || files[0]));
}

main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });