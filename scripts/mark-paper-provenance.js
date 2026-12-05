const fs = require('fs');
const p = 'data/papers.json';
const doc = JSON.parse(fs.readFileSync(p, 'utf8'));
let marked = 0;
for (const paper of doc.papers || []) {
  // The RRB shifts came from a third-party compilation and the answer key was a
  // green highlight we could not read, so their answers are empty. Say so in the
  // data instead of letting the site imply an official key.
  const fromBundle = /qmaths|rrb-ntpc-2025-cbt-1/i.test(String(paper.sourceUrl || '') + ' ' + String(paper.id || '') + ' ' + String(paper.sourceFile || ''));
  const generated = paper.type === 'generated-practice-paper' || paper.type === 'practice-set';
  if (fromBundle) {
    paper.verified = false;
    paper.provenance = 'third-party shift compilation; correct option was a colour highlight, not machine-readable';
    marked++;
  } else if (generated) {
    paper.verified = false;
    paper.provenance = 'generated practice paper in the exam pattern, not a past paper';
    marked++;
  } else if (paper.type === 'previous-year') {
    paper.verified = true;
  }
}
fs.writeFileSync(p, JSON.stringify(doc, null, 1) + '\n');
const counts = {};
for (const paper of doc.papers || []) counts[paper.verified === true ? 'verified' : 'unverified'] = (counts[paper.verified === true ? 'verified' : 'unverified'] || 0) + 1;
console.log('provenance marked on ' + marked + ' paper(s) | ' + JSON.stringify(counts));