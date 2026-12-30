import { offsets } from './offsets.mjs';
import { REGIONS, checkUserResidency, asRegion } from './residency.mjs';
export { REGIONS };
export { classifyRisk } from './risk.mjs';

export function rangeAt(seconds) {
  if (!Number.isFinite(seconds)) throw new RangeError('Invalid time');
  const second = Math.max(0, Math.min(offsets.length - 1, Math.floor(seconds)));
  const start = offsets[second];
  return {second, start, end: Math.min(start + 4095, 1244609)};
}

export function validateRange(status, header, size, span) {
  const parsed = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(header);
  return status === 206 && !!parsed && Number(parsed[1]) === span.start &&
    Number(parsed[2]) === span.end && Number(parsed[3]) > span.end &&
    size === span.end - span.start + 1;
}

export function routeWrite(home, destination) {
  const region = asRegion(destination);
  if (!region) return { ok:false, status:400, error:'Unknown destination.' };
  const check = checkUserResidency(asRegion(home) ? {region: home} : null, region);
  return check.ok ? {ok:true, status:201} : check;
}

export const maxFile = 32 * 1024 * 1024;
export async function gzip(file, signal) {
  if (!file || file.size > maxFile) throw new RangeError('Choose a file up to 32 MiB.');
  if (typeof CompressionStream === 'undefined') throw new Error('This browser does not support gzip compression.');
  const output = file.stream().pipeThrough(new CompressionStream('gzip'), {signal});
  return new Response(output, {headers:{'Content-Type':'application/gzip'}}).blob();
}

export function blocks(arena) {
  const list = [];
  let offset = 0;
  for (let i=0; i < arena.blockCount(); i++) {
    const size = arena.blockSize(i);
    list.push({size,offset,free:!!arena.isFree(i)});
    offset += size;
  }
  return list;
}
