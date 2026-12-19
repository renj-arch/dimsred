#!/usr/bin/env node
/**
 * audit-ca-claims.js — check current-affairs lesson claims for staleness.
 *
 * The regex audit (audit-ca-staleness.js) only knows the facts on its watchlist.
 * This lane feeds the *review candidates* — present-tense claims that cite an
 * old year — to the model, together with the latest wire headlines, and asks
 * which ones have been superseded by later events. Every flag is re-checked by
 * an independent second call before it is reported or applied.
 *
 *   node scripts/audit-ca-claims.js            # report only
 *   node scripts/audit-ca-claims.js --apply    # apply verbatim corrections
 *   node scripts/audit-ca-claims.js --limit 20
 *
 * Output: data/ca-claims-audit.json
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'ca-claims-audit.json');
const LIMIT = parseInt((process.argv.find((a, i) => process.argv[i - 1] === '--limit')) || '20', 10) || 20;
const APPLY = process.argv.includes('--apply');

const hosted = require('./lib/hosted');

function loadJson(rel, fb) { try { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')); } catch (e) { return fb; } }
function extractJson(text) {
  const i = String(text || '').indexOf('{');
  if (i < 0) return null;
  let depth = 0, inStr = false, esc = false;
  for (let j = i; j < text.length; j++) {
    const c = text[j];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) { try { return JSON.parse(text.slice(i, j + 1)); } catch (e) { return null; } } }
  }
  return null;
}

function lessonFiles() {
  const out = [];
  for (const exam of fs.readdirSync(ROOT)) {
    const course = path.join(ROOT, exam, 'course');
    if (!fs.existsSync(course) || !fs.statSync(course).isDirectory()) continue;
    for (const sub of fs.readdirSync(course)) {
      const f = path.join(course, sub, 'lesson-current-affairs.html');
      if (fs.existsSync(f)) out.push(f);
    }
  }
  return out;
}

function candidates() {
  const thisYear = new Date().getFullYear();
  const out = [];
  for (const f of lessonFiles()) {
    let text;
    try { text = fs.readFileSync(f, 'utf8'); } catch (e) { continue; }
    const plain = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    for (const sent of plain.split(/(?<=[.!?])\s+/)) {
      if (!/\b(remains?|currently|still|continues?|as of|is the only|is the sole)\b/i.test(sent)) continue;
      if (!/\b(19|20)\d{2}\b/.test(sent)) continue;
      if (new RegExp('\\b(' + (thisYear - 1) + '|' + thisYear + ')\\b').test(sent)) continue;
      const clean = sent.trim();
      if (clean.length < 30 || clean.length > 300) continue;
      out.push({ file: path.relative(ROOT, f).replace(/\\/g, '/'), sentence: clean });
    }
  }
  return out;
}

function recentHeadlines() {
  const news = loadJson('data/news.json', { sections: [] });
  const titles = [];
  for (const sec of news.sections || []) {
    for (const it of (sec.items || []).slice(0, 6)) {
      if (it && it.title) titles.push(String(it.title).slice(0, 160));
      if (titles.length >= 40) break;
    }
    if (titles.length >= 40) break;
  }
  return titles;
}

const SYSTEM = 'You are a fact-checker for an Indian competitive-exam current-affairs site. ' +
  'TODAY is {DATE}. You are given numbered sentences quoted from a current-affairs lesson, plus recent wire headlines for context. ' +
  'For each sentence decide: "ok" (still accurate), "outdated" (a later event has superseded it), "wrong" (factually false), or "unsure" (you cannot tell). ' +
  'Be strict: only say outdated/wrong when you are confident; if the sentence is date-anchored ("as of March 2024 ...") and was true then, it is "ok". ' +
  'When you flag a sentence, give the exact corrected sentence, preserving the original wording as much as possible. ' +
  'Reply JSON only: {"verdicts":[{"n":1,"status":"ok|outdated|wrong|unsure","why":"<=160 chars","correction":"corrected sentence or empty"}]}';

const VERIFY = 'You are an independent fact-checker. For each numbered item you see a quoted lesson sentence, a proposed verdict and correction. ' +
  'Say whether you agree the sentence is outdated/wrong TODAY and whether the correction is accurate. Be strict; reject anything you cannot confirm. ' +
  'Reply JSON only: {"verdicts":[{"n":1,"agree":true|false,"reason":"<=120 chars"}]}';

async function main() {
  if (!hosted.enabled()) { console.log('no model route configured — skipping'); return; }
  const cands = candidates().slice(0, LIMIT);
  console.log('audit-ca-claims: ' + cands.length + ' candidate sentence(s) to check');
  if (!cands.length) return;

  const date = new Date().toISOString().slice(0, 10);
  const heads = recentHeadlines();
  const batchSize = 8;
  const flagged = [];

  for (let b = 0; b < cands.length; b += batchSize) {
    const batch = cands.slice(b, b + batchSize);
    const user = 'TODAY: ' + date + '\n' +
      (heads.length ? 'RECENT WIRE HEADLINES:\n' + heads.map((h) => '- ' + h).join('\n') + '\n\n' : '') +
      batch.map((c, i) => '(' + (i + 1) + ') ' + c.sentence).join('\n\n');
    let verdicts = [];
    try {
      const text = await hosted.chat(SYSTEM.replace('{DATE}', date), user, { numPredict: 4000, temperature: 0.1, timeoutMs: 120000 });
      const j = extractJson(text);
      verdicts = j && Array.isArray(j.verdicts) ? j.verdicts : [];
    } catch (e) { console.log('  batch failed: ' + e.message); continue; }

    const toVerify = [];
    for (const v of verdicts) {
      if (!v || !v.n) continue;
      const c = batch[Number(v.n) - 1];
      if (!c) continue;
      if (v.status === 'outdated' || v.status === 'wrong') {
        toVerify.push({ file: c.file, sentence: c.sentence, status: v.status, why: String(v.why || '').slice(0, 200), correction: String(v.correction || '').trim() });
      }
    }
    if (!toVerify.length) continue;

    const vUser = toVerify.map((t, i) => '(' + (i + 1) + ') SENTENCE: ' + t.sentence + '\n   VERDICT: ' + t.status + '\n   WHY: ' + t.why + '\n   CORRECTION: ' + (t.correction || '(none)')).join('\n\n');
    let ok = [];
    try {
      const text = await hosted.chat(VERIFY, vUser, { numPredict: 3000, temperature: 0, timeoutMs: 120000 });
      const j = extractJson(text);
      const vs = j && Array.isArray(j.verdicts) ? j.verdicts : [];
      const agree = {};
      vs.forEach((x) => { if (x && x.n) agree[Number(x.n)] = x; });
      ok = toVerify.filter((t, i) => agree[i + 1] && agree[i + 1].agree === true);
    } catch (e) { console.log('  verify failed: ' + e.message); continue; }

    for (const t of ok) {
      flagged.push(t);
      console.log('  FLAG [' + t.status + '] ' + t.file + ' :: ' + t.sentence.slice(0, 90));
    }
  }

  let applied = 0;
  if (APPLY) {
    for (const t of flagged) {
      if (!t.correction) continue;
      const f = path.join(ROOT, t.file);
      try {
        let html = fs.readFileSync(f, 'utf8');
        if (!html.includes(t.sentence)) continue; // verbatim only
        html = html.split(t.sentence).join(t.correction);
        fs.writeFileSync(f, html, 'utf8');
        applied++;
      } catch (e) { /* skip */ }
    }
  }

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), date, checked: cands.length, flagged: flagged.length, applied, items: flagged }, null, 1) + '\n', 'utf8');
  console.log('audit-ca-claims: flagged ' + flagged.length + ' / ' + cands.length + ', applied ' + applied + ' -> ' + path.relative(ROOT, OUT));
}

main().catch((e) => { console.error('FAIL ' + e.message); process.exitCode = 1; });