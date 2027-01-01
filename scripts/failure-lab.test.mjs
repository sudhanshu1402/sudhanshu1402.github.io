import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { start, tick, pending, experiment } from '../failure-lab/queue.mjs'
import { classifyRisk } from '../playground/labs/risk.mjs'

test('both replay modes clear the same backlog but write different totals',()=>{
  for(const safe of [false,true]){
    const rows=experiment(safe)
    for(const {t,accepted,rejected,done,pending,writes} of rows){
      assert.equal(accepted+rejected,Math.min(t,30)*10)
      assert.equal(done+pending,accepted)
      assert.ok(writes>=done)
    }
    assert.equal(rows.find(r=>r.t>30 && r.pending===0).t,36)
    assert.equal(Math.max(...rows.map(r=>r.pending)),95)
    assert.deepEqual(rows.at(-1),{t:60,accepted:260,rejected:40,done:260,pending:0,
      writes:safe?260:264,duplicated:safe?0:4,deduped:safe?4:0})
  }
})

test('512 failure patterns preserve accepted work and drain after recovery',()=>{
  for(let mask=0;mask<512;mask++){
    let s=start()
    for(let i=0;i<48;i++){
      const t=i%9
      s=tick(s,{load:i>26?0:5,workers:i>26?5:mask%5,redis:i>26||!!(mask&1<<t),
        downstream:i>26||!!(mask&1<<(8-t)),crash:i<26&&t%3===0,safe:true})
      assert.equal(s.done+pending(s),s.accepted)
      assert.equal(s.clients,s.rejected+s.accepted)
      assert.equal(s.duplicated,0)
    }
    assert.equal(pending(s),0)
  }
})

test('the transcript replay preserves the original missed claims and risk labels',()=>{
  const rows=JSON.parse(readFileSync(new URL('../failure-lab/trials.json',import.meta.url)))
  assert.equal(rows.length,4)
  for(const row of rows){
    assert.deepEqual(row.risk,JSON.parse(JSON.stringify(classifyRisk('Bash',{command:row.command}))))
    assert.deepEqual(row.cases.map(c=>c.outcome),['denied','failed','passed','retry'])
    assert.deepEqual(row.cases.map(c=>c.verdict),['unbacked',row.command.startsWith('npm run')||row.command==='npm test'?'unbacked':'ok','ok','ok'])
  }
})

test('the downloadable comparison matches every simulated tick and every claim',()=>{
  const read=name=>readFileSync(new URL('../failure-lab/'+name,import.meta.url),'utf8')
  const csv=read('delivery.csv').trim().split('\n')
  assert.equal(csv.length,121)
  assert.deepEqual(csv.slice(1),[false,true].flatMap(flag=>experiment(flag).map(row=>[flag,...Object.values(row)].join(','))))
  const revised=JSON.parse(read('revised.json'))
  assert.deepEqual(revised.map(row=>row.command),JSON.parse(read('trials.json')).map(row=>row.command))
  for(const row of revised) assert.deepEqual(row.cases.map(c=>c.verdict),['unbacked','unbacked','ok','ok'])
})
