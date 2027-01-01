import {performance} from 'node:perf_hooks';
import {setTimeout as wait} from 'node:timers/promises';
import {writeFile} from 'node:fs/promises';
import {strict as assert} from 'node:assert';

async function capture(mode) {
  const start = performance.now();
  const elapsed = () => Math.round((performance.now()-start)*10)/10;
  const spans = [];
  async function span(name, parent, action) {
    const row = {name, parent, start:elapsed(), events:[]};
    spans.push(row);
    const record = message => row.events.push({ms:elapsed(), message});
    try {
      row.status = await action(record);
      return row.status;
    } finally {
      row.end = elapsed();
    }
  }
  await span('GET /orders/42', null, async log => {
    log('Request accepted by gateway');
    await span('Session',0,async note=>{ await wait(14); note('Demo session verified'); return 200; });
    const status = await span('Order service',0,async note=>{
      const hit = mode === 'warm';
      await span('Cache',2,async line=>{await wait(10);line(hit?'Order 42 found':'No entry for order 42');return hit?'HIT':'MISS';});
      if (hit) return 200;
      const timeout = mode === 'timeout';
      const [order] = await Promise.all([
        span('Order store',2,async line=>{
          line('Lookup started');
          await wait(timeout?400:265);
          line(timeout?'Read budget exhausted':'One row returned');
          return timeout?504:200;
        }),
        span('Shipping',2,async line=>{await wait(76);line('Delivery estimate ready');return 200;})
      ]);
      note(order===200?'Order assembled':'Order unavailable');
      return order;
    });
    await wait(7);
    log('Response sent');
    return status;
  });
  return spans;
}

async function pair(parallel) {
  const run = async (ms, value) => {await wait(ms);return value;};
  return parallel ? Promise.all([run(8,12),run(12,19)]) : [await run(8,12),await run(12,19)];
}
const records = Array.from({length:10000},(_,id)=>({id,amount:id%97}));
const ids = Array.from({length:500},(_,i)=>(i*7919)%records.length);
function join(indexed) {
  const index = indexed ? new Map(records.map(row=>[row.id,row])) : null;
  return ids.map(id=>(index ? index.get(id) : records.find(row=>row.id===id)).amount);
}
const traces = {};
for (const mode of ['cold','warm','timeout']) traces[mode]=await capture(mode);
const lines = ['workload,trial,baseline_ms,variant_ms'];
for (const [name,task] of [['reads',pair],['join',join]]) {
  const warmups=name==='join'?50:10;
  for (let i=1-warmups;i<=100;i++) {
    const results=[], times=[];
    for (const variant of i%2?[0,1]:[1,0]) {
      const start=performance.now();
      results[variant]=await task(variant);
      times[variant]=(performance.now()-start).toFixed(4);
    }
    assert.deepEqual(results[0],results[1]);
    if (i>0) lines.push([name,i,...times].join(','));
  }
}
await writeFile('samples.csv',lines.join('\n')+'\n');
await writeFile('traces.json',JSON.stringify({node:process.version,platform:process.platform,arch:process.arch,traces},null,2)+'\n');
