'use strict';
/**
 * digital-check.js — casting out nines and elevens as a two-channel check.
 *
 * The trick "sum the digits" works because 10 ≡ 1 (mod 9), so any number is
 * congruent to its digit sum. That turns a big arithmetic expression into a
 * tiny one: dr(a*b) = dr(dr(a)*dr(b)).
 *
 * Its known hole is 3, 6 and 9: they share the factor 3 with the modulus 9, so
 * they have no inverse and division by them is undefined. The fix is a second
 * channel — 10 ≡ -1 (mod 11), so the alternating digit sum gives a residue
 * mod 11, and 3, 6, 9 are all invertible there (inverses 4, 2, 5). The pair
 * (mod 9, mod 11) is equivalent to a single residue mod 99, so 3/6/9 stop
 * being a problem and only divisors that share a factor with 99 (i.e. 33) are
 * still blind.
 *
 * This is a verification channel, not a calculator: it can confirm or kill a
 * candidate answer, never produce the digits of one.
 */

const MOD9 = 9;
const MOD11 = 11;
const MOD99 = 99;

function mod(n, m) {
  return ((n % m) + m) % m;
}

/** Digital root: 0 for zero, otherwise 1..9 (9 stands in for "divisible by 9"). */
function dr(n) {
  n = Math.abs(Math.trunc(n));
  return n === 0 ? 0 : 1 + ((n - 1) % 9);
}

/** Residue mod 9, as 0..8 (0 means divisible by 9). */
function m9(n) {
  return mod(Math.trunc(n), 9);
}

/**
 * Residue mod 11 from the alternating digit sum, right to left.
 * 10 ≡ -1 (mod 11) so digits alternate sign with their position.
 */
function m11(n) {
  let x = Math.abs(Math.trunc(n));
  let s = 0;
  let sign = 1;
  if (x === 0) return 0;
  while (x > 0) {
    s += sign * (x % 10);
    sign = -sign;
    x = Math.floor(x / 10);
  }
  return mod(s, 11);
}

/**
 * Block-sum residue mod (10^k - 1). Because 10^k ≡ 1 (mod 10^k - 1), a number
 * is congruent to the sum of its k-digit blocks. k=2 gives mod 99, k=3 mod 999.
 */
function blockSum(n, k) {
  const m = Math.pow(10, k) - 1;
  const s = String(Math.abs(Math.trunc(n)));
  let acc = 0;
  for (let i = s.length; i > 0; i -= k) {
    acc += parseInt(s.slice(Math.max(0, i - k), i), 10);
  }
  return mod(acc, m);
}

function invert(r, m) {
  for (let x = 1; x < m; x++) if ((r * x) % m === 1) return x;
  return null;
}

/* ------------------------------------------------------------------ */
/* fingerprints                                                        */
/* ------------------------------------------------------------------ */

/** A fingerprint is a pair of residues; null means "this channel is blind". */
function fp(n) {
  return { m9: m9(n), m11: m11(n) };
}

function combine(a, b, op) {
  return {
    m9: a.m9 == null || b.m9 == null ? null : mod(op(a.m9, b.m9), MOD9),
    m11: a.m11 == null || b.m11 == null ? null : mod(op(a.m11, b.m11), MOD11)
  };
}

const mul = (a, b) => combine(a, b, (x, y) => x * y);
const add = (a, b) => combine(a, b, (x, y) => x + y);
const sub = (a, b) => combine(a, b, (x, y) => x - y);

/**
 * Division. Each channel inverts the divisor independently, so 3, 6 and 9 —
 * dead in the nines channel — still work in the elevens channel.
 */
function div(a, b) {
  const i9 = b.m9 == null ? null : invert(b.m9, MOD9);
  const i11 = b.m11 == null ? null : invert(b.m11, MOD11);
  return {
    m9: a.m9 == null || i9 == null ? null : mod(a.m9 * i9, MOD9),
    m11: a.m11 == null || i11 == null ? null : mod(a.m11 * i11, MOD11)
  };
}

/** Fold a list of factors into one fingerprint. */
function productOf(list) {
  return list.reduce((acc, n) => mul(acc, typeof n === 'number' ? fp(n) : n), fp(1));
}

/** True when the candidate number is consistent with every live channel. */
function matches(f, candidate) {
  const c = typeof candidate === 'number' ? fp(candidate) : candidate;
  if (f.m9 != null && f.m9 !== c.m9) return false;
  if (f.m11 != null && f.m11 !== c.m11) return false;
  return true;
}

/**
 * MCQ elimination: keep the options consistent with the fingerprint.
 * A live pair usually leaves exactly one of four options.
 */
function eliminate(f, options) {
  return options
    .map((opt, i) => ({ opt, i, ok: matches(f, typeof opt === 'number' ? opt : fp(opt)) }))
    .filter((x) => x.ok);
}

/** Residue mod 99 from the (mod 9, mod 11) pair, via CRT. */
function crt99(f) {
  if (f.m9 == null || f.m11 == null) return null;
  for (let x = 0; x < MOD99; x++) if (x % 9 === f.m9 && x % 11 === f.m11) return x;
  return null;
}

/** Short human-readable form of a fingerprint. */
function describe(f) {
  const nines = f.m9 == null ? '—' : String(f.m9);
  const elevens = f.m11 == null ? '—' : String(f.m11);
  const r = crt99(f);
  return 'mod 9: ' + nines + ' · mod 11: ' + elevens + (r == null ? '' : ' · mod 99: ' + r);
}

