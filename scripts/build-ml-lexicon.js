#!/usr/bin/env node
/*
 * build-ml-lexicon.js - grow the Malayalam dictionary from the course itself.
 *
 * The hover gloss only works for words in data/ml-lexicon.json (84 seed words).
 * This extracts every distinct Malayalam word used in the course, skips the ones
 * already glossed, asks the model for a meaning and synonyms in small batches,
 * validates the reply, and merges it back. The vocabulary page is rebuilt each
 * run, so the dictionary is always the file.
 *
 *   node scripts/build-ml-lexicon.js --max 60
 *
 * Prints LANE_DONE / LANE_REMAINING for the chain.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const LEX = path.join(ROOT, 'data', 'ml-lexicon.json');
const MAX = Math.max(1, parseInt(arg('max', '60'), 10) || 60);
const DEADLINE_MIN = Math.max(1, parseInt(process.env.ML_LEX_DEADLINE_MIN || '25', 10) || 25);
const BATCH = 12;

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return fallback;
  const next = process.argv[i + 1];
  return next && !next.startsWith('--') ? next : true;
}
function readJson(f, fb) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fb; } }
function stripHtml(s) { return String(s || '').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' '); }

function courseWords() {
  const counts = new Map();
  const dir = path.join(ROOT, 'upsc', 'course', 'malayalam');
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.html')); } catch { return counts; }
  for (const f of files) {
    const text = stripHtml(fs.readFileSync(path.join(dir, f), 'utf8'));
    for (const w of text.match(/[\u0D00-\u0D7F]+/g) || []) {
      if (w.length < 2) continue;
      counts.set(w, (counts.get(w) || 0) + 1);
    }
  }
  return counts;
}

function extractJson(text) {
  const s = String(text || '');
  const a = s.indexOf('[');
  const b = s.lastIndexOf(']');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

function validate(list, wanted) {
  if (!Array.isArray(list)) return null;
  const out = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const ml = String(item.ml || '').trim();
    const en = String(item.en || '').trim();
    if (!/^[\u0D00-\u0D7F]+$/.test(ml)) continue;
    if (!wanted.has(ml)) continue;
    if (en.length < 2 || en.length > 60) continue;
    const syn = Array.isArray(item.syn) ? item.syn.map((x) => String(x).trim()).filter((x) => x.length >= 2 && x.length <= 30).slice(0, 4) : [];
    out.push({ ml, en, syn });
  }
  return out.length ? out : null;
}

async function main() {
  const doc = readJson(LEX, { entries: [] });
  doc.entries = doc.entries || [];
  const known = new Set(doc.entries.map((e) => e.ml));
  const counts = courseWords();
  const missing = [...counts.entries()]
    .filter(([w]) => !known.has(w) && w.length >= 2)
    .sort((a, b) => b[1] - a[1])                       // most used first
    .map(([w]) => w);
  console.log('course words: ' + counts.size + ' | glossed: ' + known.size + ' | missing: ' + missing.length);
  if (!missing.length) { console.log('LANE_DONE=0 LANE_REMAINING=0'); return 0; }

  const router = require('./lib/ollama');
  const started = Date.now();
  let added = 0, failed = 0;

  for (let i = 0; i < missing.length && added < MAX; i += BATCH) {
    if ((Date.now() - started) / 60000 > DEADLINE_MIN) break;
    const batch = missing.slice(i, i + BATCH);
    const wanted = new Set(batch);
    let got = null;
    for (let attempt = 1; attempt <= 2 && !got; attempt++) {
      try {
        const res = await router.callLLM([
          { role: 'system', content: 'You are a Malayalam-English lexicographer. You answer with JSON only.' },
          { role: 'user', content:
            'For each Malayalam word below give its English meaning and up to four English synonyms or alternative renderings.\n' +
            'Only real Malayalam words as they appear; if a token is a fragment or a proper name, still give the best gloss you are sure of, or omit it.\n' +
            'Return JSON only: [{"ml":"<word>","en":"<english>","syn":["<alt>"]}]\n\n' +
            batch.join('\n') },
        ], { numPredict: 1400, temperature: 0.2, timeoutMs: 180000 });
        got = validate(extractJson(res && res.text), wanted);
      } catch (e) {
        console.error('  model failed: ' + String(e.message).slice(0, 90));
        failed++;
        break;
      }
    }
    if (!got) { console.error('  batch rejected'); continue; }
    for (const e of got) {
      if (known.has(e.ml)) continue;
      doc.entries.push(e);
      known.add(e.ml);
      added++;
    }
    console.log('  + ' + got.length + ' gloss(es) (total ' + doc.entries.length + ')');
    fs.writeFileSync(LEX, JSON.stringify(doc, null, 2) + '\n'); // save per batch: a timeout keeps progress
  }

  doc.generatedAt = new Date().toISOString();
  fs.writeFileSync(LEX, JSON.stringify(doc, null, 2) + '\n');
  spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'rebuild-ml-vocab.js')], { cwd: ROOT, stdio: 'inherit' });
  const remaining = missing.length - added;
  console.log('glosses added: ' + added + ' | failures: ' + failed);
  console.log('LANE_DONE=' + added + ' LANE_REMAINING=' + Math.max(0, remaining));
  return 0;
}

main().then(() => { process.exitCode = 0; }).catch((e) => { console.error(e && e.stack || e); process.exitCode = 1; });