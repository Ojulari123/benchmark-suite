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

**Status: not yet completed. Do not submit this table as evidence until the runs below are actually done.**

An earlier version of this file recorded all three browsers as passing. That record was not backed by
evidence: no export files exist in the repository, and Firefox is not installed on the development machine.
It has been replaced with the state below. Fill in a row only after running that browser yourself and keeping
the exported JSON.

| Browser | Engine | Ran OK | Evidence | Export file |
|---------|--------|--------|----------|-------------|
| Chrome (Google Chrome, standalone) | V8 | not yet run | none | none |
| Firefox | SpiderMonkey | not yet run | not installed on the development machine | none |
| Edge | Chromium/V8 | not yet run | installed, not yet exercised | none |

### What has actually been verified

| Check | Environment | Result |
|-------|-------------|--------|
| All 7 algorithms at all 3 tiers run through the UI | embedded Chromium (`Chrome/148.0.7778.280`, reported as `Claude/1.37937.3`) | 21 of 21 completed |
| Charts and results table render; export is well-formed JSON | same | pass |
| Memory reported as unavailable when `performance.memory` is absent | same, with `performance.memory` overridden to `undefined` to simulate Firefox | pass: table reads "unavailable in this browser", export records `available: false` |
| `environment.backgrounded` reads false on a visible tab | same, with `document.hidden` overridden to false | pass, and the flag is not sticky |
| Full algorithm and statistics suite | Node v22.19.0 (V8 12.4) | 382 assertions pass |

The simulated Firefox check exercises the same code branch Firefox will take, but it is a simulation on V8, not
a SpiderMonkey run. It does not substitute for the real thing: SpiderMonkey has a different JIT, different
`performance.now()` clamping, and different WebAssembly tiering, all of which affect timings.

### To complete this properly

Install Firefox, then for each of Chrome, Firefox and Edge:

1. Serve the app: `node tools/serve.mjs 8124`
2. Open `http://localhost:8124`, keep the tab focused for the whole run.
3. Use identical settings in all three: quickSort, medium, seed 42, 20 iterations.
4. Run in "Run Both" mode.
5. Confirm charts and table render, and note whether memory shows a figure (Chrome/Edge) or unavailable (Firefox).
6. Export the JSON, check `userAgent` matches the browser and `backgrounded` is `false`.
7. Commit the export under `docs/data/` and fill in the row above with its filename.

Discard any run whose export shows `backgrounded: true`.
