// Fibonacci. Integer input n; results use integers (C++ side: int32_t).
// Benchmark n stays within int32 exact range (JS doubles stay exact well
// beyond that), so int32_t keeps both sides matched without overflow.
// Recursive version is the deliberate stress case; iterative is the control.

export function fibRecursive(n) {
  if (n < 2) return n;
  return fibRecursive(n - 1) + fibRecursive(n - 2);
}

export function fibIterative(n) {
  if (n < 2) return n;
  let prev = 0;
  let curr = 1;
  for (let i = 2; i <= n; i++) {
    const next = prev + curr;
    prev = curr;
    curr = next;
  }
  return curr;
}
