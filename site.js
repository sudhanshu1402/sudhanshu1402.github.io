'use strict';

const byId = id => document.getElementById(id);
const themeSwitch = byId('theme');
themeSwitch.addEventListener('click', () => {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark';
  try { localStorage.setItem('theme', root.dataset.theme); } catch {}
});

const menu = document.querySelector('.menu');
const links = byId('mobile-links');
function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  menu.textContent = open ? 'Close' : 'Menu';
  links.hidden = !open;
}
menu.addEventListener('click', () => setMenu(links.hidden));
links.addEventListener('click', () => setMenu(false));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !links.hidden) {
    setMenu(false);
    menu.focus();
  }
});

function recoveryDemo() {
  const key = 'keel.order.demo.v1';
  const labels = {
    ready: ['Charge saved', 'Crash the worker, then restart it.'],
    stopped: ['Worker stopped', 'Restart to finish the order.'],
    shipped: ['Order shipped', 'One charge. One shipment.']
  };
  let order;
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    if (saved && typeof saved.state === 'string' && Object.hasOwn(labels, saved.state) && saved.charges === 1 &&
        saved.shipments === Number(saved.state === 'shipped')) order = saved;
  } catch {}
  function render(next) {
    try { sessionStorage.setItem(key, JSON.stringify(order)); } catch {}
    const state = order.state;
    byId('machine').dataset.state = state;
    byId('demo-state').textContent = labels[state][0];
    byId('hint').textContent = labels[state][1];
    byId('counters').textContent = order.charges + ' charge · ' + order.shipments +
      (order.shipments === 1 ? ' shipment' : ' shipments');
    byId('crash').disabled = state !== 'ready';
    byId('restart').disabled = state !== 'stopped';
    byId('reset').disabled = state === 'ready';
    if (next) byId(next).focus({ preventScroll: true });
  }
  function run() {
    if (!order.charges) {
      order.charges++;
      order.state = 'ready';
    } else if (order.state === 'stopped') {
      order.shipments++;
      order.state = 'shipped';
    }
  }
  function reset() {
    order = { charges: 0, shipments: 0 };
    run();
  }
  byId('crash').onclick = () => {
    if (order.state !== 'ready') return;
    order.state = 'stopped';
    render('restart');
  };
  byId('restart').onclick = () => {
    if (order.state !== 'stopped') return;
    run();
    render('reset');
  };
  byId('reset').onclick = () => {
    reset();
    render('crash');
  };
  if (!order) reset();
  render();
}
recoveryDemo();

function archive(projects) {
  const all = projects.filter(item => !item.tier);
  const category = byId('category');
  const search = byId('q');
  const list = byId('arch');
  const more = byId('more');
  const names = { Cpp: 'C++', CSharp: 'C#', Nodejs: 'Node.js', Typescript: 'TypeScript', Javascript: 'JavaScript' };
  const label = key => names[key] || key;
  const categories = [...new Set(all.map(p => p.category))].sort((a, b) => label(a).localeCompare(label(b)));
  category.add(new Option('All categories (' + all.length + ')', ''));
  for (const c of categories) {
    category.add(new Option(label(c) + ' (' + all.filter(p => p.category === c).length + ')', c));
  }
  function draw() {
    const words = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const found = all.filter(p => {
      if (category.value && category.value !== p.category) return false;
      const content = [p.name, p.type, p.category, label(p.category), p.difficulty].join(' ').toLowerCase();
      return words.every(word => content.includes(word));
    });
    byId('count').textContent = found.length + (found.length === 1 ? ' project' : ' projects');
    list.replaceChildren();
    for (const p of found) {
      const link = document.createElement('a');
      const title = document.createElement('b');
      const meta = document.createElement('span');
      title.textContent = p.name;
      meta.textContent = label(p.category) + ' · ' + p.type;
      link.href = p.actionUrl;
      link.append(title, meta);
      list.append(link);
    }
    if (!found.length) {
      const clear = document.createElement('button');
      clear.textContent = 'Clear filters';
      clear.onclick = () => {
        search.value = category.value = '';
        draw();
        search.focus();
      };
      list.append('No projects match. ', clear);
    }
    more.hidden = found.length <= 6;
    expand(false);
  }
  function expand(open) {
    for (const child of Array.from(list.children).slice(6)) child.hidden = !open;
    more.setAttribute('aria-expanded', String(open));
    more.textContent = open ? 'Show fewer' : 'Show all ' + list.childElementCount + ' projects';
  }
  more.onclick = () => {
    const open = more.getAttribute('aria-expanded') !== 'true';
    expand(open);
    if (open) list.children[6].focus({ preventScroll: true });
    else byId('archive').scrollIntoView();
  };
  search.addEventListener('input', draw);
  category.addEventListener('change', draw);
  draw();
}

archive(typeof PROJECT_DATA === 'undefined' ? [] : PROJECT_DATA);
