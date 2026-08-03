#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
cd "$REPO_ROOT"

docker run --rm -v "$REPO_ROOT":/src -w /src emscripten/emsdk emcc \
  src/wasm/algorithms.cpp \
  -O3 \
  -ffp-contract=off \
  -s MODULARIZE=1 \
  -s EXPORT_ES6=1 \
  -s ENVIRONMENT=web,node \
  -s ALLOW_MEMORY_GROWTH=1 \
  -s EXPORTED_FUNCTIONS='["_quickSortWasm","_mergeSortWasm","_multiplyWasm","_fibRecursiveWasm","_fibIterativeWasm","_linearSearchWasm","_binarySearchWasm","_malloc","_free"]' \
  -s EXPORTED_RUNTIME_METHODS='["HEAP32","HEAPF64"]' \
  -o src/wasm/algorithms.mjs

echo "built: src/wasm/algorithms.mjs + src/wasm/algorithms.wasm"
