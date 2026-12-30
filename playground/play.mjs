import { streamTool, memoryTool, compressorTool, riskTool, residencyTool } from './labs/tools.mjs';
import { Pool, timestamp, conflict, puzzle, solve, score } from './core.mjs';

const $ = id => document.getElementById(id);
const node = (tag, label = '') => {
  const el = document.createElement(tag);
  el.textContent = label;
  return el;
};
const set = (id, value) => { $(id).textContent = value; };
const root = document.documentElement;
try {
  if (['light','dark'].includes(localStorage.theme)) root.dataset.theme = localStorage.theme;
} catch {}
$('theme').onclick = () => {
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark';
  try { localStorage.theme = root.dataset.theme; } catch {}
};

let pool = new Pool();
let animation;
const paths = document.querySelectorAll('.wires path');
const labels = ['A', 'B', 'C'];
const nodes = labels.map((letter, i) => {
  const button = node('button');
  button.append(node('span', letter), node('small'), node('b'));
  button.onclick = () => {
    pool.active[i] = !pool.active[i];
    refresh();
    set('result', pool.active.some(Boolean) ? 'Server ' + letter + (pool.active[i] ? ' is back online.' : ' is offline.') : 'All offline. Send a request to see what happens.');
  };
  $('nodes').append(button);
  return button;
});
function refresh() {
  nodes.forEach((button, i) => {
    const state = pool.active[i] ? 'On' : 'Off';
    button.setAttribute('aria-pressed', String(pool.active[i]));
    button.setAttribute('aria-label', 'Server ' + labels[i] + ', ' + pool.hits[i] + ' requests, ' + state);
    button.children[1].textContent = state;
    button.children[2].textContent = pool.hits[i];
    paths[i].classList.toggle('off', !pool.active[i]);
    paths[i].classList.remove('flow');
  });
  set('online', pool.active.filter(Boolean).length + ' online');
  set('sent', pool.sent);
  set('failed', pool.rejected + ' rejected');
}
function send(n) {
  const counts = [0,0,0];
  for (let i = 0; i < n; i++) {
    const target = pool.route();
    if (target >= 0) counts[target]++;
  }
  refresh();
  clearTimeout(animation);
  const deliveries = [];
  paths.forEach((path, i) => {
    if (!counts[i]) return;
    deliveries.push(labels[i] + ' received ' + counts[i]);
    path.getBoundingClientRect();
    path.classList.add('flow');
  });
  animation = setTimeout(() => paths.forEach(p => p.classList.remove('flow')), 950);
  set('result', deliveries.length ? deliveries.join(' · ') : '503 Service unavailable. Turn a server back on.');
}
$('burst').onclick = () => send(12);
$('once').onclick = () => send(1);
$('clear').onclick = () => {
  pool = new Pool();
  refresh();
  set('result', 'Ready to route. No real network traffic.');
};
refresh();

for (const button of document.querySelectorAll('[data-kind]')) {
  button.onclick = () => {
    for (const item of button.parentNode.children) item.setAttribute('aria-pressed', String(item === button));
    for (const tile of document.querySelectorAll('.tile')) tile.hidden = button.dataset.kind !== 'all' && tile.dataset.type !== button.dataset.kind;
  };
}
for (const item of scenarios) {
  const a = node('a');
  a.href = '../#demo/' + item.id;
  a.append(node('small', item.name), node('span', item.headline), node('span', '↗'));
  $('cases').append(a);
}

