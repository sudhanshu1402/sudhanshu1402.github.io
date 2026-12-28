const samples = {
  'before-request': '250 attempts. The first worker stopped before sending anything. The replacement delivered each file once.',
  'before-save': '500 attempts. Each retry carried the same key. The receiver recognized the earlier delivery and returned the existing file.',
  'after-save': '250 attempts. Keel read the saved result from disk. The replacement never called the receiver again.',
  'no-dedupe': '500 attempts. Each retry created another file because the receiver ignored the original delivery key.'
};
const buttons = document.querySelectorAll('[data-case]');
for (const button of buttons) {
  button.onclick = () => {
    const key = button.dataset.case;
    const off = key === 'no-dedupe';
    for (const b of buttons) b.setAttribute('aria-pressed', String(b === button));
    document.getElementById('caption').textContent = '250 runs / Receiver ' + (off ? 'ignores' : 'checks') + ' the key';
    document.getElementById('delivered').textContent = off ? '500' : '250';
    document.getElementById('ruler').classList.toggle('single', !off);
    document.getElementById('verdict').textContent = samples[key];
  };
}
