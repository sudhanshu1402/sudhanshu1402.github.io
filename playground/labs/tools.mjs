import { rangeAt, validateRange, routeWrite, REGIONS, gzip, maxFile, blocks, classifyRisk } from './logic.mjs';

const $ = id => document.getElementById(id);
const show = (id, value) => { $(id).textContent = value; };
const el = (tag, value) => {
  const element = document.createElement(tag);
  element.textContent = value;
  return element;
};

export function streamTool() {
  $('workspace').innerHTML = `<p>Seek through the Keel walkthrough. A separate HTTP probe requests up to 4 KiB at the first frame of the selected second.</p>
    <video id="film" playsinline muted preload="metadata" controls poster="../recovery/cover.jpg" aria-label="Keel recovery walkthrough with on-screen captions" src="../recovery/walkthrough.mp4"></video>
    <div class="jumps" aria-label="Jump to a second"></div>
    <div class="terminal"><div id="request"></div><strong id="response" role="status"></strong><div id="returned"></div></div>`;
  const film = $('film');
  let operation;
  let last = -1;
  async function probe(at) {
    const span = rangeAt(at);
    if (span.second === last) return;
    last = span.second;
    operation?.abort();
    const controller = new AbortController();
    operation = controller;
    const range = 'bytes=' + span.start + '-' + span.end;
    show('request','00:' + String(span.second).padStart(2,'0') + '  ·  Range: ' + range);
    show('response','Checking…');
    show('returned','');
    const timeout = setTimeout(() => controller.abort(),10000);
    try {
      const r = await fetch('../recovery/walkthrough.mp4?probe=frames', {
        headers:{Range:range}, cache:'no-store', signal:controller.signal
      });
      if (operation !== controller) return;
      const header = r.headers.get('Content-Range') || '';
      if (r.status !== 206) {
        await r.body?.cancel();
        throw new Error('HTTP '+r.status+' · No partial response. Try another position.');
      }
      const bytes = (await r.arrayBuffer()).byteLength;
      if (operation !== controller) return;
      if (!validateRange(r.status,header,bytes,span)) throw new Error('Response did not match the requested bytes.');
      show('response','206 Partial Content · '+bytes.toLocaleString()+' bytes');
      show('returned','Content-Range: '+header);
    } catch (error) {
      if (operation !== controller) return;
      last = -1;
      show('response',controller.signal.aborted ? 'Timed out. Try again.' : error.message);
    } finally { clearTimeout(timeout); }
  }
  for (const second of [0,15,30,45,59]) {
    const button = el('button',second+'s');
    button.onclick = () => { film.currentTime = second; probe(second); };
    film.nextElementSibling.append(button);
  }
  film.onseeked = () => probe(film.currentTime);
  probe(0);
  return () => {
    operation?.abort();
    operation = null;
    film.onseeked = null;
    film.pause();
    film.removeAttribute('src');
    film.load();
  };
}

export function memoryTool() {
  $('workspace').innerHTML = `<p>Click a used block to free it. The allocator scans left to right and merges neighboring free space.</p>
    <div id="heap"></div><div id="summary"></div><div id="allocations"></div>
    <form id="allocate"><input id="bytes" aria-label="Bytes to allocate" type="number" required min="1" max="1024" value="256"><button class="primary" disabled>Allocate</button></form>
    <div class="actions"><button id="frag" disabled>Try fragmentation</button><button id="empty" disabled>Free all</button></div>
    <p id="memory-status" role="status">Loading C++…</p>`;
  const controller = new AbortController();
  async function load() {
    try {
      const r = await fetch(new URL('./allocator.wasm',import.meta.url),{signal:controller.signal});
      if (!r.ok) throw Error();
      const {instance} = await WebAssembly.instantiate(await r.arrayBuffer());
      if (controller.signal.aborted) return;
      const a = instance.exports;
      const all = () => blocks(a).filter(b=>!b.free);
      const clear = () => all().forEach(b=>a.release(b.offset));
      function draw(message) {
        const bar = $('heap'), rows = $('allocations');
        bar.replaceChildren();
        rows.replaceChildren();
        let free = 0, largest = 0, n = 0;
        for (const b of blocks(a)) {
          const tag = b.free ? 'Free' : 'Used';
          const info = tag+' · '+b.size+' B at offset '+b.offset;
          const slice = el('div',b.size >= 170 ? b.size+' B' : '');
          slice.style.flexGrow = b.size;
          slice.title = info;
          slice.className = b.free ? 'hole' : 'used tone'+(n++%3);
          bar.append(slice);
          if (b.free) {
            free+=b.size;
            largest=Math.max(largest,b.size);
            continue;
          }
          const button = el('button', 'Free '+b.size+' B · @'+b.offset);
          const release = () => { a.release(b.offset); draw('Freed '+b.size+' bytes at offset '+b.offset+'.'); };
          slice.onclick = release;
          button.onclick = release;
          rows.append(button);
        }
        show('summary',free+' B free  ·  Largest gap '+largest+' B');
        show('memory-status',message);
      }
      for (const button of $('workspace').querySelectorAll('button')) button.disabled = false;
      $('allocate').onsubmit = event => {
        event.preventDefault();
        const value = $('bytes').valueAsNumber;
        if (!Number.isInteger(value) || value < 1 || value > 1024) return;
        const offset = a.reserve(value);
        draw(offset < 0 ? 'No single gap fits '+value+' bytes.' : 'Allocated '+value+' bytes at offset '+offset+'.');
      };
      $('frag').onclick = () => {
        clear();
        const left=a.reserve(320);
        a.reserve(384);
        const right=a.reserve(320);
        a.release(left); a.release(right);
        $('bytes').value='512';
        if (a.reserve(512) === -1) draw('512 B failed despite 640 B free. Release the center block, then try Allocate.');
      };
      $('empty').onclick = () => { clear(); draw('The full 1,024 bytes are available.'); };
      a.reserve(256); a.reserve(128);
      draw('Two blocks allocated. Try a third or create a gap.');
    } catch {
      if (!controller.signal.aborted) show('memory-status','Could not load the WebAssembly module. Reset to retry.');
    }
  }
  load();
  return () => controller.abort();
}

