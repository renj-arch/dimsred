#!/usr/bin/env node
/**
 * build-bond-index.js — mine the question banks for number-bonds.
 *
 * The "Research Team" lane used to ask a model to invent a new method. Most
 * output was the standard route with a new name, which is worthless: the
 * student already owns the standard route. What a student actually uses in the
 * exam hall is a *lookup* — "I see 10 and 15, the answer is 6". That lookup is
 * not written down in any textbook because it depends on which questions exist
 * in this bank.
 *
 * This script derives it empirically:
 *
 *   1. harvest numeric questions from the banks
 *   2. group them by (family, sorted parameters in the stem)
 *   3. for each group record the answer and how consistent it is
 *   4. fit candidate identities over the parameters and keep the ones that
 *      actually reproduce the answers, with a hit rate
 *
 * The rules are falsifiable: a rule that scores below the threshold is
 * published as a negative result instead of being quietly dropped.
 *
 * Output: data/bond-index.json
 *
 *   node scripts/build-bond-index.js
 *   BOND_MIN_COVERAGE=2 node scripts/build-bond-index.js
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'bond-index.json');
const MIN_COVERAGE = parseInt(process.env.BOND_MIN_COVERAGE || '2', 10) || 2;
const MIN_RULE_RATE = parseFloat(process.env.BOND_MIN_RULE_RATE || '0.7') || 0.7;
const MIN_RULE_TESTED = parseInt(process.env.BOND_MIN_RULE_TESTED || '4', 10) || 4;
const MAX_PARAMS = 5;

function load(p, fb) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fb; }
}

function questionsOf(d) {
  if (Array.isArray(d)) return d;
  if (!d) return [];
  return d.questions || d.items || d.data || [];
}

/* ------------------------------------------------------------------ */
/* text helpers                                                        */
/* ------------------------------------------------------------------ */

const keyOf = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 200);

// Families are keyword-driven. A bond is only published inside a family, which
// keeps general-knowledge numbers (ranks, years, populations) out of the index.
const FAMILIES = [
  ['work', /\b(pipes?|taps?|cistern|fill|fills|empty|empties|leak|tank|work|job|complete[sd]? the work|men|women|boys|efficien(?:cy|t))\b/i],
  ['speed', /\b(speed|km\/h|kmph|km per|metre[s]? per|train|distance|travel|journey|upstream|downstream|boat|stream)\b/i],
  ['profit', /\b(profit|loss|cost price|selling price|discount|marked price|m\.p|s\.p|c\.p|cp\b|sp\b|mp\b|shopkeeper|article|article[s]? sold)\b/i],
  ['interest', /\b(interest|principal|compound|simple interest|ci\b|si\b|rate of interest|per annum|p\.a\.|amount after)\b/i],
  ['mixture', /\b(mixture|alloy|milk|water|solution|vessel|litre|litres|liter|liters)\b/i],
  ['age', /\b(age|aged|years old|father|son|mother|daughter|elder|younger)\b/i],
  ['percent', /\b(percent|percentage|increase|decrease|population|marks|scored|passed|failed)\b/i],
  ['ratio', /\b(ratio|proportion|proportional|divided among|share[sd]?)\b/i],
  ['number', /\b(digits?|two-digit|three-digit|number is|numbers? are|divisible|remainder|quotient|hcf|lcm)\b/i]
];

function familyOf(text) {
  for (const [name, re] of FAMILIES) if (re.test(text)) return name;
  return null;
}

/**
 * Sub-shapes separate question types that share a family keyword but not an
 * identity — "two pipes fill" and "men do work in days" are both `work`, yet
 * they obey different formulas. Mixing them is why the first bond-index run
 * reported no confirmed identities.
 */
