import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyPackage } from './npm-link.mjs';

test('only exact package URLs can fall back to verified npm registry metadata', async () => {
  const name = '@sudhanshu1402/keel';
  const url = 'https://www.npmjs.com/package/' + name;
  const lookup = (body, ok = true) => async target => {
    assert.equal(target, 'https://registry.npmjs.org/' + name + '/latest');
    return { ok, json: async () => body };
  };
  const pkg = { name, version: '1.0.2' };
  assert.equal(await verifyPackage(url, lookup(pkg)), true);
  assert.equal(await verifyPackage(url, lookup(pkg, false)), false);
  assert.equal(await verifyPackage(url, lookup({ name })), false);
  assert.equal(await verifyPackage(url, lookup({ ...pkg, name: 'other' })), false);
  for (const bad of [url + '/extra', url + '?query', url.replace('npmjs.com', 'example.org')]) {
    assert.equal(await verifyPackage(bad, () => assert.fail('unexpected network request')), false);
  }
});
