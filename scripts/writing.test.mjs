import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('the article medians match the local experiment', () => {
  const rows = read('notes/leases/trials.csv').trim().split('\n').slice(1);
  const article = read('notes/leases/index.html');
  assert.equal(rows.length, 50);
  for (const lease of [50, 200]) {
    const trials = rows.map(row => row.split(',')).filter(row => +row[1] === lease);
    assert.equal(trials.length, 25);
    assert.equal(new Set(trials.map(row => row[0])).size, 25);
    assert.ok(trials.every(row => row[2] === '10' && row[4] === '1' && row[5] === 'true'));
    const median = trials.map(row => Number(row[3])).sort((a, b) => a - b)[12];
    assert.ok(article.includes(lease + ' ms lease</span><strong>' + median + ' ms'));
  }
});

test('all listed notes have a matching feed item, article, and sitemap entry', () => {
  const notes = [...read('index.html').matchAll(/href="(notes\/[a-z-]+\/)"/g)].map(m => m[1]);
  const rss = read('notes/feed.xml');
  assert.equal(notes.length, 7);
  for (const slug of ['delivery', 'claims', 'leases', 'drain', 'replay', 'queue', 'evidence']) {
    assert.ok(notes.includes('notes/' + slug + '/'));
  }
  assert.equal(new Set(notes).size, notes.length);
  assert.equal(rss.match(/<item>/g).length, notes.length);
  for (const note of notes) {
    const url = 'https://sudhanshu1402.github.io/' + note;
    const article = read(note + 'index.html');
    const title = article.match(/<h1>(.*?)<\/h1>/)[1];
    assert.ok(rss.includes('<title>' + title + '</title><link>' + url + '</link>'));
    assert.ok(article.includes('rel="canonical" href="' + url + '"'));
    assert.ok(read('sitemap.xml').includes('<loc>' + url + '</loc>'));
  }
});
