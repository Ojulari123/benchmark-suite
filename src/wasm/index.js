// Async loader for the WebAssembly algorithms.
//
// loadWasmAlgorithms() instantiates the Emscripten module once and returns an
// object whose functions take the SAME inputs and return the SAME outputs as
// the pure-JS versions in src/algorithms/* (e.g. quickSort([5,3,1]) -> [1,3,5],
// a real JS array; multiply(a,b) -> array-of-arrays). All array<->heap copying
// lives in the wrappers below, so callers never see WASM memory details.
//
// The copying is deliberately OUTSIDE the call to the exported algorithm
// function, mirroring the JS rule that input marshalling is never inside a
// timed region.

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

// Copy an int32 array to the heap, sort in place, copy the sorted values back
// into a fresh JS array. The heap view is re-read after the call because a
// growable heap can reallocate its backing buffer during the algorithm.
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

// Flatten two n x n double matrices row-major onto the heap, multiply, then
// rebuild an array-of-arrays from the output buffer.
function multiplyViaWasm(mod, a, b) {
  const n = a.length;
  if (n === 0) return [];
  const bytes = n * n * 8;
  const aPtr = mod._malloc(bytes);
  const bPtr = mod._malloc(bytes);
  const outPtr = mod._malloc(bytes);
  // Read the heap view AFTER every malloc, so a growth-triggered realloc can't
  // leave us writing through a stale buffer.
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
