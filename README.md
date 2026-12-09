# JavaScript vs WebAssembly Benchmarking Suite

## What it is

A browser tool that runs the same CPU-intensive algorithms two ways, once in pure JavaScript and once in C++ compiled to WebAssembly, on identical seeded input, and compares them. It captures execution time as the primary metric alongside memory, responsiveness, and CPU load where the browser allows it.

The research question behind it: does WebAssembly meaningfully improve computational performance over pure JavaScript in the browser?

## Stack

- Plain HTML/CSS and ES6 modules. No framework, so the UI layer does not interfere with the responsiveness measurement.
- Chart.js via CDN, pinned to 4.4.7.
- C++ compiled to WebAssembly with Emscripten.
- Node (test suites only, not the measurement).

## Repo layout

```
index.html                 UI entry point
src/algorithms/            JavaScript implementations
  sort.js                  quickSort, mergeSort
  matrix.js                naive square matrix multiply
  fibonacci.js             recursive + iterative
  search.js                linear + binary
src/wasm/
  algorithms.cpp           C++ twins of the JS algorithms
  build.sh                 Emscripten build (runs emcc in Docker)
  algorithms.mjs           prebuilt Emscripten glue (committed)
  algorithms.wasm          prebuilt module (committed)
  index.js                 loader + fair-timing marshalling
src/bench/
  input.js                 seeded input generators
  runner.js                measurement engine
  stats.js                 summary statistics
src/app/main.js            UI wiring
tests/
  functional.js            correctness of each algorithm
  bench.test.js            measurement engine
  stats.test.js            statistics
  parity.test.js           JS vs WASM output equality
```

## Setup

- Node 18 or newer for the tests.
- Any modern browser (Chrome, Firefox, or Edge) to run the app.
- Only needed if you want to rebuild the WASM: Docker, plus the Emscripten image (`docker pull emscripten/emsdk`).

## Build the WASM (optional)

The compiled `algorithms.mjs` and `algorithms.wasm` are committed, so the app runs as-is and you can skip this.

To rebuild:

```bash
bash src/wasm/build.sh
```

That runs `emcc` inside the `emscripten/emsdk` Docker image and regenerates `src/wasm/algorithms.mjs` and `src/wasm/algorithms.wasm`. You do not need a local Emscripten install; Docker supplies the toolchain.

## Run

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

It has to be served over HTTP. Opening `index.html` directly as a `file://` URL does not work, because browsers block ES-module imports from the file protocol.

## What the charts show

Six charts, all drawn from the same run data as the tables so nothing is presented twice with different numbers.

- **Mean execution time** — the headline bar comparison for the current configuration.
- **Per-iteration timings** — every recorded iteration, so the spread behind the mean is visible rather than averaged away.
- **Timing spread** — the min/mean/median/max rows of the results table as a range chart: the bar spans min to max, with the mean and median marked on it.
- **Run-to-run repeatability** — each repeat run's mean against the mean of means, so a stable configuration reads as a flat line. Only shown when Repeat runs is above 1.
- **Stress sweep, mean time vs tier** — how each implementation scales across small/medium/large.
- **Stress sweep, speedup vs tier** — the sweep table's speedup column, with a dashed line at 1x so it is obvious at which tiers WebAssembly actually wins.

## Tests

```bash
npm test
```

Local development server (sends `no-store`, so ES module edits are picked up on reload):

```bash
node tools/serve.mjs 8124
```

This runs all five suites in order: functional (75), bench (39), stats (21), parity (85), and coverage matrix (155), for 375 assertions in total.

Two of them matter most. **Parity** proves the WASM output is identical to the JS output before any timing is trusted. **Coverage matrix** (`tests/matrix.test.js`) drives every one of the seven algorithms at every one of the three tiers, both through the raw functions and through the benchmark engine, using the same algorithm registry the UI imports rather than a parallel copy. It also checks each JS result against an independent oracle (so JS and WASM cannot both be wrong the same way), covers iteration counts from 1 to 47, warm-up counts from 0 to 7, and asserts that invalid configurations throw instead of being silently coerced.

## Headless sweep runner

For collecting data without a browser, or when you need numbers that cannot be affected by tab throttling:

```bash
node tools/sweep.mjs --algorithm=all --iterations=20 --seed=42 --json=data/sweep.json
```

It uses the same algorithm registry, the same seeded input generator, the same benchmark engine and the same
WebAssembly module as the app, so the only difference is the host. Node is not a substitute for the browser
runs the study reports; it is for unthrottled reference numbers and for re-checking a configuration quickly.
`--algorithm` takes a key (`quickSort`, `mergeSort`, `matrix`, `fibRecursive`, `fibIterative`, `linearSearch`,
`binarySearch`) or `all`.

