#!/usr/bin/env bash
#
# Build src/wasm/algorithms.cpp -> algorithms.mjs + algorithms.wasm.
#
# PREREQUISITES
#   - Docker installed and running.
#   - The official Emscripten image pulled:  docker pull emscripten/emsdk
# No local Emscripten install is needed; the compile runs inside the image.
#
# WHY THESE FLAGS
#   -s MODULARIZE=1 -s EXPORT_ES6=1  : this project's package.json is
#       "type": "module", so the default CommonJS (require) glue fails under
#       Node ESM. We emit an ES6 module (.mjs) instead — it works in both Node
#       ESM and the browser.
#   -s ENVIRONMENT=web,node          : locate/load the .wasm under both runtimes.
#   -s ALLOW_MEMORY_GROWTH=1         : large tiers may need more heap than the
#       default; growth keeps the module from OOMing.
#   -ffp-contract=off                : forbid fused multiply-add contraction so
#       the matrix `sum += a*b` rounds bit-for-bit like the JS `sum += a*b`.
#       This is a fairness/parity guard, not an optimisation choice.
#   -O3                              : release optimisation (applied to BOTH
#       sides' spirit — JS is JIT-optimised, so WASM gets its normal opt too).
#   EXPORTED_FUNCTIONS / RUNTIME     : expose the seven algorithms plus
#       malloc/free and the HEAP views the loader uses to marshal arrays.
#
# Re-runnable: safe to run repeatedly; it overwrites the two generated files.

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
