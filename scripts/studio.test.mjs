import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { startExample } from '../studio/workflows.js';

test('review signal resumes without preparing the file twice', async () => {
  for (const decision of ['accept', 'reject']) {
    const events = [];
    const job = startExample('review', 0, step => events.push(step));
    const paused = await job.run();
    assert.equal(paused.status, 'paused');
    const done = await job.decide(decision);
    assert.equal(done.runId, paused.runId);
    assert.equal(done.output, decision === 'accept' ? 'sku\nA\nB\nC' : 'Discarded by reviewer');
    assert.equal(events.filter(step => step === 'render CSV').length, 1);
    await assert.rejects(job.decide('accept'));
  }
});

test('retry budget covers two timeouts and stops at three', async () => {
  await Promise.all([0, 1, 2, 3].map(async n => {
    const events = [];
    const job = startExample('export', n, (_, value) => events.push(value));
    const result = await job.run();
    assert.equal(result.status, n === 3 ? 'failed' : 'completed');
    assert.equal(events.filter(v => v === 'timeout').length, n);
    assert.equal(result.output, n === 3 ? undefined : 'sku\nA\nB\nC');
  }));
});

test('unknown examples and invalid failure counts cannot run', () => {
  for (const n of [-1, 4, null, 1.5, NaN, '2']) assert.throws(() => startExample('review', n, () => {}));
  assert.throws(() => startExample('unknown', 0, () => {}));
});

test('published routes have unique social metadata and local links resolve', () => {
  const root = new URL('../', import.meta.url);
  const seen = new Set();
  for (const route of ['', 'studio/', 'notes/replay/', 'notes/queue/', 'notes/evidence/']) {
    const current = new URL(route + 'index.html', root);
    const text = readFileSync(current, 'utf8');
    const card = text.match(/property="og:image" content="https:\/\/sudhanshu1402.github.io\/([^"]+)"/)[1];
    assert.ok(existsSync(new URL(card, root)));
    assert.ok(!seen.has(card));
    seen.add(card);
    for (const [, href] of text.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const target = new URL(href, current);
      if (target.protocol !== 'file:') continue;
      const page = target.pathname.endsWith('/') ? target.pathname + 'index.html' : target.pathname;
      assert.ok(existsSync(page), href);
      if (target.hash && !target.hash.startsWith('#demo/')) {
        assert.ok(readFileSync(page, 'utf8').includes('id="' + target.hash.slice(1) + '"'), href);
      }
    }
  }
});