A reference run is committed at `data/node-sweep-seed42.json`; see `data/README.md` for what belongs in that folder.

## Withheld ratios

Speedup and percentage difference are ratios, so a single near-zero mean makes them meaningless. Where either
mean falls below the ~5 µs timer floor, the app and the sweep runner print `withheld` with the reason instead
of a number. This affects iterative Fibonacci at all tiers, binary search at all tiers, and linear search at
the small tier. The Welch t-test has its own, weaker condition (it needs *both* means below the floor before
declining), so you will sometimes see a valid p-value beside a withheld speedup. That combination is correct:
the test can tell that two distributions differ while the ratio between them stays unmeasurable.

For those algorithms, raise the iteration count (300 iterations, 50 warm-up runs works) or use a larger input.

## Reproduce a benchmark

In the UI you pick an algorithm, an input size (small/medium/large), an iteration count, and a seed. Input generation uses a Mulberry32 seeded PRNG, so a given seed produces byte-identical input on any machine, and that same input object is fed to both the JS and the WASM version.

Defaults: seed 42, 20 iterations, 3 warm-up runs discarded.

Every export is a JSON record that includes the browser (`userAgent`), the seed, the tier, the iteration count, the summary statistics, and the full raw per-iteration timings. Keep the tab focused while a benchmark runs: browsers throttle timers in a background tab, so any run that spent time hidden is flagged in the status line and recorded as `environment.backgrounded: true` so it can be discarded. That is enough to reproduce and trace any run. To check run-to-run consistency, set Repeat runs above 1, or just re-run the same configuration and compare.

Input tiers:

| Family | small | medium | large |
|--------|------:|-------:|------:|
| sort / search | 1,000 | 10,000 | 100,000 |
| matrix (n x n) | 64 | 128 | 256 |
| fibonacci (n) | 20 | 30 | 35 |

Matrix uses smaller tiers on purpose because its work grows with the cube of n, so element counts on the array scale would not finish.

## Metrics and honest limitations

- **Execution time** is the real, primary metric, taken from `performance.now()` around the algorithm only.
- **Memory** is only exposed by Chromium browsers, through `performance.memory`. It is approximate and affected by garbage collection, so the reported heap delta can even come out negative. On Firefox it is reported as unavailable rather than estimated. The figure is the JS heap only — `performance.memory` does not include WebAssembly's linear memory — so it is not directly comparable between the JS and WASM sides.
- **CPU load** was on the test plan as an approximate figure to capture, but browsers give no per-process CPU API. The only thing I could actually compute is main-thread busy time, which is just the execution/blocking time under a different name, so presenting it as CPU load would be a misleading proxy. I chose to report CPU as unavailable on purpose — that is an accuracy decision, not a gap.
- **Responsiveness** is approximated as the total main-thread blocking time (the sum of the per-iteration durations) and labelled as an approximation.
- Benchmarks run on the main thread on purpose. There are no Web Workers, because the point is to make the blocking real and measurable. Moving the work off-thread would change the responsiveness measurement.
- Very fast cases, such as binary search on the small tier, can drop below the browser clock's resolution and read 0. That is reported as measured rather than replaced with an invented number.
- For WASM, the array marshalling (copying data into and out of the module heap) sits outside the timed region, so only the algorithm itself is timed. See `FAIRNESS.md` for the details.

## Development complexity and integration overhead

One of the project objectives is to weigh performance against the cost of adding WebAssembly, so here is the honest version. The WASM side needed a C++ toolchain (Emscripten, which I run through Docker to avoid a fragile local install), manual heap marshalling across the JS/WASM boundary for every array-based algorithm, and a parity test gate before I would trust any of its numbers. The JavaScript side was quicker to write, quicker to change, and needed none of that. Against that added cost, here is what the browser exports in `data/` show (how many times faster WebAssembly was, seed 42, 20 iterations, Chrome, Edge and Firefox):

- **Recursive Fibonacci:** about 3x at both medium and large, in all three browsers. This is the most consistent result.
- **MergeSort:** about 2.2x to 3.1x.
- **Matrix multiply:** about 1.9x to 2.8x at medium, dropping to about 1.2x at large in Chrome and Edge (2.3x in Firefox, where the JavaScript side is slower).
- **QuickSort:** about 2x to 4.5x at medium, but only 1.2x to 1.4x at large.
- **Search:** too fast to compare properly. Most runs finish below what the browser clock can measure.

So WebAssembly helps most on heavy, pure computation like recursion, and its lead often narrows at the largest input size. The full table is in `CROSS-BROWSER.md`.

Whether that trade is worth it depends on how hot the code path is; for a genuinely CPU-bound path it looks worth it, for glue code it would not be.
