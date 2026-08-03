// JS-vs-WASM parity gate (Part A completion proof).
//
// Feeds the IDENTICAL input to the pure-JS implementation (src/algorithms/*)
// and the WASM implementation (via src/wasm/index.js) and asserts identical
// output for every algorithm. No timing lives here — correctness/equality only.
// PASS/FAIL per case, non-zero exit on any mismatch. This must be green before
// any benchmark timing is trusted.

import { quickSort as jsQuickSort, mergeSort as jsMergeSort } from '../src/algorithms/sort.js';
import { multiply as jsMultiply } from '../src/algorithms/matrix.js';
import { fibRecursive as jsFibRecursive, fibIterative as jsFibIterative } from '../src/algorithms/fibonacci.js';
import { linearSearch as jsLinearSearch, binarySearch as jsBinarySearch } from '../src/algorithms/search.js';
import { generateInput } from '../src/bench/input.js';
import { loadWasmAlgorithms } from '../src/wasm/index.js';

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

// Exact element-wise integer-array equality (same length, same values).
function eqArray(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

// Exact array-of-arrays equality for the double matrices. `===` is intentional:
// the build forbids FMA contraction, so JS and WASM should be bit-identical.
function eqMatrix(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].length !== b[i].length) return false;
    for (let j = 0; j < a[i].length; j++) {
      if (a[i][j] !== b[i][j]) return false;
    }
  }
  return true;
}

const wasm = await loadWasmAlgorithms();

const SEEDS = [1, 2, 3, 7, 42, 123];

// --- Sorting: identical input, same seeds + edge cases ---------------------
const sortEdgeCases = {
  empty: [],
  single: [42],
  'already-sorted': Array.from({ length: 32 }, (_, i) => i),
  'reverse-sorted': Array.from({ length: 32 }, (_, i) => 32 - i),
  duplicates: [3, 1, 3, 2, 1, 3, 2, 2, 1],
  'all-equal': [5, 5, 5, 5, 5, 5],
};

for (const seed of SEEDS) {
  const input = generateInput('sort', 'small', seed); // 1000 ints
  check('quickSort sort/small seed=' + seed, eqArray(wasm.quickSort(input), jsQuickSort(input)));
  check('mergeSort sort/small seed=' + seed, eqArray(wasm.mergeSort(input), jsMergeSort(input)));
}
// One larger tier (10k) to exercise deeper recursion on identical input.
{
  const input = generateInput('sort', 'medium', 99); // 10000 ints
  check('quickSort sort/medium seed=99 (10k)', eqArray(wasm.quickSort(input), jsQuickSort(input)));
  check('mergeSort sort/medium seed=99 (10k)', eqArray(wasm.mergeSort(input), jsMergeSort(input)));
}
for (const [label, input] of Object.entries(sortEdgeCases)) {
  check('quickSort edge ' + label, eqArray(wasm.quickSort(input), jsQuickSort(input)));
  check('mergeSort edge ' + label, eqArray(wasm.mergeSort(input), jsMergeSort(input)));
}

// --- Matrix multiply: identical input, seeds + hand-checked knowns ---------
for (const seed of SEEDS) {
  const { a, b } = generateInput('matrix', 'small', seed); // 64x64 doubles
  check('multiply matrix/small seed=' + seed, eqMatrix(wasm.multiply(a, b), jsMultiply(a, b)));
}
{
  const mA = [[1, 2], [3, 4]];
  const mB = [[5, 6], [7, 8]];
  const identity = [[1, 0], [0, 1]];
  const m3a = [[1, 2, 3], [4, 5, 6], [7, 8, 9]];
  const m3b = [[9, 8, 7], [6, 5, 4], [3, 2, 1]];
  check('multiply known 2x2', eqMatrix(wasm.multiply(mA, mB), jsMultiply(mA, mB)));
  check('multiply identity', eqMatrix(wasm.multiply(mA, identity), jsMultiply(mA, identity)));
  check('multiply known 3x3', eqMatrix(wasm.multiply(m3a, m3b), jsMultiply(m3a, m3b)));
}

// --- Fibonacci: across tiers + specific n (incl. negative) -----------------
const fibNs = [
  generateInput('fibonacci', 'small', 1),   // 20
  generateInput('fibonacci', 'medium', 1),  // 30
  generateInput('fibonacci', 'large', 1),   // 35
  0, 1, 2, 10, -1,
];
for (const n of fibNs) {
  check('fibRecursive n=' + n, wasm.fibRecursive(n) === jsFibRecursive(n));
  check('fibIterative n=' + n, wasm.fibIterative(n) === jsFibIterative(n));
}

// --- Search: identical input, seeds (hit AND miss) + edge cases ------------
for (const seed of SEEDS) {
  const { array, sorted, target } = generateInput('search', 'small', seed);
  check('linearSearch search/small seed=' + seed + ' target=' + target,
    wasm.linearSearch(array, target) === jsLinearSearch(array, target));
  check('binarySearch search/small seed=' + seed + ' target=' + target,
    wasm.binarySearch(sorted, target) === jsBinarySearch(sorted, target));
}
{
  const arr = [2, 4, 6, 8, 10];
  for (const target of [2, 6, 10, 5, 99, -1]) { // present (first/mid/last) + absent
    check('linearSearch explicit target=' + target,
      wasm.linearSearch(arr, target) === jsLinearSearch(arr, target));
    check('binarySearch explicit target=' + target,
      wasm.binarySearch(arr, target) === jsBinarySearch(arr, target));
  }
  // Empty and single-element arrays, present and absent.
  check('linearSearch empty', wasm.linearSearch([], 1) === jsLinearSearch([], 1));
  check('binarySearch empty', wasm.binarySearch([], 1) === jsBinarySearch([], 1));
  check('linearSearch single present', wasm.linearSearch([7], 7) === jsLinearSearch([7], 7));
  check('binarySearch single present', wasm.binarySearch([7], 7) === jsBinarySearch([7], 7));
  check('linearSearch single absent', wasm.linearSearch([7], 3) === jsLinearSearch([7], 3));
  check('binarySearch single absent', wasm.binarySearch([7], 3) === jsBinarySearch([7], 3));
  // Duplicates: both sides return the SAME index (linear=first match; binary
  // uses the identical mid scheme), so equality must hold exactly.
  const dups = [1, 2, 2, 2, 3];
  for (const target of [2, 4]) {
    check('linearSearch dups target=' + target,
      wasm.linearSearch(dups, target) === jsLinearSearch(dups, target));
    check('binarySearch dups target=' + target,
      wasm.binarySearch(dups, target) === jsBinarySearch(dups, target));
  }
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) process.exit(1);
