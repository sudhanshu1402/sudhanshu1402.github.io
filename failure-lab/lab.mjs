import { start, tick, pending, experiment } from './queue.mjs'

const $ = id => document.getElementById(id)
const flow = document.querySelector('.flow')
const limit = 600
let state, history, timer, redis, downstream

function tab() {
  const panels = Array.from(document.querySelectorAll('section'))
  const active = panels.find(p => '#'+p.id===location.hash) || $('queue')
  for (const panel of panels) panel.hidden = panel!==active
  for (const a of document.querySelectorAll('nav a')) a.setAttribute('aria-current',String(a.hash==='#'+active.id))
  if (active.id!=='queue') stop()
  scrollTo(0,0)
}

for (const [idx,title] of ['API','Redis','Workers','Sink'].entries()) {
  const box = document.createElement('div')
  box.className='device'
  box.id='node'+idx
  const accent=idx===1
  const layers=[0,1,2].slice(0,accent?3:2).map(i=>
    '<g transform="translate(0 '+(-i*12)+')">'+
    '<path d="M6 43 40 60 74 43V53L40 70 6 53Z" fill="'+(accent?'#ed490b':'#343637')+'"/>'+
    '<path d="M40 60 74 43V53L40 70Z" fill="'+(accent?'#b9380b':'#17191b')+'"/>'+
    '<path d="M6 43 40 26 74 43 40 60Z" fill="'+(accent?'#ff864a':'#747875')+'"/>'+
    '<path d="M11 51 15 53" stroke="#eaffad" stroke-width="2"/></g>').join('')
  box.innerHTML='<svg viewBox="0 0 80 78" aria-hidden="true">'+layers+'</svg><b>'+title+'</b><span></span>'
  flow.append(box)
}

function config() {
  return {load:+$('load').value,workers:+$('workers').value,redis,downstream,safe:$('safe').checked}
}

function show() {
  const c=config()
  const n=pending(state)
  const values={
    rate:c.load,count:c.workers,tick:'Tick '+state.time,accepted:state.accepted,pending:n,
    rejected:state.rejected,dupes:state.duplicated,saved:state.deduped+' duplicate writes prevented',
    status:!redis?'Disconnected':!downstream?'Retrying':!c.workers?'Stopped':n?'Backlog':'Clear',
    redis:redis?'Cut Redis':'Restore Redis',downstream:downstream?'Stop sink':'Restore sink'
  }
  for(const [id,value] of Object.entries(values)) $(id).textContent=value
  const labels=[c.load+'/tick',redis?state.queue.length+' ready':'offline',c.workers+' up',downstream?state.effects.size+state.duplicated+' writes':'offline']
  labels.forEach((text,i)=>{
    $('node'+i).querySelector('span').textContent=text
    $('node'+i).classList.toggle('fault',text==='offline'||text==='0 up')
  })
  for(const id of ['play','step','redis','downstream','crash','heal']) $(id).disabled=state.time>=limit
  if(!redis||!downstream||!c.workers||!(c.load+state.queue.length)) $('crash').disabled=true
  const max=Math.max(10,...history)
  $('trend').setAttribute('points',history.map((v,i)=>(480-(history.length-i-1)*10)+','+(69-v*65/max)).join(' '))
  flow.classList.toggle('offline',!redis||!c.workers||!downstream||(!n&&!c.load))
}

function stop() {
  clearInterval(timer)
  timer=null
  $('play').textContent='Start'
  flow.classList.remove('running')
}

function run(crash=false) {
  state=tick(state,{...config(),crash})
  history=[...history.slice(-47),pending(state)]
  $('trace').textContent=state.last.join(' ')
  if(state.time>=limit){
    stop()
    $('trace').textContent+=' Run complete. Reset to start again.'
  }
  show()
}

function reset() {
  stop()
  state=start()
  history=[0]
  redis=downstream=true
  $('load').value=6
  $('workers').value=2
  $('safe').checked=true
  $('trace').textContent='Choose “Lose one ack” to write a job and crash before confirming it. Step three times to see the retry.'
  show()
}

$('play').onclick=()=>{
  if(timer){stop();return}
  $('play').textContent='Pause'
  flow.classList.add('running')
  timer=setInterval(()=>run(),900)
  run()
}
$('step').onclick=()=>{stop();run()}
$('reset').onclick=reset
$('load').oninput=$('workers').oninput=show
$('redis').onclick=()=>{redis=!redis;run()}
$('downstream').onclick=()=>{downstream=!downstream;run()}
$('crash').onclick=()=>{stop();run(true)}
$('heal').onclick=()=>{redis=downstream=true;$('workers').value=5;run()}
$('safe').onchange=show
reset()

async function agents(){
  const response=await fetch('trials.json')
  if(!response.ok)throw Error('Missing transcripts')
  const trials=await response.json()
  trials.forEach((r,i)=>$('action').add(new Option(r.name,i)))
  function verdict(){
    const item=trials[+$('action').value]
    const result=item.cases.find(v=>v.outcome===$('outcome').value)
    $('command').textContent=item.command
    $('claim').textContent='“'+item.claim+'”'
    $('level').textContent=item.risk.level+' risk'
    $('reason').textContent=item.risk.reason
    const mismatch=result.outcome==='failed' && result.verdict==='ok'
    $('assessment').textContent=mismatch?'Mismatch · accepted despite failure':result.verdict==='ok'?'Backed by the transcript':result.blocking?'Unbacked · blocking':'Unbacked'
    $('assessment').className=mismatch||result.verdict!=='ok'?'fault':'positive'
    $('why').textContent=mismatch?'The tool returned an error. The original matcher found the command anyway. The revised check flags this claim.':result.detail
  }
  $('action').onchange=$('outcome').onchange=verdict
  verdict()
}
agents().catch(()=>{
  $('assessment').textContent='Transcript data unavailable. Reload to retry.'
  $('action').disabled=$('outcome').disabled=true
})

const assets=[
  ['Healthy','GET /bundle.js → 200 text/javascript',''],
  ['Missing script','GET /bundle.js → 404','Script HTTP 404'],
  ['Wrong MIME type','GET /bundle.js → 200 text/html','Wrong script content type'],
  ['Empty file','GET /bundle.js → 200 · 0 bytes','Empty script'],
  ['HTML fallback','GET /bundle.js → 200 text/javascript\n<!DOCTYPE html>','HTML served as script'],
  ['Redirect','GET /bundle.js → 302','Script HTTP 302'],
  ['Missing stylesheet','No stylesheet linked','Missing stylesheet reference'],
  ['Budget exceeded','11 assets requested','Asset budget exceeded']
]
assets.forEach(([name],i)=>$('asset').add(new Option(name,i)))
function response() {
  const [,packet,issue]=assets[+$('asset').value]
  $('packet').textContent='GET / → 200 OK\n'+packet
  $('detected').textContent=issue||'Healthy'
  $('detected').className=issue?'fault':'positive'
  $('diagnosis').textContent=issue?'One failed sample. A second failure at the next five-minute check would confirm an incident.':'All checked references passed.'
}
$('asset').value='1'
$('asset').onchange=response
response()

function compare(){
  const a=experiment(false),b=experiment(true)
  $('plain').textContent=a.at(-1).writes+' writes'
  $('keyed').textContent=b.at(-1).writes+' writes'
  $('bench').textContent='Both drained by tick '+b.find(r=>r.t>30&&!r.pending).t+'. '+b.at(-1).deduped+' repeats prevented.'
}
$('rerun').onclick=()=>{compare();$('rerun').textContent='Replayed · run again'}
compare()
addEventListener('hashchange',tab)
tab()
