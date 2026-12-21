#!/usr/bin/env node
'use strict';
// Claim audit for lesson pages.
//
// The GS-III Digital India lesson carried an entire invented regulatory
// architecture (National AI Authority, AI Ethics Council, National AI
// Registry, mandatory DPIA under the DPDP Act, a Tata-Power-Siemens fab,
// a Vedanta-Foxconn 40 nm fab, 27-qubit testbed, etc.) written in an
// authoritative tone. This script scans lesson pages for known-fabricated
// claims and for unqualified invented institution names, and writes a
// machine-readable report.
//
// Usage:
//   node scripts/audit-lesson-claims.js                 # report, exit 1 on errors
//   node scripts/audit-lesson-claims.js --no-fail       # report only
//   node scripts/audit-lesson-claims.js --ratchet       # fail only on NEW errors vs data/lesson-claim-audit.json
//   node scripts/audit-lesson-claims.js --update-baseline
//   node scripts/audit-lesson-claims.js --dirs=upsc/course,cds/course

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const REPORT = path.join(ROOT, 'data', 'lesson-claim-audit.json');

// Phrases that are only acceptable when the sentence explicitly marks them as
// proposed, unverified, absent, removed or corrected. Otherwise they are
// treated as a hard factual error.
const QUALIFY = /\b(propos(?:ed|al|als)|draft|recommend(?:ed|ation|ations)?|not\s+enacted|does\s+not\s+exist|do\s+not\s+exist|no\s+(?:comprehensive|statutory|enacted|notified)|earlier\s+version|fabricated|correction|corrected|removed|unverified|not\s+been|has\s+not|have\s+not|wrong|false|avoid|must\s+not|cannot\s+be\s+presented|not\s+law|not\s+a\s+statute|not\s+established|not\s+operational|does\s+not\s+(?:create|impose|mandate|replace)|do\s+not\s+use|known\s+error)\b/i;

const KNOWN_FALSE = [
  { id: 'fake-ai-authority', re: /\bNational Artificial Intelligence Authority\b|\bNAIA\b/g, why: 'Invented institution: no National AI Authority has been established by statute.' },
  { id: 'fake-ai-ethics-council', re: /\bAI Ethics Council\b/g, why: 'No statutory AI Ethics Council chaired by the PSA exists.' },
  { id: 'fake-ai-registry', re: /\bNational AI Registry\b/g, why: 'Invented registry: no notified National AI Registry exists.' },
  { id: 'fake-model-card-spec', re: /\bAI Model Card Specification\b/g, why: 'No MeitY-notified mandatory AI Model Card Specification exists.' },
  { id: 'fake-tata-consortium', re: /Tata[\u2011\u2013-]Power[\u2011\u2013-]Siemens/g, why: 'Wrong: the Dholera fab is Tata Electronics with PSMC (Powerchip), not Power-Siemens.' },
  { id: 'fake-vedanta-foxconn', re: /Vedanta[\u2011\u2013-]Foxconn/g, why: 'Wrong: Vedanta-Foxconn did not announce a 40 nm fab in Dholera.' },
  { id: 'wrong-nqm-figures', re: /National Quantum Mission[^.]{0,160}(?:8,000\s*crore|2020[\u2011\u2013-]21)|(?:8,000\s*crore|Union Budget 2020[\u2011\u2013-]21)[^.]{0,160}National Quantum Mission/g, why: 'Wrong NQM facts: approved 19 April 2023, Rs 6,003.65 crore, 2023-24 to 2030-31.' },
  { id: 'fake-isro-qkd', re: /1\s*kbps\s*over\s*1,?200\s*km|300\s*metres?\s+in\s+2022[^.]{0,80}1\s*kbps/gi, why: 'Unverified ISRO QKD claim (1 kbps over 1,200 km / 300 m in 2022).' },
  { id: 'fake-qkd-link', re: /300\s*km[^.]{0,90}Delhi[^.]{0,40}Chandigarh/gi, why: 'Unverified 300 km Delhi-Chandigarh QKD fibre link claim.' },
  { id: 'fake-27-qubit', re: /27[\u2011\u2013-]qubit/gi, why: 'Unverified 27-qubit superconducting testbed claim.' },
  { id: 'fake-sbrf', re: /\bSynthetic Biology Regulatory Framework\b|\bSBRF\b/g, why: 'Invented framework: no DBT SBRF 2022/2023 exists.' },
  { id: 'fake-containment-ladder', re: /\bPrecautionary Containment Ladder\b/gi, why: 'Invented regulatory instrument.' },
  { id: 'fake-personnel-reliability', re: /\bPersonnel Reliability Programme\b/gi, why: 'Unverified biosecurity programme presented as operational.' },
  { id: 'fake-consent-schema', re: /\bUnified Consent Schema\b/gi, why: 'Unverified JSON-LD consent schema presented as established.' },
  { id: 'fake-dpia-mandate', re: /(?:Act\s+also\s+)?mandates?\s+(?:a\s+)?(?:Data Protection Impact Assessment|DPIA)[^.]{0,120}|(?:Data Protection Impact Assessment|DPIA)[^.]{0,80}mandat/gi, why: 'The DPDP Act 2023 does not impose a universal mandatory DPIA in the terms claimed; verify against the Act and DPDP Rules 2025.' },
  { id: 'fake-dpb-suspension', re: /Data Protection Board[^.]{0,120}empowered\s+to\s+order\s+suspension\s+of\s+processing/gi, why: 'Unverified statutory power attributed to the Data Protection Board.' },
  { id: 'fake-isedp', re: /\bIndigenous Semiconductor Equipment Development Programme\b/gi, why: 'Invented programme.' },
  { id: 'fake-genomic-surveillance', re: /\bEffluent Genomic Surveillance System\b/gi, why: 'Invented requirement.' },
  { id: 'fake-qsc-migration', re: /Quantum[\u2011\u2013-]Safe\s+Cryptography\s+Migration\s+Profile/gi, why: 'Invented policy document.' },
  { id: 'fake-biosecurity-policy', re: /National Biosecurity Policy[^.]{0,140}(?:mandates?|establishes|requires|must)/gi, why: 'No enacted National Biosecurity Policy; label as proposal or remove.' },
  { id: 'fake-cerp', re: /\bControlled Environmental Release Permit\b/gi, why: 'Invented permit name.' }
];

