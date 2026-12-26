<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  // Markdown → slides: write slides separated by ---, pick a theme, present full screen, export PowerPoint or PDF.
  type Block = { k: 'h1' | 'h2' | 'p' | 'li' | 'ol' | 'img' | 'quote' | 'code'; text: string; n?: number };
  const THEMES: Record<string, { bg: string; fg: string; accent: string; sub: string; font: string }> = {
    Paper: { bg: '#ffffff', fg: '#1f2328', accent: '#d9822b', sub: '#57606a', font: 'Georgia, serif' },
    Midnight: { bg: '#141821', fg: '#eef1f6', accent: '#7aa2ff', sub: '#9aa4b2', font: 'system-ui, sans-serif' },
    Ocean: { bg: '#0f4c5c', fg: '#ffffff', accent: '#ffd166', sub: '#bfe3e8', font: 'system-ui, sans-serif' },
    Sunset: { bg: '#fff4ea', fg: '#3b1f2b', accent: '#e4572e', sub: '#7a5560', font: 'system-ui, sans-serif' },
    Mono: { bg: '#f5f5f5', fg: '#111111', accent: '#111111', sub: '#555555', font: 'ui-monospace, Menlo, monospace' },
  };
  const KEY = 'cf-slides-v1';
  const START = `# Quarterly update\n## Product team · Spring 2027\n\n---\n\n# What we shipped\n- Faster search (2× quicker)\n- Offline mode for the mobile app\n- New onboarding flow\n\n---\n\n# By the numbers\n1. 38% more weekly active users\n2. Support tickets down 21%\n3. NPS up from 41 to 52\n\n---\n\n# Next quarter\n- Team workspaces\n- Public API (beta)\n\n> Ship small, ship often.\n\n---\n\n# Thank you\n## Questions?`;
  let md = $state(START), theme = $state('Paper'), idx = $state(0), presenting = $state(false), images = $state<Record<string, string>>({}), busy = $state(''), stage = $state<HTMLDivElement>();
  onMount(() => { try { const d = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (d) { md = d.md; theme = d.theme ?? theme; } } catch { /* ignore */ } });
  $effect(() => { const s = JSON.stringify({ md, theme }); try { localStorage.setItem(KEY, s); } catch { /* storage full or blocked */ } });
  function parse(src: string): Block[][] {
    return src.split(/^\s*---\s*$/m).map(part => { const out: Block[] = []; let code: string[] | null = null; for (const line of part.split('\n')) {
      if (/^```/.test(line)) { if (code) { out.push({ k: 'code', text: code.join('\n') }); code = null; } else code = []; continue; }
      if (code) { code.push(line); continue; }
      const t = line.trim(); if (!t) continue; let m;
      if ((m = t.match(/^#\s+(.+)/))) out.push({ k: 'h1', text: m[1] }); else if ((m = t.match(/^#{2,}\s+(.+)/))) out.push({ k: 'h2', text: m[1] });
      else if ((m = t.match(/^[-*•]\s+(.+)/))) out.push({ k: 'li', text: m[1] }); else if ((m = t.match(/^(\d+)[.)]\s+(.+)/))) out.push({ k: 'ol', text: m[2], n: Number(m[1]) });
      else if ((m = t.match(/^!\[([^\]]*)\]\(([^)]+)\)/))) out.push({ k: 'img', text: m[2] }); else if ((m = t.match(/^>\s?(.*)/))) out.push({ k: 'quote', text: m[1] }); else out.push({ k: 'p', text: t });
    } if (code) out.push({ k: 'code', text: code.join('\n') }); return out; }).filter(s => s.length);
  }
  const slides = $derived(parse(md));
  $effect(() => { if (idx > slides.length - 1) idx = Math.max(0, slides.length - 1); });
  const T = $derived(THEMES[theme]);
  const src = (u: string) => images[u] ?? (/^(data:|blob:|https:)/.test(u) ? u : '');
  const inline = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>').replace(/`(.+?)`/g, '<code>$1</code>');
  const plain = (s: string) => s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\*(.+?)\*/g, '$1').replace(/`(.+?)`/g, '$1');
  function addImages(files: FileList | null) { if (!files) return; for (const f of [...files]) { const id = `image-${Object.keys(images).length + 1}`; const r = new FileReader(); r.onload = () => { images = { ...images, [id]: String(r.result) }; md = `${md}\n![${f.name}](${id})`; }; r.readAsDataURL(f); } }
  // present
  async function present() { presenting = true; await Promise.resolve(); try { await stage?.requestFullscreen(); } catch { /* overlay still covers the page */ } }
  function stop() { presenting = false; if (document.fullscreenElement) void document.exitFullscreen(); }
  function onKey(e: KeyboardEvent) { if (!presenting) return; if (['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter'].includes(e.key)) { e.preventDefault(); idx = Math.min(slides.length - 1, idx + 1); } else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); idx = Math.max(0, idx - 1); } else if (e.key === 'Escape') stop(); else if (e.key === 'Home') idx = 0; else if (e.key === 'End') idx = slides.length - 1; }
  const fsChange = () => { if (!document.fullscreenElement && presenting) presenting = false; };
  onMount(() => document.addEventListener('fullscreenchange', fsChange)); onDestroy(() => document.removeEventListener('fullscreenchange', fsChange));
  function dl(b: Blob, n: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  const name = () => plain(slides[0]?.find(b => b.k === 'h1')?.text ?? 'slides').replace(/[^\w -]/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'slides';
  async function pptx() {
    busy = 'Building PowerPoint…'; try {
      const P = (await import('pptxgenjs')).default, p = new P(); p.layout = 'LAYOUT_16x9'; const hex = (c: string) => c.replace('#', '');
      for (const s of slides) {
        const sl = p.addSlide(); sl.background = { color: hex(T.bg) }; const titleOnly = s.every(b => b.k === 'h1' || b.k === 'h2'); let y = titleOnly ? 1.9 : 0.45;
        const h1 = s.find(b => b.k === 'h1'), h2 = s.find(b => b.k === 'h2'), img = s.find(b => b.k === 'img' && src(b.text)), body = s.filter(b => !['h1', 'h2', 'img'].includes(b.k));
        if (h1) { sl.addText(plain(h1.text), { x: 0.6, y, w: 8.8, h: titleOnly ? 1.1 : 0.9, fontSize: titleOnly ? 40 : 30, bold: true, color: hex(T.fg), fontFace: 'Calibri', align: titleOnly ? 'center' : 'left' }); y += titleOnly ? 1.1 : 0.95; }
        if (h2) { sl.addText(plain(h2.text), { x: 0.6, y, w: 8.8, h: 0.6, fontSize: titleOnly ? 22 : 18, color: hex(T.accent), fontFace: 'Calibri', align: titleOnly ? 'center' : 'left' }); y += 0.7; }
        const bw = img ? 4.6 : 8.8;
        if (body.length) sl.addText(body.map(b => ({ text: plain(b.text), options: { bullet: b.k === 'li' ? true : b.k === 'ol' ? { type: 'number' as const } : false, italic: b.k === 'quote', fontFace: b.k === 'code' ? 'Courier New' : 'Calibri', fontSize: b.k === 'code' ? 14 : 20, color: hex(b.k === 'quote' ? T.sub : T.fg), breakLine: true, paraSpaceAfter: 8 } })), { x: 0.6, y, w: bw, h: 5.4 - y, valign: 'top' });
        if (img) sl.addImage({ data: src(img.text), x: 5.4, y: Math.max(1.3, y), w: 4, h: 3.4, sizing: { type: 'contain', w: 4, h: 3.4 } });
      }
      const blob = await p.write({ outputType: 'blob' }) as Blob; dl(blob, `${name()}.pptx`);
    } finally { busy = ''; }
  }
  async function pdf() {
    busy = 'Building PDF…'; try {
      const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib'), doc = await PDFDocument.create(), W = 960, H = 540;
      const reg = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold), it = await doc.embedFont(StandardFonts.HelveticaOblique), mono = await doc.embedFont(StandardFonts.Courier);
      const c = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255), win = (s: string) => plain(s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/•/g, '-').replace(/[^\x20-\x7e\xa0-\xff]/g, '?');
      const wrap = (s: string, f: typeof reg, size: number, w: number) => { const out: string[] = []; let line = ''; for (const word of win(s).split(' ')) { const t = line ? `${line} ${word}` : word; if (f.widthOfTextAtSize(t, size) > w && line) { out.push(line); line = word; } else line = t; } if (line) out.push(line); return out; };
      for (const s of slides) {
        const pg = doc.addPage([W, H]); pg.drawRectangle({ x: 0, y: 0, width: W, height: H, color: c(T.bg) }); pg.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: c(T.accent) });
        const titleOnly = s.every(b => b.k === 'h1' || b.k === 'h2'), img = s.find(b => b.k === 'img' && src(b.text)); let y = titleOnly ? H / 2 + 40 : H - 80; const bw = img ? 470 : W - 110;
        for (const b of s) {
          if (b.k === 'img') continue;
          const size = b.k === 'h1' ? (titleOnly ? 46 : 34) : b.k === 'h2' ? (titleOnly ? 24 : 20) : b.k === 'code' ? 14 : 20, f = b.k === 'h1' ? bold : b.k === 'quote' ? it : b.k === 'code' ? mono : reg, color = c(b.k === 'h2' ? T.accent : b.k === 'quote' ? T.sub : T.fg);
          const prefix = b.k === 'li' ? '-  ' : b.k === 'ol' ? `${b.n}.  ` : '', indent = prefix ? 22 : 0;
          const lines = b.k === 'code' ? b.text.split('\n').map(win) : wrap(b.text, f, size, bw - indent);
          lines.forEach((ln, i) => { const tw = f.widthOfTextAtSize(ln, size), x = titleOnly ? (W - tw) / 2 : 55 + indent; if (i === 0 && prefix) pg.drawText(prefix, { x: 55, y, size, font: b.k === 'ol' ? bold : reg, color: c(T.accent) }); pg.drawText(ln, { x, y, size, font: f, color }); y -= size * 1.3; });
          y -= b.k === 'h1' ? 14 : 8;
        }
        if (img) { const data = src(img.text), bytes = Uint8Array.from(atob(data.split(',')[1] ?? ''), ch => ch.charCodeAt(0)); try { const im = /png/.test(data.slice(0, 30)) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes); const sc = Math.min(380 / im.width, 330 / im.height); pg.drawImage(im, { x: W - 55 - im.width * sc, y: (H - im.height * sc) / 2 - 20, width: im.width * sc, height: im.height * sc }); } catch { /* unsupported image type for PDF */ } }
      }
      dl(new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' }), `${name()}.pdf`);
    } finally { busy = ''; }
  }
</script>

<svelte:window onkeydown={onKey} />
{#snippet slide(s: Block[], big: boolean)}
  {@const titleOnly = s.every(b => b.k === 'h1' || b.k === 'h2')}{@const img = s.find(b => b.k === 'img' && src(b.text))}
  <div class="slide" class:big class:title={titleOnly} style:background={T.bg} style:color={T.fg} style:font-family={T.font} style:--accent={T.accent} style:--sub={T.sub}>
    <div class="body" class:withimg={!!img}><div class="txt">{#each s as b, i (i)}
      {#if b.k === 'h1'}<h1>{@html inline(b.text)}</h1>{:else if b.k === 'h2'}<h2>{@html inline(b.text)}</h2>{:else if b.k === 'li'}<p class="li">{@html inline(b.text)}</p>{:else if b.k === 'ol'}<p class="ol"><span>{b.n}.</span>{@html inline(b.text)}</p>{:else if b.k === 'quote'}<blockquote>{@html inline(b.text)}</blockquote>{:else if b.k === 'code'}<pre>{b.text}</pre>{:else if b.k === 'p'}<p>{@html inline(b.text)}</p>{/if}
    {/each}</div>{#if img}<img src={src(img.text)} alt="" />{/if}</div>
  </div>
{/snippet}
<div class="sl">
  <div class="row"><label>Theme <select bind:value={theme}>{#each Object.keys(THEMES) as t (t)}<option>{t}</option>{/each}</select></label><label class="btn">Add image<input type="file" hidden accept="image/png,image/jpeg" multiple onchange={e => addImages((e.currentTarget as HTMLInputElement).files)} /></label>
    <button class="primary" onclick={present}>▶ Present</button><button onclick={pptx} disabled={!!busy}>PowerPoint (.pptx)</button><button onclick={pdf} disabled={!!busy}>PDF</button><span class="hint">{busy || `${slides.length} slides`}</span></div>
  <div class="split">
    <textarea bind:value={md} spellcheck="false" aria-label="Slides in Markdown"></textarea>
    <div class="prev">{@render slide(slides[idx] ?? [], false)}
      <div class="nav"><button onclick={() => (idx = Math.max(0, idx - 1))} disabled={idx === 0}>‹</button><span>{idx + 1} / {slides.length}</span><button onclick={() => (idx = Math.min(slides.length - 1, idx + 1))} disabled={idx >= slides.length - 1}>›</button></div>
      <div class="thumbs">{#each slides as s, i (i)}<button class="thumb" class:on={i === idx} onclick={() => (idx = i)} aria-label="Slide {i + 1}">{@render slide(s, false)}</button>{/each}</div>
    </div>
  </div>
  <p class="hint">Separate slides with a line of <code>---</code>. Use <code># Title</code>, <code>## Subtitle</code>, <code>- bullets</code>, <code>1. numbers</code>, <code>&gt; quotes</code>, <code>**bold**</code>, code fences and images. While presenting: → / Space next, ← back, Esc to finish. Saved in this browser.</p>
</div>
{#if presenting}<div class="present" bind:this={stage} role="presentation" onclick={() => (idx = Math.min(slides.length - 1, idx + 1))}>{@render slide(slides[idx] ?? [], true)}<span class="count">{idx + 1} / {slides.length}</span></div>{/if}

<style>
  .sl { display: flex; flex-direction: column; gap: 10px; }
  .row { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; font-size: 13px; color: var(--ink-dim); } .row label { display: flex; gap: 6px; align-items: center; }
  button, .btn { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 14px; cursor: pointer; } button:hover:not(:disabled), .btn:hover { border-color: var(--accent); } button:disabled { opacity: .5; }
  button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  select { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 4px 6px; }
  .split { display: grid; grid-template-columns: minmax(240px, 2fr) 3fr; gap: 12px; }
  textarea { width: 100%; min-height: 460px; box-sizing: border-box; background: var(--bg); color: var(--ink); border: 1px solid var(--border); border-radius: var(--r-m, 6px); padding: 10px 12px; font: 13px/1.55 var(--mono, ui-monospace, monospace); resize: vertical; }
  .prev { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .slide { aspect-ratio: 16 / 9; border-radius: var(--r-m, 6px); border: 1px solid var(--border); overflow: hidden; container-type: inline-size; display: flex; position: relative; box-sizing: border-box; border-top: 1.2cqw solid var(--accent); }
  .body { flex: 1; padding: 6cqw 7cqw; display: flex; gap: 4cqw; align-items: flex-start; min-width: 0; } .body.withimg .txt { flex: 1.2; } .body img { flex: 1; max-width: 42%; max-height: 100%; object-fit: contain; align-self: center; border-radius: 1cqw; }
  .slide.title .body { align-items: center; justify-content: center; text-align: center; }
  .txt { min-width: 0; } h1 { font-size: 5.2cqw; margin: 0 0 2.2cqw; line-height: 1.15; } .title h1 { font-size: 7cqw; } h2 { font-size: 3cqw; margin: 0 0 2cqw; color: var(--accent); font-weight: 500; } .title h2 { font-size: 3.6cqw; }
  p { font-size: 2.8cqw; margin: 0 0 1.4cqw; line-height: 1.35; } .li { padding-left: 3cqw; position: relative; } .li::before { content: ''; position: absolute; left: .4cqw; top: 1.1cqw; width: 1cqw; height: 1cqw; border-radius: 50%; background: var(--accent); }
  .ol span { color: var(--accent); font-weight: 700; margin-right: 1.2cqw; } blockquote { margin: 2cqw 0; padding-left: 2cqw; border-left: .6cqw solid var(--accent); color: var(--sub); font-style: italic; font-size: 3cqw; }
  pre { font-size: 2cqw; background: rgba(127, 127, 127, .12); padding: 1.6cqw; border-radius: 1cqw; white-space: pre-wrap; margin: 0 0 1.4cqw; } .slide :global(code) { font-family: ui-monospace, monospace; background: rgba(127, 127, 127, .15); padding: 0 .5cqw; border-radius: .5cqw; }
  .nav { display: flex; gap: 10px; align-items: center; justify-content: center; font-size: 13px; color: var(--muted); } .nav button { padding: 2px 12px; }
  .thumbs { display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: 6px; } .thumb { padding: 0; border: 2px solid transparent; border-radius: var(--r-m, 6px); background: none; } .thumb.on { border-color: var(--accent); } .thumb .slide { pointer-events: none; }
  .present { position: fixed; inset: 0; z-index: 9999; background: #000; display: flex; align-items: center; justify-content: center; cursor: pointer; } .present .slide { width: min(100vw, 177.78vh); border: 0; border-radius: 0; } .count { position: absolute; bottom: 10px; right: 16px; color: #888; font-size: 12px; }
  .hint { font-size: 12px; color: var(--muted); margin: 0; } .hint code { font-size: 11px; }
  @media (max-width: 760px) { .split { grid-template-columns: 1fr; } textarea { min-height: 260px; } }
</style>
