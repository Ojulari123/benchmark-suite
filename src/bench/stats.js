// Statistics over the raw per-iteration timings (Part D).
// Pure functions, no I/O. Every function takes the raw array of numbers and
// derives a summary from it — the raw data is always kept by the runner, these
// only describe it.
//
// Empty-input convention: with no data there is no meaningful summary, so
// mean/median/min/max return NaN rather than a made-up 0. NaN propagates, so
// standardDeviation and coefficientOfVariation on empty (or too-short) input
// also come out NaN. Callers should treat NaN as "not computable".

export function mean(xs) {
  if (xs.length === 0) return NaN;
  let sum = 0;
  for (const x of xs) sum += x;
  return sum / xs.length;
}

// Sample standard deviation (n - 1 divisor, Bessel's correction). Needs at
// least two points; fewer returns NaN because sample spread is undefined for a
// single observation. For [2,4,4,4,5,5,7,9] this is sqrt(32/7) ~= 2.1381.
// (The population form, n divisor, would give exactly 2 for that array.)
export function standardDeviation(xs) {
  if (xs.length < 2) return NaN;
  const m = mean(xs);
  let sq = 0;
  for (const x of xs) sq += (x - m) * (x - m);
  return Math.sqrt(sq / (xs.length - 1));
}

// Coefficient of variation = std / mean. This is the run-to-run stability
// measure: lower means more repeatable timings. NaN when the mean is 0 (would
// divide by zero) or when std is NaN.
export function coefficientOfVariation(xs) {
  const m = mean(xs);
  if (m === 0) return NaN;
  return standardDeviation(xs) / m;
}

export function median(xs) {
  if (xs.length === 0) return NaN;
  const sorted = xs.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

export function min(xs) {
  if (xs.length === 0) return NaN;
  let m = xs[0];
  for (const x of xs) if (x < m) m = x;
  return m;
}

export function max(xs) {
  if (xs.length === 0) return NaN;
  let m = xs[0];
  for (const x of xs) if (x > m) m = x;
  return m;
}

// --- Comparison helpers for the later JS-vs-WASM step ---

// Percent difference of b relative to a: ((b - a) / a) * 100. Positive means b
// is larger than a, negative means smaller. Used as
// percentDifference(jsMean, wasmMean), where a negative result means WASM's
// mean time was lower (faster). Returns NaN when a is 0.
export function percentDifference(a, b) {
  if (a === 0) return NaN;
  return ((b - a) / a) * 100;
}

// Speedup = baselineMean / otherMean. Convention: call as
// speedup(jsMean, wasmMean); a result > 1 means WASM was that many times
// faster than JS, < 1 means slower. Returns NaN when otherMean is 0.
export function speedup(baselineMean, otherMean) {
  if (otherMean === 0) return NaN;
  return baselineMean / otherMean;
}
