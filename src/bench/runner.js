// The measurement engine (Part C).
// Runs one algorithm closure many times, discards warm-up runs, times only the
// algorithm, and keeps every per-iteration duration. Works unchanged in Node
// and in the browser.

import {
  mean,
  standardDeviation,
  coefficientOfVariation,
  median,
  min,
  max,
} from './stats.js';

// Use the global `performance`, which exists in browsers and in Node 16+.
// Sticking to the global keeps this file identical across environments (no
// Node-only import that would break in the browser). performance.now() is a
// high-resolution monotonic clock — the right tool for timing.
const perf = globalThis.performance;

// Environment detection, recorded in meta so every result is traceable.
const isNode =
  typeof process !== 'undefined' && !!(process.versions && process.versions.node);
const environment = isNode ? 'node' : 'browser';

export function benchmark({ name, run, iterations = 20, warmup = 3 }) {
  if (typeof run !== 'function') throw new Error('run must be a function');
  if (!perf || typeof perf.now !== 'function') {
    throw new Error('performance.now() is unavailable in this environment');
  }
  if (iterations < 1) throw new Error('iterations must be >= 1');
  if (warmup < 0) throw new Error('warmup must be >= 0');

  // Warm-up: run the closure a few times and THROW THE RESULTS AWAY before
  // recording. Both the JS JIT and (later) the WASM module need a few
  // executions to reach steady state — code gets compiled/optimised and caches
  // warm. Timing the first cold runs would bias the result upward, so the
  // brief requires discarding them. These runs are deliberately not timed.
  for (let i = 0; i < warmup; i++) {
    run();
  }

  // Optional memory snapshot. performance.memory is a Chromium-only, coarse,
  // GC-affected figure, so it is captured OUTSIDE the timed loop (reading it
  // must never pollute a timing) and only used to report an APPROXIMATE
  // used-heap delta. It does not exist in Node or in Firefox/Safari.
  const memBefore = perf.memory ? perf.memory.usedJSHeapSize : null;

  // Record every individual iteration — never just an average. The full
  // distribution is what the statistics (spread, stability) are built from.
  const raw = new Array(iterations);
  for (let i = 0; i < iterations; i++) {
    // --- timed region: nothing but run() lives between the two now() calls ---
    const t0 = perf.now();
    run();
    const t1 = perf.now();
    // --- end timed region ---
    raw[i] = t1 - t0;
  }

  const memAfter = perf.memory ? perf.memory.usedJSHeapSize : null;

  const stats = {
    mean: mean(raw),
    std: standardDeviation(raw),
    cv: coefficientOfVariation(raw),
    median: median(raw),
    min: min(raw),
    max: max(raw),
  };

  const metrics = {
    // Execution time is the primary, real metric — derived straight from the
    // recorded timings.
    executionTimeMs: { ...stats, unit: 'ms' },
    // Memory: only reported when the browser actually exposes it. Never
    // fabricated when unavailable.
    memory:
      memBefore !== null && memAfter !== null
        ? {
            available: true,
            approximate: true,
            usedHeapDeltaBytes: memAfter - memBefore,
            note: 'approximate: performance.memory is coarse and GC-affected',
          }
        : { available: false, note: 'not exposed in this environment' },
    // CPU: there is no browser API for per-process CPU load, so it is not
    // measured. Reported honestly as unavailable rather than invented.
    cpu: { available: false, note: 'no browser API; not measured' },
    // Responsiveness: main-thread blocking can only be approximated, and it
    // belongs at the UI layer, not in this headless engine.
    responsiveness: {
      approximated: true,
      note: 'main-thread blocking; measured at the UI layer, not here',
    },
  };

  const meta = {
    timestamp: new Date().toISOString(),
    environment,
  };
  if (!isNode && typeof navigator !== 'undefined' && navigator.userAgent) {
    meta.userAgent = navigator.userAgent;
  }

  return { name, iterations, warmup, raw, stats, metrics, meta };
}