module.exports = {
  dr, m9, m11, blockSum, invert, fp, mul, add, sub, div,
  productOf, matches, eliminate, crt99, describe, MOD9, MOD11, MOD99,
  toRational, fpRat, evalArithmetic, simplify
};

/* ------------------------------------------------------------------ */
/* exact rationals, decimals and arithmetic expressions                */
/* ------------------------------------------------------------------ */

function gcdBig(a, b) {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) { const t = b; b = a % b; a = t; }
  return a || 1n;
}

function simplify(r) {
  const g = gcdBig(r.n, r.d);
  return { n: r.n / g, d: r.d / g };
}

/** Turn a number or numeric string (decimals included) into a fraction. */
function toRational(x) {
  if (x && typeof x === 'object' && typeof x.n === 'bigint' && typeof x.d === 'bigint') return simplify(x);
  if (typeof x === 'number') {
    if (!isFinite(x)) return null;
    x = String(x);
  }
  const s = String(x == null ? '' : x).replace(/,/g, '').trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(s)) return null;
  const neg = s.charAt(0) === '-';
  const body = neg ? s.slice(1) : s;
  const parts = body.split('.');
  const frac = parts[1] || '';
  const n = BigInt((parts[0] || '0') + frac);
  const d = 10n ** BigInt(frac.length);
  return simplify({ n: neg ? -n : n, d });
}

function ratAdd(a, b) { return simplify({ n: a.n * b.d + b.n * a.d, d: a.d * b.d }); }
function ratSub(a, b) { return simplify({ n: a.n * b.d - b.n * a.d, d: a.d * b.d }); }
function ratMul(a, b) { return simplify({ n: a.n * b.n, d: a.d * b.d }); }
function ratDiv(a, b) { return b.n === 0n ? null : simplify({ n: a.n * b.d, d: a.d * b.n }); }

function modBig(n, m) {
  const r = n % BigInt(m);
  return Number(r < 0n ? r + BigInt(m) : r);
}

function invertBig(r, m) {
  const x = modBig(r, m);
  for (let k = 1; k < m; k++) if ((x * k) % m === 1) return k;
  return null;
}

/** Fingerprint of a fraction n/d: residue n · d⁻¹ in each live channel. */
function fpRat(r) {
  const fr = typeof r === 'object' ? r : toRational(r);
  if (!fr) return { m9: null, m11: null };
  const i9 = invertBig(fr.d, MOD9);
  const i11 = invertBig(fr.d, MOD11);
  return {
    m9: i9 == null ? null : modBig(BigInt(modBig(fr.n, MOD9)) * BigInt(i9), MOD9),
    m11: i11 == null ? null : modBig(BigInt(modBig(fr.n, MOD11)) * BigInt(i11), MOD11)
  };
}

/** Strip the wrapper wording around a bare arithmetic expression. */
function normalizeExpr(text) {
  let s = String(text == null ? '' : text).trim();
  s = s.replace(/^(?:what is the (?:value of|result of)|what is|find the value of|find|evaluate|simplify|calculate|compute|solve|the value of)\b[\s:]*/i, '');
  s = s.replace(/[?:]+\s*$/, '').replace(/=\s*\??\s*$/, '');
  s = s.replace(/[\u20b9$]/g, '');
  s = s.replace(/(\d),(\d{3})/g, '$1$2');
  s = s.replace(/(\d+(?:\.\d+)?)\s*%\s*of\s*/gi, '($1/100)*');
  s = s.replace(/[×·]/g, '*').replace(/÷/g, '/');
  return s.trim();
}

/** Recursive-descent evaluator over + - * / ( ) and decimals. */
function parseArithmetic(s) {
  let i = 0;
  function skip() { while (i < s.length && /\s/.test(s[i])) i++; }
  function num() {
    skip();
    const m = /^\d+(?:\.\d+)?/.exec(s.slice(i));
    if (!m) throw new Error('number expected at ' + i);
    i += m[0].length;
    return toRational(m[0]);
  }
  function factor() {
    skip();
    if (s[i] === '(') { i++; const v = expr(); skip(); if (s[i] !== ')') throw new Error(') expected'); i++; return v; }
    if (s[i] === '-') { i++; return ratMul(toRational(-1), factor()); }
    if (s[i] === '+') { i++; return factor(); }
    return num();
  }
  function term() {
    let v = factor();
    for (;;) {
      skip();
      const c = s[i];
      if (c === '*' || c === '/') {
        i++;
        const b = factor();
        v = c === '*' ? ratMul(v, b) : ratDiv(v, b);
        if (!v) throw new Error('division by zero');
      } else return v;
    }
  }
  function expr() {
    let v = term();
    for (;;) {
      skip();
      const c = s[i];
      if (c === '+' || c === '-') {
        i++;
        const b = term();
        v = c === '+' ? ratAdd(v, b) : ratSub(v, b);
      } else return v;
    }
  }
  const v = expr();
  skip();
  if (i !== s.length) throw new Error('unexpected "' + s.slice(i, i + 12) + '"');
  return v;
}

/**
 * Evaluate a stem as a pure arithmetic expression. Returns ok:false for
 * anything containing algebra, words or units — no guessing.
 */
function evalArithmetic(text) {
  const src = normalizeExpr(text);
  if (!/^[\d\s+\-*/().]+$/.test(src)) return { ok: false, reason: 'not a bare expression' };
  if (!/[+\-*/]/.test(src)) return { ok: false, reason: 'no operator' };
  try {
    const rat = parseArithmetic(src);
    return {
      ok: true,
      expr: src,
      rat,
      value: Number(rat.n) / Number(rat.d),
      fp: fpRat(rat)
    };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
}