function subshapeOf(fam, text) {
  const t = String(text || '').toLowerCase();
  const pipes = /\b(pipe|pipes|tap|taps|cistern|tank)\b/.test(t);
  const leak = /\b(leak|leaks|empties|empty the|waste pipe|outlet)\b/.test(t);
  const shifted = /\b(after|then|closed|closed after|repaired|turned off|stops|stop working|left|delayed|joined)\b/.test(t);
  if (fam === 'work') {
    if (pipes && leak) return shifted ? 'pipe-switch-leak' : 'pipe-leak';
    if (pipes) return shifted ? 'pipe-switch' : 'pipe-fill';
    if (/\b(men|women|boys|workers|labourers|laborers|persons|people)\b/.test(t)) {
      return /\b(efficien|twice|thrice|half|double|one-third|1\/3)\b/.test(t) ? 'men-efficiency' : 'men-days';
    }
    if (/\b(efficien|twice|thrice|half|double)\b/.test(t)) return 'work-efficiency';
    return 'work-other';
  }
  if (fam === 'speed') {
    if (/\btrain/.test(t)) return 'train';
    if (/\b(upstream|downstream|boat|stream)\b/.test(t)) return 'boat';
    return 'speed-other';
  }
  if (fam === 'profit') {
    if (/\b(discount|marked price|m\.p|mp)\b/.test(t)) return 'discount';
    return 'profit-other';
  }
  if (fam === 'interest') {
    const compound = /\b(compound|ci)\b/.test(t);
    if (!compound) return 'si';
    if (/difference/.test(t)) return 'ci-si-diff';
    if (/\b(find the (?:sum|principal)|principal|what (?:is|was) the sum|find the principal)\b/.test(t)) return 'ci-principal';
    if (/\b(rate of interest|rate percent|find the rate|what is the rate|rate is)\b/.test(t)) return 'ci-rate';
    if (/\b(find the compound interest|compound interest on|interest on)\b/.test(t)) return 'ci-interest';
    if (/\b(amount|amounts|becomes)\b/.test(t)) return 'ci-amount';
    return 'ci-other';
  }
  return fam + '-other';
}

/**
 * Pull the parameters out of a stem. Years and question ordinals are noise for
 * a quant bond, so anything that looks like a calendar year is dropped.
 */
function paramsOf(text) {
  const out = [];
  const re = /(?:[\u20b9$]\s*)?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)(\s*%|\s*(?:km\/h|kmph|hrs?|hours?|minutes?|mins?|days?|years?|months?|litres?|liters?|kg|g|m|cm|km|metres?|meters?|rupees?|rs\.?))?/gi;
  let m;
  while ((m = re.exec(String(text || ''))) !== null) {
    const raw = m[1].replace(/,/g, '');
    const v = parseFloat(raw);
    if (!isFinite(v)) continue;
    // drop calendar years and implausible magnitudes
    if (Number.isInteger(v) && v >= 1900 && v <= 2100) continue;
    if (Math.abs(v) > 1e7) continue;
    out.push({ v, unit: (m[2] || '').replace(/\s+/g, '').toLowerCase() });
    if (out.length >= MAX_PARAMS) break;
  }
  // Indian exam stems often spell small counts ("twelve men", "twenty days").
  // Harvest those too so the signature is not missing a parameter.
  const WORDS = {
    two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
    seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40,
    fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000
  };
  // Count nouns that carry a real parameter. Structural words ("two pipes",
  // "three hours") describe the setup and must NOT enter the signature.
  const wRe = /\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b(?:\s+(two|three|four|five|six|seven|eight|nine))?(?=\s+(?:men|women|boys|workers|labourers|laborers|articles?|items?|pieces?|litres?|liters?|kg|km|metres?|meters?|rupees?|rs|books?|tickets?|pen|pens|apples?|mangoes?|candles?|chairs?|tables?|rows?|students?|days?\s+to|hours?\s+to))/gi;
  let w;
  while ((w = wRe.exec(String(text || ''))) !== null) {
    const a = WORDS[w[1].toLowerCase()];
    const b = w[2] ? WORDS[w[2].toLowerCase()] : 0;
    let v = a;
    if (b && a < 100) v = a + b;
    if (!isFinite(v)) continue;
    out.push({ v, unit: '' });
    if (out.length >= MAX_PARAMS) break;
  }
  return out;
}

/** Normalise an option/answer string to a single number, or null. */
function answerNumber(s) {
  const t = String(s == null ? '' : s).replace(/\u20b9/g, '').replace(/,/g, '');
  const m = t.match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  // reject strings that are clearly not a single value ("8, 1", "12 and 15")
  const all = t.match(/-?\d+(?:\.\d+)?/g) || [];
  if (all.length > 1) return null;
  const v = parseFloat(m[0]);
  return isFinite(v) ? v : null;
}

