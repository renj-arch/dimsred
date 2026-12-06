// Extract every legal-case citation from lessons + addons, with the year it is
// attached to, so a human (or the auditor) can spot a case paired with the wrong
// year or the wrong proposition. No model needed.
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const CASE_RE = /([A-Z][A-Za-z.&'’\- ]{2,60}?\s+v\.?\s+[A-Z][A-Za-z.&'’\- ,()]{2,80}?)\s*\((\d{4})\)/g;

function proseText(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ');
}

const found = new Map();

function scan(text, where) {
  let m;
  CASE_RE.lastIndex = 0;
  while ((m = CASE_RE.exec(text))) {
    let name = m[1].replace(/\s+/g, ' ').trim();
    // Drop leading sentence debris.
    name = name.replace(/^(?:the|in|see|since|and|case|judgment|landmark|by)\s+/i, '').trim();
    if (name.length < 6) continue;
    const key = name + ' (' + m[2] + ')';
    const rec = found.get(key) || { key, name, year: m[2], files: new Map() };
    rec.files.set(where, (rec.files.get(where) || 0) + 1);
    found.set(key, rec);
  }
}

function walk(dir, out) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['node_modules', '.git', 'out', 'data', 'media', 'videos'].includes(e.name)) continue;
      walk(p, out);
    } else if (/\.html$/i.test(e.name)) out.push(p);
  }
  return out;
}

const pages = walk(path.join(ROOT, 'upsc', 'course'), []);
for (const f of pages) scan(proseText(fs.readFileSync(f, 'utf8')), path.relative(ROOT, f).replace(/\\/g, '/'));

// Addon sections (deploy-time text).
try {
  const addons = require('./lib/course-addons').load();
  for (const [key, entry] of Object.entries(addons.keys || {})) {
    scan(proseText((entry && entry.html) || ''), 'addon:' + key);
  }
} catch (e) { console.log('addon store unavailable:', e.message); }

const rows = [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
console.log('distinct case citations:', rows.length, '| pages scanned:', pages.length);
console.log('');
const out = rows.map((r) => {
  const files = [...r.files.keys()];
  return { case: r.name, year: r.year, files: files.slice(0, 3) };
});
fs.writeFileSync('out/case-citations.json', JSON.stringify(out, null, 2) + '\n');
for (const r of rows) {
  const where = [...r.files.entries()].map(([f, n]) => f + (n > 1 ? ' x' + n : '')).slice(0, 2).join('; ');
  console.log(r.year, '|', r.name, '|', where);
}