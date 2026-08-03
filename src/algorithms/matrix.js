// Naive square matrix multiplication. Optional `out` lets the benchmark pre-allocate the
// result so allocation sits outside the timed region, matching how the WASM side pre-allocates.
export function multiply(a, b, out) {
  const n = a.length;
  const result = out || [];
  for (let i = 0; i < n; i++) {
    const row = out ? out[i] : new Array(n);
    for (let j = 0; j < n; j++) {
      let sum = 0;
      for (let k = 0; k < n; k++) {
        sum += a[i][k] * b[k][j];
      }
      row[j] = sum;
    }
    result[i] = row;
  }
  return result;
}
