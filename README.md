# JavaScript vs WebAssembly Benchmarking Suite

A browser tool that runs the same algorithms twice, once in plain JavaScript and once in C++ compiled to
WebAssembly, gives both versions exactly the same input, and times them against each other.

It answers one question: **does WebAssembly make heavy computation meaningfully faster in the browser?**

## The short answer

For heavy, pure computation, yes. The lead usually narrows as the input gets bigger, and for very fast
operations the difference is too small for a browser to measure.

How many times faster WebAssembly was, across Chrome, Edge and Firefox (seed 42, 20 iterations):

| Algorithm | Medium input | Large input |
|-----------|--------------|-------------|
| Recursive Fibonacci | 3.0x to 3.8x | 3.1x to 3.5x |
| MergeSort | 2.7x to 3.1x | 2.2x to 2.7x |
| Matrix multiply | 1.9x to 2.8x | 1.2x in Chrome and Edge, 2.3x in Firefox |
| QuickSort | 2.2x to 4.5x | 1.2x to 1.4x |
| Linear search | about 1x, or too fast to time | 1.0x to 1.7x |
| Binary search, iterative Fibonacci | too fast to time | too fast to time |

Recursive Fibonacci is the clearest result: about 3x in every browser at both sizes. Each figure comes from one
run per browser, so small gaps between browsers are noise. The raw results are in `data/`, and the per-browser
breakdown is in [`CROSS-BROWSER.md`](CROSS-BROWSER.md).

## Quick start

You need Node 18 or newer and a modern browser.

```bash
node tools/serve.mjs 8124
```

Then open `http://localhost:8124`. The app has to be served like this. Opening `index.html` straight from the
file system won't work, because browsers refuse to load JavaScript modules from `file://`.

To run the tests:

```bash
npm test
```

The WebAssembly module is already built and committed, so there is nothing to compile before running.

## Using the app

1. Pick an **algorithm** and an **input size**.
2. Set the number of **iterations** (20 by default).
3. Click **Run Both** to time JavaScript and WebAssembly on the same input. Run JavaScript and Run WebAssembly
   time one side on its own.
4. Read the charts and results table, then click **Export JSON** to save the run.

Keep the tab in front while a benchmark runs. Browsers slow down timers in background tabs, so a run that spent
time hidden is flagged on screen and in the export, and should be thrown away.

### The settings

- **Input size** sets how much data the algorithm works through. Small runs almost instantly; large is where the
  differences show.
- **Iterations** is how many timed runs make up one benchmark. One run on its own is noisy, so the app averages
  many. The first 3 runs are discarded as warm-up, because both engines need a few runs to reach full speed.
- **Seed** fixes the random test data. The same seed gives the same input on any machine, which is what makes
  a run fair and repeatable.
- **Repeat runs** reruns the whole benchmark several times, to check you get the same answer each time.
- **Run stress sweep** runs the chosen algorithm at all three sizes and charts how each side scales.

| Algorithm family | Small | Medium | Large |
|------------------|------:|-------:|------:|
| Sorting and searching (items) | 1,000 | 10,000 | 100,000 |
| Matrix multiply (n x n) | 64 | 128 | 256 |
| Fibonacci (n) | 20 | 30 | 35 |

Matrix sizes are smaller on purpose. Its work grows with the cube of n, so the array sizes would never finish.

### The charts

- **Mean execution time**: one bar per version. The shorter bar is the faster one.
- **Per-iteration timings**: every timed run in order, so you can see how steady each version is and spot the
  JavaScript warm-up, where the first runs are slower.
- **Timing spread**: the fastest, slowest, mean and median run for each version on one bar.
- **Run-to-run repeatability**: each repeat's average. A flat line means the result holds up. Only shown when
  Repeat runs is above 1.
- **Stress sweep, time vs size** and **speedup vs size**: how each version scales, with a line at 1x so you can
  see where WebAssembly actually wins.

## Reproducing a run

Every export records the browser, the seed, the input size, the iteration count, every individual timing and
the summary statistics. To reproduce a run, use the same settings in the same browser, and check the export
shows `environment.backgrounded: false`.

## What it measures, and what it can't

