// Shared guard for student-facing solutions.
//
// The deploy gate (scripts/lib/question-solutions.test.js) and the model writer
// (scripts/model-fill-bank.js) must agree on what counts as a leaked or
// unsupported solution. When they drifted, the writer happily saved items the
// gate rejected, so one bad item blocked every deploy until a human rewrote it
// (agniveer 2854, 2026-11-16: "Closest option is 335 m/s").
//
// Every pattern here is a defect class a reader can see: the solution admits
// the options do not contain the computed answer, or it leaks the model's own
// deliberation.
//
// The first pattern used to be a bare /\bnot (?:an|among the) options?\b/, which
// fired on ordinary reasoning about a seating puzzle -- "Seat 6 stays P, not an
// option" -- and blocked deploys over a solution that was not wrong. It now has
// to be the answer that is missing, not any value the writer mentions.
const LEAK = [
  [/\b(?:true value|computed value|calculated value|correct answer|answer|result|value)\b[^.!?\n]{0,60}\bnot (?:an|among the|one of the|in the)\s+(?:given |above |listed )?options?\b/i,
    'solution says the true value is not an option'],
  [/\bnone of the (?:given |above |listed )?options?\b/i,
    'solution says none of the options is correct'],
  [/\bnot (?:among the|one of the|in the)\s+(?:given |above |listed )?options?\b/i,
    'solution says the value is not among the options'],
  [/\bclosest (?:is|option)\b/i, 'solution picks the closest option instead of the exact value'],
  [/\bdo not have the exact\b/i, 'solution admits the options do not contain the answer'],
  [/\b(?:i (?:initially )?misread|let me re-?check|let me recalculate|that doesn.t match)\b/i, 'raw model reasoning in the solution'],
  [/\bwait[,\s]+(?:but|the|that|it|i)\b/i, 'raw model reasoning in the solution']
];

function leakReason(text) {
  const s = String(text == null ? '' : text);
  for (const pair of LEAK) {
    if (pair[0].test(s)) return pair[1];
  }
  return '';
}

// Answer/explanation consistency: a solution that concludes "Only one" while the
// key says "Only two" is a wrong answer printed as truth. Extract the categorical
// conclusion (statement-count / all-none / option letter) from BOTH the solution
// and the correct option, and report a contradiction when they disagree.
var CATEGORIES = [
  [/\bonly\s*(?:one|1|i)\b/i, 'one'],
  [/\bonly\s*(?:two|2|ii)\b/i, 'two'],
  [/\bonly\s*(?:three|3|iii)\b/i, 'three'],
  [/\ball\s*(?:three|3|of\s*the\s*above)\b/i, 'three'],
  [/\bnone\s*(?:of\s*the\s*above)?\b/i, 'none'],
  [/\bonly\s*(?:four|4|iv)\b/i, 'four']
];
function categoryOf(text) {
  var s = String(text == null ? '' : text);
  for (var i = 0; i < CATEGORIES.length; i++) { if (CATEGORIES[i][0].test(s)) return CATEGORIES[i][1]; }
  return '';
}
function consistencyReason(solution, answer) {
  var sc = categoryOf(solution), ac = categoryOf(answer);
  if (sc && ac && sc !== ac) return 'solution concludes "' + sc + '" but the key is "' + ac + '"';
  return '';
}

module.exports = { LEAK, leakReason, consistencyReason, categoryOf };