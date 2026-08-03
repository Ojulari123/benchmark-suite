import createModule from './algorithms.mjs';

let modulePromise;

export async function loadWasmAlgorithms() {
  if (!modulePromise) modulePromise = createModule();
  const mod = await modulePromise;
  return {
    quickSort: (arr) => sortViaWasm(mod, mod._quickSortWasm, arr),
    mergeSort: (arr) => sortViaWasm(mod, mod._mergeSortWasm, arr),
    multiply: (a, b) => multiplyViaWasm(mod, a, b),
    fibRecursive: (n) => mod._fibRecursiveWasm(n),
    fibIterative: (n) => mod._fibIterativeWasm(n),
    linearSearch: (arr, target) => searchViaWasm(mod, mod._linearSearchWasm, arr, target),
    binarySearch: (arr, target) => searchViaWasm(mod, mod._binarySearchWasm, arr, target),
  };
}

// Fair-timing factory. Marshalling (malloc + copying read-only inputs into the heap) happens ONCE
// in setup (untimed); run() calls only the raw WASM compute export, so the timed region matches the
// work the JS side times. teardown() frees the setup allocation once, after timing (untimed).
// Returns { setup, run, teardown } for the given algorithm key + generated input.
export async function makeTimedRun(algorithmKey, input) {
  if (!modulePromise) modulePromise = createModule();
  const mod = await modulePromise;

  switch (algorithmKey) {
    case 'linearSearch':
      return searchTimed(mod, mod._linearSearchWasm, input.array, input.target);
    case 'binarySearch':
      return searchTimed(mod, mod._binarySearchWasm, input.sorted, input.target);
    case 'quickSort':
      return sortTimed(mod, mod._quickSortWasm, input);
    case 'mergeSort':
      return sortTimed(mod, mod._mergeSortWasm, input);
    case 'matrix':
      return matrixTimed(mod, input.a, input.b);
    case 'fibRecursive':
      return { setup: () => {}, run: () => mod._fibRecursiveWasm(input) };
    case 'fibIterative':
      return { setup: () => {}, run: () => mod._fibIterativeWasm(input) };
    default:
      throw new Error('unknown algorithm key: ' + algorithmKey);
  }
}

// Read-only: copy the array into the heap once (setup), then run only calls the compute export.
function searchTimed(mod, fn, arr, target) {
  const n = arr.length;
  return {
    setup: () => {
      const ptr = mod._malloc(Math.max(n, 1) * 4);
      const heap = mod.HEAP32;
      const base = ptr >> 2;
      for (let i = 0; i < n; i++) heap[base + i] = arr[i];
      return ptr;
    },
    run: (ptr) => fn(ptr, n, target),
    teardown: (ptr) => mod._free(ptr),
  };
}

// The sort timed region intentionally includes ONE copy into the pre-allocated buffer to mirror the
// JS side's .slice() before it sorts; the malloc itself is done once in setup, so both time one copy + sort.
function sortTimed(mod, fn, arr) {
  const n = arr.length;
  return {
    setup: () => mod._malloc(Math.max(n, 1) * 4),
    run: (ptr) => {
      const heap = mod.HEAP32; // re-read: a growable heap may have reallocated its buffer
      heap.set(arr, ptr >> 2); // native bulk copy, matching the JS side's native .slice()
      fn(ptr, n);
    },
    teardown: (ptr) => mod._free(ptr),
  };
}

// Read-only inputs copied once; the output buffer is also allocated once in setup so run only computes.
function matrixTimed(mod, a, b) {
  const n = a.length;
  return {
    setup: () => {
      const bytes = n * n * 8;
      const aPtr = mod._malloc(bytes);
      const bPtr = mod._malloc(bytes);
      const outPtr = mod._malloc(bytes);
      const heap = mod.HEAPF64;
      const aBase = aPtr >> 3;
      const bBase = bPtr >> 3;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          heap[aBase + i * n + j] = a[i][j];
          heap[bBase + i * n + j] = b[i][j];
        }
      }
      return { aPtr, bPtr, outPtr };
    },
    run: (ctx) => mod._multiplyWasm(ctx.aPtr, ctx.bPtr, ctx.outPtr, n),
    teardown: (ctx) => {
      mod._free(ctx.aPtr);
      mod._free(ctx.bPtr);
      mod._free(ctx.outPtr);
    },
  };
}

function sortViaWasm(mod, fn, arr) {
  const n = arr.length;
  const ptr = mod._malloc(Math.max(n, 1) * 4);
  const inBase = ptr >> 2;
  const heapIn = mod.HEAP32;
  for (let i = 0; i < n; i++) heapIn[inBase + i] = arr[i];
  fn(ptr, n);
  const out = new Array(n);
  const heapOut = mod.HEAP32;
  const outBase = ptr >> 2;
  for (let i = 0; i < n; i++) out[i] = heapOut[outBase + i];
  mod._free(ptr);
  return out;
}

function searchViaWasm(mod, fn, arr, target) {
  const n = arr.length;
  const ptr = mod._malloc(Math.max(n, 1) * 4);
  const base = ptr >> 2;
  const heap = mod.HEAP32;
  for (let i = 0; i < n; i++) heap[base + i] = arr[i];
  const result = fn(ptr, n, target);
  mod._free(ptr);
  return result;
}

function multiplyViaWasm(mod, a, b) {
  const n = a.length;
  if (n === 0) return [];
  const bytes = n * n * 8;
  const aPtr = mod._malloc(bytes);
  const bPtr = mod._malloc(bytes);
  const outPtr = mod._malloc(bytes);
  const heap = mod.HEAPF64;
  const aBase = aPtr >> 3;
  const bBase = bPtr >> 3;
  const outBase = outPtr >> 3;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      heap[aBase + i * n + j] = a[i][j];
      heap[bBase + i * n + j] = b[i][j];
    }
  }
  mod._multiplyWasm(aPtr, bPtr, outPtr, n);
  const heapOut = mod.HEAPF64;
  const result = new Array(n);
  for (let i = 0; i < n; i++) {
    const row = new Array(n);
    for (let j = 0; j < n; j++) row[j] = heapOut[outBase + i * n + j];
    result[i] = row;
  }
  mod._free(aPtr);
  mod._free(bPtr);
  mod._free(outPtr);
  return result;
}
