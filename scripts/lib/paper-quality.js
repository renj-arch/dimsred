'use strict';
// Shared gate for paper questions: an MCQ is only printable if it has a real
// stem and distinct, non-placeholder options. Generated NEET/JEE papers were
// shipping questions like "A) A B) B C) C D) D" and duplicate options.
function optText(o) {
  return String(typeof o === 'string' ? o : (o && (o.text || o.t)) || '').trim();
}
function norm(s) {
  // Keep symbols that carry meaning in options: "+5 D" vs "-5 D", "P # R # Q"
  // vs "P # R @ Q", fractions, units. Stripping all non-alphanumerics turned
  // valid numeric/coded options into false "duplicate option" failures.
  return String(s || '').toLowerCase()
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, ' ').trim();
}
function badQuestion(q) {
  if (!q) return 'missing';
  const text = String(q.text || q.question || '').trim();
  if (text.length < 12) return 'short text';
  const raw = Array.isArray(q.options) ? q.options : [];
  if (raw.length < 2) return 'too few options';
  const opts = raw.map(optText);
  if (opts.some((o) => !o)) return 'empty option';
  if (new Set(opts.map(norm)).size !== opts.length) return 'duplicate options';
  var letters = opts.map(function (o) { return String(o).trim().toUpperCase(); });
  if (letters.join('') === 'ABCD') {
    // Options A/B/C/D are legitimate when the stem asks which labelled part /
    // person (A, B, C, D) is the answer (error-spotting, ranking, seating).
    const labelled = /\bA\b/.test(text) && /\bB\b/.test(text) && /\bC\b/.test(text) && /\bD\b/.test(text);
    if (!labelled) return 'placeholder options';
  }
  // "1, 2, 3, 4" is a legitimate option set for "how many statements are correct" questions.
  if (opts.every(function (o) { return /^option [a-d]$/i.test(String(o).trim()); })) return 'placeholder options';
  if (!raw.some((o) => o && o.correct === true) && q.correct == null && q.answer == null) return 'no answer key';
  return '';
}
module.exports = { badQuestion, optText, norm };