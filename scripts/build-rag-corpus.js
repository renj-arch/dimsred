#!/usr/bin/env node
/**
 * build-rag-corpus.js — index the site's verified content for retrieval.
 *
 * Sources, in order of trust:
 *   1. previous-year / practice paper questions WITH their solutions
 *   2. lesson paragraphs (the pages a student actually reads)
 *   3. dated news headlines (the wire; dated, so recency is visible)
 *
 * The corpus is what the RAG answer prompt may quote. Anything not in it must
 * be answered "not in the corpus" rather than from the model's memory.
 *
 *   node scripts/build-rag-corpus.js
 *   RAG_EXAMS=upsc,apfc node scripts/build-rag-corpus.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const rag = require('./lib/rag');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'rag');
const EXAMS = (process.env.RAG_EXAMS || 'upsc,apfc,cgl,cds,nda,ibps-po,sbi-clerk,rbi,ssc-gd,agniveer,ctet')
  .split(',').map((s) => s.trim()).filter(Boolean);
const MAX_CHUNKS = parseInt(process.env.RAG_MAX_CHUNKS || '60000', 10) || 60000;

function clean(s) {
  return String(s || '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
}

function chunkText(text, size) {
  const out = [];
  const paras = String(text || '').split(/\n{2,}|(?<=[.!?])\s+(?=[A-Z])/);
  let buf = '';
  for (const p of paras) {
    const t = clean(p);
    if (t.length < 60) continue;
    if (buf && buf.length + t.length > size) { out.push(buf); buf = ''; }
    buf = buf ? buf + ' ' + t : t;
  }
  if (buf.length >= 60) out.push(buf);
  return out;
}

const chunks = [];
function add(source, exam, text, extra) {
  if (chunks.length >= MAX_CHUNKS) return;
  const body = clean(text);
  if (body.length < 80) return;
  chunks.push(Object.assign({ id: source + ':' + chunks.length, source, exam, text: body.slice(0, 1600) }, extra || {}));
}

// 1. previous-year / practice paper questions with solutions
try {
  const dir = path.join(ROOT, 'papers-data');
  for (const f of fs.readdirSync(dir)) {
    if (!/\.json$/.test(f)) continue;
    const exam = f.split('-')[0];
    let d;
    try { d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { continue; }
    const qs = Array.isArray(d) ? d : (d.questions || []);
    for (const q of qs) {
      const stem = q.text || q.q || q.question;
      if (!stem) continue;
      const sol = q.solution || '';
      add('pyq/' + f, exam, stem + (sol ? ' — ' + sol : ''), { kind: 'pyq', section: q.section || '' });
    }
  }
} catch (e) { console.log('papers-data: ' + e.message); }

// 2. lesson paragraphs
for (const exam of EXAMS) {
  const dir = path.join(ROOT, exam, 'course');
  if (!fs.existsSync(dir)) continue;
  (function walk(d) {
    let es;
    try { es = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of es) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!/\.html$/.test(e.name)) continue;
      let html;
      try { html = fs.readFileSync(p, 'utf8'); } catch (x) { continue; }
      const rel = path.relative(ROOT, p).replace(/\\/g, '/');
      const body = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
      const paras = [];
      const re = /<(p|li|h[234])[^>]*>([\s\S]*?)<\/\1>/gi;
      let m;
      while ((m = re.exec(body)) !== null) paras.push(clean(m[2]));
      for (const c of chunkText(paras.join('\n\n'), 1100)) add(rel, exam, c, { kind: 'lesson' });
    }
  })(dir);
}

// 3. dated news headlines
try {
  const dir = path.join(ROOT, 'data', 'news-archive');
  const files = fs.readdirSync(dir).filter((f) => /\.json$/.test(f)).sort().slice(-60);
  for (const f of files) {
    let d;
    try { d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { continue; }
    const date = (f.match(/\d{4}-\d{2}-\d{2}/) || [''])[0];
    for (const sec of d.sections || []) {
      for (const it of (sec.items || []).slice(0, 30)) {
        if (!it || !it.title) continue;
        add('news/' + f, 'ca', it.title + (it.summary ? ' — ' + it.summary : ''), { kind: 'news', date, section: sec.id || '' });
      }
    }
  }
} catch (e) { /* no archive */ }

const index = rag.buildIndex(chunks);
rag.save(OUT, chunks, index);
const byKind = {};
for (const c of chunks) byKind[c.kind] = (byKind[c.kind] || 0) + 1;
console.log('rag corpus: ' + chunks.length + ' chunks ' + JSON.stringify(byKind));
console.log('terms indexed: ' + index.df.length + ' | avg length ' + Math.round(index.avgLen));
console.log('wrote ' + path.relative(ROOT, OUT));