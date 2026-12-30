import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { rangeAt, validateRange, blocks, gzip, maxFile, classifyRisk, REGIONS, routeWrite } from '../playground/labs/logic.mjs';

const bytes = readFileSync(new URL('../playground/labs/allocator.wasm',import.meta.url));
const module = new WebAssembly.Module(bytes);
const allocator = () => new WebAssembly.Instance(module).exports;
test('the browser allocator splits spans and merges both neighbors', () => {
  assert.deepEqual(WebAssembly.Module.imports(module),[]);
  const a = allocator();
  assert.equal(a.reserve(0),-1);
  assert.equal(a.reserve(1025),-1);
  assert.deepEqual([a.reserve(320),a.reserve(384),a.reserve(320)],[0,320,704]);
  assert.equal(a.release(1),0);
  assert.equal(a.release(0),1);
  assert.equal(a.release(0),0);
  assert.equal(a.release(704),1);
  assert.equal(a.reserve(512),-1);
  assert.equal(a.release(320),1);
  assert.deepEqual(blocks(a),[{size:1024,offset:0,free:true}]);
  assert.equal(a.reserve(1024),0);
});
test('one-byte requests exhaust the pool without losing bookkeeping', () => {
  const a = allocator();
  for (let i=0;i<1024;i++) assert.equal(a.reserve(1),i);
  assert.equal(a.reserve(1),-1);
  for (let i=1023;i>=0;i--) assert.equal(a.release(i),1);
  assert.equal(a.blockCount(),1);
});
test('the probe covers every second and truncates the final range', () => {
  const size = statSync(new URL('../recovery/walkthrough.mp4',import.meta.url)).size;
  for(let i=0;i<60;i++){
    const r=rangeAt(i+0.51);
    assert.equal(r.second,i);
    assert.ok(r.start>=0 && r.end<size && r.start<=r.end);
    const n=Math.min(size-r.start,4096);
    const header='bytes '+r.start+'-'+r.end+'/'+size;
    assert.ok(validateRange(206,header,n,r));
    assert.ok(!validateRange(200,header,n,r));
    assert.ok(!validateRange(206,header,n-1,r));
    assert.ok(!validateRange(206,'bytes 0-1/2',n,r));
  }
  assert.equal(rangeAt(60).end,size-1);
  assert.equal(rangeAt(-1).second,0);
  assert.throws(()=>rangeAt(NaN));
});
test('gzip round-trips binary data, repeated text and empty files',async()=>{
  for (const input of [Buffer.alloc(0),Buffer.from([0,255,10,0,0,128]),Buffer.from('ok\n'.repeat(500))]){
    const result=await gzip(new Blob([input]));
    assert.equal(result.type,'application/gzip');
    assert.deepEqual(gunzipSync(Buffer.from(await result.arrayBuffer())),input);
  }
  await assert.rejects(gzip({size:maxFile+1}),RangeError);
  await assert.rejects(gzip(new Blob(['stop']),AbortSignal.abort()));
});
test('the highest matching nocap rule wins',()=>{
  assert.equal(classifyRisk('Read',{}).level,'low');
  assert.equal(classifyRisk('Write',{}).level,'medium');
  assert.equal(classifyRisk('Bash',{command:'sudo npm publish'}).level,'high');
  assert.equal(classifyRisk('Bash',{command:'git status'}).level,'medium');
});
test('region simulation handles all pairs, invalid destinations and missing tenants',()=>{
  for (const a of REGIONS) for(const b of REGIONS) {
    assert.equal(routeWrite(a,b).status,a===b?201:409);
    assert.equal(routeWrite(a,b).ok,a===b);
  }
  assert.equal(routeWrite('', 'EU').status,404);
  assert.equal(routeWrite('USA','unknown').status,400);
});