function answerText(q) {
  if (q.answer != null && typeof q.answer === 'string') return q.answer;
  if (q.a != null && typeof q.a === 'string') return q.a;
  const opts = q.options || q.opts || [];
  if (typeof q.correct === 'number' && opts[q.correct] != null) {
    const o = opts[q.correct];
    return typeof o === 'string' ? o : (o.text || o.label || '');
  }
  const c = opts.find((o) => o && o.correct === true);
  if (c) return typeof c === 'string' ? c : (c.text || c.label || '');
  return null;
}

function stemOf(q) {
  return q.text || q.stem || q.q || q.question || q.prompt || '';
}

/* ------------------------------------------------------------------ */
/* harvest                                                             */
/* ------------------------------------------------------------------ */

function harvest() {
  const seen = new Set();
  const rows = [];
  const sourceStats = {};

  function add(list, label) {
    let usable = 0;
    for (const q of list) {
      const stem = String(stemOf(q) || '').trim();
      const ans = answerText(q);
      if (!stem || ans == null) continue;
      const fam = familyOf(stem);
      if (!fam) continue;
      const params = paramsOf(stem);
      if (params.length < 2) continue;      // a one-number "bond" is not a bond
      const av = answerNumber(ans);
      const k = keyOf(stem);
      if (seen.has(k)) continue;
      seen.add(k);
      rows.push({
        fam,
        sub: subshapeOf(fam, stem),
        params: params.map((p) => p.v),
        units: params.map((p) => p.unit),
        answer: ans,
        answerValue: av,
        stem,
        source: label
      });
      usable++;
    }
    sourceStats[label] = { questions: list.length, usable };
  }

  // exam banks (mock tests / papers)
  try {
    for (const f of fs.readdirSync(path.join(ROOT, 'question-bank'))) {
      if (!/\.json$/.test(f) || /-meta\.json$/.test(f)) continue;
      add(questionsOf(load(path.join(ROOT, 'question-bank', f), null)), 'question-bank/' + f);
    }
  } catch (e) { /* not checked out */ }

  // generated papers
  try {
    for (const f of fs.readdirSync(path.join(ROOT, 'papers-data'))) {
      if (!/\.json$/.test(f)) continue;
      add(questionsOf(load(path.join(ROOT, 'papers-data', f), null)), 'papers-data/' + f);
    }
  } catch (e) { /* not checked out */ }

  // invented + course questions
  add(questionsOf(load(path.join(ROOT, 'data', 'invented', 'questions.json'), null)), 'data/invented');
  add(questionsOf(load(path.join(ROOT, 'data', 'course-questions.json'), null)), 'data/course-questions');

  return { rows, sourceStats };
}

/* ------------------------------------------------------------------ */
/* candidate identities                                                */
/* ------------------------------------------------------------------ */

