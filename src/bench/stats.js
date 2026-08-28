export function mean(xs) {
  if (xs.length === 0) return NaN;
  let sum = 0;
  for (const x of xs) sum += x;
  return sum / xs.length;
}

// Sample standard deviation. Needs at least two points 
// fewer returns NaN because sample spread is undefined for a single observation.
export function standardDeviation(xs) {
  if (xs.length < 2) return NaN;
  return Math.sqrt(sampleVariance(xs));
}

// Coefficient of variation = std / mean
// lower means more repeatable timings. NaN when the mean is 0 (cus it would divide by zero).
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

// JS-vs-WASM Comparison helpers
export function percentDifference(a, b) {
  if (a === 0) return NaN;
  return ((b - a) / a) * 100;
}

export function speedup(baselineMean, otherMean) {
  if (otherMean === 0) return NaN;
  return baselineMean / otherMean;
}

// Sample variance (n-1). Assumes at least two points; callers guard that.
function sampleVariance(xs) {
  const m = mean(xs);
  let sq = 0;
  for (const x of xs) sq += (x - m) * (x - m);
  return sq / (xs.length - 1);
}

// performance.now() is clamped for security; ~5µs is a safe floor for its resolution.
// Below this the mean is basically noise, so a t-test on it isn't meaningful.
const TIMER_RESOLUTION_MS = 0.005;

// A speedup or percent difference is a ratio, so it only needs ONE of the two means to be
// noise-dominated to become meaningless (dividing by a near-zero mean inflates it without limit).
// That is a weaker condition than the t-test's, which needs both means below the floor.
export function ratioReliable(jsMean, wasmMean) {
  if (!Number.isFinite(jsMean) || !Number.isFinite(wasmMean)) {
    return { reliable: false, note: 'non-finite mean' };
  }
  if (jsMean < TIMER_RESOLUTION_MS || wasmMean < TIMER_RESOLUTION_MS) {
    return {
      reliable: false,
      note: 'at least one mean is below the ~5µs timer floor, so the ratio is dominated by measurement overhead; raise the iteration count or use a larger input',
    };
  }
  return { reliable: true };
}

// Welch's two-sample t-test (unequal variances). Tells us whether the JS-vs-WASM mean-time
// gap is bigger than run-to-run noise. Assumes each sample is roughly normal and independent
// (a simplification we state in the writeup). p is the exact two-tailed Student-t p-value from
// the t-distribution CDF (regularised incomplete beta); no external stats library.
export function welchTTest(a, b) {
  const n1 = a.length;
  const n2 = b.length;
  if (n1 < 2 || n2 < 2) {
    return { applicable: false, note: 'need >= 2 iterations per sample for a t-test' };
  }
  const m1 = mean(a);
  const m2 = mean(b);
  const v1 = sampleVariance(a);
  const v2 = sampleVariance(b);
  if (v1 === 0 && v2 === 0) {
    return { applicable: false, note: 'zero variance in both samples; t-test undefined' };
  }
  if (m1 < TIMER_RESOLUTION_MS && m2 < TIMER_RESOLUTION_MS) {
    return { applicable: false, note: 'both means below ~5µs timer resolution; timing too coarse to test' };
  }
  const se2 = v1 / n1 + v2 / n2;
  if (se2 === 0) {
    return { applicable: false, note: 'zero pooled standard error; t-test undefined' };
  }
  const t = (m1 - m2) / Math.sqrt(se2);
  // Welch–Satterthwaite degrees of freedom.
  const df = (se2 * se2) /
    ((v1 / n1) * (v1 / n1) / (n1 - 1) + (v2 / n2) * (v2 / n2) / (n2 - 1));
  const p = tTestPValue(t, df);
  return {
    applicable: true,
    t,
    df,
    p,
    significant: p < 0.05,
    note: "Welch's t-test; two-tailed p from the Student-t CDF (regularised incomplete beta), assumes ~normal samples",
  };
}

// Two-tailed p-value from Student's t via the regularised incomplete beta:
// P(|T| > |t|) = I_x(df/2, 1/2) with x = df / (df + t^2). Exported so it can be checked
// against t-table values directly from (t, df), independent of any sample data.
export function tTestPValue(t, df) {
  const x = df / (df + t * t);
  return regularizedIncompleteBeta(df / 2, 0.5, x);
}

// Log-gamma (Lanczos), used by the incomplete-beta normalisation.
function logGamma(x) {
  const c = [
    76.18009172947146, -86.50532032941677, 24.01409824083091,
    -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5,
  ];
  let y = x;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) {
    y += 1;
    ser += c[j] / y;
  }
  return -tmp + Math.log(2.5066282746310005 * ser / x);
}

// Regularised incomplete beta I_x(a,b) via the continued fraction (Numerical Recipes betai/betacf).
function regularizedIncompleteBeta(a, b, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)
  );
  if (x < (a + 1) / (a + b + 2)) {
    return front * betaContinuedFraction(a, b, x) / a;
  }
  return 1 - front * betaContinuedFraction(b, a, 1 - x) / b;
}

function betaContinuedFraction(a, b, x) {
  const MAXIT = 200;
  const EPS = 3e-12;
  const FPMIN = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - qab * x / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}
