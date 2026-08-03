import { quickSort, mergeSort } from '../algorithms/sort.js';
import { multiply } from '../algorithms/matrix.js';
import { fibRecursive, fibIterative } from '../algorithms/fibonacci.js';
import { linearSearch, binarySearch } from '../algorithms/search.js';
import { makeTimedRun } from '../wasm/index.js';
import { generateInput } from '../bench/input.js';
import { benchmark } from '../bench/runner.js';
import { speedup, percentDifference } from '../bench/stats.js';

const js = {
  quickSort, mergeSort, multiply, fibRecursive, fibIterative, linearSearch, binarySearch,
};

const ALGORITHMS = {
  quickSort:    { label: 'QuickSort',             family: 'sort',      run: (impl, input) => impl.quickSort(input) },
  mergeSort:    { label: 'MergeSort',             family: 'sort',      run: (impl, input) => impl.mergeSort(input) },
  matrix:       { label: 'Matrix multiply',       family: 'matrix',    run: (impl, input) => impl.multiply(input.a, input.b) },
  fibRecursive: { label: 'Fibonacci (recursive)', family: 'fibonacci', run: (impl, input) => impl.fibRecursive(input) },
  fibIterative: { label: 'Fibonacci (iterative)', family: 'fibonacci', run: (impl, input) => impl.fibIterative(input) },
  linearSearch: { label: 'Linear search',         family: 'search',    run: (impl, input) => impl.linearSearch(input.array, input.target) },
  binarySearch: { label: 'Binary search',         family: 'search',    run: (impl, input) => impl.binarySearch(input.sorted, input.target) },
};

const IMPL_LABEL = { javascript: 'JavaScript', webassembly: 'WebAssembly' };
const WARMUP = 3;

const el = {
  algorithm: document.getElementById('algorithm'),
  tier: document.getElementById('tier'),
  iterations: document.getElementById('iterations'),
  seed: document.getElementById('seed'),
  runJs: document.getElementById('run-js'),
  runWasm: document.getElementById('run-wasm'),
  runBoth: document.getElementById('run-both'),
  export: document.getElementById('export'),
  status: document.getElementById('status'),
  tableArea: document.getElementById('table-area'),
  barCanvas: document.getElementById('bar-chart'),
  lineCanvas: document.getElementById('line-chart'),
};

let barChart = null;
let lineChart = null;
let lastRun = null;

el.runJs.addEventListener('click', () => start('js'));
el.runWasm.addEventListener('click', () => start('wasm'));
el.runBoth.addEventListener('click', () => start('both'));
el.export.addEventListener('click', exportJson);

function responsivenessApproxMs(result) {
  return result.raw.reduce((a, b) => a + b, 0);
}

function afterPaint() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

function setStatus(text, kind) {
  el.status.textContent = text;
  el.status.className = kind || '';
}

function setBusy(busy) {
  el.runJs.disabled = busy;
  el.runWasm.disabled = busy;
  el.runBoth.disabled = busy;
}

async function start(mode) {
  const key = el.algorithm.value;
  const spec = ALGORITHMS[key];
  const tier = el.tier.value;
  const iterations = parseInt(el.iterations.value, 10) || 20;
  const seed = parseInt(el.seed.value, 10) || 42;

  setBusy(true);
  setStatus('Running… (the page may freeze during the measured run — this is expected)', 'running');
  await afterPaint();

  try {
    // Generate the input once and feed the exact same object to both implementations. 
    // The JS algorithms copy their input internally, so reuse across iterations and across JS/WASM is safe and keeps the comparison fair.
    const input = generateInput(spec.family, tier, seed);

    const implementations = {};
    if (mode === 'js' || mode === 'both') {
      // JS: no setup needed; run calls the algorithm on the shared input (sort .slice()s internally).
      implementations.javascript = benchmark({
        name: spec.label + ' (JS)',
        run: () => spec.run(js, input),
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
        iterations,
        warmup: WARMUP,
      });
    }

    for (const r of Object.values(implementations)) {
      r.responsivenessApproxMs = responsivenessApproxMs(r);
    }

    let comparison = null;
    if (implementations.javascript && implementations.webassembly) {
      const jsMean = implementations.javascript.stats.mean;
      const wasmMean = implementations.webassembly.stats.mean;
      comparison = {
        speedup: speedup(jsMean, wasmMean),
        percentDifference: percentDifference(jsMean, wasmMean),
      };
    }

    lastRun = {
      config: { algorithm: key, label: spec.label, tier, iterations, warmup: WARMUP, seed },
      environment: { userAgent: navigator.userAgent, timestamp: new Date().toISOString() },
      implementations,
      comparison,
    };

    renderCharts(implementations);
    renderTable(implementations, comparison);
    el.export.disabled = false;
    setStatus(summarise(implementations, comparison), '');
  } catch (err) {
    console.error(err);
    setStatus('Error: ' + err.message, 'error');
  } finally {
    setBusy(false);
  }
}

