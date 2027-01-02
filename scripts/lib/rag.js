'use strict';
/**
 * rag.js — a small, dependency-free BM25 index over verified site content.
 *
 * The corpus is built from things the site can stand behind: lesson paragraphs,
 * previous-year paper questions with their solutions, and dated news headlines.
 * Retrieval is local and deterministic; only the answer generation is remote.
 */

const fs = require('fs');
const path = require('path');

const STOP = new Set(('a an and are as at be been but by for from had has have he her his i in into is it its of on or our she that the their them then there these they this to was were what when where which who will with you your we us not no if do does did so than too very can could would should may might must about above after again against because before below between both during each few further here how just more most other over same some such through under until up out off own only once any all also however therefore thus hence per than then'.split(/\s+/)));

function tokenize(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/<[^>]+>/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

function buildIndex(chunks) {
  const df = new Map();
  const postings = new Map(); // term -> [[chunkIdx, tf], ...]
  let totalLen = 0;
  chunks.forEach((c, i) => {
    const toks = tokenize(c.text);
    totalLen += toks.length;
    const tf = new Map();
    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    for (const [t, n] of tf) {
      if (!postings.has(t)) postings.set(t, []);
      postings.get(t).push([i, n]);
      df.set(t, (df.get(t) || 0) + 1);
    }
  });
  return {
    n: chunks.length,
    avgLen: chunks.length ? totalLen / chunks.length : 0,
    df: [...df.entries()],
    postings: [...postings.entries()],
    lens: chunks.map((c) => tokenize(c.text).length)
  };
}

const K1 = 1.5;
const B = 0.75;

function search(index, chunks, query, k) {
  k = k || 6;
  const q = [...new Set(tokenize(query))];
  const post = new Map(index.postings);
  const scores = new Map();
  for (const term of q) {
    const plist = post.get(term);
    if (!plist) continue;
    const df = plist.length;
    const idf = Math.log(1 + (index.n - df + 0.5) / (df + 0.5));
    for (const [i, tf] of plist) {
      const len = index.lens[i] || 1;
      const denom = tf + K1 * (1 - B + (B * len) / (index.avgLen || 1));
      const s = idf * ((tf * (K1 + 1)) / (denom || 1));
      scores.set(i, (scores.get(i) || 0) + s);
    }
  }
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, k)
    .map(([i, s]) => ({ i, score: Math.round(s * 1000) / 1000, chunk: chunks[i] }));
}

function save(dir, chunks, index) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'chunks.json'), JSON.stringify(chunks), 'utf8');
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({
    n: index.n, avgLen: index.avgLen, lens: index.lens,
    df: index.df, postings: index.postings
  }), 'utf8');
}

function load(dir) {
  const chunks = JSON.parse(fs.readFileSync(path.join(dir, 'chunks.json'), 'utf8'));
  const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
  index.postings = index.postings.map(([t, p]) => [t, p]);
  return { chunks, index };
}

module.exports = { tokenize, buildIndex, search, save, load };