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

// --- Matrix ---
const identity = [[1, 0], [0, 1]];
const mA = [[1, 2], [3, 4]];
check('matrix identity', eq(multiply(mA, identity), mA));
// Hand-checked: [[1,2],[3,4]] x [[5,6],[7,8]] = [[19,22],[43,50]]
const mB = [[5, 6], [7, 8]];
check('matrix known product', eq(multiply(mA, mB), [[19, 22], [43, 50]]));

// --- Fibonacci ---
const fibKnown = [[0, 0], [1, 1], [10, 55], [20, 6765]];
for (const [n, expected] of fibKnown) {
  check('fibRecursive(' + n + ')', fibRecursive(n) === expected);
  check('fibIterative(' + n + ')', fibIterative(n) === expected);
  check('fib versions agree (' + n + ')', fibRecursive(n) === fibIterative(n));
}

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

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) process.exit(1);
