#!/usr/bin/env node
/**
 * build-news-from-pib.js — keep news.html fresh from the live PIB feed.
 *
 * news.html reads data/news.json, a snapshot produced by the multi-feed
 * aggregator. When that lane stalls, the page sits days old. data/pib-feed.json
 * is refreshed far more reliably, so this rebuilds data/news.json in exactly
 * the shape news.html expects, from PIB items, with a real generatedAt so the
 * page's "Updated …" line stops lying.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const FEED = path.join(ROOT, 'data', 'pib-feed.json');
const OUT = path.join(ROOT, 'data', 'news.json');

const clean = (s) => String(s == null ? '' : s).replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();

let feed;
try { feed = JSON.parse(fs.readFileSync(FEED, 'utf8').replace(/^\uFEFF/, '')); }
catch (e) { console.error('no PIB feed: ' + e.message); process.exit(1); }
const src = Array.isArray(feed) ? feed : (feed.items || []);
if (!src.length) { console.error('PIB feed empty'); process.exit(1); }

const rows = src.map((it, i) => ({
  id: String(it.id || it.link || it.title || i).slice(0, 48),
  title: clean(it.title),
  link: String(it.link || ''),
  source: 'PIB',
  domain: 'pib.gov.in',
  publishedAt: String(it.pubDate || ''),
  section: clean(it.category || 'PIB'),
  summary: clean(it.description || ''),
  image: ''
})).filter((r) => r.title);

const byCat = {};
for (const r of rows) (byCat[r.section] = byCat[r.section] || []).push(r);
const cats = Object.keys(byCat).sort((a, b) => byCat[b].length - byCat[a].length);

const sections = [
  { id: 'top', label: 'Top', icon: '📰', accent: '#3b82f6', disclaimer: '', items: rows.slice(0, 80) },
  ...cats.map((c) => ({ id: 'pib:' + c, label: c, icon: '📌', accent: '#8b5cf6', disclaimer: '', items: byCat[c] }))
];

const out = {
  generatedAt: new Date().toISOString(),
  ok: true,
  stats: { feedsOk: 1, feedsFailed: 0, feedsTotal: 1, items: rows.length, sections: sections.length },
  disclaimers: {},
  allowDomains: [],
  sections
};
fs.writeFileSync(OUT, JSON.stringify(out));
const newest = rows.map((r) => r.publishedAt).sort().reverse()[0] || '';
console.log('news-from-pib: ' + rows.length + ' item(s), ' + sections.length + ' section(s), newest ' + newest.slice(0, 10));