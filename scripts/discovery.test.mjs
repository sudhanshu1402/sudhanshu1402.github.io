import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const home = 'https://sudhanshu1402.github.io/';
const data = html => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);

test('the homepage and short profile describe the same developer', () => {
  const graph = data(read('index.html'))['@graph'];
  const person = graph.find(x => x['@type'] === 'Person');
  const site = graph.find(x => x['@type'] === 'WebSite');
  const brief = read('brief/index.html');
  const profile = data(brief);
  assert.equal(profile['@type'], 'ProfilePage');
  assert.equal(site.publisher['@id'], person['@id']);
  assert.equal(profile.url, home + 'brief/');
  assert.equal(profile.mainEntity['@id'], person['@id']);
  assert.equal(person.name, 'Sudhanshu Singh');
  assert.deepEqual(person.sameAs, profile.mainEntity.sameAs);
  for (const url of person.sameAs) assert.ok(brief.includes('href="' + url + '"'));
});

test('visible bylines, article data and canonical URLs agree', () => {
  for (const dir of readdirSync(new URL('../notes/', import.meta.url), {withFileTypes:true}).filter(d => d.isDirectory())) {
    const html = read('notes/' + dir.name + '/index.html');
    const post = data(html);
    assert.equal(post['@type'], 'BlogPosting');
    assert.equal(post.url, home + 'notes/' + dir.name + '/');
    assert.ok(html.includes('rel="canonical" href="' + post.url + '"'));
    assert.ok(html.includes('<h1>' + post.headline + '</h1>'));
    assert.equal(post.author['@id'], home + '#person');
    assert.equal(post.author.url, home + 'brief/');
    assert.ok(html.includes('rel="author" href="../../brief/">' + post.author.name + '</a>'));
    assert.ok(read(new URL(post.image).pathname.slice(1)).length > 0);
  }
});

test('the archive stays accessible but only current pages are submitted for indexing', () => {
  const archive = read('legacy-macos-portfolio/index.html');
  assert.ok(archive.includes('name="robots" content="noindex"'));
  assert.ok(archive.includes(home + 'Sudhanshu-Singh.pdf'));
  assert.ok(!read('sitemap.xml').includes('legacy-macos-portfolio'));
  const urls = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
  assert.ok(urls.includes(home) && urls.includes(home + 'brief/'));
  assert.equal(new Set(urls).size, urls.length);
  for (const url of urls) {
    const html = read(new URL(url).pathname.slice(1) + 'index.html');
    assert.doesNotMatch(html, /<meta[^>]*noindex/i);
    assert.ok(html.includes('rel="canonical" href="' + url + '"'), url);
  }
});

test('author affiliations are visible and match the profile', () => {
  const html = read('brief/index.html');
  const person = data(html).mainEntity;
  const body = html.split('<body>')[1];
  for (const key of ['worksFor', 'alumniOf', 'workLocation']) assert.ok(body.includes(person[key].name));
  assert.equal(person.alumniOf.name, 'NMIMS MPSTME');
  assert.ok(body.includes('prometheus/client_js/pull/899'));
});

test('the Keel answer, author and dataset agree with the downloadable results', () => {
  const html = read('recovery/index.html');
  const [report, dataset] = data(html)['@graph'];
  assert.equal(report.author['@id'], home + '#person');
  assert.deepEqual(report.author, dataset.creator);
  assert.equal(report.mainEntity['@id'], dataset['@id']);
  assert.equal(dataset.distribution.contentUrl, home + 'recovery/trials.csv');
  assert.equal(dataset.distribution.encodingFormat, 'text/csv');
  const body = html.split('<body>')[1];
  assert.ok(body.includes('rel="author" href="../brief/">' + report.author.name));
  assert.ok(body.includes('href="trials.csv"'));
  assert.ok(body.includes('id="results"'));
  const rows = read('recovery/trials.csv').trim().split('\n').slice(1).map(row => row.split(','));
  for (const scenario of ['before-save', 'no-dedupe']) {
    const group = rows.filter(row => row[1] === scenario);
    const sum = i => group.reduce((total, row) => total + Number(row[i]), 0);
    assert.equal(group.length, 250);
    assert.ok(body.includes('wrote ' + sum(5) + ' files'));
    assert.ok(body.includes('Both groups made ' + sum(4) + ' attempts'));
  }
  for (const slug of ['replay', 'delivery']) assert.ok(read('notes/' + slug + '/index.html').includes('../../recovery/#results'));
});
