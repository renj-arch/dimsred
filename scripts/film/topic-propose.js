#!/usr/bin/env node
'use strict';
/**
 * topic-propose.js — turn the live news wire into sourced film topics.
 *
 * Reads data/news.json (what news.html shows), scores recent items by exam
 * relevance, drops sports/film/celebrity noise, dedupes against the slate, and
 * appends the best as status:"research" topics. The authoring pass
 * (research.js -> author.js -> validate-film.js) is the audit: nothing is
 * rendered from an unsourced storyboard.
 *
 *   node scripts/film/topic-propose.js
 *   node scripts/film/topic-propose.js --limit 3 --max-age 72
 *   node scripts/film/topic-propose.js --dry
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const NEWS = path.join(ROOT, 'data', 'news.json');
const SLATE = path.join(ROOT, 'data', 'film-slate.json');
const BANK = path.join(ROOT, 'data', 'films', 'topic-bank.json');

const args = process.argv.slice(2);
const has = (n) => args.includes('--' + n);
const arg = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const LIMIT = parseInt(arg('limit', '1'), 10) || 1;
const MAX_AGE_H = parseInt(arg('max-age', '120'), 10) || 120;
const DRY = has('dry');

const SECTION_WEIGHT = { top: 2, national: 3, polity: 3, economy: 3, business: 2, world: 2, international: 3, science: 2, technology: 2, tech: 2, health: 2, environment: 2, education: 2, culture: 1, states: 1, state: 1 };
const KEYWORDS = /\b(policy|bill|act|supreme court|court|rights|scheme|yojana|reform|economy|inflation|rbi|sebi|budget|tax|gst|constitution|election|parliament|foreign|treaty|climate|pollution|health|vaccine|artificial intelligence|\bai\b|semiconductor|space|isro|defence|cyber|data|privacy|labour|farmer|women|education|science|committee|report|survey|census)\b/i;
const EXCLUDE = /\b(cricket|bollywood|movie|film|celebrity|actor|actress|box office|ipl|match|score|wicket|fashion|recipe|horoscope|astrology|viral|meme|web series|trailer|song|album|style)\b/i;

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// A film needs >=5 readable sources; a news item gives one. Expand to related
// encyclopaedia articles so the argument map has more than one page behind it.
async function wikiSearch(query) {
  try {
    const url = 'https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=' +
      encodeURIComponent(query) + '&format=json&srlimit=6&origin=*';
    const r = await fetch(url, { headers: { 'User-Agent': 'vlymbooq-film/1.0 (educational)' } });
    if (!r.ok) return [];
    const j = await r.json();
    const hits = (j.query && j.query.search) || [];
    return hits.map((h) => 'https://en.wikipedia.org/wiki/' + encodeURIComponent(String(h.title).replace(/ /g, '_')));
  } catch (e) { return []; }
}

async function main() {
  let news, slate;
  try { news = JSON.parse(fs.readFileSync(NEWS, 'utf8')); } catch (e) { console.error('cannot read news.json: ' + e.message); return; }
  try { slate = JSON.parse(fs.readFileSync(SLATE, 'utf8')); } catch (e) { slate = { topics: [] }; }
  slate.topics = slate.topics || [];
  let bank;
  try { bank = JSON.parse(fs.readFileSync(BANK, 'utf8')); } catch (e) { bank = { topics: [] }; }
  bank.topics = bank.topics || [];

  const seen = new Set(slate.topics.map((t) => norm(t.title)));
  const ids = new Set(slate.topics.map((t) => t.id));
  const now = Date.now();
  const cands = [];

  const sections = news.sections || {};
  for (const key of Object.keys(sections)) {
    const sec = sections[key] || {};
    const sid = sec.id || String(key);
    for (const it of (sec.items || [])) {
      const title = String(it.title || '').trim();
      if (!title || title.length < 18) continue;
      if (EXCLUDE.test(title)) continue;
      const t = Date.parse(it.publishedAt || '') || 0;
      if (t && (now - t) > MAX_AGE_H * 3600 * 1000) continue;
      if (seen.has(norm(title))) continue;
      const w = (SECTION_WEIGHT[sid] || 1) + (KEYWORDS.test(title) ? 3 : 0);
      cands.push({ it, sid, w, t });
    }
  }
  cands.sort((a, b) => (b.w - a.w) || (b.t - a.t));

  let added = 0;
  let prio = Math.max(0, ...slate.topics.map((t) => t.priority || 0));
  for (const c of cands) {
    if (added >= LIMIT) break;
    // Expand to >=5 sources (author.js refuses a thin corpus).
    const extra = await wikiSearch(c.it.title);
    const sources = Array.from(new Set([c.it.link].concat(extra).filter(Boolean))).slice(0, 8);
    if (sources.length < 5) continue;
    let id = slug(c.it.title) || 'news-topic';
    let n = 2; while (ids.has(id)) { id = slug(c.it.title) + '-' + (n++); }
    ids.add(id); seen.add(norm(c.it.title));
    slate.topics.push({
      id,
      title: c.it.title,
      status: 'research',
      priority: ++prio,
      why: String(c.it.summary || c.it.title).slice(0, 240),
      angle: 'Why this matters for India now, plus the exam angle: the policy, rights, science or economy at stake.',
      sources: sources,
      news: { source: c.it.source || '', publishedAt: c.it.publishedAt || '', section: c.sid },
      addedAt: new Date().toISOString().slice(0, 10),
    });
    // research.js reads the topic bank, so keep it in sync.
    if (!bank.topics.some((t) => t.id === id)) {
      bank.topics.push({
        id, title: c.it.title, category: c.sid,
        why: String(c.it.summary || c.it.title).slice(0, 240),
        angle: 'Why this matters for India now, plus the exam angle: the policy, rights, science or economy at stake.',
        sources: sources,
      });
    }
    added++;
    console.log('proposed: ' + id + ' | ' + c.sid + ' | ' + c.it.title.slice(0, 90));
  }

  if (!added) console.log('no candidate cleared the source gate (recent, exam-relevant, not noise)');
  if (!DRY) {
    fs.mkdirSync(path.dirname(BANK), { recursive: true });
    fs.writeFileSync(SLATE, JSON.stringify(slate, null, 2) + '\n', 'utf8');
    fs.writeFileSync(BANK, JSON.stringify(bank, null, 2) + '\n', 'utf8');
  }
  console.log('LANE_DONE=' + added);
}

main().catch((e) => { console.error(e && e.stack || e); process.exitCode = 1; });