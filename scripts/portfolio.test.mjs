import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const source = read('site.js');
const html = read('index.html');

function page(storage, projects = []) {
  const element = () => ({
    children: [], dataset: {}, value: '',
    setAttribute(name, value) { this[name] = value; },
    getAttribute(name) { return this[name]; },
    addEventListener(name, callback) { this[name] = callback; },
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren() { this.children = []; },
    add() {}, focus() {}, scrollIntoView() {}
  });
  const elements = Object.fromEntries([...html.matchAll(/id="([\w-]+)"/g)].map(([, id]) => [id, element()]));
  const document = {
    getElementById: id => elements[id], querySelector: element,
    createElement: element, addEventListener() {}
  };
  runInNewContext(source, { document, sessionStorage: storage, PROJECT_DATA: projects, Option: class {} });
  return elements;
}

test('reload and repeated clicks never repeat a simulated charge or shipment', () => {
  let value;
  const storage = { getItem: () => value, setItem: (_, data) => { value = data; } };
  const before = page(storage);
  assert.equal(before.restart.disabled, true);
  before.crash.onclick();
  const after = page(storage);
  assert.equal(after['demo-state'].textContent, 'Worker stopped');
  after.restart.onclick();
  after.restart.onclick();
  assert.equal(after.counters.textContent, '1 charge · 1 shipment');
  after.reset.onclick();
  assert.equal(after.counters.textContent, '1 charge · 0 shipments');
});

test('bad or blocked session storage leaves the controls usable', () => {
  for (const data of [undefined, '{', '{"state":"shipped","charges":2}', 'null']) {
    const p = page({ getItem: () => data, setItem() { throw Error('blocked'); } });
    assert.equal(p['demo-state'].textContent, 'Charge saved');
    p.crash.onclick();
    p.restart.onclick();
    assert.equal(p['demo-state'].textContent, 'Order shipped');
  }
});

test('archive excludes featured projects and combines search, filters and reset', () => {
  const examples = Array.from({ length: 8 }, (_, i) => ({
    name: 'Example ' + i, category: i === 7 ? 'Go' : 'Rust', type: 'CLI', actionUrl: '#top'
  }));
  const p = page(null, [...examples, { ...examples[0], tier: 'showcase' }]);
  const count = () => p.arch.children.filter(x => !x.hidden).length;
  assert.equal(p.count.textContent, '8 projects');
  assert.equal(count(), 6);
  p.more.onclick();
  assert.equal(count(), 8);
  p.category.value = 'Go';
  p.category.change();
  assert.equal(p.count.textContent, '1 project');
  p.q.value = ' cLi  RUST ';
  p.q.input();
  assert.equal(p.count.textContent, '0 projects');
  p.arch.children.at(-1).onclick();
  assert.equal(p.category.value, '');
  assert.equal(p.q.value, '');
  assert.equal(count(), 6);
});
