import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const demoSource = read('demos.js');
const markup = read('index.html');
const getStatus = runInNewContext(read('scenarios.js') + '\n' + demoSource.slice(demoSource.indexOf('function orderAt'), demoSource.indexOf('function setPanelState')) + 'orderAt');

test('only a retry in the gap without deduplication repeats a charge', () => {
  for (const point of ['start', 'gap', 'saved']) {
    for (const key of [true, false]) {
      const stopped = getStatus(point, key, 1);
      const replay = getStatus(point, key, 2);
      const repeated = point === 'gap' && !key;
      assert.equal(stopped.sub, (point === 'start' ? '0 charges' : '1 charge') + ' · 0 shipments');
      assert.equal(replay.duplicate, repeated);
      assert.equal(replay.sub, repeated ? '2 charges · 1 shipment' : '1 charge · 1 shipment');
      assert.ok(markup.includes('data-point="' + point + '"'));
    }
  }
});

test('all chart values come from raw measurements and use both middle samples', () => {
  const chart = read('lab/chart.js');
  const { measurements, readMetric } = runInNewContext(read('lab/results.js') +
    chart.slice(0, chart.indexOf('function sortLab')) + '\n({ measurements, readMetric })');
  assert.equal(measurements.runs.length, 3);
  for (const run of measurements.runs) {
    assert.ok(markup.includes('data-size="' + run.count + '"'));
    for (const item of ['full', 'slim']) {
      const sample = run[item];
      assert.equal(sample.ms.length, 12);
      assert.ok(sample.ms.every(n => n > 0 && Number.isFinite(n)));
      const times = sample.ms.toSorted((a, b) => a - b);
      assert.equal(readMetric(run, 'ms')[item], (times[5] + times[6]) / 2);
      assert.equal(readMetric(run, 'bytes')[item], sample.bytes / 1e6);
    }
    assert.equal(readMetric(run, 'bytes').change, Math.round(100 - 100 * run.slim.bytes / run.full.bytes));
  }
});

test('public downloads exist, and the sample script only aggregates generated rows', () => {
  for (const file of ['lab/sort.js', 'lab/results.js', 'Sudhanshu-Singh.pdf']) {
    assert.ok(markup.includes('href="' + file + '" download'));
    assert.ok(read(file).length > 100);
  }
  assert.ok(read('Sudhanshu-Singh.pdf').startsWith('%PDF'));
  assert.match(read('lab/sort.js'), /\$documents/);
  assert.doesNotMatch(read('lab/sort.js'), /\$out|\$merge|\.insert|\.update|\.delete|\.drop/);
});
