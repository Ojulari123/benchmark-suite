// Naive square matrix multiplication (triple loop, O(n^3)).
// Values are doubles here so the C++ side can use `double` and match.

export function multiply(a, b) {
  const n = a.length;
  const result = [];
  for (let i = 0; i < n; i++) {
    const row = new Array(n).fill(0);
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
