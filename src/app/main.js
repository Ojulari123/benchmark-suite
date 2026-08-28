import { ALGORITHMS, js, TIER_NAMES, WARMUP } from '../bench/algorithms.js';
import { makeTimedRun } from '../wasm/index.js';
import { generateInput } from '../bench/input.js';
import { benchmark } from '../bench/runner.js';
import {
  speedup,
  percentDifference,
  welchTTest,
  ratioReliable,
  mean,
  standardDeviation,
  coefficientOfVariation,
} from '../bench/stats.js';

const IMPL_LABEL = { javascript: 'JavaScript', webassembly: 'WebAssembly' };

const el = {
  algorithm: document.getElementById('algorithm'),
  tier: document.getElementById('tier'),
  iterations: document.getElementById('iterations'),
  seed: document.getElementById('seed'),
  repeat: document.getElementById('repeat'),
  runJs: document.getElementById('run-js'),
  runWasm: document.getElementById('run-wasm'),
  runBoth: document.getElementById('run-both'),
  runSweep: document.getElementById('run-sweep'),
  export: document.getElementById('export'),
  status: document.getElementById('status'),
  tableArea: document.getElementById('table-area'),
  repeatBody: document.getElementById('repeat-body'),
  repeatPlaceholder: document.getElementById('repeat-placeholder'),
  repeatArea: document.getElementById('repeat-area'),
  sweepBody: document.getElementById('sweep-body'),
  sweepPlaceholder: document.getElementById('sweep-placeholder'),
  sweepTableArea: document.getElementById('sweep-table-area'),
  barCanvas: document.getElementById('bar-chart'),
  lineCanvas: document.getElementById('line-chart'),
  spreadCanvas: document.getElementById('spread-chart'),
  repeatCanvas: document.getElementById('repeat-chart'),
  sweepCanvas: document.getElementById('sweep-chart'),
  sweepSpeedupCanvas: document.getElementById('sweep-speedup-chart'),
};

let barChart = null;
let lineChart = null;
let spreadChart = null;
let repeatChart = null;
let sweepChart = null;
let sweepSpeedupChart = null;
let lastRun = null;
let lastSweep = null;

el.runJs.addEventListener('click', () => start('js'));
el.runWasm.addEventListener('click', () => start('wasm'));
el.runBoth.addEventListener('click', () => start('both'));
el.runSweep.addEventListener('click', runStressSweep);
el.export.addEventListener('click', exportJson);

const COLORS = { javascript: '#2b6cb0', webassembly: '#dd6b20' };

function responsivenessApproxMs(result) {
  return result.raw.reduce((a, b) => a + b, 0);
}

// Two rAFs let the running state paint before we block the thread. rAF never fires in a
// hidden tab, so a timer fallback stops a backgrounded run from stalling forever.
function afterPaint() {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    requestAnimationFrame(() => requestAnimationFrame(finish));
    setTimeout(finish, 50);
  });
}

// Background tabs throttle timers and deprioritise the renderer, so a run that spent any
// time hidden is flagged in the export instead of being reported as a clean measurement.
let wentHidden = false;
document.addEventListener('visibilitychange', () => { if (document.hidden) wentHidden = true; });

function environment() {
  return {
    userAgent: navigator.userAgent,
    timestamp: new Date().toISOString(),
    backgrounded: wentHidden,
  };
}

function setStatus(text, kind) {
  el.status.textContent = text;
  el.status.className = kind || '';
}

function setBusy(busy) {
  el.runJs.disabled = busy;
  el.runWasm.disabled = busy;
  el.runBoth.disabled = busy;
  el.runSweep.disabled = busy;
}

// Default only when the field is empty/non-numeric, so an explicit seed of 0 is respected.
function parseSeed(v) {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : 42;
}
// Iterations default when empty/NaN; an explicit 0 or negative clamps to 1, never silently 20.
function parseIterations(v) {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.max(1, n) : 20;
}

