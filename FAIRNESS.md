# Comparative-fairness checklist

The whole comparison only means something if the two sides are treated identically. This is the checklist I hold the JS-vs-WASM comparison to, with the evidence for each point.

- [x] **Same input to both sides.** Input is generated once from a seeded Mulberry32 PRNG (`src/bench/input.js`) and the same object is handed to both the JS and the WASM run for a given comparison (`src/app/main.js`, one `generateInput` call per config). Same seed gives identical input on any machine.

- [x] **Same algorithm, complexity, and structure, hand-written on both sides.** Every C++ function in `src/wasm/algorithms.cpp` mirrors its JS twin line for line. No built-in or library sort or search is used on either side, no `Array.prototype.sort`, no `std::sort`, no `includes`/`indexOf`. The naive matrix multiply and the naive recursive Fibonacci are the same shape in both.

- [x] **Matched quicksort.** Both sides use the same median-of-three pivot selection and the same bounded-recursion pattern (recurse on the smaller partition, loop on the larger), so recursion depth and pivot behaviour match. Compare `partition`/`quickSortRange` in `src/algorithms/sort.js` and `src/wasm/algorithms.cpp`.

- [x] **Equal numeric types.** Sort, search, and Fibonacci use 32-bit integers on both sides (JS integer arrays into WASM `HEAP32` / C++ `int32_t`). Matrix uses doubles on both sides (`HEAPF64` / C++ `double`). Neither side gets a cheaper numeric type.

- [x] **Warm-up discarded on both sides.** The runner runs the closure a few times before recording and throws those results away (`src/bench/runner.js`, default 3 warm-up runs), for JS and WASM alike, so both reach steady state before timing.

- [x] **Timing covers only the algorithm.** WASM heap marshalling (`malloc` plus copying read-only inputs in and results out) is done once in an untimed `setup` step; the timed `run` calls only the compute export (`makeTimedRun` in `src/wasm/index.js`). For sort, the timed region deliberately includes one copy of the input into the pre-allocated buffer, to mirror the `.slice()` the JS quickSort/mergeSort does internally before sorting. So both time "one input copy plus the sort".

- [x] **Outputs proven identical before any timing is trusted.** `tests/parity.test.js` checks that JS and WASM produce the same output across all algorithms and tiers, and it passes 85/85. If parity failed, the timing numbers would be meaningless.

- [x] **Same environment.** Both implementations run in the same browser session, same page, same main thread, back to back, so engine and machine state are shared.

## Residual asymmetry (stated honestly)

There is one difference I could not fully remove. In JS matrix multiply (`src/algorithms/matrix.js`), the result array is allocated inside the timed call, because that is how idiomatic JS works. On the WASM side, the output buffer is pre-allocated once in `setup` and reused, so its allocation is not timed. This gives the JS side a small handicap on matrix. It is real, but small relative to the O(n^3) multiply-add work that dominates the timing, and I would rather leave it visible than hide it. Everything else in the comparison is symmetric.
