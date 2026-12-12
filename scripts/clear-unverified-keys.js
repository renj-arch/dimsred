const fs = require('fs');
const path = require('path');

// A paper with no machine-readable key must not present an answer as correct.
// The RRB shifts were ingested with empty solutions, but a later pass filled
// some in and got them wrong (Q10: CI on 2000 at 20% for 2 years is 880, not
// 1000). Until a paper is verified, its options carry no correct flag and no
// solution text, and the question is marked keyStatus:"absent" so the UI can
// say "no verified key" instead of showing a wrong answer.
const DIR = path.join(process.cwd(), 'papers-data');
let files = 0, questions = 0, cleared = 0;

for (const f of fs.readdirSync(DIR)) {
  if (!f.endsWith('.json')) continue;
  const p = path.join(DIR, f);
  let doc;
  try { doc = JSON.parse(fs.readFileSync(p, 'utf8')); } catch { continue; }
  const list = Array.isArray(doc) ? doc : (doc.questions || []);
  // Only papers known to be unverified: the RRB bundle and generated sets.
  const unverified = /rrb-ntpc-2025-cbt-1/i.test(f);
  if (!unverified) continue;
  let touched = false;
  for (const q of list) {
    questions++;
    const hadKey = (q.options || []).some((o) => o && o.correct) || (q.solution && String(q.solution).trim());
    for (const o of q.options || []) if (o && o.correct) { o.correct = false; touched = true; }
    if (q.solution && String(q.solution).trim()) { q.solution = ''; touched = true; }
    if (q.answer && String(q.answer).trim()) { q.answer = ''; touched = true; }
    q.keyStatus = 'absent';
    if (hadKey) cleared++;
  }
  if (touched || list.length) { fs.writeFileSync(p, JSON.stringify(doc, null, 0) + '\n'); files++; }
}
console.log('cleared unverified keys: ' + cleared + ' of ' + questions + ' question(s) across ' + files + ' file(s)');