// Every function here mirrors its JavaScript twin exactly
// Same algorithm, same structure, same complexity
#include <cstdint>
#include <vector>
#include <emscripten.h>

// Sorting
static void swap(int32_t* a, int i, int j) {
  int32_t tmp = a[i];
  a[i] = a[j];
  a[j] = tmp;
}

static int partition(int32_t* a, int low, int high) {
  int mid = low + ((high - low) >> 1);
  if (a[mid] < a[low]) swap(a, low, mid);
  if (a[high] < a[low]) swap(a, low, high);
  if (a[high] < a[mid]) swap(a, mid, high);
  swap(a, mid, high);
  int32_t pivot = a[high];
  int i = low;
  for (int j = low; j < high; j++) {
    if (a[j] < pivot) {
      swap(a, i, j);
      i++;
    }
  }
  swap(a, i, high);
  return i;
}

static void quickSortRange(int32_t* a, int low, int high) {
  while (low < high) {
    int p = partition(a, low, high);
    if (p - low < high - p) {
      quickSortRange(a, low, p - 1);
      low = p + 1;
    } else {
      quickSortRange(a, p + 1, high);
      high = p - 1;
    }
  }
}

static void merge(int32_t* a, int32_t* tmp, int lo, int mid, int hi) {
  int i = lo;
  int j = mid;
  int k = lo;
  while (i < mid && j < hi) {
    if (a[i] <= a[j]) tmp[k++] = a[i++];
    else tmp[k++] = a[j++];
  }
  while (i < mid) tmp[k++] = a[i++];
  while (j < hi) tmp[k++] = a[j++];
  for (int t = lo; t < hi; t++) a[t] = tmp[t];
}

static void mergeSortRange(int32_t* a, int32_t* tmp, int lo, int hi) {
  int len = hi - lo;
  if (len <= 1) return;
  int mid = lo + len / 2;
  mergeSortRange(a, tmp, lo, mid);
  mergeSortRange(a, tmp, mid, hi);
  merge(a, tmp, lo, mid, hi);
}

extern "C" {

EMSCRIPTEN_KEEPALIVE
void quickSortWasm(int32_t* a, int n) {
  quickSortRange(a, 0, n - 1);
}

EMSCRIPTEN_KEEPALIVE
void mergeSortWasm(int32_t* a, int n) {
  if (n <= 1) return;
  std::vector<int32_t> tmp(n);
  mergeSortRange(a, tmp.data(), 0, n);
}

// Matrix multiplication
EMSCRIPTEN_KEEPALIVE
void multiplyWasm(double* a, double* b, double* out, int n) {
  for (int i = 0; i < n; i++) {
    for (int j = 0; j < n; j++) {
      double sum = 0;
      for (int k = 0; k < n; k++) {
        sum += a[i * n + k] * b[k * n + j];
      }
      out[i * n + j] = sum;
    }
  }
}

// Fibonacci
EMSCRIPTEN_KEEPALIVE
int32_t fibRecursiveWasm(int32_t n) {
  if (n < 2) return n;
  return fibRecursiveWasm(n - 1) + fibRecursiveWasm(n - 2);
}

// Iterative fibonacci
EMSCRIPTEN_KEEPALIVE
int32_t fibIterativeWasm(int32_t n) {
  if (n < 2) return n;
  int32_t prev = 0;
  int32_t curr = 1;
  for (int32_t i = 2; i <= n; i++) {
    int32_t next = prev + curr;
    prev = curr;
    curr = next;
  }
  return curr;
}

// Search
// Return the index of target, or -1 if absent
EMSCRIPTEN_KEEPALIVE
int32_t linearSearchWasm(int32_t* a, int n, int32_t target) {
  for (int i = 0; i < n; i++) {
    if (a[i] == target) return i;
  }
  return -1;
}

EMSCRIPTEN_KEEPALIVE
int32_t binarySearchWasm(int32_t* a, int n, int32_t target) {
  int low = 0;
  int high = n - 1;
  while (low <= high) {
    int mid = low + (high - low) / 2;
    if (a[mid] == target) return mid;
    if (a[mid] < target) low = mid + 1;
    else high = mid - 1;
  }
  return -1;
}

}
