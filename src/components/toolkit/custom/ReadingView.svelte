<script lang="ts">
  import { onDestroy } from 'svelte';
  // Speed reader (RSVP), bionic reading, reading-speed test, text → handwriting and a signature maker.
  let { def }: { def?: { id: string } } = $props();
  const TABS = [['rsvp', 'Speed reader'], ['bionic', 'Bionic reading'], ['test', 'Reading speed test'], ['hand', 'Text to handwriting'], ['sig', 'Signature maker']] as const;
  type Tab = (typeof TABS)[number][0];
  let tab = $state<Tab>(def?.id === 'handwriting-signature' ? 'hand' : 'rsvp');
  const SAMPLE = 'Reading quickly is less about moving your eyes faster and more about wasting fewer movements. Most readers pause on every word, skip back to words they have already read, and sound each one out in their head. A speed reader removes the eye movements altogether by showing one word at a time in the same spot. Start slowly, around 300 words per minute, and raise the speed a little each day while checking that you still understand what you read.';
  let text = $state(SAMPLE);

  // ── RSVP ──
  let wpm = $state(350), chunk = $state(1), smart = $state(true), pos = $state(0), playing = $state(false); let timer = 0;
  const words = $derived(text.split(/\s+/).filter(Boolean));
  const frame = $derived(words.slice(pos, pos + chunk).join(' '));
  const orp = (w: string) => { const n = w.replace(/[^\p{L}\p{N}]/gu, '').length; return n <= 1 ? 0 : n <= 5 ? 1 : n <= 9 ? 2 : n <= 13 ? 3 : 4; };
  const parts = $derived.by(() => { if (chunk > 1) return ['', frame, '']; const w = frame, lead = w.search(/[\p{L}\p{N}]/u), i = Math.max(0, lead) + orp(w); return [w.slice(0, i), w.charAt(i), w.slice(i + 1)]; });
  function tick() { if (pos >= words.length - chunk) { playing = false; return; } pos += chunk; const w = words[pos] ?? ''; const extra = smart ? (/[.!?]["')\]]?$/.test(w) ? 2 : /[,;:—–]$/.test(w) ? 1.5 : w.length > 10 ? 1.3 : 1) : 1; timer = window.setTimeout(tick, (60000 / wpm) * chunk * extra); }
  function play() { if (playing) { clearTimeout(timer); playing = false; return; } if (pos >= words.length - chunk) pos = 0; playing = true; timer = window.setTimeout(tick, (60000 / wpm) * chunk); }
  const left = $derived(Math.max(0, words.length - pos)), mins = $derived(left / wpm);
  function rsvpKey(e: KeyboardEvent) { if (tab !== 'rsvp' || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return; if (e.key === ' ') { e.preventDefault(); play(); } else if (e.key === 'ArrowLeft') pos = Math.max(0, pos - 10); else if (e.key === 'ArrowRight') pos = Math.min(words.length - 1, pos + 10); else if (e.key === 'ArrowUp') wpm = Math.min(1500, wpm + 25); else if (e.key === 'ArrowDown') wpm = Math.max(100, wpm - 25); }

  // ── Bionic ──
  let fix = $state(0.45), bsize = $state(18);
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const bionicHtml = $derived(text.split(/(\s+)/).map(t => { if (/^\s+$/.test(t)) return t.replace(/\n/g, '<br>'); const m = t.match(/^([^\p{L}\p{N}]*)([\p{L}\p{N}'’-]+)(.*)$/u); if (!m) return esc(t); const w = m[2], k = Math.max(1, Math.ceil(w.length * fix)); return `${esc(m[1])}<b>${esc(w.slice(0, k))}</b>${esc(w.slice(k))}${esc(m[3])}`; }).join(''));
  function bionicDownload() { const html = `<!doctype html><meta charset="utf-8"><title>Bionic reading</title><style>body{max-width:42em;margin:3em auto;font:${bsize}px/1.7 Georgia,serif;color:#222;padding:0 1em}b{font-weight:700}</style><body>${bionicHtml}</body>`; dl(new Blob([html], { type: 'text/html' }), 'bionic-reading.html'); }

  // ── Reading speed test ──
  const PASSAGE = `The first lighthouses were simple fires lit on hilltops to warn ships away from rocks. By the time of the ancient Egyptians and Romans, sailors relied on tall stone towers with bonfires burning at the top. The most famous, the Pharos of Alexandria, stood for well over a thousand years before earthquakes brought it down.

For centuries the main problem was brightness. An open flame wastes most of its light by sending it in every direction, including straight up into the sky. In 1822 the French engineer Augustin Fresnel solved this with a new kind of lens built from rings of glass prisms. Each ring bent the light so that it left the tower as a single, concentrated beam. A Fresnel lens could be seen more than twenty miles out to sea while burning the same amount of oil as before.

Keeping the light burning was hard work. Keepers climbed the tower many times each night to trim wicks, refill the oil and wind the clockwork that turned the lens. In storms they also had to clean salt spray from the glass. Many lived with their families on remote islands, and supply boats sometimes could not reach them for weeks.

Electric lamps arrived in the late nineteenth century, and automation followed during the twentieth. Today almost every lighthouse runs without a keeper, and satellite navigation has taken over much of their job. Yet many are still maintained, because a bright light on a dark coast remains one of the simplest and most reliable warnings a sailor can have.`;
  const QS = [{ q: 'What did Fresnel’s invention do?', a: ['Made the flame burn longer', 'Focused the light into a single beam', 'Turned the lens automatically', 'Replaced oil with electricity'], r: 1 }, { q: 'Why did keepers climb the tower during the night?', a: ['To signal passing ships with flags', 'To trim wicks, refill oil and wind the clockwork', 'To watch for storms', 'To repair the stone walls'], r: 1 }, { q: 'What brought down the Pharos of Alexandria?', a: ['A fire', 'War', 'Earthquakes', 'Rising seas'], r: 2 }];
  const pWords = PASSAGE.split(/\s+/).length;
  let tState = $state<'idle' | 'reading' | 'quiz' | 'done'>('idle'), t0 = 0, secs = $state(0), answers = $state<number[]>([]);
  const testWpm = $derived(secs ? Math.round(pWords / (secs / 60)) : 0), correct = $derived(answers.filter((a, i) => a === QS[i].r).length);
  function startTest() { tState = 'reading'; answers = []; t0 = performance.now(); }
  function doneReading() { secs = (performance.now() - t0) / 1000; tState = 'quiz'; }
  const verdict = (w: number) => (w < 150 ? 'slower than average — try the speed reader to build pace' : w < 230 ? 'about average for adults' : w < 300 ? 'above average' : w < 450 ? 'fast' : 'very fast — check your comprehension score');

  // ── Handwriting ──
  const HFONTS = [['Caveat', 'Caveat'], ['Homemade Apple', 'Homemade Apple'], ['Indie Flower', 'Indie Flower'], ['Shadows Into Light', 'Shadows Into Light'], ['Kalam', 'Kalam'], ['Patrick Hand', 'Patrick Hand'], ['Dancing Script', 'Dancing Script'], ['Reenie Beanie', 'Reenie Beanie']];
  let hFont = $state('Caveat'), ink = $state('#1a3a8a'), hSize = $state(26), paper = $state<'lined' | 'plain' | 'grid'>('lined'), wobble = $state(true), hCanvas = $state<HTMLCanvasElement>(), fontsReady = $state(false), hErr = $state('');
  async function loadFonts(fams: string[]) {
    const id = 'cf-hand-fonts'; if (!document.getElementById(id)) { const l = document.createElement('link'); l.id = id; l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?${HFONTS.map(f => `family=${f[0].replace(/ /g, '+')}`).join('&')}&display=swap`; document.head.appendChild(l); await new Promise(r => { l.onload = r; l.onerror = r; }); }
    try { await Promise.all(fams.map(f => document.fonts.load(`40px "${f}"`))); fontsReady = true; } catch { hErr = 'Could not load the handwriting fonts. Check your connection.'; }
  }
  function renderHand() {
    const c = hCanvas, x = c?.getContext('2d'); if (!c || !x) return;
    const W = 1240, margin = 100, px = hSize * 2, gap = Math.round(px * 1.3), top = 140; c.width = W;
    x.font = `${px}px "${hFont}"`; const maxW = W - margin - 70, lines: string[] = [];
    for (const para of text.split('\n')) { let cur = ''; for (const w of para.split(/\s+/).filter(Boolean)) { const t = cur ? `${cur} ${w}` : w; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; } lines.push(cur); }
    c.height = Math.max(1754, top + lines.length * gap + 120);
    x.fillStyle = '#fffef8'; x.fillRect(0, 0, c.width, c.height); x.font = `${px}px "${hFont}"`;
    if (paper === 'lined') { x.strokeStyle = '#b9d3ee'; x.lineWidth = 2; for (let y = top; y < c.height - 40; y += gap) { x.beginPath(); x.moveTo(0, y + 6); x.lineTo(W, y + 6); x.stroke(); } x.strokeStyle = '#f0a0a0'; x.beginPath(); x.moveTo(margin - 24, 0); x.lineTo(margin - 24, c.height); x.stroke(); }
    if (paper === 'grid') { x.strokeStyle = '#dde7f2'; x.lineWidth = 1.5; for (let g = 0; g < Math.max(W, c.height); g += 40) { x.beginPath(); x.moveTo(g, 0); x.lineTo(g, c.height); x.moveTo(0, g); x.lineTo(W, g); x.stroke(); } }
    x.fillStyle = ink; x.textBaseline = 'alphabetic'; let seedN = 7; const rnd = () => { seedN = (seedN * 16807) % 2147483647; return seedN / 2147483647 - 0.5; };
    lines.forEach((ln, i) => { const y = top + i * gap; let cx = margin + (wobble ? rnd() * 6 : 0); for (const ch of ln) { x.save(); x.translate(cx, y + (wobble ? rnd() * 3 : 0)); if (wobble) { x.rotate(rnd() * 0.04); x.globalAlpha = 0.85 + rnd() * 0.25; } x.fillText(ch, 0, 0); x.restore(); cx += x.measureText(ch).width + (wobble ? rnd() * 1.2 : 0); } });
  }
  $effect(() => { if (tab === 'hand') { void text; void hFont; void ink; void hSize; void paper; void wobble; if (!fontsReady) void loadFonts(HFONTS.map(f => f[0])).then(renderHand); else renderHand(); } });
  async function handPdf() {
    const c = hCanvas!; const { PDFDocument } = await import('pdf-lib'); const doc = await PDFDocument.create(), pageH = Math.round(c.width * 297 / 210);
    for (let y = 0; y < c.height; y += pageH) { const part = document.createElement('canvas'); part.width = c.width; part.height = Math.min(pageH, c.height - y); const px = part.getContext('2d')!; px.fillStyle = '#fffef8'; px.fillRect(0, 0, part.width, pageH); px.drawImage(c, 0, -y); const jpg = await doc.embedJpg(await (await new Promise<Blob>(r => part.toBlob(b => r(b!), 'image/jpeg', 0.92))).arrayBuffer()); const pg = doc.addPage([595.28, 841.89]); pg.drawImage(jpg, { x: 0, y: 841.89 - (part.height / c.width) * 595.28, width: 595.28, height: (part.height / c.width) * 595.28 }); }
    dl(new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' }), 'handwritten.pdf');
  }

  // ── Signature ──
  let sMode = $state<'draw' | 'type'>('draw'), sCanvas = $state<HTMLCanvasElement>(), sInk = $state('#0b1f4d'), sWidth = $state(3), sName = $state('Alex Morgan'), sFont = $state('Homemade Apple'), strokes = $state<{ x: number; y: number; p: number }[][]>([]);
  const SFONTS = ['Homemade Apple', 'Dancing Script', 'Caveat', 'Reenie Beanie', 'Shadows Into Light'];
  let drawing = false;
  function sPos(e: PointerEvent) { const r = sCanvas!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * sCanvas!.width, y: ((e.clientY - r.top) / r.height) * sCanvas!.height, p: e.pressure && e.pointerType === 'pen' ? e.pressure : 0.5 }; }
  function sDown(e: PointerEvent) { drawing = true; sCanvas!.setPointerCapture(e.pointerId); strokes = [...strokes, [sPos(e)]]; }
  function sMove(e: PointerEvent) { if (!drawing) return; const pts = e.getCoalescedEvents?.() ?? [e]; const last = strokes[strokes.length - 1]; for (const ev of pts) last.push(sPos(ev)); strokes = [...strokes]; }
  function sUp() { drawing = false; }
  function drawSig(x: CanvasRenderingContext2D, scale = 1) {
    x.strokeStyle = sInk; x.fillStyle = sInk; x.lineCap = 'round'; x.lineJoin = 'round';
    if (sMode === 'type') { x.font = `${90 * scale}px "${sFont}"`; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText(sName, x.canvas.width / 2, x.canvas.height / 2); return; }
    for (const s of strokes) { if (s.length < 2) { x.beginPath(); x.arc(s[0].x * scale, s[0].y * scale, sWidth * scale / 2, 0, 7); x.fill(); continue; } for (let i = 1; i < s.length; i++) { const a = s[i - 1], b = s[i], v = Math.hypot(b.x - a.x, b.y - a.y); x.lineWidth = sWidth * scale * (0.6 + b.p) * Math.max(0.55, 1.15 - v / 40); x.beginPath(); const m0 = i > 1 ? { x: (s[i - 2].x + a.x) / 2, y: (s[i - 2].y + a.y) / 2 } : a, m1 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; x.moveTo(m0.x * scale, m0.y * scale); x.quadraticCurveTo(a.x * scale, a.y * scale, m1.x * scale, m1.y * scale); x.stroke(); } }
  }
  $effect(() => { if (tab !== 'sig') return; void strokes; void sInk; void sWidth; void sMode; void sName; void sFont; if (!fontsReady && sMode === 'type') { void loadFonts(SFONTS).then(() => (strokes = [...strokes])); } const c = sCanvas, x = c?.getContext('2d'); if (!c || !x) return; x.clearRect(0, 0, c.width, c.height); x.strokeStyle = '#c8c8c8'; x.lineWidth = 1; x.setLineDash([6, 6]); x.beginPath(); x.moveTo(40, c.height - 60); x.lineTo(c.width - 40, c.height - 60); x.stroke(); x.setLineDash([]); drawSig(x); });
  function trimmed(scale = 2): HTMLCanvasElement {
    const big = document.createElement('canvas'); big.width = sCanvas!.width * scale; big.height = sCanvas!.height * scale; const bx = big.getContext('2d')!; drawSig(bx, scale);
    const d = bx.getImageData(0, 0, big.width, big.height).data; let x0 = big.width, y0 = big.height, x1 = 0, y1 = 0; for (let y = 0; y < big.height; y++) for (let x = 0; x < big.width; x++) if (d[(y * big.width + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 <= x0) return big; const pad = 16, out = document.createElement('canvas'); out.width = x1 - x0 + pad * 2; out.height = y1 - y0 + pad * 2; out.getContext('2d')!.drawImage(big, x0 - pad, y0 - pad, out.width, out.height, 0, 0, out.width, out.height); return out;
  }
  function sigPng() { trimmed().toBlob(b => b && dl(b, 'signature.png')); }
  function sigSvg() {
    if (sMode === 'type') { const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="200" viewBox="0 0 900 200"><style>@import url('https://fonts.googleapis.com/css2?family=${sFont.replace(/ /g, '+')}');</style><text x="450" y="110" text-anchor="middle" font-family="${sFont}" font-size="90" fill="${sInk}">${esc(sName)}</text></svg>`; dl(new Blob([svg], { type: 'image/svg+xml' }), 'signature.svg'); return; }
    const all = strokes.flat(); if (!all.length) return; const xs = all.map(p => p.x), ys = all.map(p => p.y), mx = Math.min(...xs) - 10, my = Math.min(...ys) - 10, w = Math.max(...xs) - mx + 10, h = Math.max(...ys) - my + 10;
    const paths = strokes.map(s => `<path d="M${s.map(p => `${(p.x - mx).toFixed(1)} ${(p.y - my).toFixed(1)}`).join(' L')}"/>`).join('');
    dl(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(0)}" height="${h.toFixed(0)}" viewBox="0 0 ${w.toFixed(1)} ${h.toFixed(1)}"><g fill="none" stroke="${sInk}" stroke-width="${sWidth}" stroke-linecap="round" stroke-linejoin="round">${paths}</g></svg>`], { type: 'image/svg+xml' }), 'signature.svg');
  }

  function dl(b: Blob, n: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  onDestroy(() => clearTimeout(timer));
</script>

<svelte:window onkeydown={rsvpKey} />
<div class="rd">
  <div class="tabs" role="tablist">{#each TABS as [k, l] (k)}<button role="tab" aria-selected={tab === k} class:on={tab === k} onclick={() => { clearTimeout(timer); playing = false; tab = k; }}>{l}</button>{/each}</div>
  {#if tab === 'rsvp' || tab === 'bionic' || tab === 'hand'}<textarea bind:value={text} rows="5" aria-label="Text" placeholder="Paste text to read" oninput={() => { pos = 0; }}></textarea>{/if}

  {#if tab === 'rsvp'}
    <div class="rsvp" aria-live="off"><span class="guide"></span><div class="word" class:multi={chunk > 1}><span class="l">{parts[0]}</span><span class="o">{parts[1]}</span><span class="r">{parts[2]}</span></div><span class="guide b"></span></div>
    <input type="range" min="0" max={Math.max(0, words.length - 1)} bind:value={pos} class="prog" aria-label="Position" />
    <div class="row"><button class="primary" onclick={play}>{playing ? 'Pause' : pos > 0 && pos < words.length - chunk ? 'Resume' : 'Start'}</button><button onclick={() => (pos = Math.max(0, pos - 10))}>« Back 10</button><button onclick={() => { clearTimeout(timer); playing = false; pos = 0; }}>Restart</button>
      <label>Speed <input type="range" min="100" max="1200" step="25" bind:value={wpm} /> <b>{wpm} wpm</b></label>
      <label>Words at once <select bind:value={chunk}>{#each [1, 2, 3] as n (n)}<option value={n}>{n}</option>{/each}</select></label><label><input type="checkbox" bind:checked={smart} /> Pause on punctuation</label></div>
    <p class="hint">{pos + 1} / {words.length} words · about {mins < 1 ? `${Math.round(mins * 60)} s` : `${mins.toFixed(1)} min`} left · Space to play/pause, ← → to skip, ↑ ↓ to change speed. The red letter is where your eye should rest.</p>
  {:else if tab === 'bionic'}
    <div class="row"><label>Bold part of each word <input type="range" min="0.2" max="0.7" step="0.05" bind:value={fix} /> <b>{Math.round(fix * 100)}%</b></label><label>Text size <input type="range" min="13" max="28" bind:value={bsize} /></label><button onclick={() => navigator.clipboard.writeText(bionicHtml)}>Copy HTML</button><button onclick={bionicDownload}>Download HTML</button></div>
    <div class="bionic" style:font-size="{bsize}px">{@html bionicHtml}</div>
    <p class="hint">Bolding the start of each word gives your eye fixed points to jump between. Many readers find it helps them focus; research on whether it makes reading faster is mixed, so see what works for you.</p>
  {:else if tab === 'test'}
    {#if tState === 'idle'}<p class="info">Read a short passage of {pWords} words at your normal pace, then answer three questions so the result reflects real understanding.</p><button class="primary" onclick={startTest}>Start reading</button>
    {:else if tState === 'reading'}<div class="passage">{PASSAGE}</div><button class="primary" onclick={doneReading}>I’ve finished reading</button>
    {:else if tState === 'quiz'}<p class="info">Without scrolling back, answer these:</p>{#each QS as q, i (i)}<fieldset><legend>{q.q}</legend>{#each q.a as a, k (k)}<label><input type="radio" name="q{i}" value={k} onchange={() => { answers[i] = k; }} /> {a}</label>{/each}</fieldset>{/each}<button class="primary" disabled={answers.filter(a => a !== undefined).length < QS.length} onclick={() => (tState = 'done')}>See my result</button>
    {:else}<div class="result"><div class="big">{testWpm} <small>words per minute</small></div><p class="info">{Math.round(secs)} s for {pWords} words · {correct}/{QS.length} correct · {verdict(testWpm)}.</p><p class="info">Effective speed (speed × comprehension): <b>{Math.round(testWpm * correct / QS.length)} wpm</b></p><button onclick={startTest}>Try again</button></div>{/if}
  {:else if tab === 'hand'}
    <div class="row"><label>Handwriting <select bind:value={hFont}>{#each HFONTS as [v, l] (v)}<option value={v}>{l}</option>{/each}</select></label><label>Ink <input type="color" bind:value={ink} /></label><label>Size <input type="range" min="16" max="40" bind:value={hSize} /></label><label>Paper <select bind:value={paper}><option value="lined">Lined</option><option value="plain">Plain</option><option value="grid">Grid</option></select></label><label><input type="checkbox" bind:checked={wobble} /> Natural wobble</label></div>
    <div class="row"><button class="primary" onclick={() => hCanvas?.toBlob(b => b && dl(b, 'handwritten.png'))}>Download PNG</button><button onclick={handPdf}>Download PDF</button></div>
    {#if hErr}<p class="err">{hErr}</p>{/if}
    <canvas bind:this={hCanvas} class="paper"></canvas>
    <p class="hint">Handwriting fonts are open-source (SIL OFL) and load from Google Fonts; your text stays on this device. Please don’t use this to pass off typed work as handwritten where that isn’t allowed.</p>
  {:else}
    <div class="row"><select bind:value={sMode}><option value="draw">Draw with mouse, finger or pen</option><option value="type">Type my name</option></select>
      {#if sMode === 'type'}<input bind:value={sName} class="w" aria-label="Name" /><select bind:value={sFont}>{#each SFONTS as f (f)}<option>{f}</option>{/each}</select>{:else}<label>Pen <input type="range" min="1" max="8" step="0.5" bind:value={sWidth} /></label><button onclick={() => (strokes = strokes.slice(0, -1))} disabled={!strokes.length}>Undo</button><button onclick={() => (strokes = [])} disabled={!strokes.length}>Clear</button>{/if}
      <label>Ink <input type="color" bind:value={sInk} /></label></div>
    <canvas bind:this={sCanvas} width="900" height="300" class="sig" class:typing={sMode === 'type'} onpointerdown={e => sMode === 'draw' && sDown(e)} onpointermove={sMove} onpointerup={sUp} onpointercancel={sUp}></canvas>
    <div class="row"><button class="primary" onclick={sigPng}>Download transparent PNG</button><button onclick={sigSvg}>Download SVG</button></div>
    <p class="hint">The PNG is cropped and has a transparent background, ready to drop into a document or the PDF signing tool. Your signature never leaves this device.</p>
  {/if}
</div>

<style>
  .rd { display: flex; flex-direction: column; gap: 12px; }
  .tabs { display: flex; flex-wrap: wrap; gap: 4px; border-bottom: 1px solid var(--border); padding-bottom: 8px; } .tabs button { border-color: transparent; } .tabs button.on { border-color: var(--accent); color: var(--accent); }
  .row { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; font-size: 13px; color: var(--ink-dim); } .row label { display: flex; align-items: center; gap: 6px; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 14px; cursor: pointer; } button:hover:not(:disabled) { border-color: var(--accent); } button:disabled { opacity: .5; cursor: default; }
  button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  textarea, select, .w { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 8px; box-sizing: border-box; } textarea { width: 100%; resize: vertical; } .w { min-width: 220px; }
  .hint { font-size: 12px; color: var(--muted); margin: 0; } .info { font-size: 14px; color: var(--ink); margin: 0; } .err { color: var(--danger, #e5484d); font-size: 13px; margin: 0; }
  .rsvp { border: 1px solid var(--border); border-radius: var(--r-m, 8px); height: 150px; display: flex; flex-direction: column; justify-content: center; position: relative; background: var(--surface); }
  .guide { position: absolute; left: 40%; width: 2px; height: 18px; top: 18px; background: var(--muted); } .guide.b { top: auto; bottom: 18px; }
  .word { display: grid; grid-template-columns: 40% auto 1fr; font-size: 40px; font-family: Georgia, serif; color: var(--ink); white-space: pre; } .word .l { text-align: right; } .word .o { color: #e5484d; }
  .word.multi { display: block; text-align: center; } .word.multi .l, .word.multi .r { display: none; } .word.multi .o { color: var(--ink); }
  .prog { width: 100%; }
  .bionic { border: 1px solid var(--border); border-radius: var(--r-m, 8px); padding: 16px 20px; line-height: 1.7; font-family: Georgia, serif; color: var(--ink-dim); max-height: 50vh; overflow: auto; } .bionic :global(b) { color: var(--ink); }
  .passage { white-space: pre-wrap; font: 17px/1.75 Georgia, serif; color: var(--ink); border: 1px solid var(--border); border-radius: var(--r-m, 8px); padding: 18px 22px; }
  fieldset { border: 1px solid var(--border); border-radius: var(--r-m, 6px); padding: 8px 12px; display: flex; flex-direction: column; gap: 4px; font-size: 14px; color: var(--ink); } legend { font-weight: 600; padding: 0 4px; }
  .result { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; } .big { font-size: 48px; font-weight: 800; color: var(--accent); } .big small { font-size: 15px; color: var(--muted); font-weight: 400; }
  .paper { width: 100%; max-width: 620px; border: 1px solid var(--border); border-radius: var(--r-s, 4px); align-self: center; box-shadow: 0 2px 10px rgba(0, 0, 0, .25); }
  .sig { width: 100%; max-width: 900px; aspect-ratio: 3; background: #fff; border: 1px solid var(--border); border-radius: var(--r-m, 6px); touch-action: none; cursor: crosshair; } .sig.typing { cursor: default; }
</style>