- **Execution time** is the main result. Only the algorithm itself is timed. For WebAssembly, copying the data
  in and out of its memory happens outside the timed part, so it isn't penalised for that.
- **Memory** is only available in Chrome and Edge. It is a rough figure that garbage collection can push
  around, even below zero, and it covers JavaScript's memory only, so it isn't a fair comparison with the
  WebAssembly side. Firefox shows it as unavailable.
- **CPU load** isn't something browsers let you read. The test plan asked for an approximate figure, but the
  only thing available would be execution time under another name, so it is reported as unavailable on purpose
  rather than as a misleading number.
- **Responsiveness** is estimated as the total time the page was blocked during a run.
- Everything runs on the page's main thread on purpose. Moving it to a background thread would hide the
  blocking that responsiveness is meant to capture.
- **Very fast operations** finish under the browser clock's resolution, about 5 microseconds. When that happens
  the app shows "withheld" instead of a speedup, because a ratio of two near-zero numbers means nothing. To
  measure them, raise the iterations (300 iterations with 50 warm-up runs works) or use a larger input.
- **Significance** is checked with a Welch's t-test. You may occasionally see a valid p-value next to a withheld
  speedup. That is correct: the test can tell two sets of timings apart even when the ratio between them is too
  small to measure.

## Keeping the comparison fair

Both versions get the same input, run the same hand-written algorithm (no built-in sort or search on either
side), use matching number types, discard the same warm-up runs, and are checked to produce identical output
before any timing is trusted. The full checklist, with where each point is enforced in the code, is in
[`FAIRNESS.md`](FAIRNESS.md).

## Tests

`npm test` runs five suites, 382 checks in total.

| Suite | Checks | What it proves |
|-------|-------:|----------------|
| Functional | 75 | Each algorithm gives the right answer, e.g. sorting `[5,3,1]` gives `[1,3,5]` |
| Bench | 39 | The measurement engine times, discards warm-up and records correctly |
| Stats | 21 | The statistics, including the significance test against published t-table values |
| Parity | 85 | WebAssembly output is identical to JavaScript output |
| Coverage | 162 | Every algorithm at every size, plus JavaScript results checked against an independent answer and invalid settings rejected |

Parity is the one that matters most. A timing comparison is meaningless unless both sides do the same work.

## Rebuilding the WebAssembly (optional)

You only need this if you change `src/wasm/algorithms.cpp`. It needs Docker and the Emscripten image
(`docker pull emscripten/emsdk`), but no local Emscripten install.

```bash
bash src/wasm/build.sh
```

## Running without a browser

```bash
node tools/sweep.mjs --algorithm=all --iterations=20 --seed=42 --json=data/sweep.json
```

This uses the same algorithms, input generator, timing engine and WebAssembly module as the app, just under
Node instead of a browser. It is useful for quick checks and for numbers that tab throttling can't affect, but
it isn't the browser environment the study is about. A reference run is saved at `data/node-sweep-seed42.json`.

## Project layout

```
index.html               the app
src/algorithms/          JavaScript versions: sort, matrix, fibonacci, search
src/wasm/                C++ versions, build script, prebuilt module, and the loader
src/bench/               input generation, timing engine, statistics
src/app/main.js          the interface
tests/                   the five test suites
tools/                   local server and headless sweep runner
data/                    saved results from each browser
```

Built with plain HTML, CSS and JavaScript (no framework, so nothing interferes with the responsiveness
measurement), Chart.js 4.4.7 for the charts, and C++ compiled with Emscripten.

## Was WebAssembly worth the effort?

Part of the project was weighing the speed gain against the cost of adding WebAssembly. The cost was real: a
C++ toolchain (run through Docker to avoid a fragile local install), hand-written code to copy data across the
JavaScript and WebAssembly boundary for every array algorithm, and a parity test before any of its numbers could
be trusted. The JavaScript side needed none of that and was quicker to write and change.

The gain was real too, but uneven. About 3x on recursive Fibonacci and 2x to 3x on MergeSort makes it worth it
for a genuinely heavy, frequently run piece of code. The lead shrinks on large inputs for matrix multiply and
QuickSort, and disappears for quick operations like searching, so for light or occasional code the extra
complexity wouldn't pay for itself.
