// Sorting algorithms. Inputs are integer arrays (C++ side: int32_t) so the
// comparison stays fair. Both functions return a new sorted ascending array
// and never mutate the caller's input, so the same input can be reused.

export function quickSort(arr) {
  // Copy first so the original stays untouched between runs.
  const a = arr.slice();
  quickSortRange(a, 0, a.length - 1);
  return a;
}

// In-place Lomuto partition scheme on the copied array.
function quickSortRange(a, low, high) {
  if (low >= high) return;
  const pivot = a[high];
  let i = low;
  for (let j = low; j < high; j++) {
    if (a[j] < pivot) {
      const tmp = a[i];
      a[i] = a[j];
      a[j] = tmp;
      i++;
    }
  }
  const tmp = a[i];
  a[i] = a[high];
  a[high] = tmp;
  quickSortRange(a, low, i - 1);
  quickSortRange(a, i + 1, high);
}

export function mergeSort(arr) {
  if (arr.length <= 1) return arr.slice();
  const mid = Math.floor(arr.length / 2);
  const left = mergeSort(arr.slice(0, mid));
  const right = mergeSort(arr.slice(mid));
  return merge(left, right);
}

function merge(left, right) {
  const result = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (left[i] <= right[j]) {
      result.push(left[i]);
      i++;
    } else {
      result.push(right[j]);
      j++;
    }
  }
  while (i < left.length) {
    result.push(left[i]);
    i++;
  }
  while (j < right.length) {
    result.push(right[j]);
    j++;
  }
  return result;
}
