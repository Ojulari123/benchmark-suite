// Search algorithms over integer arrays (C++ side: int32_t).
// Both return the index of target, or -1 if not found.

export function linearSearch(arr, target) {
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] === target) return i;
  }
  return -1;
}

// Binary search assumes arr is sorted ascending.
export function binarySearch(arr, target) {
  let low = 0;
  let high = arr.length - 1;
  while (low <= high) {
    // C++ mirror must use low + (high - low) / 2 to avoid int overflow.
    const mid = Math.floor((low + high) / 2);
    if (arr[mid] === target) return mid;
    if (arr[mid] < target) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return -1;
}
