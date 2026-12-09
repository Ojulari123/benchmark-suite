# Cross-browser testing

The test plan asks for the app to work in Chrome, Firefox and Edge, and for every result to record which
browser produced it. This file is the record of that testing.

## Result

All three browsers ran every algorithm without problems.

| Browser | Version | Engine | Worked | Memory figure | Saved results |
|---------|---------|--------|:------:|---------------|---------------|
| Chrome | 159.0.8154.59 | V8 | Yes | Shown | `data/chrome/` |
| Edge | 158.0.4370.61 | V8 (Chromium) | Yes | Shown | `data/edge/` |
| Firefox | 161.0.1 | SpiderMonkey | Yes | Unavailable, as expected | `data/firefox/` |

Firefox showing memory as unavailable is correct. Only Chromium-based browsers let a page read its memory use,
so the app says so instead of inventing a number.

**How the runs were done.** Tested on 8 December 2026 on an Apple M5 Mac running macOS. Each browser ran all
seven algorithms at the medium and large sizes in Run Both mode, with seed 42 and 20 iterations, and every run
was saved with the Export JSON button. That is 14 files per browser, 42 in total. Each file records the browser
it came from, so the results can be traced.

To make sure every browser went through exactly the same steps, the clicks were scripted rather than done by
hand. Each browser used a fresh profile with default settings, in a normal window kept in front.

Every one of the 42 files shows `environment.backgrounded: false`, meaning the window stayed in front the whole
time. One Edge set at medium size was flagged as backgrounded on the first attempt, so it was thrown away and run
again.

## Speedups

How many times faster WebAssembly was than JavaScript (JavaScript time divided by WebAssembly time).

**Medium input**

| Algorithm | Chrome | Edge | Firefox |
|-----------|-------:|-----:|--------:|
| Recursive Fibonacci | 2.98x | 3.47x | 3.83x |
| MergeSort | 2.66x | 2.68x | 3.11x |
| Matrix multiply | 1.91x | 1.95x | 2.75x |
| QuickSort | 4.54x | 2.17x | 2.40x |
| Linear search | 1.00x | – | – |
| Binary search | – | – | – |
| Iterative Fibonacci | – | – | – |

**Large input**

| Algorithm | Chrome | Edge | Firefox |
|-----------|-------:|-----:|--------:|
| Recursive Fibonacci | 3.14x | 3.24x | 3.45x |
| MergeSort | 2.71x | 2.42x | 2.21x |
| Matrix multiply | 1.21x | 1.23x | 2.29x |
| QuickSort | 1.22x | 1.28x | 1.37x |
| Linear search | 1.50x | 1.67x | 1.00x |
| Binary search | – | – | – |
| Iterative Fibonacci | – | – | – |

A dash means both versions finished faster than the browser clock can measure, so there is no meaningful ratio
to report.

**Reading these numbers**

- Recursive Fibonacci is the steadiest result, at about 3x in every browser and at both sizes.
- Chrome and Edge run on the same engine and mostly agree. Firefox is the odd one out on matrix multiply at
  large size. That isn't because its WebAssembly is faster: its JavaScript side took about 22.6 ms against
  roughly 13 ms in Chrome and Edge, while WebAssembly took about 10 ms in all three.
- Each figure is a single run, so small differences between browsers are noise. QuickSort at medium size
  (2.2x to 4.5x) is the clearest example.

## How to repeat the test

1. Start the app with `node tools/serve.mjs 8124` from the project folder.
2. Open `http://localhost:8124` in the browser you are testing.
3. Choose an algorithm and size, set seed 42 and 20 iterations, and use the same settings in every browser.
4. Click Run Both and keep the window in front until it finishes.
5. Check the charts and table appear, and note whether memory shows a figure or "unavailable".
6. Click Export JSON. In the file, confirm `environment.userAgent` names the right browser and
   `environment.backgrounded` is `false`.

## Other checks

| Check | Result |
|-------|--------|
| All 7 algorithms at all 3 sizes, including small, run through the interface (Chromium 148) | 21 of 21 completed |
| A run in a hidden tab is flagged as backgrounded, and the flag clears on the next visible run | Works as intended |
| Full test suite (`npm test`, Node 22.19) | 382 of 382 checks pass |
