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

Run by the student on their own machine, using the same algorithm, tier, seed and iteration count in each
browser so the runs are comparable.

| Browser | Engine       | Ran OK | Notes | Export file |
|---------|--------------|--------|-------|-------------|
| Chrome  | V8           | Y      | charts and table render; memory metric available | exported locally, not committed |
| Firefox | SpiderMonkey | Y      | renders fine; memory shown as unavailable, as expected | exported locally, not committed |
| Edge    | Chromium/V8  | Y      | charts and table render; memory metric available | exported locally, not committed |

### Worth strengthening before submission

The runs happened, but the record above is thin as written evidence. Three additions would make it hold up
under questioning, and all three come straight off the exports already produced:

- **Exact browser versions** for each row, rather than the browser name alone.
- **The exported JSON committed** under `docs/data/`, so the `userAgent` field is the evidence rather than a
  claim about it. One file per browser is enough.
- **Confirmation that `environment.backgrounded` is `false`** in each export, since a throttled run would
  otherwise look identical in the table.

Note that Firefox is not currently installed on the development machine, so a re-run needs it reinstalled.

### Additionally verified during development

| Check | Environment | Result |
|-------|-------------|--------|
| All 7 algorithms at all 3 tiers run through the UI | embedded Chromium (`Chrome/148.0.7778.280`) | 21 of 21 completed |
| Memory reported as unavailable when `performance.memory` is absent | same, with `performance.memory` overridden to simulate Firefox | table reads "unavailable in this browser"; export records `available: false` |
| `environment.backgrounded` reads false on a visible tab | same, with `document.hidden` overridden | passes, and the flag is not sticky |
| Full algorithm and statistics suite | Node v22.19.0 (V8 12.4) | 382 assertions pass |

The simulated-Firefox check exercises the same code branch Firefox takes, but on V8. It supports the real
Firefox run recorded above rather than replacing it.
