// Shared algorithm registry. Lives here rather than in the UI so the tests drive exactly the
// same definitions the app does, instead of a parallel copy that could drift out of step.
import { quickSort, mergeSort } from '../algorithms/sort.js';
import { multiply } from '../algorithms/matrix.js';
import { fibRecursive, fibIterative } from '../algorithms/fibonacci.js';
import { linearSearch, binarySearch } from '../algorithms/search.js';

export const js = {
  quickSort, mergeSort, multiply, fibRecursive, fibIterative, linearSearch, binarySearch,
};

// Pre-allocate the n×n result once (untimed setup) so the JS matrix timed region, like WASM,
// times only the multiply-add compute and not the allocation.
export function allocMatrixOut(input) {
  const n = input.a.length;
  const out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = new Array(n);
  return out;
}

export const ALGORITHMS = {
  quickSort:    { label: 'QuickSort',             family: 'sort',      run: (impl, input) => impl.quickSort(input) },
  mergeSort:    { label: 'MergeSort',             family: 'sort',      run: (impl, input) => impl.mergeSort(input) },
  matrix:       { label: 'Matrix multiply',       family: 'matrix',    jsSetup: allocMatrixOut, run: (impl, input, out) => impl.multiply(input.a, input.b, out) },
  fibRecursive: { label: 'Fibonacci (recursive)', family: 'fibonacci', run: (impl, input) => impl.fibRecursive(input) },
  fibIterative: { label: 'Fibonacci (iterative)', family: 'fibonacci', run: (impl, input) => impl.fibIterative(input) },
  linearSearch: { label: 'Linear search',         family: 'search',    run: (impl, input) => impl.linearSearch(input.array, input.target) },
  binarySearch: { label: 'Binary search',         family: 'search',    run: (impl, input) => impl.binarySearch(input.sorted, input.target) },
};

export const TIER_NAMES = ['small', 'medium', 'large'];
export const WARMUP = 3;
