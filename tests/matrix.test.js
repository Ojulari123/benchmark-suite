// Full coverage matrix: every algorithm, every tier, through the same registry and the same
// benchmark engine the UI uses. Also exercises the iteration/warm-up range the UI allows.
// This is the test that backs the claim "every algorithm works at every sample size".
import { ALGORITHMS, js, TIER_NAMES, allocMatrixOut } from '../src/bench/algorithms.js';
import { generateInput, TIERS } from '../src/bench/input.js';
import { benchmark } from '../src/bench/runner.js';
import { loadWasmAlgorithms, makeTimedRun } from '../src/wasm/index.js';
import { welchTTest, ratioReliable } from '../src/bench/stats.js';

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

const wasm = await loadWasmAlgorithms();
const KEYS = Object.keys(ALGORITHMS);
const SEED = 42;

// Deep equality that handles the three output shapes (number, array, matrix).
function sameResult(a, b) {
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (!Array.isArray(a)) return a === b;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (!sameResult(a[i], b[i])) return false;
  }
  return true;
}

function isSorted(a) {
  for (let i = 1; i < a.length; i++) {
    if (a[i - 1] > a[i]) return false;
  }
  return true;
}

// Independent oracle per family, so "JS agrees with WASM" cannot both be wrong the same way.
function checkAgainstOracle(key, family, input, result) {
  if (family === 'sort') {
    const oracle = input.slice().sort((x, y) => x - y);
    return isSorted(result) && sameResult(result, oracle);
  }
  if (family === 'search') {
    const arr = key === 'binarySearch' ? input.sorted : input.array;
    return result === arr.indexOf(input.target);
  }
  if (family === 'fibonacci') {
    let a = 0, b = 1;
    for (let i = 0; i < input; i++) { const t = a + b; a = b; b = t; }
    return result === a;
  }
  if (family === 'matrix') {
    // Spot-check one cell rather than recomputing the whole product.
    const n = input.a.length;
    const i = n - 1, j = 0;
    let sum = 0;
    for (let k = 0; k < n; k++) sum += input.a[i][k] * input.b[k][j];
    return Math.abs(result[i][j] - sum) < 1e-9;
  }
  return false;
}

// ---------------------------------------------------------------------------
// 1. Every algorithm x every tier: JS correct, WASM correct, and the two agree.
// ---------------------------------------------------------------------------
for (const key of KEYS) {
  const spec = ALGORITHMS[key];
  for (const tier of TIER_NAMES) {
    const input = generateInput(spec.family, tier, SEED);
    const jsOut = spec.run(js, input, spec.jsSetup ? spec.jsSetup(input) : undefined);
    const wasmOut = spec.run(wasm, input);
    const label = key + '/' + tier;
    check(label + ' JS matches independent oracle', checkAgainstOracle(key, spec.family, input, jsOut));
    check(label + ' JS and WASM agree', sameResult(jsOut, wasmOut));
  }
}

// ---------------------------------------------------------------------------
// 2. Every algorithm x every tier through the benchmark engine, both sides.
//    Small iteration count keeps the heavy tiers tractable; the point is that
//    every combination runs and produces well-formed statistics.
// ---------------------------------------------------------------------------
for (const key of KEYS) {
  const spec = ALGORITHMS[key];
  for (const tier of TIER_NAMES) {
    const input = generateInput(spec.family, tier, SEED);
    const label = key + '/' + tier;

    const jsRun = benchmark({
      name: label,
      setup: spec.jsSetup ? () => spec.jsSetup(input) : undefined,
      run: (out) => spec.run(js, input, out),
      iterations: 3,
      warmup: 1,
    });
    const timed = await makeTimedRun(key, input);
    const wasmRun = benchmark({
      name: label, setup: timed.setup, run: timed.run, teardown: timed.teardown,
      iterations: 3, warmup: 1,
    });

    for (const [side, r] of [['JS', jsRun], ['WASM', wasmRun]]) {
      check(label + ' ' + side + ' benchmark well-formed',
        r.raw.length === 3 &&
        r.raw.every((x) => Number.isFinite(x) && x >= 0) &&
        Number.isFinite(r.stats.mean) &&
        Number.isFinite(r.stats.median) &&
        r.stats.min <= r.stats.mean && r.stats.mean <= r.stats.max &&
        r.metrics.cpu.available === false);
    }
  }
}

// ---------------------------------------------------------------------------
// 3. Iteration counts. The UI clamps to >= 1, so 1 upward must all work.
// ---------------------------------------------------------------------------
const iterInput = generateInput('sort', 'small', SEED);
for (const iterations of [1, 2, 3, 5, 10, 20, 30, 47]) {
  const r = benchmark({ name: 'iter', run: () => js.quickSort(iterInput), iterations, warmup: 2 });
  check('iterations=' + iterations + ' records exactly that many',
    r.raw.length === iterations && r.iterations === iterations);
  check('iterations=' + iterations + ' mean is finite', Number.isFinite(r.stats.mean));
  // A single sample has no spread, so SD must be NaN rather than a fabricated 0.
  const sdOk = iterations === 1 ? Number.isNaN(r.stats.std) : Number.isFinite(r.stats.std);
  check('iterations=' + iterations + ' SD convention', sdOk);
}