export function compressorTool() {
  $('workspace').innerHTML = `<p>Compress a file up to 32 MiB. It stays in this tab. Already compressed files may get larger.</p>
    <label id="drop">Choose a file<input type="file" id="upload"></label>
    <button id="fixture">Try sample log</button>
    <div class="terminal" role="status"><strong id="sizes">Ready for a file</strong><div id="ratio"></div></div>
    <a id="save" hidden>Download gzip ↓</a>`;
  let url, controller;
  function stop() {
    controller?.abort();
    if (url) URL.revokeObjectURL(url);
    url = null;
  }
  async function run(file) {
    if (!file) return;
    stop();
    $('save').hidden = true;
    $('save').removeAttribute('href');
    show('ratio','');
    if (file.size>maxFile) { show('sizes','Choose a file up to 32 MiB.'); return; }
    const current = new AbortController();
    controller=current;
    show('sizes','Compressing…');
    const start = performance.now();
    try {
      const out = await gzip(file,current.signal);
      if (current.signal.aborted) return;
      const change = file.size ? Math.abs(100*(1-out.size/file.size)).toFixed(1)+'% '+(out.size<file.size?'smaller':'larger') : 'Empty input';
      const label = file.size && file.size===out.size?'Same size':change;
      show('sizes',file.size.toLocaleString()+' bytes → '+out.size.toLocaleString()+' bytes');
      show('ratio',label+' · '+(performance.now()-start).toFixed(1)+' ms');
      url=URL.createObjectURL(out);
      $('save').href=url;
      $('save').download=file.name+'.gz';
      $('save').hidden=false;
    } catch(error) {
      if (!current.signal.aborted) show('sizes',error.message);
    }
  }
  $('upload').onchange = e => run(e.target.files[0]);
  $('fixture').onclick = () => {
    $('upload').value='';
    run(new File(['GET /status 200 12ms\nPOST /orders 201 48ms\n'.repeat(128)],'sample.log'));
  };
  return stop;
}

export function riskTool() {
  $('workspace').innerHTML = `<p>Inspect an AI agent’s proposed action with nocap’s rules. Nothing runs or leaves this tab. Never paste secrets.</p>
    <div class="jumps"><button id="read">Read file</button><button id="edit">Edit file</button><button id="publish">Publish package</button></div>
    <label for="proposal">Shell command</label><textarea id="proposal" maxlength="512" rows="2" spellcheck="false" autocomplete="off"></textarea>
    <div class="terminal" role="status"><strong id="level"></strong><div id="reason"></div></div>
    <p>Rule matches can miss context. Check each action before approving it.</p>`;
  const input=$('proposal');
  function classify(tool,command) {
    const report=classifyRisk(tool,{command});
    show('level',report.level.toUpperCase()+' RISK · '+tool);
    $('level').dataset.level=report.level;
    show('reason',report.reason);
  }
  function update() {
    if (input.value.trim()) classify('Bash',input.value);
    else { show('level','Enter a command or select an example.'); show('reason',''); }
  }
  $('read').onclick = () => {input.value=''; classify('Read');};
  $('edit').onclick = () => {input.value=''; classify('Edit');};
  $('publish').onclick = () => {input.value='npm publish'; update();};
  input.oninput=update;
  $('publish').click();
}

export function residencyTool() {
  $('workspace').innerHTML = `<p>Choose where a sample tenant belongs and where a user record would be written. No database is connected.</p>
    <div class="regions"><label>Tenant region<select id="tenant"></select></label><label>Write destination<select id="target"></select></label></div>
    <div id="route" aria-hidden="true"><b></b><span></span><b></b></div>
    <div class="terminal" role="status"><strong id="verdict"></strong><div id="explanation"></div></div>
    <button id="match">Match tenant region</button>`;
  const home=$('tenant'), destination=$('target');
  REGIONS.forEach(region => {
    home.add(new Option(region,region));
    destination.add(new Option(region,region));
  });
  home.add(new Option('No tenant',''));
  destination.value='USA';
  function update() {
    const result=routeWrite(home.value,destination.value);
    const [a,arrow,b]=$('route').children;
    a.textContent=home.value || 'None';
    b.textContent=destination.value;
    arrow.textContent=result.ok?'→':'×';
    show('verdict',result.status+(result.ok?' · Write allowed':' · Write blocked'));
    $('verdict').dataset.level=result.ok?'low':'high';
    show('explanation',result.error || 'Both regions match. The simulated write passes the guard.');
    $('match').disabled=!home.value || result.ok;
  }
  $('match').onclick = () => {destination.value=home.value;update();};
  home.onchange=destination.onchange=update;
  update();
}
