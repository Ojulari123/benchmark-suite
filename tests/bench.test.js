// Tests for the measurement engine: input generation, statistics, and runner.
// Plain Node script, no framework. Prints PASS/FAIL per case and exits
// non-zero if anything fails.

import { generateInput } from '../src/bench/input.js';
import {
  mean,
  standardDeviation,
  coefficientOfVariation,
  median,
  min,
  max,
  percentDifference,
  speedup,
} from '../src/bench/stats.js';
import { benchmark } from '../src/bench/runner.js';
import { quickSort } from '../src/algorithms/sort.js';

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

function eq(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function approx(a, b, eps = 1e-9) {
  return Math.abs(a - b) < eps;
}

function isSorted(a) {
  for (let i = 1; i < a.length; i++) {
    if (a[i - 1] > a[i]) return false;
  }
  return true;
}

// --- Reproducibility (Part B fairness foundation) ---
// Same (family, tier, seed) => identical input; different seed => different
// input. Seeded families are sort/search/matrix. Fibonacci's input is a single
// tier-fixed integer with nothing to randomise, so it is checked separately.
for (const family of ['sort', 'search', 'matrix']) {
  const a = generateInput(family, 'small', 42);
  const b = generateInput(family, 'small', 42);
  const c = generateInput(family, 'small', 43);
  check('reproducible same-seed ' + family, eq(a, b));
  check('different-seed differs ' + family, !eq(a, c));
}
// Fibonacci: tier-only, seed-independent by design.
check('fibonacci same-seed', generateInput('fibonacci', 'small', 42) === generateInput('fibonacci', 'small', 42));
check('fibonacci seed-independent (documented)', generateInput('fibonacci', 'small', 42) === generateInput('fibonacci', 'small', 43));
check('fibonacci tiers small<medium<large',
  generateInput('fibonacci', 'small', 1) < generateInput('fibonacci', 'medium', 1) &&
  generateInput('fibonacci', 'medium', 1) < generateInput('fibonacci', 'large', 1));

// Search target is deterministic and lands on both hit and miss across seeds.
let sawHit = false;
let sawMiss = false;
for (let seed = 0; seed < 20; seed++) {
  const { sorted, target } = generateInput('search', 'small', seed);
  if (sorted.includes(target)) sawHit = true;
  else sawMiss = true;
}
check('search target hits for some seeds', sawHit);
check('search target misses for some seeds', sawMiss);

// Unknown family / tier are rejected.
let threwFamily = false;
try { generateInput('bogus', 'small', 1); } catch { threwFamily = true; }
check('unknown family throws', threwFamily);
let threwTier = false;
try { generateInput('sort', 'huge', 1); } catch { threwTier = true; }
check('unknown tier throws', threwTier);

// --- Statistics correctness (Part D) ---
// Hand-checked array. mean=5; sample std (n-1) = sqrt(32/7) ~= 2.1380899;
// median=4.5; min=2; max=9.
const data = [2, 4, 4, 4, 5, 5, 7, 9];
check('mean', mean(data) === 5);
check('standardDeviation sample n-1', approx(standardDeviation(data), Math.sqrt(32 / 7)));
check('median', median(data) === 4.5);
check('min', min(data) === 2);
check('max', max(data) === 9);
check('coefficientOfVariation = std/mean', approx(coefficientOfVariation(data), Math.sqrt(32 / 7) / 5));
// Empty-input convention: NaN, never a fabricated 0.
check('mean empty is NaN', Number.isNaN(mean([])));
check('standardDeviation empty is NaN', Number.isNaN(standardDeviation([])));
check('standardDeviation single point is NaN', Number.isNaN(standardDeviation([5])));
check('median empty is NaN', Number.isNaN(median([])));
// Comparison helper conventions.
check('speedup(js,wasm) >1 means wasm faster', speedup(10, 5) === 2);
check('percentDifference(a,b) negative when b<a', percentDifference(10, 5) === -50);
check('percentDifference divide-by-zero is NaN', Number.isNaN(percentDifference(0, 5)));

// --- Runner behaviour (Part C) ---
const trivial = benchmark({ name: 'trivial', run: () => { let s = 0; for (let i = 0; i < 100; i++) s += i; return s; }, iterations: 12, warmup: 3 });
check('raw length === iterations (warmup excluded)', trivial.raw.length === 12);
check('iterations/warmup recorded', trivial.iterations === 12 && trivial.warmup === 3);
check('every raw is finite and >= 0', trivial.raw.every((x) => Number.isFinite(x) && x >= 0));
check('stats present', typeof trivial.stats.mean === 'number' && typeof trivial.stats.std === 'number' && typeof trivial.stats.cv === 'number');
// Memory/CPU carry availability flags, not fabricated numbers, when unavailable.
check('memory carries availability flag', typeof trivial.metrics.memory.available === 'boolean');
check('memory not fabricated when unavailable',
  trivial.metrics.memory.available === true || trivial.metrics.memory.usedHeapDeltaBytes === undefined);
check('cpu unavailable, not invented', trivial.metrics.cpu.available === false);
check('responsiveness labelled approximated', trivial.metrics.responsiveness.approximated === true);
check('executionTimeMs is the primary metric', trivial.metrics.executionTimeMs.mean === trivial.stats.mean);
check('meta environment is node here', trivial.meta.environment === 'node');
check('meta timestamp is ISO', typeof trivial.meta.timestamp === 'string' && !Number.isNaN(Date.parse(trivial.meta.timestamp)));

// --- Integration: engine tied to a real algorithm ---
const sortInput = generateInput('sort', 'small', 7);
const sortRun = benchmark({ name: 'quickSort small', run: () => quickSort(sortInput), iterations: 10, warmup: 2 });
check('integration recorded iterations', sortRun.raw.length === 10);
const oracle = sortInput.slice().sort((x, y) => x - y);
const sortedOut = quickSort(sortInput);
check('integration quickSort output correctly sorted', isSorted(sortedOut) && sortedOut.length === sortInput.length && eq(sortedOut, oracle));

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) process.exit(1);
