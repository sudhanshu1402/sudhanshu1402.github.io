(() => {
  const box = document.getElementById('pulse');
  const preview = location.hostname === '127.0.0.1' && location.port === '4321';
  const origin = preview ? 'http://127.0.0.1:4320' : box.dataset.origin;
  if (!origin || (!preview && !origin.startsWith('https://'))) return;
  const summary = document.getElementById('pulse-summary');
  const sample = document.getElementById('pulse-sample');
  document.getElementById('pulse-status').href = origin + '/';
  document.getElementById('pulse-lab').href = origin + '/#experiment';
  let pending = false;
  async function update() {
    if (pending || document.hidden) return;
    pending = true;
    try {
      const res = await fetch(origin + '/api/summary', {
        signal: AbortSignal.timeout(4500), credentials: 'omit', referrerPolicy: 'no-referrer'
      });
      if (!res.ok) throw Error();
      const { pages, updated } = await res.json();
      const now = Date.now();
      if (!pages?.length || pages.some(p => !p.last || Math.abs(now - p.last.at) > 450000)) throw Error();
      const online = pages.filter(p => p.state === 'up').length;
      const recent = pages.flatMap(p => p.recent).filter(([at]) => at > now - 86400000);
      if (!recent.length) throw Error();
      const passed = recent.filter(([, ms]) => ms !== null).length;
      box.querySelector('.pulse-label').textContent = preview ? 'Pulse / Preview' : 'Pulse';
      summary.textContent = online + ' of ' + pages.length + ' pages online';
      sample.textContent = passed + '/' + recent.length + ' checks passed in the last 24h · ' +
        new Date(updated).toISOString().slice(11, 16) + ' UTC';
      box.hidden = false;
    } catch {
      box.hidden = true;
      summary.textContent = sample.textContent = '';
    } finally {
      pending = false;
    }
  }
  document.addEventListener('visibilitychange', update);
  setInterval(update, 60000);
  update();
})();