// Institution names that are legitimate when they appear; a "National X
// Authority/Registry/Council/Board" not in this list is surfaced as a warning
// for human review (not a hard error, to avoid false positives).
const ALLOWED_INSTITUTIONS = new Set([
  'National Payments Corporation of India', 'National Health Authority', 'National Quantum Mission',
  'National AI Mission', 'National AI Portal', 'National Data Governance Framework',
  'National Statistical Office', 'National Statistical Commission', 'National Green Tribunal',
  'National Human Rights Commission', 'National Commission for Women', 'National Commission for Minorities',
  'National Commission for Scheduled Castes', 'National Commission for Scheduled Tribes',
  'National Commission for Backward Classes', 'National Medical Commission', 'National Testing Agency',
  'National Council of Educational Research and Training', 'National Informatics Centre',
  'National Critical Information Infrastructure Protection Centre', 'National Cyber Security Coordinator',
  'National Biodiversity Authority', 'National Tiger Conservation Authority', 'National Disaster Management Authority',
  'National Investigation Agency', 'National Security Guard', 'National Technical Research Organisation',
  'National Skill Development Corporation', 'National Bank for Agriculture and Rural Development',
  'National Housing Bank', 'National Highways Authority of India', 'National Remote Sensing Centre',
  'National Institute of Electronics and Information Technology', 'National Institute of Open Schooling',
  'National Law University', 'National Defence Academy', 'National Board of Examinations',
  'National Biodiversity Board', 'National Data & Analytics Platform', 'National e-Governance Services',
  'National Research Foundation', 'National Science Foundation', 'National Knowledge Network',
  'National Academic Depository', 'National Digital Library', 'National Career Service',
  'National Scholarship Portal', 'National Agriculture Market', 'National Health Mission',
  'National Rural Health Mission', 'National Urban Health Mission', 'National AYUSH Mission',
  'National Education Mission', 'National Livelihoods Mission', 'National Rural Livelihoods Mission',
  'National Urban Livelihoods Mission', 'National Solar Mission', 'National Water Mission',
  'National Mission for Sustainable Agriculture', 'National Mission on Himalayan Studies',
  'National Mission on Interdisciplinary Cyber Physical Systems', 'National Supercomputing Mission',
  'National Semiconductor Mission', 'National Broadband Mission', 'National Digital Communications Policy',
  'National Logistics Policy', 'National Retail Policy', 'National Electricity Plan',
  'National Tariff Policy', 'National Wildlife Action Plan', 'National Action Plan on Climate Change',
  'National Clean Air Programme', 'National Afforestation Programme', 'National River Conservation Plan',
  'National Mission for Clean Ganga', 'National Perspective Plan', 'National Manufacturing Policy',
  'National Policy on Electronics', 'National Policy on Software Products', 'National Startup Advisory Council',
  'National Startup Awards', 'National Single Window System', 'National IPR Policy',
  'National Data Sharing and Accessibility Policy', 'National Geospatial Policy',
  'National Space Policy', 'National Quantum Strategy', 'National Deep Tech Startup Policy',
  'National Biofuel Policy', 'National Biotechnology Development Strategy', 'National Biopharma Mission',
  'National Health Stack', 'National Digital Health Mission', 'National Health Digital Mission',
  'National Health Authority', 'National Health Claims Exchange', 'National Telemedicine Service',
  'National Green Hydrogen Mission', 'National Hydrogen Mission', 'National Energy Storage Mission',
  'National Electric Mobility Mission', 'National Automotive Innovation', 'National Research Development Corporation'
]);

