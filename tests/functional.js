// Functional correctness tests for the pure-JS algorithms.
// Plain Node script, no framework. Prints PASS/FAIL per case and exits
// non-zero if anything fails.

import { quickSort, mergeSort } from '../src/algorithms/sort.js';
import { multiply } from '../src/algorithms/matrix.js';
import { fibRecursive, fibIterative } from '../src/algorithms/fibonacci.js';
import { linearSearch, binarySearch } from '../src/algorithms/search.js';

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

function isSorted(a) {
  for (let i = 1; i < a.length; i++) {
    if (a[i - 1] > a[i]) return false;
  }
  return true;
}

// --- Sorting ---
const sortCases = [
  { input: [5, 3, 1], expected: [1, 3, 5] },        // brief's worked example
  { input: [], expected: [] },
  { input: [42], expected: [42] },
  { input: [1, 2, 3, 4, 5], expected: [1, 2, 3, 4, 5] },  // already sorted
  { input: [5, 4, 3, 2, 1], expected: [1, 2, 3, 4, 5] },  // reverse sorted
  { input: [3, 1, 3, 2, 1], expected: [1, 1, 2, 3, 3] },  // duplicates
];

for (const c of sortCases) {
  const label = JSON.stringify(c.input);
  // Freeze a copy of the input to check for mutation later.
  const original = c.input.slice();
  const q = quickSort(c.input);
  const m = mergeSort(c.input);
  check('quickSort ' + label, eq(q, c.expected));
  check('mergeSort ' + label, eq(m, c.expected));
  check('quickSort/mergeSort agree ' + label, eq(q, m));
  check('input not mutated ' + label, eq(c.input, original));
}

// --- Large sorts (10k) in three shapes: this proves the quicksort fix ---
// A sorted copy via built-in sort is only the reference oracle here.
const N = 10000;
const shapes = {
  random: Array.from({ length: N }, () => Math.floor(Math.random() * N)),
  sorted: Array.from({ length: N }, (_, i) => i),
  reverse: Array.from({ length: N }, (_, i) => N - i),
};
for (const [shape, input] of Object.entries(shapes)) {
  const oracle = input.slice().sort((x, y) => x - y);
  const q = quickSort(input);
  const m = mergeSort(input);
  check('quickSort ' + shape + ' 10k sorted', isSorted(q) && q.length === N && eq(q, oracle));
  check('mergeSort ' + shape + ' 10k sorted', isSorted(m) && m.length === N && eq(m, oracle));
  check('quickSort/mergeSort agree ' + shape + ' 10k', eq(q, m));
}

// --- Matrix ---
const identity = [[1, 0], [0, 1]];
const mA = [[1, 2], [3, 4]];
check('matrix identity', eq(multiply(mA, identity), mA));
// Hand-checked: [[1,2],[3,4]] x [[5,6],[7,8]] = [[19,22],[43,50]]
const mB = [[5, 6], [7, 8]];
check('matrix known product', eq(multiply(mA, mB), [[19, 22], [43, 50]]));
// Hand-checked 3x3 known product.
const m3a = [[1, 2, 3], [4, 5, 6], [7, 8, 9]];
const m3b = [[9, 8, 7], [6, 5, 4], [3, 2, 1]];
const m3a0 = m3a.map(r => r.slice());
const m3b0 = m3b.map(r => r.slice());
check('matrix 3x3 known product',
  eq(multiply(m3a, m3b), [[30, 24, 18], [84, 69, 54], [138, 114, 90]]));
check('matrix inputs not mutated', eq(m3a, m3a0) && eq(m3b, m3b0));

// --- Fibonacci ---
const fibKnown = [[0, 0], [1, 1], [10, 55], [20, 6765]];
for (const [n, expected] of fibKnown) {
  check('fibRecursive(' + n + ')', fibRecursive(n) === expected);
  check('fibIterative(' + n + ')', fibIterative(n) === expected);
  check('fib versions agree (' + n + ')', fibRecursive(n) === fibIterative(n));
}
// Negative n: both guard with n < 2 and return n, so they must agree.
check('fib versions agree (-1)', fibRecursive(-1) === fibIterative(-1));

// --- Search ---
const sortedArr = [2, 4, 6, 8, 10];
const searchCases = [
  { target: 2, expected: 0 },    // first
  { target: 6, expected: 2 },    // middle
  { target: 10, expected: 4 },   // last
  { target: 5, expected: -1 },   // absent (interior)
  { target: 99, expected: -1 },  // absent (out of range)
];
for (const c of searchCases) {
  const lin = linearSearch(sortedArr, c.target);
  const bin = binarySearch(sortedArr, c.target);
  check('linearSearch target=' + c.target, lin === c.expected);
  check('binarySearch target=' + c.target, bin === c.expected);
  check('search versions agree target=' + c.target, lin === bin);
}
// Empty array: nothing to find.
check('linearSearch empty', linearSearch([], 1) === -1);
check('binarySearch empty', binarySearch([], 1) === -1);
// Single element, present and absent.
check('linearSearch single present', linearSearch([7], 7) === 0);
check('binarySearch single present', binarySearch([7], 7) === 0);
check('linearSearch single absent', linearSearch([7], 3) === -1);
check('binarySearch single absent', binarySearch([7], 3) === -1);
// Duplicates: indices may differ, so agree on presence only.
const dups = [1, 2, 2, 2, 3];
for (const target of [2, 4]) {
  const lin = linearSearch(dups, target);
  const bin = binarySearch(dups, target);
  check('search presence agrees dups target=' + target, (lin >= 0) === (bin >= 0));
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) process.exit(1);