// One full measurement of the chosen mode against a shared input. Returns the implementations
// object (JS and/or WASM). Pulled out so a Repeat run can call it many times.
async function measureOnce(mode, key, spec, input, iterations) {
  const implementations = {};
  if (mode === 'js' || mode === 'both') {
    // JS: matrix pre-allocates its output in setup (untimed) to mirror WASM; the others need no setup.
    implementations.javascript = benchmark({
      name: spec.label + ' (JS)',
      setup: spec.jsSetup ? () => spec.jsSetup(input) : undefined,
      run: (out) => spec.run(js, input, out),
      iterations,
      warmup: WARMUP,
    });
  }
  if (mode === 'wasm' || mode === 'both') {
    // WASM: marshalling moves into setup (untimed); run times only the compute. Same input object.
    const timed = await makeTimedRun(key, input);
    implementations.webassembly = benchmark({
      name: spec.label + ' (WASM)',
      setup: timed.setup,
      run: timed.run,
      teardown: timed.teardown, // free the marshalling buffers once after timing
      iterations,
      warmup: WARMUP,
    });
  }
  for (const r of Object.values(implementations)) {
    r.responsivenessApproxMs = responsivenessApproxMs(r);
  }
  return implementations;
}

async function start(mode) {
  const key = el.algorithm.value;
  const spec = ALGORITHMS[key];
  const tier = el.tier.value;
  const iterations = parseIterations(el.iterations.value);
  const seed = parseSeed(el.seed.value);
  const repeat = Math.max(1, parseInt(el.repeat.value, 10) || 1);

  wentHidden = document.hidden;
  setBusy(true);
  setStatus('Running… (the page may freeze during the measured run — this is expected)', 'running');
  await afterPaint();

  try {
    // Generate the input once and feed the exact same object to both implementations.
    // The JS algorithms copy their input internally, so reuse across iterations and across JS/WASM is safe and keeps the comparison fair.
    const input = generateInput(spec.family, tier, seed);

    // Run the whole config `repeat` times. Each repeat is a fresh benchmark (its own warm-up),
    // so its mean is one run-to-run sample. Repeat=1 keeps the original behaviour.
    const runs = [];
    for (let i = 0; i < repeat; i++) {
      runs.push(await measureOnce(mode, key, spec, input, iterations));
    }
    // Chart/table show the last run; repeat only adds the run-to-run summary below.
    const implementations = runs[runs.length - 1];

    let comparison = null;
    if (implementations.javascript && implementations.webassembly) {
      const jsMean = implementations.javascript.stats.mean;
      const wasmMean = implementations.webassembly.stats.mean;
      comparison = {
        speedup: speedup(jsMean, wasmMean),
        percentDifference: percentDifference(jsMean, wasmMean),
        ratio: ratioReliable(jsMean, wasmMean),
        // Welch's t-test on the last run's raw per-iteration times (JS vs WASM).
        significance: welchTTest(implementations.javascript.raw, implementations.webassembly.raw),
      };
    }

    // Run-to-run repeatability (Part E#6): sd/CV across each run's mean. Only meaningful for repeat>1.
    const repeatability = repeat > 1 ? buildRepeatability(runs) : null;

    lastRun = {
      config: { algorithm: key, label: spec.label, tier, iterations, warmup: WARMUP, seed, repeat },
      environment: environment(),
      implementations,
      comparison,
      repeatability,
    };

    renderCharts(implementations);
    renderTable(implementations, comparison);
    renderRepeatability(repeatability);
    el.export.disabled = false;
    setStatus(summarise(implementations, comparison), '');
  } catch (err) {
    console.error(err);
    setStatus('Error: ' + err.message, 'error');
  } finally {
    setBusy(false);
  }
}

// Collect each run's mean per implementation and summarise the run-to-run spread.
function buildRepeatability(runs) {
  const perImpl = {};
  for (const name of Object.keys(runs[0])) {
    const meansAcrossRuns = runs.map((r) => r[name].stats.mean);
    perImpl[name] = {
      perRunMeans: meansAcrossRuns,
      meanOfMeans: mean(meansAcrossRuns),
      sdAcrossRuns: standardDeviation(meansAcrossRuns),
      cvAcrossRuns: coefficientOfVariation(meansAcrossRuns),
    };
  }
  return { runs: runs.length, perImpl };
}

const SWEEP_TIERS = TIER_NAMES;