// Warm-up counts, including 0, and proof the warm-up runs happen but are excluded.
for (const warmup of [0, 1, 3, 7]) {
  let calls = 0;
  const r = benchmark({ name: 'warm', run: () => { calls++; }, iterations: 5, warmup });
  check('warmup=' + warmup + ' executes then discards',
    calls === 5 + warmup && r.raw.length === 5 && r.warmup === warmup);
}

// Invalid configurations are rejected rather than silently coerced.
for (const bad of [0, -1, -20]) {
  let threw = false;
  try { benchmark({ name: 'bad', run: () => {}, iterations: bad }); } catch { threw = true; }
  check('iterations=' + bad + ' throws', threw);
}
{
  let threw = false;
  try { benchmark({ name: 'bad', run: () => {}, iterations: 5, warmup: -1 }); } catch { threw = true; }
  check('warmup=-1 throws', threw);
  threw = false;
  try { benchmark({ name: 'bad', run: 'not a function' }); } catch { threw = true; }
  check('non-function run throws', threw);
}

// ---------------------------------------------------------------------------
// 4. Tier sizes are the documented ones, and inputs are seed-reproducible
//    at every tier (not just small).
// ---------------------------------------------------------------------------
check('sort tiers are 1k/10k/100k',
  TIERS.sort.small === 1000 && TIERS.sort.medium === 10000 && TIERS.sort.large === 100000);
check('search tiers match sort tiers',
  TIERS.search.small === 1000 && TIERS.search.medium === 10000 && TIERS.search.large === 100000);
check('matrix tiers are 64/128/256',
  TIERS.matrix.small === 64 && TIERS.matrix.medium === 128 && TIERS.matrix.large === 256);
check('fibonacci tiers are 20/30/35',
  TIERS.fibonacci.small === 20 && TIERS.fibonacci.medium === 30 && TIERS.fibonacci.large === 35);

for (const family of ['sort', 'search', 'matrix']) {
  for (const tier of TIER_NAMES) {
    const a = JSON.stringify(generateInput(family, tier, 7));
    const b = JSON.stringify(generateInput(family, tier, 7));
    const c = JSON.stringify(generateInput(family, tier, 8));
    check(family + '/' + tier + ' same seed reproduces', a === b);
    check(family + '/' + tier + ' different seed differs', a !== c);
  }
}
for (const tier of TIER_NAMES) {
  const arr = generateInput('sort', tier, 3);
  check('sort/' + tier + ' has the documented length', arr.length === TIERS.sort[tier]);
  const s = generateInput('search', tier, 3);
  check('search/' + tier + ' array and sorted have the documented length',
    s.array.length === TIERS.search[tier] && s.sorted.length === TIERS.search[tier]);
  check('search/' + tier + ' sorted really is sorted', isSorted(s.sorted));
  const m = generateInput('matrix', tier, 3);
  check('matrix/' + tier + ' is square at the documented dimension',
    m.a.length === TIERS.matrix[tier] && m.a.every((row) => row.length === TIERS.matrix[tier]));
}

// ---------------------------------------------------------------------------
// 5. The significance test declines rather than inventing a result.
// ---------------------------------------------------------------------------
check('t-test not applicable with one sample each',
  welchTTest([1], [2]).applicable === false);
check('t-test not applicable with zero variance both sides',
  welchTTest([1, 1, 1], [1, 1, 1]).applicable === false);
check('t-test applicable on real spread',
  welchTTest([1, 2, 3, 4, 5], [10, 11, 12, 13, 14]).applicable === true);

// ---------------------------------------------------------------------------
// 5b. Ratio gating: a speedup against a near-floor mean is withheld, not printed.
//     Weaker condition than the t-test's, which needs BOTH means below the floor.
// ---------------------------------------------------------------------------
check('ratio reliable when both means well above the floor',
  ratioReliable(10, 5).reliable === true);
check('ratio withheld when the WASM mean is below the floor',
  ratioReliable(10, 0.0001).reliable === false);
check('ratio withheld when the JS mean is below the floor',
  ratioReliable(0.0001, 10).reliable === false);
check('ratio withheld when both means are below the floor',
  ratioReliable(0.001, 0.002).reliable === false);
check('ratio withheld on non-finite means',
  ratioReliable(NaN, 5).reliable === false && ratioReliable(5, Infinity).reliable === false);
check('withheld ratio carries an explanatory note',
  typeof ratioReliable(10, 0.0001).note === 'string' && ratioReliable(10, 0.0001).note.length > 20);
// The two gates are deliberately different: one mean above the floor still permits a t-test.
check('t-test still applicable where the ratio is withheld',
  ratioReliable(10, 0.001).reliable === false &&
  welchTTest([9, 10, 11, 10], [0.001, 0.002, 0.001, 0.002]).applicable === true);

// ---------------------------------------------------------------------------
// 6. Matrix output buffer reuse: the pre-allocated out matrix is what gets filled.
// ---------------------------------------------------------------------------
{
  const input = generateInput('matrix', 'small', SEED);
  const out = allocMatrixOut(input);
  const returned = js.multiply(input.a, input.b, out);
  check('matrix multiply fills the supplied output buffer', returned === out);
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) process.exit(1);
