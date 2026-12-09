# data

Committed benchmark exports, kept as evidence rather than as inputs. Nothing in the app reads this folder;
the app generates every chart live from the run you just executed.

Two kinds of file belong here:

- **Browser exports** produced by the Export JSON button. These are the evidence for the cross-browser and
  results chapters, because each one carries its own `userAgent`, seed, iteration count and full raw
  per-iteration timings. Commit one per browser. Check `environment.backgrounded` is `false` before trusting
  any of them.
- **Headless reference runs** produced by `node tools/sweep.mjs --json=data/<name>.json`. Useful because Node cannot be
  throttled by tab visibility, so these are a clean baseline. They are not browser measurements and must not
  be reported as if they were; each file says so in `environment.note`.

## Current contents

| File | Source | Environment | Use |
|------|--------|-------------|-----|
| `chrome/*.json` (14) | Export JSON button | Chrome 159.0.8154.59, Apple M5 | Browser results, all 7 algorithms, medium and large tiers, seed 42, 20 iterations |
| `edge/*.json` (14) | Export JSON button | Edge 158.0.4370.61, Apple M5 | Same configuration as above |
| `firefox/*.json` (14) | Export JSON button | Firefox 161.0.1, Apple M5 | Same configuration as above; memory recorded as unavailable |
| `node-sweep-seed42.json` | `tools/sweep.mjs` | Node v22.19.0, V8 12.4, Apple M5 | Unthrottled reference numbers for all 7 algorithms at all 3 tiers, seed 42, 20 iterations |

Every browser export records `environment.backgrounded: false`. A summary table of the speedups is in
`CROSS-BROWSER.md`.
