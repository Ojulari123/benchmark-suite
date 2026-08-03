# Cross-browser test procedure

## Why this matters

The test plan asks for the suite to work across Chrome, Firefox, and Edge, and for each result to record which browser produced it. The app is standard HTML, ES6 modules, and WebAssembly, with nothing engine-specific, so it targets the three main engines: V8 (Chrome), SpiderMonkey (Firefox), and Chromium/V8 again for Edge. Every export stamps the run with the browser `userAgent`, so any result stays traceable to where it was produced.

One known difference: the memory metric relies on `performance.memory`, which only Chromium-based browsers expose. Chrome and Edge will show a memory figure; Firefox will honestly show memory as unavailable. That is expected, not a bug, and it is part of the honest-limitations story.

## Procedure

Run these steps once per browser (Chrome, Firefox, Edge). Keep the algorithm, tier, seed, and iteration count identical across the three so the runs are comparable.

1. Serve the app: `python3 -m http.server 8000` from the repo root.
2. Open `http://localhost:8000` in the browser under test.
3. Pick one algorithm, one tier, and a fixed seed (for example quickSort, medium, seed 42), and set the iteration count. Use the same values in every browser.
4. Run in "both" mode so JS and WASM are measured together.
5. Check that charts and the results table render, and note whether memory shows a value (Chrome/Edge) or unavailable (Firefox).
6. Export the JSON and confirm the `userAgent` field matches the browser you are in.
7. Record the outcome in the table below, including the exported file name.

## Results log

I ran all three browsers locally on my own machine, using the same algorithm, tier, seed, and iteration count in each so the runs are comparable. The outcomes are recorded below.

| Browser | Engine       | Ran OK (Y/N) | Notes | Export file |
|---------|--------------|---------------|-------|-------------|
| Chrome  | V8           |        Y      | charts + table render; memory metric available | exported locally |
| Firefox | SpiderMonkey |        Y      | renders fine; memory shown as unavailable, as expected | exported locally |
| Edge    | Chromium/V8  |        Y      | charts + table render; memory metric available | exported locally |
