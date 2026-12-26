<script lang="ts">
  import { onDestroy } from 'svelte';
  import * as P from '../../../lib/toolkit/print-core';
  // Spinner wheel, team maker, seating chart, Secret Santa, tier list and knockout bracket.
  let { def }: { def?: { id: string } } = $props();
  const TABS = [['wheel', 'Spin the wheel'], ['teams', 'Teams'], ['seats', 'Seating chart'], ['santa', 'Secret Santa'], ['tier', 'Tier list'], ['bracket', 'Bracket']] as const;
  type Tab = (typeof TABS)[number][0];
  let tab = $state<Tab>(def?.id === 'tier-list-bracket' ? 'tier' : 'wheel');
  let namesText = $state('Ava\nBen\nChloe\nDaniel\nElla\nFinn\nGrace\nHugo\nIsla\nJack\nKai\nLuna');
  const names = $derived(P.parseNames(namesText));
  const seed = () => Math.floor(Math.random() * 1e9);
  const PAL = ['#e76f51', '#f4a261', '#e9c46a', '#2a9d8f', '#264653', '#8ab17d', '#d1495b', '#5e60ce', '#4ea8de', '#c77dff', '#ff8fab', '#6c757d'];
  function copy(s: string) { void navigator.clipboard.writeText(s); }
  function dl(b: Blob, n: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }

  // ── Wheel ──
  let wheel = $state<HTMLCanvasElement>(), angle = $state(0), spinning = $state(false), winner = $state(''), removeWinner = $state(false), history = $state<string[]>([]), dur = $state(5);
  let raf = 0;
  function drawWheel() {
    const c = wheel, x = c?.getContext('2d'); if (!c || !x) return; const n = Math.max(1, names.length), R = c.width / 2 - 6, cx = c.width / 2, cy = c.height / 2;
    x.clearRect(0, 0, c.width, c.height);
    for (let i = 0; i < n; i++) {
      const a0 = angle + (i * 2 * Math.PI) / n, a1 = a0 + (2 * Math.PI) / n; x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, R, a0, a1); x.closePath(); x.fillStyle = PAL[i % PAL.length]; x.fill(); x.strokeStyle = '#ffffff'; x.lineWidth = 2; x.stroke();
      x.save(); x.translate(cx, cy); x.rotate((a0 + a1) / 2); x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillStyle = '#ffffff'; x.font = `600 ${Math.max(11, Math.min(26, 300 / n + 8))}px system-ui, sans-serif`; const label = names[i] ?? 'Add names'; x.fillText(label.length > 22 ? label.slice(0, 21) + '…' : label, R - 14, 0); x.restore();
    }
    x.beginPath(); x.arc(cx, cy, 22, 0, 2 * Math.PI); x.fillStyle = '#ffffff'; x.fill();
    x.beginPath(); x.moveTo(c.width - 2, cy); x.lineTo(c.width - 30, cy - 14); x.lineTo(c.width - 30, cy + 14); x.closePath(); x.fillStyle = '#222'; x.fill();
  }
  $effect(() => { void names; void angle; drawWheel(); });
  function spin() {
    if (spinning || names.length < 2) return; spinning = true; winner = '';
    const start = angle, extra = 2 * Math.PI * (5 + Math.random() * 4) + Math.random() * 2 * Math.PI, t0 = performance.now(), T = dur * 1000;
    const step = (now: number) => { const p = Math.min(1, (now - t0) / T), e = 1 - Math.pow(1 - p, 4); angle = start + extra * e; if (p < 1) raf = requestAnimationFrame(step); else finish(); };
    raf = requestAnimationFrame(step);
  }
  function finish() {
    spinning = false; const n = names.length, a = ((-angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), idx = Math.floor(a / ((2 * Math.PI) / n)) % n; winner = names[idx]; history = [winner, ...history].slice(0, 20);
    if (removeWinner) setTimeout(() => { namesText = names.filter((_, i) => i !== idx).join('\n'); }, 1200);
  }

  // ── Teams ──
  let teamN = $state(3), teamBy = $state<'teams' | 'size'>('teams'), teams = $state<string[][]>([]);
  const makeTeams = () => (teams = P.makeTeams(names, teamN, seed(), teamBy));
  const teamsText = $derived(teams.map((t, i) => `Team ${i + 1}: ${t.join(', ')}`).join('\n'));

  // ── Seating ──
  let rows = $state(3), cols = $state(4), chart = $state<(string | null)[][]>([]), pick = $state<[number, number] | null>(null), front = $state(true);
  const seatIt = () => { chart = P.seating(names, rows, cols, seed()); pick = null; };
  function seatClick(r: number, c: number) { if (!pick) { pick = [r, c]; return; } const [pr, pc] = pick, a = chart[pr][pc]; chart[pr][pc] = chart[r][c]; chart[r][c] = a; pick = null; }
  function seatPng() {
    const cw = 160, ch = 70, pad = 20, top = front ? 60 : 20, c = document.createElement('canvas'); c.width = pad * 2 + cols * cw; c.height = top + pad + rows * ch; const x = c.getContext('2d')!;
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.font = '600 16px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    if (front) { x.fillStyle = '#264653'; x.fillRect(pad, 16, c.width - pad * 2, 28); x.fillStyle = '#fff'; x.fillText('FRONT OF ROOM', c.width / 2, 30); }
    chart.forEach((row, r) => row.forEach((n, k) => { const X = pad + k * cw + 6, Y = top + r * ch + 6; x.strokeStyle = '#999'; x.lineWidth = 1.5; x.strokeRect(X, Y, cw - 12, ch - 12); x.fillStyle = n ? '#222' : '#bbb'; x.fillText(n ?? 'empty', X + (cw - 12) / 2, Y + (ch - 12) / 2); }));
    c.toBlob(b => b && dl(b, 'seating-chart.png'));
  }

  // ── Secret Santa ──
  let exText = $state('Ava - Ben\nChloe - Daniel'), pairs = $state<[string, string][] | null>(null), revealed = $state<Record<string, boolean>>({}), santaErr = $state(''), budget = $state('');
  function draw() {
    santaErr = ''; revealed = {}; const ex = exText.split('\n').map(l => l.split(/\s*(?:-|–|,|&|\+)\s*/).map(s => s.trim())).filter(p => p.length === 2 && p[0] && p[1]) as [string, string][];
    const unknown = ex.flat().filter(n => !names.includes(n)); if (unknown.length) santaErr = `Not in the name list: ${[...new Set(unknown)].join(', ')}`;
    pairs = P.secretSanta(names, ex, seed()); if (!pairs) santaErr = 'No valid draw exists with those exclusions — remove one and try again.';
  }
  const santaText = $derived(pairs ? pairs.map(([a, b]) => `${a} → ${b}`).join('\n') : '');

  // ── Tier list ──
  type Item = { id: number; label: string; img?: string };
  let tiers = $state<{ name: string; color: string; items: Item[] }[]>([{ name: 'S', color: '#ff7f7f', items: [] }, { name: 'A', color: '#ffbf7f', items: [] }, { name: 'B', color: '#ffdf7f', items: [] }, { name: 'C', color: '#ffff7f', items: [] }, { name: 'D', color: '#bfff7f', items: [] }, { name: 'F', color: '#7fbfff', items: [] }]);
  let pool = $state<Item[]>([]), tierTitle = $state('My tier list'), newItems = $state(''), held = $state<number | null>(null); let nextId = 1;
  function addItems() { const add = newItems.split(/\n+/).map(s => s.trim()).filter(Boolean).map(label => ({ id: nextId++, label })); pool = [...pool, ...add]; newItems = ''; }
  function addImages(files: FileList | null) { if (!files) return; pool = [...pool, ...[...files].filter(f => f.type.startsWith('image/')).map(f => ({ id: nextId++, label: f.name.replace(/\.[^.]+$/, ''), img: URL.createObjectURL(f) }))]; }
  function take(id: number): Item | undefined { let it = pool.find(i => i.id === id); if (it) { pool = pool.filter(i => i.id !== id); return it; } for (const t of tiers) { it = t.items.find(i => i.id === id); if (it) { t.items = t.items.filter(i => i.id !== id); return it; } } }
  function dropTo(target: number | 'pool', id = held) { if (id == null) return; const it = take(id); if (!it) return; if (target === 'pool') pool = [...pool, it]; else tiers[target].items = [...tiers[target].items, it]; held = null; }
  async function tierPng() {
    const W = 1000, rowH = 110, labW = 120, item = 96, pad = 6, top = tierTitle ? 56 : 0, c = document.createElement('canvas'); c.width = W; c.height = top + tiers.reduce((s, t) => s + Math.max(1, Math.ceil(t.items.length / Math.floor((W - labW) / (item + pad)))) * rowH, 0); const x = c.getContext('2d')!;
    x.fillStyle = '#1a1a1a'; x.fillRect(0, 0, W, c.height); if (tierTitle) { x.fillStyle = '#fff'; x.font = '700 28px system-ui, sans-serif'; x.textBaseline = 'middle'; x.fillText(tierTitle, 16, 30); }
    const imgs = new Map<string, HTMLImageElement>(); for (const t of tiers) for (const it of t.items) if (it.img && !imgs.has(it.img)) { const im = new Image(); im.src = it.img; await im.decode().catch(() => {}); imgs.set(it.img, im); }
    let y = top; const perRow = Math.floor((W - labW) / (item + pad));
    for (const t of tiers) {
      const lines = Math.max(1, Math.ceil(t.items.length / perRow)), h = lines * rowH; x.fillStyle = t.color; x.fillRect(0, y, labW, h - 2); x.fillStyle = '#111'; x.font = '700 30px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t.name, labW / 2, y + h / 2); x.textAlign = 'left';
      t.items.forEach((it, i) => { const X = labW + pad + (i % perRow) * (item + pad), Y = y + Math.floor(i / perRow) * rowH + (rowH - item) / 2; const im = it.img ? imgs.get(it.img) : null; if (im) { const s = Math.max(item / im.naturalWidth, item / im.naturalHeight), w = item / s, hh = item / s; x.drawImage(im, (im.naturalWidth - w) / 2, (im.naturalHeight - hh) / 2, w, hh, X, Y, item, item); } else { x.fillStyle = '#3a3a3a'; x.fillRect(X, Y, item, item); x.fillStyle = '#fff'; x.font = '600 14px system-ui, sans-serif'; x.textAlign = 'center'; const words = it.label.split(' '); words.slice(0, 4).forEach((w, k) => x.fillText(w.slice(0, 12), X + item / 2, Y + item / 2 + (k - (Math.min(4, words.length) - 1) / 2) * 17)); x.textAlign = 'left'; } });
      y += h;
    }
    c.toBlob(b => b && dl(b, 'tier-list.png'));
  }

  // ── Bracket ──
  let bText = $state('Lions\nTigers\nBears\nWolves\nEagles\nSharks\nFalcons\nPanthers'), shuffleSeeds = $state(false), rounds = $state<(string | null)[][]>([]);
  function buildBracket() {
    let list = P.parseNames(bText); if (list.length < 2) { rounds = []; return; } if (shuffleSeeds) list = P.shuffle(list, P.rng(seed()));
    const size = 2 ** Math.ceil(Math.log2(list.length)), order = P.bracketSeeds(size), first = order.map(s => list[s - 1] ?? null), rs: (string | null)[][] = [first];
    for (let n = size / 2; n >= 1; n /= 2) rs.push(Array(n).fill(null));
    rounds = rs; for (let i = 0; i < first.length; i += 2) if (!first[i] || !first[i + 1]) advance(0, first[i] ? i : i + 1);
  }
  function advance(r: number, i: number) { const who = rounds[r][i]; if (!who || r >= rounds.length - 1) return; const ni = i >> 1, old = rounds[r + 1][ni]; rounds[r + 1][ni] = who; if (old && old !== who) for (let k = r + 2, j = ni >> 1; k < rounds.length; k++, j >>= 1) if (rounds[k][j] === old) rounds[k][j] = null; rounds = [...rounds]; }
  const roundName = (r: number, n: number) => (r === n - 1 ? 'Champion' : r === n - 2 ? 'Final' : r === n - 3 ? 'Semi-finals' : r === n - 4 ? 'Quarter-finals' : `Round ${r + 1}`);
  onDestroy(() => { cancelAnimationFrame(raf); for (const t of [...tiers.flatMap(t => t.items), ...pool]) if (t.img) URL.revokeObjectURL(t.img); });
</script>

<div class="cls">
  <div class="tabs" role="tablist">{#each TABS as [k, l] (k)}<button role="tab" aria-selected={tab === k} class:on={tab === k} onclick={() => { tab = k; if (k === 'bracket' && !rounds.length) buildBracket(); }}>{l}</button>{/each}</div>

  {#if tab !== 'tier' && tab !== 'bracket'}
    <label class="names">Names (one per line) · {names.length}<textarea bind:value={namesText} rows="5" spellcheck="false"></textarea></label>
  {/if}

  {#if tab === 'wheel'}
    <div class="wheelwrap"><canvas bind:this={wheel} width="520" height="520" class="wheel" onclick={spin}></canvas>
      <div class="side"><button class="primary big" onclick={spin} disabled={spinning || names.length < 2}>{spinning ? 'Spinning…' : 'Spin'}</button>
        {#if winner}<div class="win" aria-live="polite">{winner}</div>{/if}
        <label><input type="checkbox" bind:checked={removeWinner} /> Remove the winner after each spin</label>
        <label>Spin time <select bind:value={dur}>{#each [2, 3, 5, 8, 12] as d (d)}<option value={d}>{d} s</option>{/each}</select></label>
        <button onclick={() => (namesText = P.shuffle(names, P.rng(seed())).join('\n'))}>Shuffle order</button>
        {#if history.length}<p class="hint">Previous: {history.join(', ')}</p>{/if}</div></div>
  {:else if tab === 'teams'}
    <div class="row"><select bind:value={teamBy}><option value="teams">Number of teams</option><option value="size">People per team</option></select><input type="number" min="1" max="100" bind:value={teamN} class="n" /><button class="primary" onclick={makeTeams}>{teams.length ? 'Shuffle again' : 'Make teams'}</button>{#if teams.length}<button onclick={() => copy(teamsText)}>Copy</button>{/if}</div>
    <div class="teams">{#each teams as t, i (i)}<div class="team" style:border-top-color={PAL[i % PAL.length]}><b>Team {i + 1}</b><span class="hint">{t.length} people</span><ul>{#each t as n (n)}<li>{n}</li>{/each}</ul></div>{/each}</div>
  {:else if tab === 'seats'}
    <div class="row"><label>Rows <input type="number" min="1" max="20" bind:value={rows} class="n" /></label><label>Desks per row <input type="number" min="1" max="20" bind:value={cols} class="n" /></label><label><input type="checkbox" bind:checked={front} /> Show front of room</label><button class="primary" onclick={seatIt}>{chart.length ? 'Shuffle seats' : 'Make seating chart'}</button>{#if chart.length}<button onclick={seatPng}>Download PNG</button>{/if}</div>
    {#if rows * cols < names.length}<p class="err">Only {rows * cols} desks for {names.length} people — {names.length - rows * cols} will not get a seat.</p>{/if}
    {#if chart.length}{#if front}<div class="front">Front of room</div>{/if}<div class="seats" style:grid-template-columns="repeat({chart[0].length}, 1fr)">{#each chart as row, r (r)}{#each row as n, k (k)}<button class="desk" class:empty={!n} class:picked={pick && pick[0] === r && pick[1] === k} onclick={() => seatClick(r, k)}>{n ?? 'empty'}</button>{/each}{/each}</div><p class="hint">Click two desks to swap them.</p>{/if}
  {:else if tab === 'santa'}
    <label class="names">Who shouldn't draw whom (one pair per line, e.g. partners: “Ava - Ben”)<textarea bind:value={exText} rows="3" spellcheck="false"></textarea></label>
    <div class="row"><label>Budget note <input bind:value={budget} placeholder="e.g. £20 limit, swap on 18 December" class="w" /></label><button class="primary" onclick={draw}>{pairs ? 'Draw again' : 'Draw names'}</button>{#if pairs}<button onclick={() => dl(new Blob([`Giver,Gives to\n${pairs!.map(([a, b]) => `"${a}","${b}"`).join('\n')}\n`], { type: 'text/csv' }), 'secret-santa.csv')}>Download CSV (organiser)</button>{/if}</div>
    {#if santaErr}<p class="err">{santaErr}</p>{/if}
    {#if pairs}<p class="hint">Pass the screen round: each person clicks their own name to see who they are buying for, then hides it again.</p>
      <div class="santa">{#each pairs as [a, b] (a)}<div class="pair"><b>{a}</b><button onclick={() => (revealed[a] = !revealed[a])}>{revealed[a] ? `🎁 ${b}` : 'Reveal'}</button></div>{/each}</div>
      {#if budget}<p class="info">{budget}</p>{/if}{/if}
  {:else if tab === 'tier'}
    <div class="row"><input bind:value={tierTitle} class="w" aria-label="Title" /><button onclick={tierPng}>Download PNG</button><button onclick={() => { tiers = [...tiers, { name: 'New', color: '#cccccc', items: [] }]; }}>Add tier</button></div>
    <div class="tiers">{#each tiers as t, i (i)}
      <div class="tierrow" role="button" aria-label="Tier {t.name}: move the selected item here" tabindex="0" ondragover={e => e.preventDefault()} ondrop={e => { e.preventDefault(); dropTo(i, Number(e.dataTransfer?.getData('text/plain'))); }} onclick={() => held !== null && dropTo(i)} onkeydown={e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget && held !== null) { e.preventDefault(); dropTo(i); } }}>
        <div class="tlabel" style:background={t.color}><input bind:value={t.name} aria-label="Tier name" /><input type="color" bind:value={t.color} aria-label="Tier colour" /></div>
        <div class="titems">{#each t.items as it (it.id)}<button class="chip" class:held={held === it.id} draggable="true" ondragstart={e => e.dataTransfer?.setData('text/plain', String(it.id))} onclick={e => { e.stopPropagation(); held = held === it.id ? null : it.id; }}>{#if it.img}<img src={it.img} alt={it.label} />{:else}{it.label}{/if}</button>{/each}</div>
      </div>{/each}</div>
    <div class="pool" role="button" aria-label="Unranked items: move the selected item back here" tabindex="0" ondragover={e => e.preventDefault()} ondrop={e => { e.preventDefault(); dropTo('pool', Number(e.dataTransfer?.getData('text/plain'))); }} onclick={() => held !== null && dropTo('pool')} onkeydown={e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget && held !== null) { e.preventDefault(); dropTo('pool'); } }}>
      {#each pool as it (it.id)}<button class="chip" class:held={held === it.id} draggable="true" ondragstart={e => e.dataTransfer?.setData('text/plain', String(it.id))} onclick={e => { e.stopPropagation(); held = held === it.id ? null : it.id; }}>{#if it.img}<img src={it.img} alt={it.label} />{:else}{it.label}{/if}</button>{:else}<span class="hint">Add items below, then drag them into tiers (or tap an item, then tap a tier).</span>{/each}
    </div>
    <div class="row"><textarea bind:value={newItems} rows="2" placeholder="Type items, one per line" class="grow"></textarea><button onclick={addItems}>Add</button><label class="file">Add images<input type="file" accept="image/*" multiple onchange={e => addImages((e.currentTarget as HTMLInputElement).files)} /></label></div>
  {:else}
    <div class="row"><textarea bind:value={bText} rows="4" class="grow" placeholder="Players or teams, one per line, in seed order"></textarea><div class="col"><label><input type="checkbox" bind:checked={shuffleSeeds} /> Random draw</label><button class="primary" onclick={buildBracket}>Make bracket</button></div></div>
    {#if rounds.length}<div class="bracket">{#each rounds as round, r (r)}<div class="round"><h4>{roundName(r, rounds.length)}</h4>{#each round as who, i (i)}<button class="slot" class:win={r === rounds.length - 1 && who} class:gap={i % 2 === 1 && r < rounds.length - 1} disabled={!who || r === rounds.length - 1} onclick={() => advance(r, i)}>{who ?? (r === 0 ? 'bye' : '—')}</button>{/each}</div>{/each}</div>
      <p class="hint">Click the winner of each match to move them on. Byes go through automatically.</p>{/if}
  {/if}
</div>

<style>
  .cls { display: flex; flex-direction: column; gap: 12px; }
  .tabs { display: flex; flex-wrap: wrap; gap: 4px; border-bottom: 1px solid var(--border); padding-bottom: 8px; } .tabs button { border-color: transparent; } .tabs button.on { border-color: var(--accent); color: var(--accent); }
  .row { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; font-size: 13px; color: var(--ink-dim); } .row label { display: flex; align-items: center; gap: 6px; } .col { display: flex; flex-direction: column; gap: 8px; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 14px; cursor: pointer; } button:hover:not(:disabled) { border-color: var(--accent); } button:disabled { opacity: .55; cursor: default; }
  button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; } .big { font-size: 18px; padding: 10px 28px; }
  textarea, input:not([type=checkbox]):not([type=color]):not([type=file]), select { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 8px; box-sizing: border-box; }
  .names { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted); } .names textarea { width: 100%; resize: vertical; } .n { width: 70px; } .w { min-width: 260px; } .grow { flex: 1; min-width: 220px; resize: vertical; }
  .err { color: var(--danger, #e5484d); font-size: 13px; margin: 0; } .hint { font-size: 12px; color: var(--muted); margin: 0; } .info { font-size: 13px; color: var(--ink); margin: 0; }
  .wheelwrap { display: flex; flex-wrap: wrap; gap: 20px; align-items: center; } .wheel { width: min(100%, 440px); aspect-ratio: 1; cursor: pointer; } .side { display: flex; flex-direction: column; gap: 10px; font-size: 13px; color: var(--ink-dim); min-width: 200px; } .side label { display: flex; gap: 6px; align-items: center; }
  .win { font-size: 30px; font-weight: 800; color: var(--accent); }
  .teams { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px; } .team { border: 1px solid var(--border); border-top: 4px solid; border-radius: var(--r-m, 6px); padding: 10px; display: flex; flex-direction: column; gap: 2px; font-size: 13px; } .team ul { margin: 6px 0 0; padding-left: 18px; color: var(--ink); }
  .front { text-align: center; font-size: 12px; letter-spacing: .1em; text-transform: uppercase; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); padding: 6px; color: var(--muted); }
  .seats { display: grid; gap: 8px; } .desk { min-height: 54px; } .desk.empty { color: var(--muted); border-style: dashed; } .desk.picked { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 15%, transparent); }
  .santa { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 8px; } .pair { display: flex; justify-content: space-between; align-items: center; gap: 8px; border: 1px solid var(--border); border-radius: var(--r-m, 6px); padding: 8px 10px; font-size: 13px; }
  .tiers { display: flex; flex-direction: column; border: 1px solid var(--border); border-radius: var(--r-m, 6px); overflow: hidden; } .tierrow { display: flex; min-height: 76px; border-bottom: 1px solid var(--border); background: var(--surface); } .tierrow:last-child { border-bottom: 0; }
  .tlabel { width: 92px; flex: none; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 4px; } .tlabel input:first-child { width: 76px; text-align: center; font-weight: 800; font-size: 18px; background: transparent; border: 0; color: #111; } .tlabel input[type=color] { width: 28px; height: 18px; border: 0; padding: 0; background: none; }
  .titems, .pool { display: flex; flex-wrap: wrap; gap: 6px; padding: 6px; flex: 1; align-content: flex-start; } .pool { border: 1px dashed var(--border); border-radius: var(--r-m, 6px); min-height: 70px; }
  .chip { width: 72px; height: 72px; padding: 4px; font-size: 12px; overflow: hidden; display: flex; align-items: center; justify-content: center; text-align: center; background: var(--bg); } .chip img { width: 100%; height: 100%; object-fit: cover; border-radius: 2px; } .chip.held { outline: 2px solid var(--accent); }
  .file { border: 1px solid var(--border); border-radius: var(--r-s, 4px); padding: 6px 12px; cursor: pointer; color: var(--ink); } .file input { display: none; }
  .bracket { display: flex; gap: 14px; overflow-x: auto; padding-bottom: 6px; } .round { display: flex; flex-direction: column; justify-content: space-around; gap: 6px; min-width: 150px; } .round h4 { margin: 0 0 4px; font-size: 12px; color: var(--muted); font-weight: 600; }
  .slot { text-align: left; } .slot.gap { margin-bottom: 14px; } .slot.win { background: var(--accent); color: var(--accent-ink); font-weight: 700; opacity: 1; }
</style>
