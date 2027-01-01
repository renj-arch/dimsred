#!/usr/bin/env node
'use strict';
// Continuous legal-rights research lane. Processes one queued country/category
// at a time with a strict source requirement and marks new entries
// needs-verification (never as verified without human/official review).
const fs = require('fs');
const path = require('path');
const hosted = require('./lib/hosted');
const ROOT = path.resolve(__dirname, '..');
const FILE = path.join(ROOT, 'data', 'legal-rights.json');

function read() { return JSON.parse(fs.readFileSync(FILE, 'utf8')); }
function save(d) { d.generatedAt = new Date().toISOString(); fs.writeFileSync(FILE, JSON.stringify(d, null, 2) + '\n', 'utf8'); }
function extractJson(t) {
  const m = /\{[\s\S]*\}/.exec(String(t || ''));
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch (e) { return null; }
}
(async () => {
  if (!hosted.enabled()) { console.log('legal-enrich: no model route'); process.exit(0); }
  const d = read();
  const countries = d.countries || [];
  const categories = d.categories || [];
  const rights = d.rights || [];
  let target = null;
  for (const c of countries) {
    if (c.status === 'active') {
      for (const cat of categories) {
        if (!rights.some((r) => r.country === c.code && r.category === cat.id)) { target = { c, cat }; break; }
      }
    }
    if (target) break;
  }
  if (!target) { console.log('legal-enrich: all catalogue pairs covered'); process.exit(0); }
  const system = 'You are a legal research assistant for an Indian exam/legal-awareness site. Research one legally recognised right or protection in the specified country and category. Return JSON only. Never invent a right, section, case, agency or source. If you cannot confirm a fact or official source, return {"skip":true}. Required shape: {"legalName":"","basis":"","legislation":"","sections":"","eligibility":"","scope":"","limitations":"","enforcement":[],"remedies":[],"authorities":[],"sources":[{"title":"","url":""}]}. Sources must be official/primary URLs (government, legislature, court, UN, ILO). Wording must be accurate and jurisdiction-specific.';
  const user = 'COUNTRY: ' + target.c.name + ' (' + target.c.code + ')\nCATEGORY: ' + target.cat.name + '\nFind one core legally recognised right/protection in this country and category.';
  try {
    const text = await hosted.chat(system, user, { numPredict: 4000, temperature: 0.2, timeoutMs: 240000 });
    const j = extractJson(text);
    if (!j || j.skip) { console.log('legal-enrich: skipped ' + target.c.code + '/' + target.cat.id); process.exit(0); }
    if (!j.legalName || !Array.isArray(j.sources) || !j.sources.some((s) => s && /^https?:\/\//.test(s.url || ''))) { console.log('legal-enrich: rejected (missing name or official URL)'); process.exit(0); }
    const id = 'ai-' + target.c.code.toLowerCase() + '-' + target.cat.id;
    if (rights.some((r) => r.id === id)) { console.log('already exists'); process.exit(0); }
    rights.push({
      id, country: target.c.code, category: target.cat.id,
      legalName: String(j.legalName).slice(0, 200), basis: String(j.basis || '').slice(0, 400),
      legislation: String(j.legislation || '').slice(0, 300), sections: String(j.sections || '').slice(0, 300),
      eligibility: String(j.eligibility || '').slice(0, 500), scope: String(j.scope || '').slice(0, 1200),
      limitations: String(j.limitations || '').slice(0, 800),
      enforcement: Array.isArray(j.enforcement) ? j.enforcement.map(String).slice(0, 8) : [],
      remedies: Array.isArray(j.remedies) ? j.remedies.map(String).slice(0, 8) : [],
      authorities: Array.isArray(j.authorities) ? j.authorities.map(String).slice(0, 8) : [],
      sources: j.sources.filter((s) => s && s.url).map((s) => ({ title: String(s.title || '').slice(0, 160), url: String(s.url) })).slice(0, 6),
      status: 'needs-verification', lastVerified: '',
      discoveredBy: 'legal-enrich', discoveredAt: new Date().toISOString()
    });
    target.c.status = 'active';
    d.rights = rights; save(d);
    console.log('legal-enrich: added needs-verification entry ' + id);
  } catch (e) { console.log('legal-enrich: error ' + String(e.message || e).slice(0, 200)); }
})();
