import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Pool, timestamp, conflict, puzzle, solve, score} from '../playground/core.mjs';

test('the rotating peer selection skips every offline combination', () => {
  for (let mask=0; mask<8; mask++) {
    const pool = new Pool();
    pool.active = [1,2,4].map(bit => Boolean(bit & mask));
    for(let i=0; i<12; i++) pool.route();
    const online = pool.active.filter(Boolean).length;
    assert.deepEqual(pool.hits, pool.active.map(on => on ? 12/online : 0));
    assert.equal(pool.rejected, online ? 0 : 12);
    assert.equal(pool.sent,12);
    pool.active.fill(true);
    assert.ok(pool.route() >= 0);
  }
});
test('routing resumes after the last selected peer', () => {
  const pool = new Pool();
  assert.equal(pool.route(),1);
  pool.active[2]=false;
  assert.equal(pool.route(),0);
  assert.equal(pool.route(),1);
  pool.active[2]=true;
  assert.equal(pool.route(),2);
});
test('timestamps handle time zones, the epoch, and numeric units', () => {
  assert.equal(timestamp('0','ms').iso,'1970-01-01T00:00:00.000Z');
  assert.equal(timestamp('1970-01-01T05:30:00+05:30').unix,0);
  assert.equal(timestamp('-1','s').unix,-1000);
  assert.equal(timestamp('2024-02-29').unix,1709164800000);
  assert.equal(timestamp('1000','ms').unix,1000);
});
test('invalid calendar dates, ambiguous times and overflow are rejected', () => {
  for (const s of ['', '2023-02-29','2025-04-31','2026-13-01','1.9','2025-03-01T12:00','2026-01-01T24:01Z','100000000000000000000','8640000000000001']) assert.equal(timestamp(s),null);
});
test('puzzle has exactly one solution and hints leave the original unchanged', () => {
  const original = puzzle.slice();
  const answer = solve(puzzle);
  assert.equal(answer.length,81);
  assert.ok(answer.every((v,i) => v && !conflict(answer,i)));
  for (const [i,n] of puzzle.entries()) {
    if (n) {assert.equal(answer[i],n);continue;}
    for (let j=1; j<=9; j++) {
      if (answer[i]===j) continue;
      const other=puzzle.slice();
      other[i]=j;
      assert.equal(solve(other),null);
    }
  }
  assert.deepEqual(puzzle,original);
});
test('conflicting row, column or box entries never produce a solution', () => {
  for(const j of [5,36,10]) {
    const row = Array(81).fill(0);
    row[0]=row[j]=5;
    assert.equal(conflict(row,0),true);
    assert.equal(solve(row),null);
  }
  assert.equal(solve([]),null);
});
test('typing metrics use five characters per word and guard the starting instant',()=>{
  assert.deepEqual(score('','hello',0),{speed:0,accuracy:0});
  assert.deepEqual(score('help!','hello',30000),{speed:2,accuracy:60});
});
test('home, sitemap and playground links agree',()=>{
  const read = name => readFileSync(new URL('../'+name,import.meta.url),'utf8');
  assert.equal(read('index.html').match(/href="playground\/"/g).length,3);
  assert.match(read('sitemap.xml'),/https:\/\/sudhanshu1402\.github\.io\/playground\//);
  const page=read('playground/index.html');
  const script=read('playground/play.mjs');
  for(const [,id] of page.matchAll(/class="tile" href="#([a-z]+)"/g))assert.ok(script.includes("['"+id+"',"));
});
