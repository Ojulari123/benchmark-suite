// Headless sweep runner. Same registry, same seeded inputs, same benchmark engine and same
// WASM module as the browser app, driven from Node so a run cannot be throttled by tab
// visibility. Node is not a substitute for the browser runs the study reports; this exists to
// collect unthrottled reference numbers and to re-check a configuration without a browser.
//
// Usage:
//   node tools/sweep.mjs [--algorithm=key|all] [--iterations=20] [--warmup=3] [--seed=42] [--json=path]
import { ALGORITHMS, js, TIER_NAMES, WARMUP } from '../src/bench/algorithms.js';
import { generateInput, TIERS } from '../src/bench/input.js';
import { benchmark } from '../src/bench/runner.js';
import { makeTimedRun } from '../src/wasm/index.js';
import { speedup, percentDifference, welchTTest, ratioReliable } from '../src/bench/stats.js';
import os from 'node:os';
import fs from 'node:fs';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v === undefined ? true : v];
  })
);
const iterations = Number(args.iterations ?? 20);
const warmup = Number(args.warmup ?? WARMUP);
const seed = Number(args.seed ?? 42);
const which = args.algorithm && args.algorithm !== 'all' ? [args.algorithm] : Object.keys(ALGORITHMS);
for (const k of which) if (!ALGORITHMS[k]) throw new Error('unknown algorithm: ' + k);

const environment = {
  runtime: 'node ' + process.version,
  v8: process.versions.v8,
  platform: os.platform() + ' ' + os.release() + ' ' + os.arch(),
  cpu: os.cpus()[0]?.model,
  cores: os.cpus().length,
  totalMemBytes: os.totalmem(),
  timestamp: new Date().toISOString(),
  note: 'headless Node run; not throttled by tab visibility, and not the browser environment the study reports',
};

const fmt = (x, d = 3) => (Number.isFinite(x) ? x.toFixed(d) : 'n/a');
const results = [];

for (const key of which) {
  const spec = ALGORITHMS[key];
  const tiers = [];
  for (const tier of TIER_NAMES) {
    const input = generateInput(spec.family, tier, seed);
    const jsRun = benchmark({
      name: spec.label + ' (JS)',
      setup: spec.jsSetup ? () => spec.jsSetup(input) : undefined,
      run: (out) => spec.run(js, input, out),
      iterations, warmup,
    });
    const timed = await makeTimedRun(key, input);
    const wasmRun = benchmark({
      name: spec.label + ' (WASM)',
      setup: timed.setup, run: timed.run, teardown: timed.teardown,
      iterations, warmup,
    });
    const sig = welchTTest(jsRun.raw, wasmRun.raw);
    tiers.push({
      tier,
      size: TIERS[spec.family][tier],
      jsMean: jsRun.stats.mean, jsStd: jsRun.stats.std, jsCv: jsRun.stats.cv,
      wasmMean: wasmRun.stats.mean, wasmStd: wasmRun.stats.std, wasmCv: wasmRun.stats.cv,
      speedup: speedup(jsRun.stats.mean, wasmRun.stats.mean),
      percentDifference: percentDifference(jsRun.stats.mean, wasmRun.stats.mean),
      ratio: ratioReliable(jsRun.stats.mean, wasmRun.stats.mean),
      significance: sig,
      jsRaw: jsRun.raw, wasmRaw: wasmRun.raw,
    });
  }
  results.push({ algorithm: key, label: spec.label, family: spec.family, tiers });
}

const head = ['algorithm', 'tier', 'size', 'JS mean', 'JS sd', 'WASM mean', 'WASM sd', 'speedup', 'diff %', 'p'];
const rows = results.flatMap((r) =>
  r.tiers.map((t) => [
    r.label, t.tier, String(t.size), fmt(t.jsMean), fmt(t.jsStd), fmt(t.wasmMean), fmt(t.wasmStd),
    t.ratio.reliable ? fmt(t.speedup, 2) + '×' : 'unreliable',
    t.ratio.reliable ? fmt(t.percentDifference, 1) + '%' : 'unreliable',
    t.significance.applicable ? t.significance.p.toExponential(2) : 'n/a',
  ])
);
const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
const line = (cells) => cells.map((c, i) => c.padEnd(w[i])).join('  ');
console.log('\n' + environment.runtime + ' (V8 ' + environment.v8 + ')  ' + environment.platform);
console.log(environment.cpu + ', ' + environment.cores + ' cores');
console.log('seed=' + seed + '  iterations=' + iterations + '  warmup=' + warmup + ' (discarded)\n');
console.log(line(head));
console.log(w.map((n) => '-'.repeat(n)).join('  '));
for (const r of rows) console.log(line(r));

const unreliable = results.flatMap((r) => r.tiers.filter((t) => !t.ratio.reliable).map((t) => r.label + '/' + t.tier));
if (unreliable.length) {
  console.log('\nUnreliable rows (' + unreliable.length + '): ' + unreliable.join(', '));
  console.log('These algorithms complete faster than the timer floor at one call per iteration, so the');
  console.log('measurement is dominated by per-iteration overhead rather than the algorithm. Report them');
  console.log('as below the measurable threshold rather than quoting a speedup.');
}

if (args.json) {
  fs.writeFileSync(args.json, JSON.stringify({
    config: { iterations, warmup, seed, algorithms: which, tiers: TIER_NAMES },
    environment, results,
  }, null, 2));
  console.log('\nwrote ' + args.json);
}