const RULES = [
  // two parameters
  { family: 'any', arity: 2, name: 'harmonic  ab/(a+b)', fn: (a, b) => (a * b) / (a + b) },
  { family: 'any', arity: 2, name: 'average speed  2ab/(a+b)', fn: (a, b) => (2 * a * b) / (a + b) },
  { family: 'any', arity: 2, name: 'fill-with-leak  ab/|a-b|', fn: (a, b) => (a * b) / Math.abs(a - b) },
  { family: 'any', arity: 2, name: 'sum  a+b', fn: (a, b) => a + b },
  { family: 'any', arity: 2, name: 'difference  |a-b|', fn: (a, b) => Math.abs(a - b) },
  { family: 'any', arity: 2, name: 'product  ab', fn: (a, b) => a * b },
  { family: 'any', arity: 2, name: '(a+b)/2', fn: (a, b) => (a + b) / 2 },
  { family: 'any', arity: 2, name: '(a-b)/(a+b)', fn: (a, b) => (a - b) / (a + b) },
  { family: 'any', arity: 2, name: 'a/(a+b)', fn: (a, b) => a / (a + b) },
  { family: 'any', arity: 2, name: 'a%b/(a+b) of 100', fn: (a, b) => (100 * b) / (a + b) },
  { family: 'any', arity: 2, name: 'percent change  100|a-b|/a', fn: (a, b) => (100 * Math.abs(a - b)) / a },
  { family: 'any', arity: 2, name: 'ratio  a/b', fn: (a, b) => a / b },
  { family: 'any', arity: 2, name: 'successive increase  100×((1+a/100)(1+b/100)−1)', fn: (a, b) => 100 * ((1 + a / 100) * (1 + b / 100) - 1) },
  { family: 'any', arity: 2, name: 'markup then discount  100×((1+a/100)(1−b/100)−1)', fn: (a, b) => 100 * ((1 + a / 100) * (1 - b / 100) - 1) },
  { family: 'any', arity: 2, name: 'percent of  a×b/100', fn: (a, b) => (a * b) / 100 },
  { family: 'any', arity: 2, name: 'simple interest  a×b/100', fn: (a, b) => (a * b) / 100 },

  // three parameters
  { family: 'any', arity: 3, name: 'three-fill  1/(1/a+1/b+1/c)', fn: (a, b, c) => 1 / (1 / a + 1 / b + 1 / c) },
  { family: 'any', arity: 3, name: 'two-fill-one-leak (biggest is the leak)', fn: (a, b, c) => {
    const s = [a, b, c].sort((x, y) => x - y);
    const leak = s[2];
    return 1 / (1 / s[0] + 1 / s[1] - 1 / leak);
  } },
  { family: 'any', arity: 3, name: 'two-fill-one-leak 60-blocks (LCM/n)', fn: (a, b, c) => {
    const s = [a, b, c].sort((x, y) => x - y);
    const lcm = (x, y) => (x * y) / gcd(x, y);
    const L = [s[0], s[1], s[2]].reduce((acc, v) => lcm(acc, v), 1);
    const rate = L / s[0] + L / s[1] - L / s[2];
    return rate === 0 ? NaN : L / rate;
  } },
  { family: 'any', arity: 3, name: 'sum  a+b+c', fn: (a, b, c) => a + b + c },
  { family: 'any', arity: 3, name: 'men-days / rate  a*b/c', fn: (a, b, c) => (a * b) / c },
  { family: 'any', arity: 3, name: 'simple interest  a*b*c/100', fn: (a, b, c) => (a * b * c) / 100 },
  { family: 'any', arity: 3, name: 'harmonic of all three 1/(1/a+1/b-1/c) fixed order', fn: (a, b, c) => 1 / (1 / a + 1 / b - 1 / c) },

  // compound interest: P((1+r/100)^t - 1), amount P(1+r/100)^t, CI-SI gap
  { family: 'any', arity: 3, name: 'compound interest  P((1+r/100)^t − 1)', fn: (P, r, t) => P * (Math.pow(1 + r / 100, t) - 1) },
  { family: 'any', arity: 3, name: 'compound amount  P(1+r/100)^t', fn: (P, r, t) => P * Math.pow(1 + r / 100, t) },
  { family: 'any', arity: 3, name: 'CI−SI gap → principal  d / ((1+r/100)^t − 1 − tr/100)', fn: (d, r, t) => {
    const gap = Math.pow(1 + r / 100, t) - 1 - (t * r) / 100;
    return gap === 0 ? NaN : d / gap;
  } },
  { family: 'any', arity: 3, name: 'amount → principal  A/(1+r/100)^t', fn: (A, r, t) => A / Math.pow(1 + r / 100, t) },

  // two-year and multi-year compound-interest shapes
  { family: 'any', arity: 2, name: 'rate from growth ratio  100(R^(1/t) − 1)', fn: (R, t) => 100 * (Math.pow(R, 1 / t) - 1) },
  { family: 'any', arity: 4, name: 'rate from two amounts  100((A2/A1)^(1/(t2−t1)) − 1)', fn: (t1, t2, A1, A2) => {
    if (t2 <= t1 || A1 <= 0) return NaN;
    return 100 * (Math.pow(A2 / A1, 1 / (t2 - t1)) - 1);
  } },
  { family: 'any', arity: 4, name: 'principal from two amounts  A1/(1+r/100)^t1', fn: (t1, t2, A1, A2) => {
    if (t2 <= t1 || A1 <= 0) return NaN;
    const r = Math.pow(A2 / A1, 1 / (t2 - t1)) - 1;
    return A1 / Math.pow(1 + r, t1);
  } }
];

function gcd(x, y) {
  x = Math.abs(x); y = Math.abs(y);
  while (y) { const t = y; y = x % y; x = t; }
  return x;
}

function close(a, b) {
  if (!isFinite(a) || !isFinite(b)) return false;
  const scale = Math.max(1, Math.abs(a), Math.abs(b));
  if (Math.abs(a - b) / scale < 0.005) return true;          // 0.5% tolerance
  // exam answers are often rounded to one decimal; accept that too
  return Math.abs(Math.round(a * 10) - Math.round(b * 10)) < 1e-9;
}

