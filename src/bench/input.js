// Mulberry32 is a small, fast, well-known seeded PRNG that yields the exact same float sequence in [0, 1) everywhere
// Exported so callers can seed their own draws if needed
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TIERS = {
  sort: { small: 1000, medium: 10000, large: 100000 },
  search: { small: 1000, medium: 10000, large: 100000 },
  matrix: { small: 64, medium: 128, large: 256 },
  fibonacci: { small: 20, medium: 30, large: 35 },
};

const VALUE_RANGE = 1_000_000;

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
  const sorted = array.slice().sort((x, y) => x - y);
  const hit = rng() < 0.5;
  let target;
  if (hit && size > 0) {
    target = sorted[Math.floor(rng() * size)];
  } else {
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
