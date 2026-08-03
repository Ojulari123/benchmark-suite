// Runs one algorithm closure many times, discards warm-up runs, times only the algorithm
// Also keeps every per-iteration duration
import {
  mean,
  standardDeviation,
  coefficientOfVariation,
  median,
  min,
  max,
} from './stats.js';

const perf = globalThis.performance;

const isNode =
  typeof process !== 'undefined' && !!(process.versions && process.versions.node);
const environment = isNode ? 'node' : 'browser';

export function benchmark({ name, run, setup, teardown, iterations = 20, warmup = 3 }) {
  if (typeof run !== 'function') throw new Error('run must be a function');
  if (!perf || typeof perf.now !== 'function') {
    throw new Error('performance.now() is unavailable in this environment');
  }
  if (iterations < 1) throw new Error('iterations must be >= 1');
  if (warmup < 0) throw new Error('warmup must be >= 0');

  // Optional one-time setup (e.g. WASM heap marshalling), untimed; its return value is passed to run().
  const ctx = typeof setup === 'function' ? setup() : undefined;

  // Run the closure a few times and throw the results away before recording.
  for (let i = 0; i < warmup; i++) {
    run(ctx);
  }

  const memBefore = perf.memory ? perf.memory.usedJSHeapSize : null;

  const raw = new Array(iterations);
  for (let i = 0; i < iterations; i++) {
    const t0 = perf.now();
    run(ctx);
    const t1 = perf.now();
    raw[i] = t1 - t0;
  }

  const memAfter = perf.memory ? perf.memory.usedJSHeapSize : null;

  // Optional one-time teardown (e.g. free WASM heap buffers from setup), untimed, after the loop.
  if (typeof teardown === 'function') teardown(ctx);

  const stats = {
    mean: mean(raw),
    std: standardDeviation(raw),
    cv: coefficientOfVariation(raw),
    median: median(raw),
    min: min(raw),
    max: max(raw),
  };

  const metrics = {
    executionTimeMs: { ...stats, unit: 'ms' },
    memory:
      memBefore !== null && memAfter !== null
        ? {
            available: true,
            approximate: true,
            usedHeapDeltaBytes: memAfter - memBefore,
            note: 'approximate: performance.memory is coarse and GC-affected',
          }
        : { available: false, note: 'not exposed in this environment' },
    cpu: { available: false, note: 'no browser API; not measured' },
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
