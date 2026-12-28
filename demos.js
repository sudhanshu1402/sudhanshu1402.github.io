'use strict';

const demoDialog = document.getElementById('project-demo');
const demoView = id => demoDialog.querySelector('[data-part="' + id + '"]');
let activeDemo = 0;
let returnHash = '';
let opener;

function setPanelState(step) {
  const demo = scenarios[activeDemo];
  const state = demo.states[step];
  const panel = demoView('device');
  panel.dataset.state = state.tone === 'alert' ? 'stopped' : 'normal';
  demoView('title').textContent = state.title;
  demoView('sub').textContent = state.sub;
  demoView('note').textContent = state.note;
  const buttons = [demoView('left'), demoView('right'), demoView('reset')];
  const targets = [state.left, state.right, step === 0 ? null : 0];
  const trigger = buttons.indexOf(document.activeElement);
  for (const [i, button] of buttons.entries()) {
    button.disabled = targets[i] === null;
    button.onclick = button.disabled ? null : () => setPanelState(targets[i]);
  }
  if (trigger >= 0 && buttons[trigger].disabled) buttons.find(btn => !btn.disabled).focus({ preventScroll: true });
}

const stations = [...demoDialog.querySelectorAll('[data-case]')];

function showExperiment(demo) {
  const stage = stations.find(node => node.dataset.case === demo.id);
  for (const node of stations) node.hidden = node !== stage;
  demoView('device').hidden = !!stage;
  if (!stage) {
    setPanelState(0);
    return;
  }
  const get = selector => stage.querySelector(selector);
  const write = (selector, text) => {
    const node = get(selector);
    if (node) node.textContent = text;
  };
  const options = [...stage.querySelectorAll('.answers button')];
  const marked = new Set(['A', 'B']);

  function show(step) {
    const state = demo.states[step];
    stage.dataset.step = step;
    stage.dataset.tone = state.tone;
    write('[data-label]', state.title);
    write('[data-sub]', state.sub);
    demoView('note').textContent = state.note;
    const toggle = get('[data-toggle]');
    if (toggle) {
      toggle.setAttribute('aria-checked', String(step === 2));
      toggle.onclick = () => show(step === 2 ? 1 : 2);
    }
    const controls = [...stage.querySelectorAll('[data-action]')];
    const focused = controls.includes(document.activeElement);
    for (const key of controls) {
      const action = key.dataset.action;
      const next = action === 'reset' ? 0 : state[action];
      key.disabled = next === null || next === step;
      if (key.classList.contains('again')) key.hidden = !step;
      key.onclick = key.disabled ? null : () => show(next);
    }
    if (focused) controls.find(key => !key.hidden && !key.disabled)?.focus({ preventScroll: true });
    switch (demo.id) {
      case 'receipts':
        write('[data-exit]', ['?', 'exit 1', 'exit 0'][step]);
        write('[data-verdict]', ['UNCHECKED', 'BLOCKED', 'BACKED'][step]);
        break;
      case 'distributed-queue-engine':
        stage.style.setProperty('--position', ['0%', '50%', '100%', '100%', '0%', '50%', '100%'][step]);
        break;
      case 'enterprise-auth-stack':
        write('[data-role]', step === 2 ? 'admin' : 'member');
        break;
      case 'multi-region-mongo-patterns':
        write('[data-region]', step === 0 ? 'Choose a write region' : state.title);
        break;
      case 'otel-sdk-node':
        write('[data-log]', step === 2 ? 'msg: hi\ntrace_id: aaaa\nspan_id: bbbb\ntrace_flags: 1' : 'msg: hi');
        break;
      case 'llm-assessment-pipeline':
        write('[data-grade]', marked.size === 1 ? 'Valid' : 'Invalid');
        write('[data-total]', marked.size + ' marked');
        for (const key of options) {
          key.setAttribute('aria-pressed', String(marked.has(key.textContent)));
          key.onclick = () => {
            if (marked.has(key.textContent)) marked.delete(key.textContent);
            else marked.add(key.textContent);
            show(marked.size === 1 ? 2 : 1);
          };
        }
        break;
    }
  }
  const initial = {'enterprise-auth-stack': 1, 'otel-sdk-node': 1, 'llm-assessment-pipeline': 1};
  show(initial[demo.id] || 0);
}

function openPanel(index) {
  const demo = scenarios[index];
  activeDemo = index;
  demoView('page').textContent = (index + 1) + ' / ' + scenarios.length;
  demoView('name').textContent = demo.name;
  demoView('model').textContent = demo.model;
  demoView('heading').textContent = demo.headline;
  demoView('lead').textContent = demo.lead;
  demoView('source').textContent = demo.id + ' ↗';
  demoView('source').href = 'https://github.com/sudhanshu1402/' + demo.id;
  demoView('test').href = demo.test;
  demoView('left').textContent = demo.keys[0];
  demoView('right').textContent = demo.keys[1];
  const pixels = (demo.art || []).flatMap((row, y) => [...row].map((cell, x) =>
    cell === '#' ? 'M' + x + ' ' + y + 'h1v1h-1z' : '')).join('');
  demoView('pixel').setAttribute('d', pixels);
  showExperiment(demo);
  if (!demoDialog.open) demoDialog.showModal();
  demoDialog.scrollTop = 0;
}

function followDemoLink() {
  const index = scenarios.findIndex(d => '#demo/' + d.id === location.hash);
  if (index >= 0) openPanel(index);
  else if (demoDialog.open) demoDialog.close();
}

function visitDemo(index) {
  history.replaceState(null, '', '#demo/' + scenarios[index].id);
  openPanel(index);
}
for (const link of document.querySelectorAll('a[href^="#demo/"]')) {
  link.addEventListener('click', event => {
    if (event.metaKey || event.shiftKey || event.ctrlKey || event.altKey) return;
    opener = link;
    returnHash = location.hash;
  });
}
demoView('prev').onclick = () => visitDemo((activeDemo + scenarios.length - 1) % scenarios.length);
demoView('next').onclick = () => visitDemo((activeDemo + 1) % scenarios.length);
demoView('close').onclick = () => demoDialog.close();
demoDialog.addEventListener('click', e => {
  if (e.target === demoDialog) demoDialog.close();
});
demoDialog.addEventListener('close', () => {
  if (location.hash.startsWith('#demo/')) history.replaceState(null, '', location.href.split('#')[0] + returnHash);
  if (opener) opener.focus({ preventScroll: true });
  returnHash = '';
  opener = null;
});
window.addEventListener('hashchange', followDemoLink);
followDemoLink();
