const fs = require('fs');
const path = require('path');
const DRY = process.argv.includes('--dry');
function walk(d, out) {
  let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of es) {
    if (['node_modules', '.git', '.github', 'out'].includes(e.name)) continue;
    const f = path.join(d, e.name);
    if (e.isDirectory()) walk(f, out);
    else if (/^lesson-.*\.html$/.test(e.name)) out.push(f.replace(/\\/g, '/'));
  }
  return out;
}
let files = 0, numbered = 0;
const changed = [];
for (const f of walk('.', [])) {
  let s; try { s = fs.readFileSync(f, 'utf8'); } catch (e) { continue; }
  let idx = 0; let touched = false;
  s = s.replace(/(<figure\b[^>]*class="[^"]*passage-cartoon[^"]*"[\s\S]*?<figcaption\b[^>]*>)([\s\S]*?)(<\/figcaption>)/gi, (all, open, cap, close) => {
    idx++;
    if (/^\s*Figure\s+\d+/i.test(cap)) return all;
    touched = true;
    return open + 'Figure ' + idx + ' (&para;' + idx + '): ' + cap.trim() + close;
  });
  if (touched) { numbered += idx; files++; changed.push(f); if (!DRY) fs.writeFileSync(f, s, 'utf8'); }
}
fs.writeFileSync(path.join(process.env.TEMP, 'numbered-cartoon-files.txt'), changed.join('\n'), 'utf8');
console.log('number-cartoons: ' + files + ' file(s), ' + numbered + ' figure(s) numbered' + (DRY ? ' (dry)' : ''));