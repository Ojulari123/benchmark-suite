// Reproducible, identical input generation (Part B).
//
// Fairness foundation: the SAME (algorithm, tier, seed) must produce a
// byte-identical input every call, on any machine, and that exact input is
// handed to BOTH the JavaScript and (later) the WebAssembly implementation in
// a comparison. If the two sides ever saw different inputs the comparison
// would be meaningless, so all randomness flows through one seeded PRNG.
// Generation is always called BEFORE timing — it never runs inside a timed
// region.

// mulberry32: a small, fast, well-known seeded PRNG. Given the same 32-bit
// seed it yields the exact same float sequence in [0, 1) everywhere, which is
// what makes a run reproducible later. Exported so callers can seed their own
// draws if needed.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Input-size tiers. Documented per family because the families scale
// differently:
//   - sort/search operate on 1-D arrays, so element count is the size knob.
//     Sizes are the Test plan's stated array sizes.
//   - matrix cost grows as dimension^3 and its input as dimension^2, so it
//     gets its OWN smaller dimension tiers rather than reusing the array
//     element counts (a 100000x100000 matrix is neither feasible nor fair to
//     line up against a 100000-element array).
//   - fibonacci recursive is exponential (~1.6^n calls), so its tiers stay
//     small or the stress case never returns. The iterative control could take
//     far larger n, but both share one n per comparison for fairness, so the
//     shared n is kept in the recursive-safe range.
const TIERS = {
  sort: { small: 1000, medium: 10000, large: 100000 },
  search: { small: 1000, medium: 10000, large: 100000 },
  matrix: { small: 64, medium: 128, large: 256 },
  fibonacci: { small: 20, medium: 30, large: 35 },
};

// Integer value range for generated arrays. Kept well inside int32 so the
// C++/WASM side can hold the same values in int32_t without overflow.
const VALUE_RANGE = 1_000_000;

// Deterministically build the input for a family at a tier from a seed.
//   sort   -> integer array of the tier size.
//   search -> { array, sorted, target }; target is drawn so it sometimes hits
//             and sometimes misses depending on the seed (see below).
//   matrix -> { a, b } two dimension x dimension matrices of doubles.
//   fibonacci -> an integer n (tier-only; see note).
export function generateInput(algorithm, tier, seed) {
  const sizes = TIERS[algorithm];
  if (!sizes) throw new Error('unknown algorithm family: ' + algorithm);
  const size = sizes[tier];
  if (size === undefined) throw new Error('unknown tier: ' + tier);

  const rng = mulberry32(seed);
  switch (algorithm) {
    case 'sort':
      return intArray(rng, size);
    case 'search':
      return searchInput(rng, size);
    case 'matrix':
      return matrixInput(rng, size);
    case 'fibonacci':
      // n is fixed by the tier. There is nothing to randomise in a single
      // integer, so the seed has no effect here — this is the honest
      // behaviour, not a bug. Callers that assert "different seed differs"
      // must exempt fibonacci.
      return size;
    default:
      throw new Error('unhandled algorithm family: ' + algorithm);
  }
}

function intArray(rng, size) {
  const a = new Array(size);
  for (let i = 0; i < size; i++) {
    a[i] = Math.floor(rng() * VALUE_RANGE);
  }
  return a;
}

function searchInput(rng, size) {
  const array = intArray(rng, size);
  // Sorted copy for binary search. This built-in sort is INPUT PREP only, not
  // a benchmarked algorithm — both the JS and WASM binary search receive the
  // identical sorted array, so no unfair built-in-vs-handwritten comparison is
  // introduced here.
  const sorted = array.slice().sort((x, y) => x - y);
  // Coin from the same stream decides hit vs miss, so both cases appear across
  // seeds while staying fully deterministic for any single seed.
  const hit = rng() < 0.5;
  let target;
  if (hit && size > 0) {
    target = sorted[Math.floor(rng() * size)];
  } else {
    // All generated values are >= 0, so -1 is a guaranteed miss.
    target = -1;
  }
  return { array, sorted, target };
}

function matrixInput(rng, dimension) {
  return { a: doubleMatrix(rng, dimension), b: doubleMatrix(rng, dimension) };
}

function doubleMatrix(rng, dimension) {
  const m = new Array(dimension);
  for (let i = 0; i < dimension; i++) {
    const row = new Array(dimension);
    for (let j = 0; j < dimension; j++) {
      row[j] = rng() * 100;
    }
    m[i] = row;
  }
  return m;
}