function walk(dir, out) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const ent of entries) {
    if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === 'data' || ent.name === 'scripts') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) { walk(full, out); continue; }
    if (!ent.name.endsWith('.html')) continue;
    const rel = path.relative(ROOT, full).replace(/\\/g, '/');
    if (/(^|\/)course\/[^/]+\/lesson-.*\.html$/.test(rel) || /(^|\/)chapters?\/.*\.html$/.test(rel) || /^lesson-.*\.html$/.test(rel)) out.push(rel);
  }
}

function htmlToText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<div[^>]*class="[^"]*q-opt[^"]*"[^>]*>[\s\S]*?<\/div>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&mdash;/g, '-').replace(/&ndash;/g, '-')
    .replace(/&rsquo;/g, "'").replace(/&lsquo;/g, "'").replace(/&quot;/g, '"').replace(/&#8377;/g, 'Rs ')
    .replace(/[\u2011\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ');
}

function lineOf(html, index) {
  let n = 1;
  for (let i = 0; i < index && i < html.length; i++) if (html.charCodeAt(i) === 10) n++;
  return n;
}

function auditFile(rel) {
  const full = path.join(ROOT, rel);
  let html;
  try { html = fs.readFileSync(full, 'utf8'); } catch (e) { return null; }
  if (html.length > 6 * 1024 * 1024) return null;
  const text = htmlToText(html);
  const errors = [];
  const warnings = [];
  for (const rule of KNOWN_FALSE) {
    rule.re.lastIndex = 0;
    let m;
    while ((m = rule.re.exec(text)) !== null) {
      const start = Math.max(0, m.index - 500);
      const end = Math.min(text.length, m.index + m[0].length + 500);
      const window = text.slice(start, end);
      if (QUALIFY.test(window)) continue;
      errors.push({ id: rule.id, term: m[0].slice(0, 80), why: rule.why, snippet: text.slice(Math.max(0, m.index - 90), m.index + m[0].length + 90) });
      if (errors.length > 40) break;
    }
  }
  const instRe = /\bNational\s+[A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,4}\s+(?:Authority|Registry|Council|Board)\b/g;
  let im;
  while ((im = instRe.exec(text)) !== null) {
    const name = im[0].replace(/\s+/g, ' ').trim();
    if (ALLOWED_INSTITUTIONS.has(name)) continue;
    const window = text.slice(Math.max(0, im.index - 400), im.index + name.length + 400);
    if (QUALIFY.test(window)) continue;
    warnings.push({ id: 'unverified-institution', term: name, why: 'Institution name not in the verified allowlist and not marked as proposed.' });
    if (warnings.length > 40) break;
  }
  return { file: rel, errors, warnings };
}

function main() {
  const args = process.argv.slice(2);
  const opt = {};
  for (const a of args) {
    const m = /^--([^=]+)(?:=(.*))?$/.exec(a);
    if (m) opt[m[1]] = m[2] === undefined ? true : m[2];
  }
  let dirs;
  if (opt.dirs) dirs = String(opt.dirs).split(',').map((d) => path.join(ROOT, d.trim()));
  else dirs = [ROOT];

  const files = [];
  if (opt.dirs) {
    for (const d of dirs) walk(d, files);
  } else {
    // only lesson-shaped files, avoid scanning every root page
    for (const top of ['upsc', 'cds', 'apfc', 'ssc', 'banking', 'rrb', 'neet', 'jee', 'gate', 'clat', 'ctet']) {
      const d = path.join(ROOT, top);
      if (fs.existsSync(d)) walk(d, files);
    }
  }
  const unique = [...new Set(files)].sort();

  const results = [];
  for (const rel of unique) {
    const r = auditFile(rel);
    if (r) results.push(r);
  }
  const totalErrors = results.reduce((n, r) => n + r.errors.length, 0);
  const totalWarnings = results.reduce((n, r) => n + r.warnings.length, 0);
  const report = {
    generatedAt: new Date().toISOString(),
    scanned: results.length,
    totalErrors,
    totalWarnings,
    filesWithErrors: results.filter((r) => r.errors.length).length,
    filesWithWarnings: results.filter((r) => r.warnings.length).length,
    results: results.filter((r) => r.errors.length || r.warnings.length)
  };

  let baseline = null;
  if (fs.existsSync(REPORT)) {
    try { baseline = JSON.parse(fs.readFileSync(REPORT, 'utf8')); } catch (e) { baseline = null; }
  }

  if (opt['update-baseline']) {
    fs.mkdirSync(path.dirname(REPORT), { recursive: true });
    fs.writeFileSync(REPORT, JSON.stringify(report, null, 2) + '\n', 'utf8');
    console.log('[claims] baseline updated: scanned=' + report.scanned + ' errors=' + totalErrors + ' warnings=' + totalWarnings);
    process.exit(0);
  }

  let newErrors = [];
  if (opt.ratchet && baseline && (baseline.scanned || 0) >= 50) {
    const baseMap = {};
    for (const r of baseline.results || []) {
      baseMap[r.file] = {};
      for (const e of r.errors || []) baseMap[r.file][e.id] = (baseMap[r.file][e.id] || 0) + 1;
    }
    for (const r of results) {
      const cur = {};
      for (const e of r.errors) cur[e.id] = (cur[e.id] || 0) + 1;
      for (const id of Object.keys(cur)) {
        const was = ((baseMap[r.file] || {})[id]) || 0;
        if (cur[id] > was) newErrors.push({ file: r.file, id, added: cur[id] - was, why: (r.errors.find((e) => e.id === id) || {}).why });
      }
    }
  } else if (opt.ratchet) {
    console.log('[claims] ratchet advisory: baseline missing or partial (' + (baseline ? baseline.scanned : 0) + ' files) - run the audit workflow to establish a full baseline');
    newErrors = [];
  } else {
    newErrors = results.flatMap((r) => r.errors.map((e) => ({ file: r.file, id: e.id, why: e.why })));
  }

  // Ratchet mode must not overwrite the baseline (it is committed by the audit workflow).
  if (!opt.ratchet) {
    fs.mkdirSync(path.dirname(REPORT), { recursive: true });
    fs.writeFileSync(REPORT, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }

  console.log('[claims] scanned=' + report.scanned + ' filesWithErrors=' + report.filesWithErrors + ' errors=' + totalErrors + ' warnings=' + totalWarnings);
  for (const r of report.results) {
    if (!r.errors.length) continue;
    console.log('  ' + r.file);
    for (const e of r.errors.slice(0, 6)) console.log('    ERROR [' + e.id + '] ' + e.term + ' — ' + e.why);
  }
  if (opt.ratchet) {
    if (newErrors.length) {
      console.log('::error title=Lesson claim audit::' + newErrors.length + ' new hard-error claim(s) introduced:');
      for (const e of newErrors.slice(0, 20)) console.log('  NEW ' + e.file + ' [' + e.id + '] ' + e.why);
      process.exit(1);
    }
    console.log('[claims] ratchet passed: no new hard-error claims vs baseline');
    process.exit(0);
  }
  if (opt['no-fail']) process.exit(0);
  process.exit(totalErrors ? 1 : 0);
}

if (require.main === module) main();
module.exports = { KNOWN_FALSE, htmlToText };
