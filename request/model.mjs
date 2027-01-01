export function apiSession() {
  const keys = new Map();
  let quota = 3;
  let now = 0;
  const reply = (status, body, headers={}) => ({
    status, headers:{'X-Remaining':quota,...headers}, body
  });
  return {
    tick() { now+=60; quota=3; },
    send({role,method,key,qty}) {
      if (!['reader','writer'].includes(role)) return reply(401,'Choose a demo identity.');
      if (!['GET','POST'].includes(method)) return reply(405,'Unknown method.');
      if (method==='POST' && role!=='writer') return reply(403,'This identity can only read.');
      if (!quota) return reply(429,'Shared request limit reached.',{'Retry-After':60});
      quota--;
      if (method==='GET') return reply(200,{orders:[...keys.values()]});
      if (!['alpha','beta','gamma'].includes(key)) return reply(400,'Choose an idempotency key.');
      if (!Number.isInteger(qty)||qty<1||qty>99) return reply(422,'Use a quantity from 1 to 99.');
      const old=keys.get(key);
      if (old) return old.qty===qty ? reply(200,old,{'Replay':true}) : reply(409,'That key already identifies a different order.');
      const order={id:42+keys.size,qty,createdAt:now};
      keys.set(key,order);
      return reply(201,order);
    }
  };
}

export function percentile(values,p) {
  if (!values.length || !(p>0 && p<=1) || !values.every(v=>Number.isFinite(v)&&v>=0)) throw Error('Invalid sample');
  return [...values].sort((a,b)=>a-b)[Math.ceil(p*values.length)-1];
}

export const questions=[
  {
    name:'A slow order', title:'Shipping or storage?',
    lead:'The page takes about 300 ms after a cache miss. You can speed up one call. Which change would help most?',
    facts:['Order data  ·  266 ms','Shipping  ·  77 ms','Both start at about 26 ms'],
    choices:['Halve the shipping time','Run both calls concurrently','Halve the order read time'],
    answer:2, reason:'Both calls already overlap. Shipping finishes first. The order read holds up the response, so halving it saves about 133 ms.',
    next:'Trace the two calls', link:'#trace'
  },
  {
    name:'A missing reply', title:'Did the write happen?',
    lead:'The client lost its connection after sending a new order. It has no order ID yet. What should it do first?',
    facts:['POST /orders  ·  quantity 2','Idempotency key  ·  alpha','Response  ·  connection lost'],
    choices:['Retry the same body and key','Retry with a new key','Change the quantity to zero'],
    answer:0, reason:'The server may already have saved the order. Reusing the key and payload lets it return that order. A fresh key could create a duplicate.',
    next:'Replay a write', link:'#api'
  },
  {
    name:'A busy client', title:'Why did retries spike?',
    lead:'A client keeps repeating a rejected request immediately. Pick the first change you would make.',
    facts:['GET /orders  ·  429','X-Remaining  ·  0','Retry-After  ·  60 seconds'],
    choices:['Add three workers','Wait at least 60 seconds, then spread retries','Refresh the identity'],
    answer:1, reason:'The quota is shared. More workers spend it faster. Respect the retry delay, add jitter and cap the number of attempts.',
    next:'Test the quota', link:'#api'
  }
];