// Stress sweep (Part E#4): run the selected algorithm for BOTH JS and WASM across all three tiers
// and chart mean time vs tier so scaling is visible. Note: fibRecursive at 'large' is slow (naive
// O(φ^n) recursion) — expect a long, page-freezing run for that one.
async function runStressSweep() {
  const key = el.algorithm.value;
  const spec = ALGORITHMS[key];
  const iterations = parseIterations(el.iterations.value);
  const seed = parseSeed(el.seed.value);

  wentHidden = document.hidden;
  setBusy(true);
  setStatus('Running stress sweep across small/medium/large — the page will freeze on the heavy tiers.', 'running');
  await afterPaint();

  try {
    const tiers = [];
    for (const tier of SWEEP_TIERS) {
      const input = generateInput(spec.family, tier, seed);
      const impls = await measureOnce('both', key, spec, input, iterations);
      tiers.push({
        tier,
        jsMean: impls.javascript.stats.mean,
        wasmMean: impls.webassembly.stats.mean,
        jsRaw: impls.javascript.raw,
        wasmRaw: impls.webassembly.raw,
      });
      await afterPaint(); // let the status/paint through between heavy tiers
    }

    lastSweep = {
      config: { algorithm: key, label: spec.label, iterations, warmup: WARMUP, seed, tiers: SWEEP_TIERS },
      environment: environment(),
      tiers,
    };

    renderSweep(lastSweep);
    el.export.disabled = false;
    setStatus('Stress sweep done for ' + spec.label + ' across ' + SWEEP_TIERS.join(', ') + '.' +
      (wentHidden ? ' Tab was backgrounded during the sweep, so these timings are throttled and should be discarded.' : ''), '');
  } catch (err) {
    console.error(err);
    setStatus('Error: ' + err.message, 'error');
  } finally {
    setBusy(false);
  }
}

function renderSweep(sweep) {
  el.sweepBody.style.display = '';
  el.sweepPlaceholder.style.display = 'none';
  if (sweepChart) sweepChart.destroy();

  const labels = sweep.tiers.map((t) => t.tier);
  sweepChart = new Chart(el.sweepCanvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        { label: 'JavaScript', data: sweep.tiers.map((t) => t.jsMean), borderColor: '#2b6cb0', backgroundColor: '#2b6cb0', tension: 0 },
        { label: 'WebAssembly', data: sweep.tiers.map((t) => t.wasmMean), borderColor: '#dd6b20', backgroundColor: '#dd6b20', tension: 0 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { title: { display: true, text: 'input tier' } },
        y: { beginAtZero: true, title: { display: true, text: 'mean time (ms)' } },
      },
    },
  });

  renderSweepSpeedup(sweep);

  const withheldTiers = sweep.tiers
    .filter((t) => !ratioReliable(t.jsMean, t.wasmMean).reliable)
    .map((t) => t.tier);
  let html = '<table><thead><tr><th>Tier</th><th>JS mean</th><th>WASM mean</th><th>Speedup (JS/WASM)</th></tr></thead><tbody>';
  for (const t of sweep.tiers) {
    const ok = ratioReliable(t.jsMean, t.wasmMean).reliable;
    html += '<tr><td>' + t.tier + '</td><td>' + fmtTime(t.jsMean) + '</td><td>' +
      fmtTime(t.wasmMean) + '</td><td>' +
      (ok ? fmt(speedup(t.jsMean, t.wasmMean), 3) + '×' : '<span class="approx">withheld</span>') +
      '</td></tr>';
  }
  html += '</tbody></table>';
  if (withheldTiers.length) {
    html += '<p class="hint">Speedup withheld for ' + withheldTiers.join(', ') +
      ': at least one mean is below the ~5&micro;s timer floor there, so the ratio would be measurement overhead rather than a result. Raise the iteration count or use a larger input.</p>';
  }
  el.sweepTableArea.innerHTML = html;
}

