# Cross-browser test procedure

## Why this matters

The test plan asks for the suite to work across Chrome, Firefox, and Edge, and for each result to record which browser produced it. The app is standard HTML, ES6 modules, and WebAssembly, with nothing engine-specific, so it targets the three main engines: V8 (Chrome), SpiderMonkey (Firefox), and Chromium/V8 again for Edge. Every export stamps the run with the browser `userAgent`, so any result stays traceable to where it was produced.

One known difference: the memory metric relies on `performance.memory`, which only Chromium-based browsers expose. Chrome and Edge will show a memory figure; Firefox will honestly show memory as unavailable. That is expected, not a bug, and it is part of the honest-limitations story.

## Procedure

Run these steps once per browser (Chrome, Firefox, Edge). Keep the algorithm, tier, seed, and iteration count identical across the three so the runs are comparable.

1. Serve the app: `node tools/serve.mjs 8124` from the repo root.
2. Open `http://localhost:8124` in the browser under test.
3. Pick one algorithm, one tier, and a fixed seed (for example quickSort, medium, seed 42), and set the iteration count. Use the same values in every browser.
4. Run in "both" mode so JS and WASM are measured together.
5. Check that charts and the results table render, and note whether memory shows a value (Chrome/Edge) or unavailable (Firefox).
6. Export the JSON and confirm the `userAgent` field matches the browser you are in.
7. Record the outcome in the table below, including the exported file name.

## Results log

Recorded on the development machine (Apple M5, macOS) on 2026-12-08. Each browser ran all seven algorithms at
the large tier in "both" mode with seed 42 and 20 iterations, and every run was saved with the Export JSON
button. The runs were driven through each browser's remote-control interface (DevTools protocol for Chrome and
Edge, WebDriver BiDi for Firefox) so the same steps ran in the same order everywhere, in a normal visible window
with a fresh profile and no extra flags. All 21 exports record `environment.backgrounded: false`.

| Browser | Version | Engine | Ran OK | Notes | Export files |
|---------|---------|--------|--------|-------|--------------|
| Chrome  | 159.0.8154.59 | V8 | Y | charts and table render; memory metric available | `data/chrome/` (7 files) |
| Firefox | 161.0.1 | SpiderMonkey | Y | renders fine; memory shown as unavailable, as expected | `data/firefox/` (7 files) |
| Edge    | 158.0.4370.61 | Chromium/V8 | Y | charts and table render; memory metric available | `data/edge/` (7 files) |

Speedup (JS mean / WASM mean) at the large tier, taken straight from those exports:

| Algorithm | Chrome | Edge | Firefox |
|-----------|-------:|-----:|--------:|
| Fibonacci (recursive) | 3.14x | 3.24x | 3.45x |
| MergeSort | 2.71x | 2.42x | 2.21x |
| Matrix multiply | 1.21x | 1.23x | 2.29x |
| QuickSort | 1.22x | 1.28x | 1.37x |
| Linear search | 1.50x | 1.67x | 1.00x |
| Fibonacci (iterative) | below timer | below timer | below timer |
| Binary search | below timer | below timer | below timer |

"Below timer" means both means fall under the browser clock's resolution, so no ratio is reported. The two V8
browsers agree closely with each other; Firefox differs most on matrix multiply, where its JavaScript side is
slower rather than its WebAssembly side being faster.

### Additionally verified during development

| Check | Environment | Result |
|-------|-------------|--------|
| All 7 algorithms at all 3 tiers run through the UI | embedded Chromium (`Chrome/148.0.7778.280`) | 21 of 21 completed |
| Memory reported as unavailable when `performance.memory` is absent | same, with `performance.memory` overridden to simulate Firefox | table reads "unavailable in this browser"; export records `available: false` |
| `environment.backgrounded` reads false on a visible tab | same, with `document.hidden` overridden | passes, and the flag is not sticky |
| Full algorithm and statistics suite | Node v22.19.0 (V8 12.4) | 382 assertions pass |

The simulated-Firefox check exercises the same code branch Firefox takes, but on V8. It supports the real
Firefox run recorded above rather than replacing it.
