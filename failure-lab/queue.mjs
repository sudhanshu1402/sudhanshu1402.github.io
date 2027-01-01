export function start() {
  return {time:0, queue:[], retry:[], held:[], clients:0, rejected:0, done:0, duplicated:0,
    deduped:0, effects:new Set(), accepted:0, last:[], current:0}
}

export function pending(s) {
  return s.queue.length + s.retry.length + s.held.length
}

export function tick(state, {load=6, workers=2, redis=true, downstream=true, safe=true, crash=false}={}) {
  const s = {...state, time:state.time+1, last:[], current:0}
  const traffic = Math.min(20,Math.max(0,Math.trunc(load)))
  s.clients += traffic
  if (!redis) {
    s.rejected += traffic
    s.last.push(traffic+' rejected at the API. Redis is unreachable.')
    return s
  }
  s.queue = [...state.queue]
  s.retry = []
  s.held = []
  for (const entry of state.held) {
    if (entry.due <= s.time) {
      s.queue.push(entry.id)
      s.last.push('Lease expired. Redelivering #'+entry.id+'.')
    } else s.held.push(entry)
  }
  for (const entry of state.retry) {
    if (entry.due <= s.time) s.queue.push(entry.id)
    else s.retry.push(entry)
  }
  for (let i=0; i<traffic; i++) s.queue.push(++s.accepted)
  const batch = s.queue.splice(0,4*Math.max(0,Math.min(5,Math.trunc(workers))))
  if (!downstream) {
    for (const id of batch) s.retry.push({id,due:s.time+3})
    s.last.push(batch.length+' writes deferred for three ticks. Sink offline.')
    return s
  }
  s.effects = new Set(state.effects)
  for (const id of batch) {
    if (!s.effects.has(id)) s.effects.add(id)
    else if (safe) {
      s.deduped++
      s.last.push('Sink recognized #'+id+' and skipped a repeat.')
    } else {
      s.duplicated++
      s.last.push('Sink wrote #'+id+' again.')
    }
    if (crash && id===batch[0]) {
      s.held.push({id,due:s.time+3})
      s.last.push('Worker crashed after writing #'+id+'. No acknowledgement.')
    } else {
      s.done++
      s.current++
    }
  }
  if (!s.last.length) s.last.push(s.current+' acknowledged. '+s.queue.length+' waiting.')
  return s
}

export function experiment(safe) {
  let state = start()
  return Array.from({length:60},(_,index)=>{
    const t = index+1
    state = tick(state,{load:t<=30?10:0, workers:t<=30?2:4, redis:t<9||t>12,
      downstream:t<18||t>22, crash:[4,14,24,32].includes(t), safe})
    const {accepted,rejected,done,duplicated,deduped} = state
    return {t,accepted,rejected,done,pending:pending(state),writes:state.effects.size+duplicated,duplicated,deduped}
  })
}