const dialog = $('project');
const workspace = $('workspace');
let cleanup = () => {};
let origin;
async function copy(button, value) {
  const label = button.textContent;
  try {
    await navigator.clipboard.writeText(value);
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Select text to copy';
    const field = node('textarea');
    field.value = value;
    field.readOnly = true;
    field.setAttribute('aria-label', 'Copy manually');
    button.after(field);
    field.select();
    field.onblur = () => field.remove();
  }
  setTimeout(() => { button.textContent = label; }, 1500);
}
function timeTool() {
  workspace.innerHTML = `<p>Enter a date, an ISO timestamp with a time zone, or a Unix number.</p>
    <label for="time">Date or Unix value</label><input id="time" value="2000-01-01T00:00:00Z" maxlength="48" spellcheck="false">
    <div class="actions"><select id="unit" aria-label="Unix input unit"><option value="ms">Milliseconds</option><option value="s">Seconds</option></select><button id="now">Use now</button></div>
    <pre id="output" aria-live="polite"></pre><button class="primary" id="json">Copy JSON</button>`;
  function convert() {
    const data = timestamp($('time').value, $('unit').value);
    set('output', data ? JSON.stringify(data, null, 2) : 'Enter a valid date like 2026-04-15 or a Unix number.');
    $('json').disabled = !data;
  }
  $('time').oninput = $('unit').onchange = convert;
  $('now').onclick = () => { $('time').value = new Date().toISOString(); convert(); };
  $('json').onclick = () => copy($('json'), $('output').textContent);
  convert();
}
function inspectTool() {
  workspace.innerHTML = `<p>Only the file name, byte count and browser-reported type are used. The file stays on this device.</p>
    <label id="drop">Drop a file here or choose one<input type="file" id="file"></label>
    <button id="sample">Try a sample file</button><pre id="output" aria-live="polite">Waiting for a file…</pre>`;
  const inspect = file => {
    if (!file) return;
    set('output', JSON.stringify({name:file.name, type:file.type || 'unknown', size:file.size}, null, 2));
  };
  $('file').onchange = e => inspect(e.target.files[0]);
  $('sample').onclick = () => { $('file').value = ''; inspect(new File(['Hello, world!'], 'hello.txt', {type:'text/plain'})); };
  $('drop').ondragover = e => e.preventDefault();
  $('drop').ondrop = e => {
    e.preventDefault();
    $('file').value = '';
    inspect(e.dataTransfer.files[0]);
  };
}
function boardTool() {
  const lanes = ['Backlog','In progress','Shipped'];
  const tasks = [{title:'Refactor notification gateway',lane:0},{title:'Add integration tests',lane:0},{title:'Trace slow queries',lane:1},{title:'Set up monitoring',lane:2}];
  workspace.innerHTML = `<p>Drag a card or use its menu to move it. Changes last until you close this board.</p>
    <form id="add"><input aria-label="New task" placeholder="New task" maxlength="70" required><button class="primary">Add</button></form>
    <div id="lanes"></div><p id="board-note" role="status"></p>`;
  const input = $('add').querySelector('input');
  let dragged;
  function move(task, lane) {
    if (!tasks.includes(task)) return;
    task.lane = lane;
    render();
    set('board-note', task.title + ' moved to ' + lanes[lane] + '.');
  }
  function render() {
    $('lanes').replaceChildren(...lanes.map((name, i) => {
      const lane = node('div');
      const subset = tasks.filter(t => t.lane === i);
      lane.append(node('strong', name + ' · ' + subset.length));
      lane.ondragover = e => e.preventDefault();
      lane.ondrop = e => { e.preventDefault(); move(dragged, i); dragged = null; };
      for (const t of subset) {
        const card = node('article');
        card.draggable = true;
        card.ondragstart = e => { dragged = t; e.dataTransfer.setData('text/plain',t.title); };
        card.ondragend = () => { dragged = null; };
        const select = node('select');
        select.setAttribute('aria-label', 'Move ' + t.title);
        lanes.forEach((v,j) => select.add(new Option(v, String(j), false, i===j)));
        select.onchange = () => {
          move(t, Number(select.value));
          t.control.focus();
        };
        t.control = select;
        card.append(node('span',t.title),select);
        lane.append(card);
      }
      return lane;
    }));
  }
  $('add').onsubmit = e => {
    e.preventDefault();
    if (!input.value.trim()) return;
    if (tasks.length >= 30) return set('board-note','This sample board holds 30 tasks.');
    tasks.push({title:input.value.trim(),lane:0});
    input.value = '';
    render();
    input.focus();
    set('board-note','Added to backlog.');
  };
  render();
}
function sudokuTool() {
  workspace.innerHTML = `<p>Fill each row, column and square with 1 to 9. Use the arrow keys to move between cells.</p>
    <div id="cells"></div><p id="feedback" role="status"></p><div class="actions"><button id="hint">Hint</button><button class="primary" id="solve">Solve puzzle</button></div>`;
  const board = puzzle.slice();
  const cells = board.map((digit, i) => {
    const field = node('input');
    field.setAttribute('aria-label','Row '+ (1+Math.floor(i/9)) + ', column ' + (i%9+1));
    field.readOnly = !!digit;
    field.inputMode = 'numeric';
    field.autocomplete = 'off';
    field.onfocus = () => field.select();
    field.onkeydown = e => {
      const offset = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-9, ArrowDown:9}[e.key];
      if (offset) { e.preventDefault(); cells[i+offset]?.focus(); }
    };
    field.oninput = () => {
      if (digit) return;
      board[i] = Number(field.value.replace(/[^1-9]/g,'').slice(-1));
      refreshBoard();
    };
    return field;
  });
  $('cells').append(...cells);
  function refreshBoard() {
    let error = false;
    cells.forEach((field,i) => {
      field.value = board[i] || '';
      const invalid = conflict(board,i);
      field.setAttribute('aria-invalid', String(invalid));
      error ||= invalid;
    });
    const remaining = board.filter(x => !x).length;
    set('feedback',error ? 'Duplicate number. Check the highlighted cells.' : remaining ? remaining+' empty cells' : 'Solved. Every row, column and square checks out.');
  }
  function fill(one) {
    const next = solve(board);
    if (!next) return set('feedback','No solution from here. Check your entries or reset.');
    const i = board.indexOf(0);
    if (i < 0) return;
    if (one) { board[i] = next[i]; cells[i].focus(); }
    else board.splice(0,81,...next);
    refreshBoard();
  }
  $('hint').onclick = () => fill(true);
  $('solve').onclick = () => fill(false);
  refreshBoard();
}
function typingTool() {
  const lines = [
    'The worker saved the receipt before the connection dropped.',
    'A retry should never turn one order into two deliveries.',
    'Trace a request from the edge to the queue and back again.'
  ];
  workspace.innerHTML = `<p>Start typing to begin. The timer stops when you reach the end of the passage.</p>
    <div id="quote"></div><textarea id="typed" aria-label="Type the passage" autocomplete="off" autocapitalize="off" spellcheck="false" rows="3"></textarea>
    <div id="stats"></div><p role="status" id="finish"></p><button id="next">Next passage</button>`;
  let index = 0, start, timer, end;
  const input = $('typed');
  function update() {
    const elapsed = start ? (end || performance.now()) - start : 0;
    const stats = score(input.value,lines[index],elapsed);
    set('stats', (elapsed/1000).toFixed(1)+' s · '+(elapsed < 1000 ? '–' : stats.speed)+' WPM · '+stats.accuracy+'% accurate');
  }
  function paint() {
    $('quote').replaceChildren(...[...lines[index]].map((ch,i) => {
      const span = node('span',ch);
      if (i < input.value.length) span.className = input.value[i]===ch?'good':'wrong';
      return span;
    }));
    update();
  }
  function init() {
    clearInterval(timer);
    start = end = null;
    input.value = '';
    input.readOnly = false;
    input.maxLength = lines[index].length;
    set('finish','');
    paint();
  }
  input.oninput = () => {
    if (!start && input.value) { start=performance.now(); timer=setInterval(update,250); }
    if (input.value.length === lines[index].length) {
      end=performance.now();
      input.readOnly=true;
      clearInterval(timer);
      set('finish',input.value===lines[index]?'Perfect match.':'Finished. Mismatches are underlined.');
    }
    paint();
  };
  $('next').onclick = () => { index=(index+1)%lines.length; init(); input.focus(); };
  init();
  return () => clearInterval(timer);
}
const apps = new Map([
  ['stream', ['Video streaming lab','HTTP · Byte ranges',streamTool]],
  ['memory', ['Memory allocator','C++ · WebAssembly',memoryTool]],
  ['compress', ['File compressor','Gzip · Local processing',compressorTool]],
  ['risk', ['AI command risk','nocap · Local rules',riskTool]],
  ['residency', ['Data residency','MongoDB · Simulated writes',residencyTool]],
  ['timestamp', ['Timestamp converter','Node.js · Browser version',timeTool]],
  ['inspector', ['File inspector','Node.js · Browser version',inspectTool]],
  ['board', ['Kanban board','JavaScript · Interactive board',boardTool]],
  ['sudoku', ['Sudoku solver','Python · Browser version',sudokuTool]],
  ['typing', ['Typing sprint','Python · Browser version',typingTool]]
]);
function display() {
  const id = location.hash.slice(1);
  const tool = apps.get(id);
  cleanup();
  cleanup = () => {};
  if (!tool) {
    dialog.close();
    workspace.replaceChildren();
    document.title = 'Projects Playground · Sudhanshu Singh';
    origin?.focus({preventScroll:true});
    return;
  }
  dialog.dataset.project = id;
  set('name',tool[0]);
  set('origin',tool[1]);
  document.title = tool[0] + ' · Projects Playground';
  cleanup = tool[2]() || cleanup;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function closeTool() {
  history.replaceState(null,'',location.pathname + location.search);
  display();
}
$('close').onclick = closeTool;
dialog.oncancel = e => { e.preventDefault(); closeTool(); };
dialog.onclick = e => { if (e.target === dialog) closeTool(); };
$('copy').onclick = () => copy($('copy'),location.href);
$('restart').onclick = display;
document.querySelectorAll('.tile[href^="#"]').forEach(tile => {
  tile.onclick = e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    origin = tile;
    history.pushState(null,'',tile.hash);
    display();
  };
});
window.addEventListener('hashchange', display);
display();
