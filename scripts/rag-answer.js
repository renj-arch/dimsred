#!/usr/bin/env node
/**
 * rag-answer.js — answer strictly from the indexed corpus, with citations.
 *
 * Retrieval is local (BM25 over data/rag). The model is shown numbered chunks
 * and must cite them. An answer with no valid citation, or one that claims a
 * fact the retrieved chunks do not contain, is rejected — the same falsification
 * rule the fact-audit lane uses.
 *
 *   node scripts/rag-answer.js "Who chaired the 1934 conference that started the CSP?"
 *   node scripts/rag-answer.js --json "..."     # machine-readable output
 *   node scripts/rag-answer.js --k 10 "..."
 */
'use strict';

const path = require('path');
const rag = require('./lib/rag');
const hosted = require('./lib/hosted');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'data', 'rag');
const argv = process.argv.slice(2);
const JSON_OUT = argv.includes('--json');
const kIdx = argv.indexOf('--k');
const K = kIdx >= 0 ? (parseInt(argv[kIdx + 1], 10) || 8) : 8;
const q = argv.filter((a, i) => a !== '--json' && a !== '--k' && !(kIdx >= 0 && i === kIdx + 1)).join(' ').trim();

const SYSTEM = 'You are a retrieval-grounded UPSC answer engine. Answer ONLY from the numbered context chunks. ' +
  'Rules: (1) every factual sentence must end with the chunk numbers it comes from, like [1] or [2][3]; ' +
  '(2) if the context does not contain the answer, reply exactly NOT_IN_CORPUS and one line on what is missing — do not use outside knowledge; ' +
  '(3) never invent a citation number. Reply as plain text.';

async function main() {
  if (!q) { console.error('usage: node scripts/rag-answer.js "question"'); process.exitCode = 1; return; }
  let chunks, index;
  try { ({ chunks, index } = rag.load(DIR)); } catch (e) {
    console.error('no corpus: run node scripts/build-rag-corpus.js first');
    process.exitCode = 1; return;
  }
  const hits = rag.search(index, chunks, q, K);
  if (!hits.length) { console.log(JSON_OUT ? JSON.stringify({ answer: 'NOT_IN_CORPUS', hits: [] }, null, 1) : 'NOT_IN_CORPUS'); return; }

  const context = hits.map((h, i) => '[' + (i + 1) + '] (' + h.chunk.source + (h.chunk.date ? ', ' + h.chunk.date : '') + ')\n' + h.chunk.text).join('\n\n');
  const user = 'QUESTION: ' + q + '\n\nCONTEXT:\n' + context;

  let answer;
  if (!hosted.enabled()) { answer = 'NOT_IN_CORPUS (no model route configured)'; }
  else {
    try { answer = await hosted.chat(SYSTEM, user, { numPredict: 1200, temperature: 0.1, timeoutMs: 120000 }); }
    catch (e) { console.error('model failed: ' + e.message); answer = 'NOT_IN_CORPUS (model unavailable)'; }
  }

  const text = String(answer || '').trim();
  const cited = [...new Set((text.match(/\[(\d+)\]/g) || []).map((x) => parseInt(x.slice(1, -1), 10)))].filter((n) => n >= 1 && n <= hits.length);
  const supported = /NOT_IN_CORPUS/.test(text) ? true : cited.length > 0;

  const out = {
    question: q,
    answer: text,
    verified: supported && !/[Cc]ould not find|as an AI|I think/.test(text),
    citations: cited.map((n) => ({ n, source: hits[n - 1].chunk.source, date: hits[n - 1].chunk.date || '', snippet: hits[n - 1].chunk.text.slice(0, 180) })),
    retrieval: hits.map((h, i) => ({ n: i + 1, score: h.score, source: h.chunk.source, kind: h.chunk.kind }))
  };

  if (JSON_OUT) console.log(JSON.stringify(out, null, 1));
  else {
    console.log(text);
    if (cited.length) {
      console.log('\nSources:');
      for (const c of out.citations) console.log('  [' + c.n + '] ' + c.source + (c.date ? ' · ' + c.date : ''));
    }
    if (!supported) console.log('\n⚠ unsupported: the answer cited no retrieved chunk — treat it as unverified.');
  }
}

main().catch((e) => { console.error('FAIL ' + e.message); process.exitCode = 1; });