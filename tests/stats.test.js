// Welch's t-test tests. Hand-checkable cases + degenerate guards + t-table reference values.
import { welchTTest, tTestPValue } from '../src/bench/stats.js';

let passed = 0;
let failed = 0;

function check(name, condition) {
  if (condition) {
    console.log('PASS  ' + name);
    passed++;
  } else {
    console.log('FAIL  ' + name);
    failed++;
  }
}

function approx(a, b, eps = 1e-6) {
  return Math.abs(a - b) < eps;
}

// Relative closeness, used for the t-table checks (values are only 3 sig figs).
function relClose(a, b, rel) {
  return Math.abs(a - b) <= rel * Math.abs(b);
}

// Hand-checked: A mean 25 (var 2.5), B mean 31 (var 2.5), n=5 each.
// se^2 = 2.5/5 + 2.5/5 = 1  => t = (25-31)/1 = -6 ; df = 1 / (0.0625+0.0625) = 8.
// Two-tailed p for |t|=6, df=8 is ~0.00033 (from standard tables) => significant.
const A = [27, 25, 23, 26, 24];
const B = [30, 32, 31, 29, 33];
const diff = welchTTest(A, B);
check('different: applicable', diff.applicable === true);
check('different: t === -6', approx(diff.t, -6));
check('different: df === 8', approx(diff.df, 8));
check('different: p ~ 0.00033', diff.p > 0.0002 && diff.p < 0.0005);
check('different: significant true', diff.significant === true);

// Hand-checked: same means (25 vs 25), same variance => t = 0, p = 1, not significant.
const C = [26, 25, 24, 27, 23];
const same = welchTTest(A, C);
check('same-mean: applicable', same.applicable === true);
check('same-mean: t === 0', approx(same.t, 0));
check('same-mean: p === 1', approx(same.p, 1));
check('same-mean: significant false', same.significant === false);

// Near-identical (tiny difference): should not reach significance.
const D = [10, 10.1, 9.9, 10.05, 9.95];
const E = [10.02, 9.98, 10.03, 9.97, 10.0];
const near = welchTTest(D, E);
check('near-identical: applicable', near.applicable === true);
check('near-identical: significant false', near.significant === false);

// Degenerate: sample of size < 2.
const tiny = welchTTest([5], [1, 2, 3]);
check('n<2: not applicable', tiny.applicable === false && typeof tiny.note === 'string');

// Degenerate: zero variance in both samples (division by zero avoided).
const flat = welchTTest([5, 5, 5], [5, 5, 5]);
check('zero-variance both: not applicable', flat.applicable === false);

// Degenerate: both means below timer resolution (~sub-µs binary-search case).
const subUs = welchTTest([0.0001, 0.0002, 0.00015], [0.0002, 0.0001, 0.00012]);
check('sub-resolution means: not applicable', subUs.applicable === false);

// p is a real probability in [0, 1].
check('different: p in [0,1]', diff.p >= 0 && diff.p <= 1);

// Reference cases: two-tailed p computed straight from (t, df) and matched to standard
// t-table values, independent of any sample data. Tolerance is a couple of percent because
// printed tables round coarsely — e.g. t=4/df=8 tables show 0.0039 but the true value is
// 0.00395 (confirmed by numerically integrating the t density), and our value matches that.
console.log('\nSignificance reference cases (two-tailed p from t, df):');
const refCases = [
  { t: 2.000, df: 10, expected: 0.0734 },
  { t: 2.228, df: 10, expected: 0.0500 },
  { t: 3.169, df: 10, expected: 0.0100 },
  { t: 1.000, df: 5,  expected: 0.363 },
  { t: 4.000, df: 8,  expected: 0.00390 },
];
for (const c of refCases) {
  const p = tTestPValue(c.t, c.df);
  console.log('  t=' + c.t.toFixed(3) + ', df=' + c.df + ' → p=' + p.toPrecision(4) + ' (expected ' + c.expected + ')');
  check('ref t=' + c.t.toFixed(3) + ' df=' + c.df + ' → p≈' + c.expected, relClose(p, c.expected, 0.02));
}

// Fractional df: production always uses Welch–Satterthwaite (fractional) df, but the cases above
// are all integer. For fixed t>0 the two-tailed p is strictly decreasing in df, so p at df=10.5
// must lie strictly between p at df=11 and p at df=10 — a bracketing check needing no reference value.
const pDf10 = tTestPValue(2.0, 10);
const pDf11 = tTestPValue(2.0, 11);
const pDf105 = tTestPValue(2.0, 10.5);
console.log('\nFractional df bracket: p(df=11)=' + pDf11.toPrecision(4) +
  ' < p(df=10.5)=' + pDf105.toPrecision(4) + ' < p(df=10)=' + pDf10.toPrecision(4));
check('fractional df=10.5 p strictly between df=11 and df=10', pDf11 < pDf105 && pDf105 < pDf10);

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) process.exit(1);
