import { startExample } from './workflows.js';

const get = id => document.getElementById(id);
function options(key, select) {
  const buttons = [...document.querySelectorAll('[data-' + key + ']')];
  return value => {
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button.dataset[key] === value));
      button.onclick = () => select(button.dataset[key]);
    }
  };
}

const evidence = options('view', showEvidence);
function showEvidence(id) {
  evidence(id);
  for (const panel of document.querySelectorAll('.evidence')) panel.hidden = panel.id !== id;
}
const moves = {
  workers: ['More calls, same limit.', 'The renderer is already returning 429s. Extra workers can amplify retries. Check the logs for the provider’s limit.'],
  index: ['The write takes 22 ms.', 'The trace shows a 92-second wait before the worker starts. Faster writes won’t remove this backlog.'],
  limit: ['The queue can drain.', 'Share a rate limit across workers and honor Retry-After. At 75 successful jobs per minute with 60 arriving, the 180 waiting jobs would clear in 12 minutes if those rates hold.']
};
const choice = options('fix', choose);
function choose(key) {
  choice(key);
  get('finding').replaceChildren();
  get('reset-case').hidden = !key;
  if (!key) return;
  const [title, detail] = moves[key];
  const label = document.createElement('strong');
  label.textContent = title;
  get('finding').append(label, detail);
}
get('reset-case').onclick = () => { choose(''); showEvidence('queue'); };
choose('');
showEvidence('queue');

let step = 0;
let slow = false;
const route = options('route', mode => changeRoute(mode));
const selected = options('node', number => explain(Number(number)));
function changeRoute(mode) {
  route(mode);
  slow = mode === 'slow';
  const times = slow ? ['18 ms', '92 s', '2.06 s', '22 ms'] : ['18 ms', '40 ms', '60 ms', '22 ms'];
  document.querySelectorAll('[data-node] small').forEach((node, i) => node.textContent = times[i]);
  explain(slow ? 1 : 0);
}
function explain(index) {
  step = index;
  selected(String(index));
  const stages = [
    ['202 Accepted', 'The API validates the request, adds a job to BullMQ and returns a job ID. Acceptance tells the caller the work was queued.'],
    [slow ? 'The job waits 92 seconds' : 'The worker picks up the job', slow ? 'Redis holds the backlog while workers retry the renderer. Queue wait accounts for most of the delay.' : 'A worker claims the job from the Redis-backed queue. The client can use the job ID to check progress.'],
    [slow ? 'The renderer pushes back' : 'Build the report', slow ? 'The renderer replies with HTTP 429. The worker waits two seconds before a successful retry.' : 'The worker hands the rows to the renderer and receives a file reference.'],
    [slow ? '94.1 seconds end to end' : '140 milliseconds end to end', 'The worker saves the file reference under the same job ID on every attempt. A unique key keeps repeated saves from creating extra records.']
  ];
  [get('node-title').textContent, get('node-note').textContent] = stages[index];
  get('advance').textContent = index === 3 ? 'Start again ↺' : 'Next stage →';
}
get('advance').onclick = () => explain((step + 1) % 4);
changeRoute('normal');

let example;
let busy = false;
function eventRow(step, status) {
  const line = document.createElement('div');
  line.className = 'line';
  const result = document.createElement('span');
  result.textContent = status;
  line.append(step, result);
  get('events').append(line);
}
async function execute(decision) {
  if (busy || Boolean(decision) === get('signal').hidden) return;
  busy = true;
  for (const id of ['run', 'recipe', 'failures', 'accept', 'reject']) get(id).disabled = true;
  get('status').textContent = 'Running';
  try {
    if (!decision) {
      get('events').replaceChildren();
      get('result').textContent = '';
      example = startExample(get('recipe').value, Number(get('failures').value), eventRow);
    } else eventRow('review', decision);
    const result = await (decision ? example.decide(decision) : example.run());
    get('status').textContent = result.status;
    get('signal').hidden = result.status !== 'paused';
    if (result.status === 'paused') eventRow('review', 'waiting');
    get('result').textContent = result.status === 'failed' ? 'Retry limit reached. No file returned.' : result.output ?? '';
  } catch {
    get('status').textContent = 'Stopped';
    get('result').textContent = 'Could not finish the sample. Start a new run.';
    get('signal').hidden = true;
  } finally {
    busy = false;
    const waiting = !get('signal').hidden;
    for (const id of ['run', 'recipe', 'failures']) get(id).disabled = waiting;
    get('accept').disabled = get('reject').disabled = !waiting;
    if (waiting || decision) get(waiting ? 'accept' : 'run').focus({ preventScroll: true });
  }
}
get('run').onclick = () => execute();
for (const id of ['accept', 'reject']) get(id).onclick = () => execute(id);
