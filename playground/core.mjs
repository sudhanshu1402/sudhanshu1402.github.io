export class Pool {
  active = [true, true, true];
  hits = [0, 0, 0];
  cursor = 0;
  sent = 0;
  rejected = 0;

  route() {
    this.sent++;
    this.cursor = (this.cursor + 1) % 3;
    for (let offset = 0; offset < 3; offset++) {
      const i = (this.cursor + offset) % 3;
      if (!this.active[i]) continue;
      this.hits[i]++;
      this.cursor = i;
      return i;
    }
    this.rejected++;
    return -1;
  }
}

export function timestamp(value, unit) {
  const s = value.trim();
  const numeric = /^-?\d{1,16}$/.test(s);
  if (!numeric) {
    if (!/^\d{4}-\d\d-\d\d(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d))?$/.test(s)) return null;
    const date = new Date(s.slice(0, 10));
    if (isNaN(date) || date.toISOString().slice(0,10) !== s.slice(0,10)) return null;
  }
  const d = new Date(numeric ? Number(s) * (unit === 's' ? 1000 : 1) : s);
  if (isNaN(d)) return null;
  return { unix: d.getTime(), utc: d.toUTCString(), iso: d.toISOString() };
}

export const puzzle = '001030006530700010007102043180024005003650098006980430040800020010506007070003600'.split('').map(Number);
export function conflict(board, i) {
  return !!board[i] && board.some((n, j) => i !== j && n === board[i] &&
    (i % 9 === j % 9 || Math.floor(i/9) === Math.floor(j/9) ||
     (Math.floor(i/27) === Math.floor(j/27) && Math.floor(i%9/3) === Math.floor(j%9/3))));
}
export function solve(input) {
  const a = [...input];
  if (a.length !== 81 || a.some((v,i) => !Number.isInteger(v) || v<0 || v>9 || conflict(a,i))) return null;
  function fill() {
    let best, choices;
    for (let i = 0; i < 81; i++) {
      if (a[i]) continue;
      const candidates = [];
      for (let n = 1; n <= 9; n++) {
        a[i] = n;
        if (!conflict(a, i)) candidates.push(n);
      }
      a[i] = 0;
      if (!candidates.length) return false;
      if (!choices || candidates.length < choices.length) [best, choices] = [i, candidates];
      if (choices.length === 1) break;
    }
    if (!choices) return true;
    for (const candidate of choices) {
      a[best] = candidate;
      if (fill()) return true;
    }
    a[best] = 0;
    return false;
  }
  return fill() ? a : null;
}

export function score(typed, quote, elapsed) {
  const right = [...typed].filter((v,i) => v === quote[i]).length;
  return { speed: elapsed > 0 ? Math.round(typed.length * 12000 / elapsed) : 0,
    accuracy: typed.length ? Math.round(100 * right / typed.length) : 0 };
}
