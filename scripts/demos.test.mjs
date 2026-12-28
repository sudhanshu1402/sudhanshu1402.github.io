import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const scenarios = runInNewContext(read('scenarios.js') + '\nscenarios');
const html = read('index.html');

test('every featured project has one demo and one pinned test', () => {
  const links = [...html.matchAll(/href="#demo\/([^"]+)"/g)].map(m => m[1]);
  assert.equal(scenarios.length, 8);
  assert.equal(new Set(links).size, scenarios.length);
  for (const demo of scenarios) {
    assert.equal(links.filter(id => id === demo.id).length, 1);
    assert.ok(demo.test.startsWith('https://github.com/sudhanshu1402/' + demo.id + '/blob/'));
    assert.match(demo.test, /\/blob\/[a-f0-9]{40}\/.*test.*#L\d+-L\d+$/);
  }
});

for (const demo of scenarios) {
  test(demo.id + ' has reachable states and valid choices', () => {
    const seen = new Set([0]);
    for (const i of seen) {
      const state = demo.states[i];
      assert.ok(state?.title && state.sub && state.note);
      for (const dest of [state.left, state.right]) {
        if (dest === null) continue;
        assert.ok(Number.isInteger(dest) && dest >= 0 && dest < demo.states.length);
        assert.notEqual(dest, i);
        seen.add(dest);
      }
    }
    assert.equal(seen.size, demo.states.length);
    if (demo.id === 'keel') {
      assert.ok(demo.art.some(row => row.includes('#')));
      assert.ok(demo.art.every(row => row.length <= 15));
    } else {
      assert.equal(html.split('data-case="' + demo.id + '"').length, 2);
    }
  });
}