// The sweep table's speedup column as a chart, with a dashed parity line at 1x so it is
// obvious at a glance at which tiers WebAssembly actually wins.
function renderSweepSpeedup(sweep) {
  if (sweepSpeedupChart) sweepSpeedupChart.destroy();
  // Tiers whose ratio is below the timer floor are left unplotted; a bar there would be noise.
  const factors = sweep.tiers.map((t) =>
    ratioReliable(t.jsMean, t.wasmMean).reliable ? speedup(t.jsMean, t.wasmMean) : null);
  const withheld = sweep.tiers.filter((t) => !ratioReliable(t.jsMean, t.wasmMean).reliable).map((t) => t.tier);

  sweepSpeedupChart = new Chart(el.sweepSpeedupCanvas, {
    data: {
      labels: sweep.tiers.map((t) => t.tier),
      datasets: [
        {
          type: 'bar',
          label: 'speedup (JS mean / WASM mean)',
          data: factors,
          backgroundColor: factors.map((f) => (f === null ? '#cbd5e0' : f >= 1 ? '#dd6b20' : '#2b6cb0')),
          order: 2, // higher order draws first, so the bars sit under the parity line
        },
        {
          type: 'line',
          label: 'parity (1×)',
          data: factors.map(() => 1),
          borderColor: '#1a202c',
          borderDash: [6, 4],
          borderWidth: 2,
          pointRadius: 0,
          order: 1, // drawn last so the line stays readable across the bars
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { title: { display: true, text: 'input tier' } },
        y: { beginAtZero: true, title: { display: true, text: '× faster' } },
      },
      plugins: {
        tooltip: {
          callbacks: { label: (ctx) => ctx.dataset.label + ': ' + fmt(ctx.raw, 3) + '×' },
        },
      },
    },
  });
}

function summarise(implementations, comparison) {
  const parts = [];
  if (implementations.javascript) parts.push('JS mean ' + fmt(implementations.javascript.stats.mean) + ' ms');
  if (implementations.webassembly) parts.push('WASM mean ' + fmt(implementations.webassembly.stats.mean) + ' ms');
  if (comparison) parts.push('speedup ' + fmt(comparison.speedup) + '× (WASM vs JS)');
  const warn = wentHidden ? ' Tab was backgrounded during the run, so these timings are throttled and should be discarded.' : '';
  return 'Done — ' + parts.join(', ') + '.' + warn;
}

function renderCharts(implementations) {
  if (barChart) barChart.destroy();
  if (lineChart) lineChart.destroy();

  const names = Object.keys(implementations);
  const colors = COLORS;

  barChart = new Chart(el.barCanvas, {
    type: 'bar',
    data: {
      labels: names.map((n) => IMPL_LABEL[n]),
      datasets: [{
        label: 'Mean execution time (ms)',
        data: names.map((n) => implementations[n].stats.mean),
        backgroundColor: names.map((n) => colors[n]),
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { y: { beginAtZero: true, title: { display: true, text: 'ms' } } },
      plugins: { legend: { display: false } },
    },
  });

  renderSpread(implementations);

  const iterCount = implementations[names[0]].raw.length;
  const labels = Array.from({ length: iterCount }, (_, i) => i + 1);
  lineChart = new Chart(el.lineCanvas, {
    type: 'line',
    data: {
      labels,
      datasets: names.map((n) => ({
        label: IMPL_LABEL[n],
        data: implementations[n].raw,
        borderColor: colors[n],
        backgroundColor: colors[n],
        pointRadius: 2,
        tension: 0,
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { title: { display: true, text: 'iteration' } },
        y: { beginAtZero: true, title: { display: true, text: 'ms' } },
      },
    },
  });
}

// Turns the min / mean / median / max rows of the results table into a range chart:
// a floating bar from min to max with the mean and median marked on it, so the spread
// of the recorded iterations is visible rather than just tabulated.
function renderSpread(implementations) {
  if (spreadChart) spreadChart.destroy();
  const names = Object.keys(implementations);
  const stats = names.map((n) => implementations[n].stats);

  spreadChart = new Chart(el.spreadCanvas, {
    data: {
      labels: names.map((n) => IMPL_LABEL[n]),
      datasets: [
        {
          type: 'bar',
          label: 'min → max',
          data: stats.map((s) => [s.min, s.max]),
          backgroundColor: names.map((n) => COLORS[n] + '55'),
          borderColor: names.map((n) => COLORS[n]),
          borderWidth: 1,
          barPercentage: 0.45,
        },
        // Markers drawn as point-only line datasets so they sit on the category centre.
        { type: 'line', label: 'mean', data: stats.map((s) => s.mean), showLine: false, pointRadius: 6, pointStyle: 'circle', backgroundColor: '#1a1a1a', borderColor: '#1a1a1a' },
        { type: 'line', label: 'median', data: stats.map((s) => s.median), showLine: false, pointRadius: 6, pointStyle: 'triangle', backgroundColor: '#718096', borderColor: '#718096' },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { y: { beginAtZero: true, title: { display: true, text: 'ms' } } },
      plugins: {
        // Point styles in the legend so the mean/median markers are identifiable as markers.
        legend: { labels: { usePointStyle: true } },
        tooltip: {
          callbacks: {
            label: (ctx) => Array.isArray(ctx.raw)
              ? 'min ' + fmtTime(ctx.raw[0]) + ', max ' + fmtTime(ctx.raw[1])
              : ctx.dataset.label + ' ' + fmtTime(ctx.raw),
          },
        },
      },
    },
  });
}

function renderTable(implementations, comparison) {
  const names = Object.keys(implementations);
  const span = names.length + 1;
  // Execution time is the first study metric; its per-iteration distribution is these six rows,
  // so there is no separate "Execution time (mean)" row (it was just stats.mean repeated).
  const timing = [
    ['Mean', (r) => cell(fmtTime(r.stats.mean))],
    ['Std dev', (r) => cell(fmtTime(r.stats.std))],
    // Within-run CV = spread across iterations of ONE run (not run-to-run stability; see Repeat runs).
    ['Within-run CV (std/mean)', (r) => cell(fmt(r.stats.cv, 4))],
    ['Median', (r) => cell(fmtTime(r.stats.median))],
    ['Min', (r) => cell(fmtTime(r.stats.min))],
    ['Max', (r) => cell(fmtTime(r.stats.max))],
  ];
  const otherMetrics = [
    ['Memory', memoryCell],
    ['CPU load', () => cell('not measurable in-browser', true)],
    ['Responsiveness', responsivenessCell],
  ];

  let html = '<table><thead><tr><th>Metric</th>';
  for (const n of names) html += '<th>' + IMPL_LABEL[n] + '</th>';
  html += '</tr></thead><tbody>';
  html += section('Execution time — per-iteration distribution', span);
  html += metricRows(timing, names, implementations);
  html += section('Other study metrics', span);
  html += metricRows(otherMetrics, names, implementations);
  html += '</tbody></table>';

  if (comparison) {
    const faster = comparison.speedup >= 1 ? 'WebAssembly' : 'JavaScript';
    // A ratio against a near-floor mean is dominated by per-iteration overhead, so it is withheld
    // rather than printed. The t-test has its own, weaker condition and is reported separately.
    const ratio = comparison.ratio || { reliable: true };
    const ratioCell = (text) => ratio.reliable
      ? '<td>' + text + '</td>'
      : '<td><span class="approx">withheld: ' + ratio.note + '</span></td>';
    html += '<table><thead><tr><th>Comparison (WASM vs JS)</th><th>Value</th></tr></thead><tbody>';
    html += '<tr><td>Speedup (JS mean / WASM mean)</td>' + ratioCell(fmt(comparison.speedup, 3) + '×') + '</tr>';
    html += '<tr><td>Percent difference (WASM vs JS)</td>' + ratioCell(fmt(comparison.percentDifference, 2) + '%') + '</tr>';
    html += '<tr><td>Faster implementation</td>' + ratioCell(faster) + '</tr>';
    html += '<tr><td>Significance (Welch)</td><td>' + significanceLine(comparison.significance) + '</td></tr>';
    html += '</tbody></table>';
  }

  el.tableArea.innerHTML = html;
}

// Show real memory delta only when the engine actually exposed it. Never a number
// performance.memory reports the JS heap only. WebAssembly's linear memory sits outside it, so the
// WASM figure is not the WASM module's memory use and the two columns are not comparable. Saying so
// in the cell matters more than the number: a bare "0.000 MB" reads as "WASM used no memory".
function memoryCell(r, implName) {
  const m = r.metrics.memory;
  if (!m || !m.available) return cell('unavailable in this browser', true);
  const mb = m.usedHeapDeltaBytes / 1048576; // bytes -> MB
  const note = implName === 'webassembly'
    ? '(JS heap only; excludes WASM linear memory, so not comparable with the JS column)'
    : '(approx, GC-affected)';
  return '<td>' + mb.toFixed(3) + ' MB <span class="approx">' + note + '</span></td>';
}

function responsivenessCell(r) {
  return '<td>' + fmtTime(r.responsivenessApproxMs) + ' total blocking <span class="approx">(approx)</span></td>';
}

// Honest one-liner: real numbers when the test applies, the plain note when it doesn't
// (e.g. sub-µs binary search). Never fake numbers.
function significanceLine(sig) {
  if (!sig || !sig.applicable) {
    return '<span class="muted">not applicable — ' + (sig ? sig.note : 'no comparison') + '</span>';
  }
  return "Welch's t = " + fmt(sig.t, 3) + ', df = ' + fmt(sig.df, 1) +
    ', p = ' + sig.p.toExponential(2) +
    ' → significant at α = 0.05: ' + (sig.significant ? 'yes' : 'no') +
    ' <span class="approx">(Welch\'s t-test, p via the t-distribution CDF)</span>';
}

function renderRepeatability(rep) {
  if (!rep) {
    el.repeatBody.style.display = 'none';
    el.repeatPlaceholder.style.display = '';
    el.repeatArea.innerHTML = '';
    if (repeatChart) { repeatChart.destroy(); repeatChart = null; }
    return;
  }
  el.repeatBody.style.display = '';
  el.repeatPlaceholder.style.display = 'none';
  renderRepeatChart(rep);
  let html = '<table><thead><tr><th>Implementation</th><th>Mean of run means</th>' +
    '<th>SD across runs</th><th>CV across runs</th></tr></thead><tbody>';
  for (const name of Object.keys(rep.perImpl)) {
    const s = rep.perImpl[name];
    html += '<tr><td>' + IMPL_LABEL[name] + '</td><td>' + fmtTime(s.meanOfMeans) +
      '</td><td>' + fmtTime(s.sdAcrossRuns) + '</td><td>' + fmt(s.cvAcrossRuns, 4) + '</td></tr>';
  }
  html += '</tbody></table>';
  el.repeatArea.innerHTML = html;
}

// Plots each repeat run's mean against the mean-of-means, so run-to-run stability
// (the CV column in the table below) can be seen rather than just read off.
function renderRepeatChart(rep) {
  if (repeatChart) repeatChart.destroy();
  const names = Object.keys(rep.perImpl);
  const labels = Array.from({ length: rep.runs }, (_, i) => 'run ' + (i + 1));
  const datasets = [];
  for (const n of names) {
    const s = rep.perImpl[n];
    datasets.push({
      label: IMPL_LABEL[n],
      data: s.perRunMeans,
      borderColor: COLORS[n],
      backgroundColor: COLORS[n],
      pointRadius: 4,
      tension: 0,
    });
    datasets.push({
      label: IMPL_LABEL[n] + ' mean of means',
      data: s.perRunMeans.map(() => s.meanOfMeans),
      borderColor: COLORS[n],
      borderDash: [5, 5],
      borderWidth: 1,
      pointRadius: 0,
      tension: 0,
    });
  }
  repeatChart = new Chart(el.repeatCanvas, {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { title: { display: true, text: 'repeat run' } },
        y: { beginAtZero: true, title: { display: true, text: 'mean time (ms)' } },
      },
    },
  });
}

function section(title, span) {
  return '<tr><th colspan="' + span + '">' + title + '</th></tr>';
}

function metricRows(rows, names, implementations) {
  let html = '';
  for (const [label, valueFn] of rows) {
    html += '<tr><td>' + label + '</td>';
    for (const n of names) html += valueFn(implementations[n], n);
    html += '</tr>';
  }
  return html;
}

function cell(text, muted) {
  return '<td' + (muted ? ' class="muted"' : '') + '>' + text + '</td>';
}

function fmt(x, digits = 3) {
  return Number.isFinite(x) ? x.toFixed(digits) : '—';
}

// Adaptive time formatting so the fastest algorithms don't collapse to "0.000 ms":
// >=1ms -> ms with 3dp, 1µs..1ms -> 3 significant figures in ms, sub-µs -> switch to µs.
function fmtTime(ms) {
  if (!Number.isFinite(ms)) return '—';
  const abs = Math.abs(ms);
  if (abs === 0) return '0 ms';
  if (abs >= 1) return ms.toFixed(3) + ' ms';
  if (abs >= 0.001) return ms.toPrecision(3) + ' ms';
  return (ms * 1000).toPrecision(3) + ' µs';
}

function exportJson() {
  if (!lastRun && !lastSweep) return;
  // Export whatever has been produced: the last single/repeat run (with significance +
  // repeatability inside) and/or the last stress sweep.
  const payload = lastRun ? { ...lastRun } : {};
  if (lastSweep) payload.stressSweep = lastSweep;

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const c = (lastRun && lastRun.config) || lastSweep.config;
  const tierPart = lastRun ? c.tier : 'sweep';
  a.href = url;
  a.download = 'benchmark-' + c.algorithm + '-' + tierPart + '-seed' + c.seed + '.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
