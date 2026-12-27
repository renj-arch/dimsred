'use strict';
/**
 * test-digital-check.js — self-test for scripts/lib/digital-check.js.
 *
 * Covers the product channel, the division inverse trick, the 3/6/9 hole and
 * its mod-11 fix, the genuine 33 hole, a randomised property test and the
 * multiple-choice elimination use.
 */

const assert = require('assert');
const D = require('./lib/digital-check');

// product channel: dr(24*31) = dr(6*4) = dr(744) = 6
assert.strictEqual(D.dr(24), 6);
assert.strictEqual(D.dr(31), 4);
assert.strictEqual(D.dr(744), 6);

// division by 2: 34/2 = 17, fingerprint (8 mod 9, 6 mod 11)
let r = D.div(D.fp(34), D.fp(2));
assert.strictEqual(r.m9, 8);
assert.strictEqual(r.m11, 6);
assert.ok(D.matches(r, 17));

// division by 6 is blind in the nines channel but the elevens channel resolves it
r = D.div(D.fp(36), D.fp(6));
assert.strictEqual(r.m9, null);
assert.strictEqual(r.m11, 6);
assert.ok(D.matches(r, 6));

// division by 3 resolves via the elevens channel
r = D.div(D.fp(33), D.fp(3));
assert.ok(D.matches(r, 11));

// the true hole: a divisor sharing a factor with 99 (33) blinds both channels
r = D.div(D.fp(99), D.fp(33));
assert.strictEqual(r.m9, null);
assert.strictEqual(r.m11, null);

// CRT pairs the two channels into a residue mod 99
assert.strictEqual(D.crt99(D.fp(34)), 34 % 99);

// randomised property test over exact divisions
let checked = 0;
for (let a = 1; a <= 400; a++) {
  for (const b of [2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 15, 18, 21, 22, 24, 27, 36, 44, 45, 55, 66, 77, 99, 121, 132]) {
    if (a % b) continue;
    const q = a / b;
    const f = D.div(D.fp(a), D.fp(b));
    if (f.m9 == null && f.m11 == null) continue;
    checked++;
    assert.ok(D.matches(f, q), `missed ${a}/${b} = ${q}`);
  }
}

// multiple-choice elimination: 24*31 -> only 744 survives the fingerprint
const kept = D.eliminate(D.productOf([24, 31]), [743, 744, 748, 756]).map((x) => x.opt);
assert.deepStrictEqual(kept, [744]);

// block-sum channel: 10^2 ≡ 1 (mod 99) and 10^3 ≡ 1 (mod 999)
assert.strictEqual(D.blockSum(123456, 2), 123456 % 99);
assert.strictEqual(D.blockSum(123456, 3), 123456 % 999);

console.log('digital-check: all assertions passed (' + checked + ' randomised divisions)');
