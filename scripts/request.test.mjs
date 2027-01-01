import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {apiSession,percentile,questions} from '../request/model.mjs';

const read=name=>readFileSync(new URL('../request/'+name,import.meta.url),'utf8');
const write={method:'POST',role:'writer',key:'alpha',qty:1};

test('authorization precedes quota and the shared quota survives role changes',()=>{
  const api=apiSession();
  for (const role of ['none','unknown','']) assert.equal(api.send({...write,role}).status,401);
  assert.equal(api.send({...write,role:'reader'}).status,403);
  assert.equal(api.send({...write,method:'DELETE'}).status,405);
  for (const key of ['alpha','beta','gamma']) assert.equal(api.send({...write,key}).status,201);
  const request={role:'reader',method:'GET'};
  assert.deepEqual(api.send(request).headers,{'X-Remaining':0,'Retry-After':60});
  assert.equal(api.send(request).status,429);
  api.tick();
  assert.deepEqual(api.send(request).body.orders.map(o=>o.id),[42,43,44]);
  assert.equal(apiSession().send(request).body.orders.length,0);
});

test('lost replies, conflicting retries and duplicate IDs',()=>{
  const api=apiSession();
  const first=api.send(write);
  const retry=api.send(write);
  assert.equal(first.status,201);
  assert.equal(retry.status,200);
  assert.equal(retry.headers.Replay,true);
  assert.deepEqual(retry.body,first.body);
  assert.equal(api.send({...write,qty:99}).status,409);
  api.tick();
  assert.equal(api.send(write).body.id,42);
  assert.equal(api.send({...write,key:'beta',qty:99}).body.id,43);
});

test('reject empty keys and invalid quantities without creating an order',()=>{
  for(const qty of [0,-1,NaN,1.01,100,Infinity,'','1',null,undefined]){
    const api=apiSession();
    assert.equal(api.send({...write,qty}).status,422);
    assert.equal(api.send({...write,key:''}).status,400);
    assert.equal(api.send({...write,method:'GET'}).body.orders.length,0);
  }
});

test('nearest rank uses complete paired trials and preserves their order',()=>{
  const values=[7,1,4,3];
  assert.equal(percentile(values,.5),3);
  assert.equal(percentile(values,.95),7);
  assert.deepEqual(values,[7,1,4,3]);
  for (const v of [[],[NaN],[-1]]) assert.throws(()=>percentile(v,.5));
  for (const k of [0,1.01,NaN]) assert.throws(()=>percentile(values,k));
  const rows=read('samples.csv').trim().split('\n').slice(1).map(row=>row.split(','));
  assert.equal(rows.length,200);
  for (const key of ['reads','join']) {
    const subset=rows.filter(r=>r[0]===key);
    assert.deepEqual(subset.map(r=>+r[1]),Array.from({length:100},(_,i)=>i+1));
    assert.ok(subset.every(r=>r.length===4&&r.slice(2).every(n=>Number.isFinite(+n)&&+n>0)));
  }
});

test('trace events stay inside their spans and quiz links point to working tools',()=>{
  const {cold,timeout,warm}=JSON.parse(read('traces.json')).traces;
  assert.equal(warm[3].status,'HIT');
  assert.equal(timeout[0].status,504);
  assert.equal(cold[3].status,'MISS');
  assert.ok(cold[5].start<cold[4].end&&cold[5].end<cold[4].end);
  for (const spans of [warm,cold,timeout]) for(const item of spans){
    const parent=spans[item.parent]??spans[0];
    assert.ok(parent.start<=item.start&&item.end<=parent.end);
    assert.ok(item.events.every(event=>event.ms>=item.start&&event.ms<=item.end));
  }
  const page=read('index.html');
  for(const q of questions) {
    assert.ok(q.choices[q.answer]);
    assert.ok(page.includes('id="'+q.link.slice(1)+'"'));
  }
});