function summarise(implementations, comparison) {
  const parts = [];
  if (implementations.javascript) parts.push('JS mean ' + fmt(implementations.javascript.stats.mean) + ' ms');
  if (implementations.webassembly) parts.push('WASM mean ' + fmt(implementations.webassembly.stats.mean) + ' ms');
  if (comparison) parts.push('speedup ' + fmt(comparison.speedup) + '× (WASM vs JS)');
  return 'Done — ' + parts.join(', ') + '.';
}

function renderCharts(implementations) {
  if (barChart) barChart.destroy();
  if (lineChart) lineChart.destroy();

  const names = Object.keys(implementations);
  const colors = { javascript: '#2b6cb0', webassembly: '#dd6b20' };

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

function renderTable(implementations, comparison) {
  const names = Object.keys(implementations);
  const rows = [
    ['Mean (ms)', (r) => cell(fmt(r.stats.mean))],
    ['Std dev (ms)', (r) => cell(fmt(r.stats.std))],
    ['CV (std/mean)', (r) => cell(fmt(r.stats.cv, 4))],
    ['Median (ms)', (r) => cell(fmt(r.stats.median))],
    ['Min (ms)', (r) => cell(fmt(r.stats.min))],
    ['Max (ms)', (r) => cell(fmt(r.stats.max))],
    ['Execution time (mean, ms)', (r) => cell(fmt(r.metrics.executionTimeMs.mean))],
    ['Memory', memoryCell],
    ['CPU load', () => cell('not measurable in-browser', true)],
    ['Responsiveness', responsivenessCell],
  ];

  let html = '<table><thead><tr><th>Metric</th>';
  for (const n of names) html += '<th>' + IMPL_LABEL[n] + '</th>';
  html += '</tr></thead><tbody>';

  for (const [label, valueFn] of rows) {
    html += '<tr><td>' + label + '</td>';
    for (const n of names) html += valueFn(implementations[n]);
    html += '</tr>';
  }
  html += '</tbody></table>';

  if (comparison) {
    const faster = comparison.speedup >= 1 ? 'WebAssembly' : 'JavaScript';
    html += '<table><thead><tr><th>Comparison (WASM vs JS)</th><th>Value</th></tr></thead><tbody>';
    html += '<tr><td>Speedup (JS mean / WASM mean)</td><td>' + fmt(comparison.speedup, 3) + '×</td></tr>';
    html += '<tr><td>Percent difference (WASM vs JS)</td><td>' + fmt(comparison.percentDifference, 2) + '%</td></tr>';
    html += '<tr><td>Faster implementation</td><td>' + faster + '</td></tr>';
    html += '</tbody></table>';
  }

  el.tableArea.innerHTML = html;
}

// Show real memory delta only when the engine actually exposed it. Never a number
function memoryCell(r) {
  const m = r.metrics.memory;
  if (m && m.available) {
    return '<td>' + m.usedHeapDeltaBytes + ' bytes <span class="approx">(approx, GC-affected)</span></td>';
  }
  return cell('unavailable in this browser', true);
}

function responsivenessCell(r) {
  return '<td>' + fmt(r.responsivenessApproxMs, 1) + ' ms total blocking <span class="approx">(approx)</span></td>';
}

function cell(text, muted) {
  return '<td' + (muted ? ' class="muted"' : '') + '>' + text + '</td>';
}

function fmt(x, digits = 3) {
  return Number.isFinite(x) ? x.toFixed(digits) : '—';
}

function exportJson() {
  if (!lastRun) return;
  const blob = new Blob([JSON.stringify(lastRun, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const c = lastRun.config;
  a.href = url;
  a.download = 'benchmark-' + c.algorithm + '-' + c.tier + '-seed' + c.seed + '.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
