#!/usr/bin/env node
/*
 * build-coverage-page.js - the public answer to "is the portion covered?".
 *
 * Readers kept asking two things the site could not answer: which parts of the
 * official syllabus are actually taught, and what changed since they last
 * looked. Both numbers already exist (data/syllabus-coverage.json from the
 * audit, scripts/course-versions.json from the generators); this writes them
 * into one page at coverage.html.
 *
 * A clause is covered only when the audit finds its keywords in the deployed
 * text (page + injected addon) and a carrying page is long enough to teach it.
 * Shallow/thin/missing are shown as such -- the page never rounds up.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const COVERAGE = path.join(ROOT, 'data', 'syllabus-coverage.json');
const VERSIONS = path.join(ROOT, 'scripts', 'course-versions.json');
const OUT = path.join(ROOT, 'coverage.html');
const RECENT_DAYS = 30;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { return fallback; }
}

function prettyDate(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  return Number(m[3]) + ' ' + MONTHS[Number(m[2]) - 1] + ' ' + m[1];
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function lessonHref(file) {
  const rel = String(file || '').replace(/\\/g, '/');
  return rel.startsWith('upsc/course/') ? rel : '';
}

const coverage = readJson(COVERAGE, { topics: [], summary: {} });
const syllabusMap = readJson(path.join(ROOT, 'data', 'syllabus-map.json'), { papers: {} });
const versions = readJson(VERSIONS, { lessons: {} });
const topics = Array.isArray(coverage.topics) ? coverage.topics : [];

const papers = new Map();
for (const t of topics) {
  const rec = papers.get(t.paper) || { id: t.paper, topics: [] };
  rec.topics.push(t);
  papers.set(t.paper, rec);
}

const PAPER_NAMES = {
  'prelims-gs1': 'Prelims Paper I — General Studies',
  'prelims-csat': 'Prelims Paper II — CSAT (qualifying)',
  gs1: 'Mains GS I — Heritage, History, Geography, Society',
  gs2: 'Mains GS II — Polity, Governance, Social Justice, IR',
  gs3: 'Mains GS III — Technology, Economy, Environment, Security',
  gs4: 'Mains GS IV — Ethics, Integrity and Aptitude',
  'mains-essay': 'Mains — Essay',
  'mains-language': 'Mains — Compulsory Language Papers (A and B)',
  'mains-interview': 'Mains — Personality Test',
  'mains-answer-writing': 'Mains — Answer Writing',
};

const counts = { covered: 0, thin: 0, shallow: 0, missing: 0 };
for (const t of topics) counts[t.status] = (counts[t.status] || 0) + 1;

// Lessons changed recently, straight from the generator's own version stamps.
const now = Date.now();
const recent = [];
for (const [key, v] of Object.entries(versions.lessons || {})) {
  if (!v || !v.updated) continue;
  const days = (now - Date.parse(v.updated)) / 86400000;
  if (days <= RECENT_DAYS) recent.push({ key, updated: v.updated, headings: (v.headings || []).length });
}
recent.sort((a, b) => b.updated.localeCompare(a.updated));

const badge = (status) => {
  const map = {
    covered: ['#064e3b', '#34d399', 'Covered'],
    shallow: ['#3b2f00', '#fbbf24', 'Shallow'],
    thin: ['#3b0d0d', '#f87171', 'Thin'],
    missing: ['#450a0a', '#fca5a5', 'Missing'],
  };
  const [bg, fg, label] = map[status] || map.missing;
  return '<span style="background:' + bg + ';color:' + fg + ';border-radius:999px;padding:1px 8px;font-size:.72em;font-weight:700">' + label + '</span>';
};

const sections = [];
for (const [id, rec] of papers) {
  const sorted = rec.topics.slice().sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const rows = sorted.map((t) => {
    const lesson = (t.lessons || []).find((l) => l.exists) || (t.lessons || [])[0] || {};
    const href = lessonHref(lesson.file);
    const title = href
      ? '<a href="' + esc(href) + '" style="color:#dbeafe;text-decoration:none;border-bottom:1px dotted #3b82f6">' + esc(t.topic) + '</a>'
      : esc(t.topic);
    const depth = t.minWords ? esc(t.maxWords) + ' / ' + esc(t.minWords) + ' words' : '';
    return '<tr><td style="padding:7px 10px;border-bottom:1px solid #1f2937">' + title +
      '</td><td style="padding:7px 10px;border-bottom:1px solid #1f2937;white-space:nowrap">' + badge(t.status) +
      '</td><td style="padding:7px 10px;border-bottom:1px solid #1f2937;color:#9ca3af;white-space:nowrap;font-size:.8em">' + depth + '</td></tr>';
  }).join('');

  sections.push(
    '<section style="margin:28px 0">' +
    '<h2 style="font-size:1.05em;color:#c4b5fd;margin:0 0 8px">' + esc((syllabusMap.papers[id] && syllabusMap.papers[id].name) || PAPER_NAMES[id] || id) + '</h2>' +
    '<table style="width:100%;border-collapse:collapse;font-size:.86em">' +
    '<thead><tr><th style="text-align:left;padding:6px 10px;border-bottom:1px solid #374151;color:#9ca3af;font-weight:600">Syllabus clause</th>' +
    '<th style="text-align:left;padding:6px 10px;border-bottom:1px solid #374151;color:#9ca3af;font-weight:600">Status</th>' +
    '<th style="text-align:left;padding:6px 10px;border-bottom:1px solid #374151;color:#9ca3af;font-weight:600">Depth</th></tr></thead>' +
    '<tbody>' + rows + '</tbody></table></section>'
  );
}

const recentHtml = recent.length
  ? recent.slice(0, 25).map((r) => {
    const href = 'upsc/course/' + r.key.split('/')[0] + '/lesson-' + r.key.split('/').slice(1).join('/') + '.html';
    return '<li style="padding:4px 0"><a href="' + esc(href) + '" style="color:#dbeafe;text-decoration:none">' +
      esc(r.key) + '</a> <span style="color:#6b7280">— ' + esc(prettyDate(r.updated)) + '</span></li>';
  }).join('')
  : '<li style="color:#9ca3af">No lesson changed in the last ' + RECENT_DAYS + ' days.</li>';

const html = '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<title>Syllabus coverage — vlymbooq</title>' +
  '<meta name="description" content="What is taught on this site, clause by clause, against the official UPSC syllabus, and what changed recently.">' +
  '</head><body style="margin:0;background:#0a0a0b;color:#e5e7eb;font-family:Inter,system-ui,-apple-system,sans-serif;line-height:1.6">' +
  '<main style="max-width:1000px;margin:0 auto;padding:40px 20px 80px">' +
  '<div style="font-size:.78em;letter-spacing:.14em;color:#9ca3af;text-transform:uppercase">vlymbooq</div>' +
  '<h1 style="font-size:1.9em;margin:6px 0 3px">Syllabus coverage</h1>' +
  '<p style="color:#9ca3af;margin:0 0 8px">Generated ' + esc(prettyDate(new Date().toISOString().slice(0, 10))) +
  ' from the audit. A clause counts as covered only when its keywords appear in the deployed text (page plus injected sections) and a carrying page is long enough to teach it.</p>' +
  '<p style="margin:0 0 18px"><a href="audit-status.html" style="color:#93c5fd">Which lessons have been fact-audited, and which still carry open flags &rarr;</a></p>' +
  '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:0 0 22px">' +
  ['covered', 'shallow', 'thin', 'missing'].map((k) =>
    '<div style="background:#111827;border:1px solid #1f2937;border-radius:12px;padding:10px 16px;min-width:110px">' +
    '<div style="font-size:1.7em;font-weight:800;color:' + (k === 'covered' ? '#34d399' : k === 'shallow' ? '#fbbf24' : '#f87171') + '">' + (counts[k] || 0) + '</div>' +
    '<div style="font-size:.78em;color:#9ca3af;text-transform:uppercase;letter-spacing:.08em">' + k + '</div></div>').join('') +
  '<div style="background:#111827;border:1px solid #1f2937;border-radius:12px;padding:10px 16px;min-width:110px">' +
  '<div style="font-size:1.7em;font-weight:800;color:#93c5fd">' + topics.length + '</div>' +
  '<div style="font-size:.78em;color:#9ca3af;text-transform:uppercase;letter-spacing:.08em">clauses</div></div>' +
  '</div>' +
  '<section style="margin:0 0 26px"><h2 style="font-size:1.05em;color:#c4b5fd;margin:0 0 6px">Changed in the last ' + RECENT_DAYS + ' days</h2>' +
  '<ul style="margin:0;padding-left:18px;font-size:.88em">' + recentHtml + '</ul></section>' +
  sections.join('') +
  '<section style="margin:34px 0 0;padding:16px;border:1px dashed #374151;border-radius:12px;color:#9ca3af;font-size:.84em">' +
  '<strong style="color:#e5e7eb">Scope of this page.</strong> It maps the General Studies papers (Prelims I and II, Mains GS I-IV), Essay, the compulsory language papers, the interview and answer writing. ' +
  'Optional subjects are mapped too: the science, engineering, management, commerce, medical and social-science optionals clause by clause, and the literature optionals at paper-unit level (their Paper II prescribes individual authors, which are covered inside the lesson rather than as separate keyword clauses). ' +
  'Coverage is keyword-verified presence, not a guarantee of accuracy — that is the fact audit\u2019s job, and it is imperfect too.</p>' +
  '</section>' +
  '</main></body></html>\n';

fs.writeFileSync(OUT, html);
console.log('coverage page: ' + path.relative(ROOT, OUT) + ' | ' + counts.covered + '/' + topics.length + ' covered, ' +
  (counts.shallow || 0) + ' shallow, ' + (counts.thin || 0) + ' thin, ' + (counts.missing || 0) + ' missing, ' +
  recent.length + ' lesson(s) changed in ' + RECENT_DAYS + ' days');