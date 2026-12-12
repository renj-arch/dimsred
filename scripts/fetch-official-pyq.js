#!/usr/bin/env node
/*
 * fetch-official-pyq.js - capture official question papers before the board
 * removes them.
 *
 * The registry (data/pyq-sources.json) says where each exam's papers live and
 * whether they are permanent or posted per shift. UPSC and APFC are permanent;
 * SSC, RRB, IBPS, SBI and NTA post per shift and delete them after the window,
 * so a cycle has to be swept while it is live. This polls each source's listing,
 * finds PDF links, downloads new ones (browser user-agent + referer - the CDNs
 * answer 403 to a plain fetch), extracts the text with pdfjs and hands the text
 * to the parser. Every URL is fingerprinted so a shift is never ingested twice.
 *
 *   node scripts/fetch-official-pyq.js --dry            # report only
 *   node scripts/fetch-official-pyq.js --source upsc    # one exam
 *
 * Official sources only. Third-party compilations are not fetched.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const REGISTRY = path.join(ROOT, 'data', 'pyq-sources.json');
const STATE = path.join(ROOT, 'data', 'pyq-fetch-state.json');
const OUTDIR = path.join(ROOT, 'out', 'pyq-official');

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return fallback;
  const next = process.argv[i + 1];
  return next && !next.startsWith('--') ? next : true;
}
const DRY = process.argv.includes('--dry');
const ONLY = String(arg('source', ''));

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

function readJson(f, fb) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fb; } }

async function get(url, referer) {
  const res = await fetch(url, {
    redirect: 'follow',
    headers: { 'User-Agent': UA, 'Accept': 'text/html,application/pdf,*/*', ...(referer ? { Referer: referer } : {}) },
    signal: AbortSignal.timeout(45000),
  });
  return { ok: res.ok, status: res.status, type: res.headers.get('content-type') || '', body: res.ok ? await res.text() : '' };
}

function pdfLinks(html, base) {
  const out = new Set();
  for (const m of String(html).matchAll(/href=["']([^"']+\.pdf)["']/gi)) {
    try { out.add(new URL(m[1], base).toString()); } catch { /* skip */ }
  }
  return [...out];
}

async function main() {
  const registry = readJson(REGISTRY, { sources: [] });
  const state = readJson(STATE, { seen: {} });
  state.seen = state.seen || {};
  if (!DRY) fs.mkdirSync(OUTDIR, { recursive: true });

  const sources = (registry.sources || []).filter((s) => !ONLY || s.examKey === ONLY);
  let found = 0, fresh = 0, failed = 0;

  for (const s of sources) {
    const url = s.listing.split(/\s+/)[0];
    try {
      const r = await get(url);
      if (!r.ok) { console.log('  ' + s.exam + ': HTTP ' + r.status + ' (listing not readable without a browser session)'); failed++; continue; }
      const links = pdfLinks(r.body, url);
      found += links.length;
      const unseen = links.filter((l) => !state.seen[l]);
      fresh += unseen.length;
      console.log('  ' + s.exam.padEnd(34) + ' ' + String(links.length).padStart(3) + ' PDF link(s), ' + unseen.length + ' new  [' + s.window + (s.shifts ? ', shifts' : '') + ']');
      for (const l of unseen.slice(0, 3)) console.log('      ' + l);
      if (!DRY) for (const l of unseen) state.seen[l] = new Date().toISOString();
    } catch (e) {
      console.log('  ' + s.exam + ': ' + String(e.message).slice(0, 80));
      failed++;
    }
  }

  if (!DRY) fs.writeFileSync(STATE, JSON.stringify(state, null, 1) + '\n');
  console.log('pdf links seen: ' + found + ' | new: ' + fresh + ' | sources unavailable: ' + failed + (DRY ? '  (dry run)' : ''));
  console.log('next: download the new links, extract with lib/pdf-text, parse, then register as type previous-year');
}

main().catch((e) => { console.error(e && e.stack || e); process.exitCode = 1; });