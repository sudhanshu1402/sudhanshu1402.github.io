import {apiSession, questions, percentile} from './model.mjs';
const el=id=>document.getElementById(id);
function node(tag,text,cls='') {
  const item=document.createElement(tag);
  item.className=cls;
  item.textContent=text;
  return item;
}
const settings=['trace','interview','api','bench'];
function route() {
  const hash=location.hash.slice(1);
  const current=settings.includes(hash)?hash:'trace';
  for (const id of settings) {
    el(id).hidden=current!==id;
    document.querySelector('nav a[href="#'+id+'"]').setAttribute('aria-current',String(current===id));
  }
}
window.addEventListener('hashchange',route);
route();

let round=0, score=0;
function quiz() {
  const q=questions[round];
  el('round').textContent='Case '+(round+1)+' / '+questions.length+'   ·   '+q.name;
  el('question').textContent=q.title;
  el('lead').textContent=q.lead;
  el('facts').replaceChildren(...q.facts.map(s=>node('code',s)));
  el('feedback').replaceChildren();
  const buttons=q.choices.map((choice,i)=>{
    const button=node('button',choice);
    button.onclick=()=>{
      if (button.disabled) return;
      const ok=i===q.answer;
      if (ok) score++;
      buttons.forEach((b,n)=>{
        b.disabled=true;
        if(n===q.answer) b.className='correct';
        else if(i===n) b.className='wrong';
      });
      const last=round===questions.length-1;
      const title=node('strong',(ok?'Correct. ':'Best answer: '+q.choices[q.answer]+'. ')+(last?'Score '+score+' / '+questions.length:''));
      const more=node('a',q.next+' ↗');
      more.href=q.link;
      const next=node('button',last?'Try again':'Next case →','primary');
      next.onclick=()=>{
        if(last){score=0;round=0;} else round++;
        quiz();
        el('choices').firstElementChild.focus();
      };
      el('feedback').replaceChildren(title,node('p',q.reason),next,more);
      next.focus({preventScroll:true});
    };
    return button;
  });
  el('choices').replaceChildren(...buttons);
}
el('restart').onclick=()=>{round=0;score=0;quiz();};
quiz();

let api=apiSession();
const log=[];
function reset() {
  api=apiSession();
  el('request').reset();
  el('method').onchange();
  el('response').textContent='Ready';
  el('json').textContent='Send twice with the same key. Compare the order IDs.';
  log.length=0;
  el('history').replaceChildren();
}
function historyRow(s) {
  log.unshift(node('code',s));
  log.length=Math.min(log.length,4);
  el('history').replaceChildren(...log);
}
el('method').onchange=()=>{el('key').disabled=el('qty').disabled=el('method').value==='GET';};
el('request').onsubmit=e=>{
  e.preventDefault();
  const method=el('method').value;
  const {status,headers,body}=api.send({role:el('role').value,method,key:el('key').value,qty:el('qty').valueAsNumber});
  el('response').textContent=status+' '+({200:'OK',201:'Created',400:'Bad request',401:'Unauthorized',403:'Forbidden',409:'Conflict',422:'Invalid quantity',429:'Too many requests'})[status];
  el('json').textContent=Object.entries(headers).map(([k,v])=>k+': '+v).join('\n')+'\n\n'+JSON.stringify(body,null,2);
  historyRow(method+'  /orders  ·  '+status+(headers.Replay?'  ·  replay':''));
};
el('tick').onclick=()=>{api.tick();historyRow('+60 s  ·  3 requests available');el('response').textContent='Quota reset';el('json').textContent='Saved orders are still available.';};
el('clear').onclick=reset;
reset();

function trace(data) {
  const rows=data[el('scenario').value];
  const total=rows[0].end;
  const ms=v=>v.toFixed(1)+' ms';
  el('summary').textContent=rows[0].status+'  /  '+ms(total);
  el('axis').replaceChildren(...[0,.5,1].map(x=>node('span',Math.round(total*x)+' ms')));
  const bars=rows.map((r,i)=>{
    const duration=r.end-r.start;
    const bar=node('button','',r.status===504?'slow':'');
    const track=node('span','','track');
    const fill=node('i','');
    fill.style.left=(100*r.start/total)+'%';
    fill.style.width=(100*duration/total)+'%';
    track.append(fill);
    bar.append(node('span',r.name),track,node('span',ms(duration)));
    bar.onclick=()=>{
      bars.forEach(b=>b.setAttribute('aria-pressed',String(b===bar)));
      const details=el('detail');
      details.replaceChildren(node('small','Span '+(i+1)+' / '+rows.length),node('h3',r.name),node('code',r.status+'  ·  '+ms(duration)));
      if (r.parent!==null) details.append(node('p','Called by '+rows[r.parent].name));
      for (const event of r.events) details.append(node('small','+'+ms(event.ms)),node('div',event.message));
    };
    return bar;
  });
  el('waterfall').replaceChildren(...bars);
  bars[rows.length>4?4:3].click();
}
function chart(samples) {
  const reads=el('workload').value==='reads';
  const labels=reads?['Sequential','Concurrent']:['Repeated scan','Build and query a Map'];
  const rows=samples.filter(r=>r[0]===el('workload').value);
  const series=[2,3].map(i=>rows.map(r=>Number(r[i])));
  const times=series.map(a=>percentile(a,Number(el('stat').value)));
  const box=el('chart');
  box.replaceChildren();
  const max=Math.max(...series.flat());
  labels.forEach((label,i)=>{
    const head=node('div','','line');
    head.append(node('b',label),node('code',times[i].toFixed(2)+' ms'));
    const bar=node('div','','bar');
    const fill=node('i','');
    fill.style.width=100*times[i]/Math.max(...times)+'%';
    bar.append(fill);
    const spark=node('div','','spark');
    for(const [j,v] of series[i].entries()) {
      const mark=node('i','');
      mark.style.height=(100*v/max)+'%';
      mark.title='Trial '+(j+1)+' · '+v+' ms';
      spark.append(mark);
    }
    box.append(head,bar,spark);
  });
  box.append(node('p','Thin bars show all 100 trials in order, on a shared scale from 0 to '+max.toFixed(2)+' ms.'));
  el('methodText').textContent=reads?'Two independent timers simulate 8 ms and 12 ms reads. Compare waiting for each in turn with starting both together. A dependent second read cannot use this shortcut.':'Look up 500 IDs in 10,000 rows. Compare searching the array each time with building a fresh Map and querying it. The index costs memory and its build time is included.';
}
async function load(path) {
  const r=await fetch(path);
  if (!r.ok) throw Error(path);
  return r;
}
function failed(id) {
  el(id).querySelector('.surface').replaceChildren(node('p','Could not load the sample data. Reload this page to retry.','pad'));
}
load('traces.json').then(r=>r.json()).then(data=>{
  el('runtime').textContent='Node.js '+data.node+' · '+data.platform+' '+data.arch;
  el('scenario').onchange=()=>trace(data.traces);
  trace(data.traces);
}).catch(()=>failed('trace'));
load('samples.csv').then(r=>r.text()).then(csv=>{
  const samples=csv.trim().split('\n').slice(1).map(line=>line.split(','));
  el('stat').onchange=el('workload').onchange=()=>chart(samples);
  chart(samples);
}).catch(()=>failed('bench'));
