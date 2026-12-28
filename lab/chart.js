'use strict';

function readMetric(run, unit) {
  function value(sample) {
    if (unit === 'bytes') return sample.bytes / 1e6;
    const sorted = [...sample.ms].sort((a, b) => a - b);
    const middle = sorted.length / 2;
    return (sorted[middle - 1] + sorted[middle]) / 2;
  }
  const full = value(run.full);
  const slim = value(run.slim);
  return { full, slim, change: Math.round((1 - slim / full) * 100) };
}

function sortLab(data) {
  const lab = document.getElementById('lab');
  const options = [...lab.querySelectorAll('button[data-size],button[data-unit]')];
  let run = data.runs.at(-1);
  let unit = 'bytes';
  function display() {
    const metric = readMetric(run, unit);
    for (const button of options) {
      const selected = button.dataset.unit === unit || Number(button.dataset.size) === run.count;
      button.setAttribute('aria-pressed', String(selected));
    }
    const size = unit === 'bytes';
    lab.querySelector('#delta').textContent = metric.change + '%';
    lab.querySelector('#delta-label').textContent = size ? 'less data sorted' : 'less elapsed time';
    for (const key of ['full', 'slim']) {
      const mark = lab.querySelector('#' + key);
      mark.querySelector('strong').textContent = metric[key].toFixed(2) + (size ? ' MB' : ' ms');
      mark.style.setProperty('--amount', metric[key] / Math.max(metric.full, metric.slim) * 100 + '%');
    }
  }
  for (const option of options) {
    option.onclick = () => {
      if (option.dataset.size) run = data.runs.find(row => row.count === Number(option.dataset.size));
      else unit = option.dataset.unit;
      display();
    };
  }
  display();
}
sortLab(measurements);