/** All orderings of a small parameter list (arity <= 4). */
function permutations(arr) {
  if (arr.length <= 1) return [arr.slice()];
  if (arr.length > 4) return [arr.slice()];
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    const rest = arr.slice(0, i).concat(arr.slice(i + 1));
    for (const p of permutations(rest)) out.push([arr[i]].concat(p));
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* build                                                               */
/* ------------------------------------------------------------------ */

function build() {
  const { rows, sourceStats } = harvest();

  // group by sub-shape + sorted parameters
  const groups = new Map();
  for (const r of rows) {
    if (r.answerValue == null) continue;
    const sorted = r.params.slice().sort((a, b) => a - b);
    const sig = sorted.join(',');
    const key = r.sub + '|' + sig;
    if (!groups.has(key)) groups.set(key, { fam: r.fam, sub: r.sub, sig, params: sorted, units: r.units, answers: [], stems: [] });
    const g = groups.get(key);
    g.answers.push(r.answerValue);
    if (g.stems.length < 3) g.stems.push(r.stem);
  }

  // collapse each group to its dominant answer
  const bonds = [];
  for (const g of groups.values()) {
    const counts = new Map();
    for (const a of g.answers) {
      const k = a.toFixed(3);
      const cur = counts.get(k) || { n: 0, v: a };
      cur.n++; counts.set(k, cur);
    }
    let best = null;
    for (const c of counts.values()) if (!best || c.n > best.n) best = c;
    const coverage = g.answers.length;
    const consistency = best.n / coverage;
    bonds.push({
      family: g.fam,
      sub: g.sub,
      signature: g.sig,
      params: g.params,
      units: g.units,
      answer: best.v,
      coverage,
      consistency: Math.round(consistency * 1000) / 1000,
      sample: g.stems[0]
    });
  }

  // fit identities per sub-shape + arity
  const rules = [];
  const negatives = [];
  const insufficient = [];
  const byShape = new Map();
  for (const b of bonds) {
    // only corroborated bonds teach a rule
    if (b.coverage < MIN_COVERAGE || b.consistency < 0.5) continue;
    const k = b.sub + '|' + b.params.length;
    if (!byShape.has(k)) byShape.set(k, []);
    byShape.get(k).push(b);
  }

  for (const [shape, list] of byShape) {
    const [sub, arityStr] = shape.split('|');
    const arity = parseInt(arityStr, 10);
    const candidates = RULES.filter((r) => r.arity === arity);
    if (!candidates.length) continue;
    const scored = candidates.map((r) => {
      let hit = 0;
      let questionsHit = 0;
      let questionsTotal = 0;
      const exemplars = [];
      const orders = new Set();
      for (const b of list) {
        questionsTotal += b.coverage;
        // The signature is sorted, but identities are order-sensitive
        // (a*b/c is not b*c/a in every reading), so try each arrangement
        // and accept the bond if any arrangement reproduces the answer.
        let bestPred = null;
        let bestOrder = null;
        for (const p of permutations(b.params)) {
          const pred = r.fn.apply(null, p);
          if (close(pred, b.answer)) { bestPred = pred; bestOrder = p.join(','); break; }
        }
        if (bestPred != null) {
          hit++;
          questionsHit += b.coverage;
          orders.add(bestOrder);
          if (exemplars.length < 3) exemplars.push({ signature: b.signature, order: bestOrder, answer: b.answer, predicted: Math.round(bestPred * 1000) / 1000, coverage: b.coverage });
        }
      }
      return {
        family: list[0].family,
        sub,
        arity,
        rule: r.name,
        tested: list.length,
        questionsTested: questionsTotal,
        questionsMatched: questionsHit,
        matched: hit,
        hitRate: list.length ? hit / list.length : 0,
        questionHitRate: questionsTotal ? questionsHit / questionsTotal : 0,
        stableOrder: orders.size === 1 ? [...orders][0] : null,
        exemplars
      };
    }).sort((x, y) => y.questionHitRate - x.questionHitRate || y.questionsTested - x.questionsTested);

    if (!scored.length) continue;
    const bestRule = scored[0];
    // Confirm on *questions*, not bond count: one signature seen 18 times is
    // stronger evidence than four signatures seen once each.
    if (bestRule.questionsTested >= MIN_RULE_TESTED && bestRule.questionHitRate >= MIN_RULE_RATE) {
      rules.push(Object.assign({}, bestRule, {
        hitRate: Math.round(bestRule.hitRate * 1000) / 1000,
        questionHitRate: Math.round(bestRule.questionHitRate * 1000) / 1000
      }));
    } else if (bestRule.questionsTested >= MIN_RULE_TESTED) {
      negatives.push({
        family: bestRule.family,
        sub,
        arity,
        tested: list.length,
        questionsTested: bestRule.questionsTested,
        bestRule: bestRule.rule,
        bestHitRate: Math.round(bestRule.questionHitRate * 1000) / 1000,
        note: 'no identity cleared the threshold — answers are question-specific, do not look for a trick'
      });
    } else {
      insufficient.push({ family: bestRule.family, sub, arity, questionsTested: bestRule.questionsTested, bestRule: bestRule.rule, bestHitRate: Math.round(bestRule.questionHitRate * 1000) / 1000 });
    }
  }
  rules.sort((a, b) => b.questionHitRate - a.questionHitRate || b.questionsTested - a.questionsTested);

  // attach the winning rule name to each bond so the site can show the reason
  const ruleFor = new Map(rules.map((r) => [r.sub + '|' + r.arity, r.rule]));
  for (const b of bonds) b.rule = ruleFor.get(b.sub + '|' + b.params.length) || null;

  // publish only corroborated bonds; keep singletons as a count
  const published = bonds.filter((b) => b.coverage >= MIN_COVERAGE)
    .sort((a, b) => a.family.localeCompare(b.family) || b.coverage - a.coverage);

  const familyCounts = {};
  for (const r of rows) familyCounts[r.fam] = (familyCounts[r.fam] || 0) + 1;

  const out = {
    updatedAt: new Date().toISOString(),
    note: 'Number-bonds mined from the question banks. A bond is a parameter signature that reliably maps to one answer; a rule is an identity fitted to those bonds and scored by hit rate. Failing shapes are published as negatives.',
    config: { minCoverage: MIN_COVERAGE, minRuleRate: MIN_RULE_RATE, minRuleTested: MIN_RULE_TESTED, maxParams: MAX_PARAMS },
    stats: {
      harvested: rows.length,
      numericQuestions: rows.length,
      bonds: published.length,
      singletonSignatures: bonds.filter((b) => b.coverage < MIN_COVERAGE).length,
      confirmedRules: rules.length,
      negativeShapes: negatives.length,
      insufficientShapes: insufficient.length,
      families: familyCounts
    },
    rules,
    negatives,
    insufficient,
    bonds: published.map((b) => ({
      family: b.family,
      sub: b.sub,
      signature: b.signature,
      answer: b.answer,
      coverage: b.coverage,
      consistency: b.consistency,
      rule: b.rule,
      units: b.units.filter(Boolean),
      sample: b.sample
    })),
    sources: sourceStats
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n', 'utf8');
  return out;
}

if (require.main === module) {
  const out = build();
  const s = out.stats;
  console.log('bond-index: harvested ' + s.harvested + ' numeric questions');
  console.log('bond-index: ' + s.bonds + ' corroborated bonds, ' + s.singletonSignatures + ' singletons');
  console.log('bond-index: ' + s.confirmedRules + ' confirmed identities, ' + s.negativeShapes + ' negative shapes, ' + s.insufficientShapes + ' under-sampled');
  for (const r of out.rules.slice(0, 10)) {
    console.log('  RULE ' + r.sub + '/' + r.arity + ' → ' + r.rule + '  (' + Math.round(r.questionHitRate * 100) + '% of ' + r.questionsTested + ' questions, ' + r.matched + '/' + r.tested + ' sigs)');
  }
  for (const n of out.negatives.slice(0, 6)) {
    console.log('  NEG  ' + n.sub + '/' + n.arity + ' → no identity (best ' + Math.round(n.bestHitRate * 100) + '% of ' + n.questionsTested + ' questions)');
  }
  const work = out.bonds.filter((b) => b.family === 'work').slice(0, 10);
  for (const b of work) console.log('  BOND ' + b.sub + ' [' + b.signature + '] → ' + b.answer + '  (x' + b.coverage + ', ' + Math.round(b.consistency * 100) + '%)' + (b.rule ? '  ← ' + b.rule : ''));
  console.log('wrote ' + path.relative(ROOT, OUT));
}

module.exports = { build };
