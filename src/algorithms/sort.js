// Sorting algorithms
export function quickSort(arr) {
  // Copy first so the original stays untouched between runs.
  const a = arr.slice();
  quickSortRange(a, 0, a.length - 1);
  return a;
}

function quickSortRange(a, low, high) {
  while (low < high) {
    const p = partition(a, low, high);
    if (p - low < high - p) {
      quickSortRange(a, low, p - 1);
      low = p + 1;
    } else {
      quickSortRange(a, p + 1, high);
      high = p - 1;
    }
  }
}

function partition(a, low, high) {
  const mid = low + ((high - low) >> 1);
  if (a[mid] < a[low]) swap(a, low, mid);
  if (a[high] < a[low]) swap(a, low, high);
  if (a[high] < a[mid]) swap(a, mid, high);
  swap(a, mid, high);
  const pivot = a[high];
  let i = low;
  for (let j = low; j < high; j++) {
    if (a[j] < pivot) {
      swap(a, i, j);
      i++;
    }
  }
  swap(a, i, high);
  return i;
}

function swap(a, i, j) {
  const tmp = a[i];
  a[i] = a[j];
  a[j] = tmp;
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
