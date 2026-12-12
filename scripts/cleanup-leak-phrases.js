const fs = require('fs');
const path = require('path');
const ROOT = 'C:/Users/Renjith/Desktop/icode (2)/study';

const PHRASES = [
  /\bRemove the duplicate sentence\.?\s*/gi,
  /\bThis is a factual error\.?\s*/gi,
  /\bAccording to the lesson\s*\??\s*/gi,
  /\bAccording to the passage\s*\??\s*/gi
];

function walk(dir, out) {
  let es; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of es) {
    if (e.name === 'node_modules' || e.name === '.git' || e.name === '.github') continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, out);
    else if (/lesson-[A-Za-z0-9_-]+\.html$/.test(e.name)) out.push(f);
  }
  return out;
}
const files = walk(ROOT, []);
let changed = 0, hits = 0;
for (const f of files) {
  let html; try { html = fs.readFileSync(f, 'utf8'); } catch (e) { continue; }
  // These exact sentences are model self-talk and never legitimate anywhere
  // (text, attributes, or inline script). Remove them from the whole file.
  let c = 0;
  let out = html;
  for (const re of PHRASES) out = out.replace(re, () => { c++; return ''; });
  if (c > 0) {
    fs.writeFileSync(f, out, 'utf8');
    changed++; hits += c;
    console.log('cleaned ' + c + '  ' + path.relative(ROOT, f).replace(/\\/g, '/'));
  }
}
console.log('cleanup-leaks: ' + changed + ' file(s), ' + hits + ' phrase(s) removed');

// Also clean the generator source: lessons are re-rendered from course-data.json,
// so leaks there reappear on every build even after the HTML is cleaned.
try {
  const cdPath = path.join(ROOT, 'scripts', 'course-data.json');
  let cd = fs.readFileSync(cdPath, 'utf8');
  let cc = 0;
  for (const re of PHRASES) cd = cd.replace(re, () => { cc++; return ''; });
  if (cc > 0) { fs.writeFileSync(cdPath, cd, 'utf8'); console.log('cleaned course-data.json: ' + cc + ' phrase(s)'); }
  else console.log('course-data.json: clean');
} catch (e) { console.log('course-data.json: ' + e.message); }