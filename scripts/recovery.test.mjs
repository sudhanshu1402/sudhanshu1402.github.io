import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = name => readFileSync(new URL('../recovery/' + name, import.meta.url), 'utf8');

test('every crash control agrees with its published trial group', () => {
  const [header, ...rows] = read('trials.csv').trim().split('\n');
  assert.equal(header, 'trial,scenario,signal,status,attempts,deliveries');
  assert.equal(rows.length, 1000);
  const buttons = Array.from(read('index.html').matchAll(/data-case="([^"]+)"/g), ([, key]) => ({
    dataset: { case: key },
    setAttribute(name, value) { this[name] = value; }
  }));
  const results = new Map(buttons.map(b => [b.dataset.case, { count: 0, attempts: 0, deliveries: 0 }]));
  assert.equal(results.size, 4);
  rows.forEach((row, i) => {
    const [trial, key, signal, status, attempts, deliveries] = row.split(',');
    assert.equal(+trial, i + 1);
    assert.equal(signal, 'SIGKILL');
    assert.equal(status, 'completed');
    const group = results.get(key);
    group.count++;
    group.attempts += +attempts;
    group.deliveries += +deliveries;
  });
  const ui = { delivered: {}, verdict: {}, caption: {}, ruler: { classList: {
    toggle(name, enabled) { this[name] = enabled; }
  } } };
  runInNewContext(read('report.js'), { document: {
    querySelectorAll: () => buttons, getElementById: key => ui[key]
  } });
  for (const choice of buttons) {
    choice.onclick();
    const group = results.get(choice.dataset.case);
    assert.equal(group.count, 250);
    assert.equal(+ui.delivered.textContent, group.deliveries);
    assert.equal(ui.ruler.classList.single, group.deliveries === group.count);
    assert.ok(ui.verdict.textContent.startsWith(group.attempts + ' attempts.'));
    assert.deepEqual(buttons.filter(b => b['aria-pressed'] === 'true'), [choice]);
  }
});
