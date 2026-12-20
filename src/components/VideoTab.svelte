<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { shellState } from '../stores/shellState';
  import { openTool } from '../stores/toolkitState';
  import { LinkError, identify, ytdlp, advise, direct, parseUrl, siteOf, siteLabel, scriptFor, INSTALL, RIGHTS, parseInfo, checkCommand, fmtBytes, fmtDuration, mp3Rates, BROWSERS, type Site, type Tool, type DlOptions, type VideoInfo } from '../lib/toolkit/download-cmd';
  import * as H from '../lib/helper-client';
  import { human } from '../lib/toolkit/files-core';

  // Sites do not let a web page read their video files, so a small helper program on this computer (yt-dlp) does the
  // downloading. With the helper connected, this page reads each video's real qualities and downloads with a progress
  // bar. Without it, the page builds the exact command to copy. Nothing is uploaded either way.
  type Source = 'youtube' | 'instagram' | 'tiktok' | 'any';
  const SOURCES: { id: Source; label: string; hint: string; example: string }[] = [
    { id: 'youtube', label: 'YouTube', hint: 'Videos, Shorts, playlists', example: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
    { id: 'instagram', label: 'Instagram Reels', hint: 'Reels, posts, IGTV', example: 'https://www.instagram.com/reel/C0ABCDEFGHI/' },
    { id: 'tiktok', label: 'TikTok', hint: 'Videos and short links', example: 'https://www.tiktok.com/@scout2015/video/6718335390845095173' },
    { id: 'any', label: 'Any link', hint: 'Facebook, X, Vimeo, Reddit, Twitch, files…', example: 'https://vimeo.com/76979871' },
  ];
  const HEIGHTS: [string, string][] = [['best', 'Best'], ['2160', '4K'], ['1440', '1440p'], ['1080', '1080p'], ['720', '720p'], ['480', '480p'], ['360', '360p'], ['240', '240p'], ['144', '144p']];
  const KBPS: [string, string][] = [['best', 'Best'], ['320', '320'], ['256', '256'], ['192', '192'], ['128', '128'], ['96', '96']];
  const KEY = 'cf-video-v1';

  let source = $state<Source>('youtube'), url = $state(''), format = $state<DlOptions['format']>('mp4'), height = $state('1080'), kbps = $state('192');
  let playlist = $state(false), items = $state(''), subtitles = $state(false), subLangs = $state('en.*'), subsFile = $state(false), thumbnail = $state(false), metadata = $state(false), chapters = $state(false), recode = $state(false);
  let cookies = $state(false), browser = $state('chrome'), start = $state(''), end = $state(''), name = $state(''), rate = $state(''), fast = $state(false), live = $state(false), archive = $state(false), folders = $state(false);
  let tool = $state<'auto' | Tool>('auto'), shell = $state<'posix' | 'cmd'>('posix'), os = $state<'mac' | 'win' | 'linux'>('mac');
  let copied = $state(''), recents = $state<{ url: string; source: Source }[]>([]);
  let saving = $state(false), saved = $state<{ name: string; size: number } | null>(null), saveErr = $state('');

  // ---- helper connection ------------------------------------------------------------------------------------------
  let advOpen = $state(false), code = $state(''), codeInput = $state(''), hs = $state<H.HelperStatus>({ state: 'off' }), checking = $state(false), helpOpen = $state(false), note = $state('');
  let poll: ReturnType<typeof setInterval> | undefined;
  const ready = $derived(hs.state === 'ready');
  async function refresh() { checking = true; hs = await H.status(code); checking = false; }
  async function connect() { if (checking || H.normaliseCode(codeInput).length !== 14) return;
    code = H.normaliseCode(codeInput);
    await refresh();
    H.saveCode(hs.state === 'ready' ? code : ''); if (hs.state === 'bad-code') note = 'That code was not accepted. Copy it again from the helper window.'; else note = ''; }
  function disconnect() { code = ''; codeInput = ''; H.saveCode(''); hs = { state: 'needs-code' }; }
  async function updateYtdlp() { note = 'Updating yt-dlp…'; try { note = (await H.update(code)).message; await refresh(); } catch (e) { note = (e as Error).message; } }

  onMount(() => {
    try { recents = JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { /* storage unavailable */ }
    os = /Win/i.test(navigator.platform) ? 'win' : /Linux/i.test(navigator.platform) ? 'linux' : 'mac';
    shell = os === 'win' ? 'cmd' : 'posix';
    code = H.savedCode(); codeInput = code; if (code) void refresh();
    poll = setInterval(() => { if ((code || helpOpen) && !checking && $shellState.activeTab==='video' && document.visibilityState === 'visible' && !ready) void refresh(); }, 6000);
  });
  onDestroy(() => { clearInterval(poll); clearInterval(jobTimer); });

  // ---- the link(s) ----------------------------------------------------------------------------------------------------
  const links = $derived(url.split(/\n/).map(s => s.trim()).filter(Boolean).slice(0, 25));
  const first = $derived(links[0] ?? '');
  const audio = $derived(format === 'mp3' || format === 'm4a');
  const formats = $derived<[DlOptions['format'], string][]>(source === 'youtube' ? [['mp4', 'MP4 video'], ['webm', 'WebM video'], ['mp3', 'MP3 audio'], ['m4a', 'M4A audio'], ['thumb', 'Thumbnail']] : [['mp4', 'MP4 video'], ['mp3', 'MP3 audio'], ['thumb', 'Thumbnail']]);
  $effect(() => { if (!formats.some(f => f[0] === format)) format = 'mp4'; });
  function detect() {
    if (!first) return;
    try { const s = siteOf(parseUrl(first)); if (s && s !== source) source = s; else if (!s && source !== 'any') source = 'any'; } catch { /* not a link yet */ }
  }

  const opts = $derived<DlOptions>({ format, quality: audio ? kbps : height, playlist, items, subtitles, subLangs, subsFile, thumbnail, metadata, chapters, recode, cookies, browser: cookies ? browser : '', start, end, name, rate, fast, live, archive, folders });
  type Row = { link: string; ok: true; cmd: string; found: string; tool: Tool; directFile: boolean; u: URL } | { link: string; ok: false; error: string };
  function plan(link: string): Row {
    try {
      if (source === 'any') {
        const u = parseUrl(link), adv = advise(u), pick = (tool === 'auto' ? adv.tool : tool) as Tool;
        return { link, ok: true, cmd: pick === 'yt-dlp' ? ytdlp(u.toString(), opts) : direct(u.toString(), pick, links.length === 1 ? name : ''), found: `${siteLabel(u)} · ${adv.why}`, tool: pick, directFile: adv.tool === 'curl' && !siteOf(u), u };
      }
      const { url: u, id, kind } = identify(link, source as Site);
      return { link, ok: true, cmd: ytdlp(u.toString(), opts), found: `${kind} ${id}`, tool: 'yt-dlp', directFile: false, u };
    } catch (e) { return { link, ok: false, error: e instanceof LinkError ? e.message : 'That link could not be read.' }; }
  }
  const rows = $derived(links.map(plan));
  const good = $derived(rows.filter((r): r is Extract<Row, { ok: true }> => r.ok));
  const batch = $derived(links.length > 1);
  const one = $derived(rows[0] ?? null);
  const quoted = (c: string) => (shell === 'cmd' ? c.replace(/'([^']*)'/g, '"$1"').replace(/\\"/g, '""') : c);
  const allCmds = $derived(good.map(r => quoted(r.cmd)).join('\n'));

  // ---- what this video really offers ---------------------------------------------------------------------------------
  let infoText = $state(''), info = $state<VideoInfo | null>(null), infoFor = $state(''), infoErr = $state(''), reading = $state(false);
  const liveInfo = $derived(info && infoFor === first ? info : null);
  function applyInfo(i: VideoInfo, forLink: string) {
    info = i; infoFor = forLink;
    if (i.rungs.length) { const want = height === 'best' ? Infinity : Number(height); const ok = i.rungs.find(r => r.height <= want) ?? i.rungs[i.rungs.length - 1]; height = height === 'best' ? 'best' : String(ok.height); }
    const rates = mp3Rates(i.audioKbps[0] ?? 0); if (kbps !== 'best' && !rates.includes(Number(kbps))) kbps = String(rates[0] ?? 128);
  }
  function readInfo() { infoErr = ''; try { applyInfo(parseInfo(infoText), first); } catch (e) { info = null; infoErr = e instanceof LinkError ? e.message : 'Could not read that.'; } }
  // with the helper connected the check runs by itself when a single link is pasted
  let infoTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const link = first, can = ready && !batch && one?.ok && one.tool === 'yt-dlp';
    clearTimeout(infoTimer); infoErr = '';
    if (!can || infoFor === link) return;
    infoTimer = setTimeout(async () => {
      reading = true;
      try { applyInfo(parseInfo(await H.info(code, link)), link); } catch (e) { infoErr = e instanceof Error ? e.message : 'Could not read that video.'; }
      reading = false;
    }, 600);
    return () => clearTimeout(infoTimer);
  });

  type Chip = { v: string; l: string; note?: string };
  const chips = $derived.by<Chip[]>(() => {
    const i = liveInfo, extra = i?.audioSize ?? 0;
    if (audio) return i ? [{ v: 'best', l: 'Best' }, ...mp3Rates(i.audioKbps[0] ?? 0).map(r => ({ v: String(r), l: String(r) }))] : KBPS.map(([v, l]) => ({ v, l }));
    if (i?.rungs.length) return [{ v: 'best', l: 'Best', note: i.rungs[0].size ? fmtBytes(i.rungs[0].size + extra) : undefined }, ...i.rungs.map(r => ({ v: String(r.height), l: r.label, note: r.size ? fmtBytes(r.size + extra) : undefined }))];
    return HEIGHTS.map(([v, l]) => ({ v, l }));
  });
  const picked = $derived(chips.find(c => c.v === (audio ? kbps : height)));
  const summary = $derived(format === 'thumb' ? 'Thumbnail · JPG' : audio ? `${format.toUpperCase()} · ${kbps === 'best' ? 'best quality' : `${kbps} kbps`}` : `${format.toUpperCase()} · ${height === 'best' ? 'best available' : height === '2160' ? '4K' : `${height}p`}`);

  // ---- downloads through the helper ---------------------------------------------------------------------------------
  type Item = H.HelperJob & { label: string };
  let jobs = $state<Item[]>([]), jobTimer: ReturnType<typeof setInterval> | undefined;
  const active = (j: Item) => j.status === 'starting' || j.status === 'downloading' || j.status === 'processing';
  async function downloadNow() {
    note = '';
    for (const r of good) {
      try { const j = await H.start(code, r.u.toString(), opts); jobs = [{ ...j, label: r.found }, ...jobs]; remember(r.link); }
      catch (e) { note = (e as Error).message; }
    }
    ensureTimer();
  }
  function ensureTimer() {
    if (jobTimer) return;
    jobTimer = setInterval(async () => {
      const live = jobs.filter(active); if (!live.length) { clearInterval(jobTimer); jobTimer = undefined; return; }
      for (const j of live) { try { const n = await H.job(code, j.id); jobs = jobs.map(x => (x.id === j.id ? { ...x, ...n } : x)); } catch { /* keep the last state */ } }
    }, 900);
  }
  const stopJob = async (j: Item) => { try { const n = await H.cancel(code, j.id); jobs = jobs.map(x => (x.id === j.id ? { ...x, ...n } : x)); } catch (e) { note = (e as Error).message; } };
  const rate$ = (b: number | null) => (b ? `${human(b)}/s` : '');
  const eta$ = (s: number | null) => (s != null ? fmtDuration(s) + ' left' : '');

  // ---- copying, saving, remembering ---------------------------------------------------------------------------------
  const INSTALLS = { mac: ['brew install yt-dlp ffmpeg'], win: ['winget install yt-dlp.yt-dlp', 'winget install Gyan.FFmpeg'], linux: ['pipx install yt-dlp', 'sudo apt install ffmpeg'] } as const;
  async function copy(text: string, id: string) {
    try { await navigator.clipboard.writeText(text); copied = id; setTimeout(() => { if (copied === id) copied = ''; }, 1600); remember(first); } catch { copied = ''; }
  }
  function remember(link: string) {
    if (!link) return;
    recents = [{ url: link, source }, ...recents.filter(r => r.url !== link)].slice(0, 6);
    try { localStorage.setItem(KEY, JSON.stringify(recents)); } catch { /* storage unavailable */ }
  }
  async function paste() { try { url = (await navigator.clipboard.readText()).trim(); detect(); } catch { /* clipboard blocked: paste with ⌘V */ } }
  function pick(s: Source) { source = s; if (!first || !one?.ok) url = ''; }
  function saveScript() {
    const kind = os === 'win' ? 'bat' : 'sh', text = scriptFor(kind, good.map(r => r.cmd)), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = `convertflow-download.${kind}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function saveHere(r: Extract<Row, { ok: true }>) {
    saving = true; saved = null; saveErr = '';
    try {
      const res = await fetch(r.u.toString(), { mode: 'cors', credentials: 'omit' });
      if (!res.ok) throw new Error(`The server answered ${res.status}.`);
      const len = Number(res.headers.get('content-length') ?? 0); if (len > 400 * 1024 * 1024) throw new Error(`That file is ${human(len)}, too large to hold in a tab. Use the command.`);
      const blob = await res.blob(), last = decodeURIComponent(r.u.pathname.split('/').filter(Boolean).pop() ?? 'download');
      const file = (name.trim() || last).replace(/[\\/:*?"<>|]+/g, '-'), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); saved = { name: file, size: blob.size }; remember(r.link);
    } catch (e) { saveErr = e instanceof TypeError ? 'This site does not allow downloads from a web page. Use the helper or the command instead.' : (e as Error).message; }
    saving = false;
  }
</script>

<section class="video" aria-label="Video tools">
  <div class="wrap">
    <header>
      <div class="kick">Video tools</div><h1>Save a video in the quality you want</h1>
      <p>Paste a link, choose MP4 or MP3, and the qualities shown are the ones that video really has. Everything runs on your computer; nothing is uploaded.</p>
    </header>

    <div class="sources" role="tablist" aria-label="Where is the video?">
      {#each SOURCES as s (s.id)}<button role="tab" aria-selected={source === s.id} class:on={source === s.id} onclick={() => pick(s.id)}><b>{s.label}</b><small>{s.hint}</small></button>{/each}
    </div>

    <div class="card">
      <label class="lab" for="vurl">{batch ? `${links.length} links` : 'Link'} <span class="sum faint">one per line to download several</span></label>
      <div class="urlrow">
        <textarea id="vurl" rows={Math.min(4, Math.max(1, links.length))} bind:value={url} oninput={detect} placeholder={SOURCES.find(s => s.id === source)?.example} autocomplete="off" spellcheck="false" aria-invalid={one && !one.ok ? 'true' : undefined}></textarea>
        <div class="btncol"><button class="btn" onclick={paste} title="Paste from the clipboard">Paste</button>{#if url}<button class="btn ghost" onclick={() => (url = '')} aria-label="Clear the links">Clear</button>{/if}</div>
      </div>
      {#if !batch && one && one.ok}<p class="ok" role="status">✓ Found {one.found}{reading ? ' · reading this video…' : liveInfo ? ` · ${liveInfo.title}` : ''}</p>
      {:else if batch}<p class="ok" role="status">✓ {good.length} of {links.length} links ready{good.length < links.length ? ` · ${links.length - good.length} cannot be read` : ''}</p>
      {:else if one && !one.ok}<p class="bad" role="alert">{one.error}</p>
      {:else}<p class="tip">Tip: paste any link and the right site is picked for you. <button class="link" onclick={() => (url = SOURCES.find(s => s.id === source)?.example ?? '')}>Try an example</button></p>{/if}
      {#if infoErr && ready}<p class="bad" role="alert">{infoErr}</p>{/if}
      {#if recents.length}<div class="recent"><span>Recent</span>{#each recents as r (r.url)}<button class="chip" title={r.url} onclick={() => { url = r.url; source = r.source; }}>{r.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 34)}</button>{/each}</div>{/if}
    </div>

    {#if !ready && !batch && one && one.ok && one.tool === 'yt-dlp'}
      <div class="card check">
        <div class="lab">Check this video <span class="sum faint">optional · shows the qualities it really has</span></div>
        {#if liveInfo}
          <div class="found"><b>{liveInfo.title}</b><span>{liveInfo.uploader ? `${liveInfo.uploader} · ` : ''}{liveInfo.duration ? `${fmtDuration(liveInfo.duration)} · ` : ''}{liveInfo.rungs.length ? `${liveInfo.rungs.length} video ${liveInfo.rungs.length === 1 ? 'quality' : 'qualities'}` : 'audio only'}{liveInfo.audioKbps[0] ? ` · audio up to ${liveInfo.audioKbps[0]} kbps` : ''}</span></div>
          <button class="link" onclick={() => { info = null; infoText = ''; }}>Check a different result</button>
        {:else}
          <p class="note">Every video is different. Run this once, paste what it prints, and only the qualities this video has are shown, with file sizes. (Connect the helper and this happens by itself.)</p>
          <div class="line"><code>{checkCommand(first)}</code><button class="btn ghost" onclick={() => copy(checkCommand(first), 'chk')}>{copied === 'chk' ? '✓' : 'Copy'}</button></div>
          <textarea class="mono" bind:value={infoText} rows="3" placeholder="Paste the result here…" aria-label="Result of the check command" spellcheck="false"></textarea>
          <div class="acts"><button class="btn" onclick={readInfo} disabled={!infoText.trim()}>Show this video’s qualities</button></div>
          {#if infoErr}<p class="bad" role="alert">{infoErr}</p>{/if}
        {/if}
      </div>
    {/if}

    <div class="card saveas">
        {#if source !== 'any' || tool === 'yt-dlp' || tool === 'auto'}
          <div class="lab">Save as</div>
          <div class="seg" role="radiogroup" aria-label="Format">{#each formats as [f, l] (f)}<button role="radio" aria-checked={format === f} class:on={format === f} onclick={() => (format = f)}>{l}</button>{/each}</div>
          {#if format !== 'thumb'}
            <div class="lab">{audio ? 'Audio quality (kbps)' : 'Video quality'}{#if liveInfo}<span class="sum">from this video</span>{:else if reading}<span class="sum faint">reading…</span>{:else}<span class="sum faint">typical choices{ready ? '' : ' · check the video for exact ones'}</span>{/if}</div>
            <div class="chips" role="radiogroup" aria-label="Quality">
              {#each chips as c (c.v)}<button class="chip" role="radio" aria-checked={(audio ? kbps : height) === c.v} class:on={(audio ? kbps : height) === c.v} onclick={() => (audio ? (kbps = c.v) : (height = c.v))}>{c.l}{#if c.note}<small>{c.note}</small>{/if}</button>{/each}
            </div>
            {#if liveInfo && picked?.note && !audio}<p class="note">About <b>{picked.note}</b> for this quality, sound included.</p>{/if}
            <p class="note">{audio ? 'Higher kbps sounds better and makes a larger file. 192 is a good balance.' : 'If the video is not offered in your pick, the closest lower quality is used.'}</p>
          {:else}<p class="note">Saves the video’s cover picture as a JPG. Nothing else is downloaded.</p>{/if}
        {/if}
        {#if source === 'any'}
          <div class="lab">Program</div>
          <select bind:value={tool} aria-label="Program"><option value="auto">Choose for me</option><option value="yt-dlp">yt-dlp (videos from most sites)</option><option value="curl">curl (any file)</option><option value="wget">wget (any file)</option><option value="aria2c">aria2 (fast, 8 connections)</option><option value="ffmpeg">ffmpeg (.m3u8 stream playlists)</option><option value="gallery-dl">gallery-dl (image galleries)</option></select>
        {/if}
    </div>
    <div class="card settings">
        <details class="more" open>
          <summary>Settings</summary>
          <div class="opts cols">
            <div class="grp">Playlist and live</div>
            <label><input type="checkbox" bind:checked={playlist} /> Download the whole playlist or profile when the link has one</label>
            {#if playlist}<label class="stack">Only these items<input bind:value={items} placeholder="e.g. 1-5, 8, 10-12 (blank = all)" /></label>{/if}
            <label><input type="checkbox" bind:checked={live} /> Record a live stream from its beginning</label>
            {#if !audio && format !== 'thumb'}
              <div class="grp">Subtitles and extras</div>
              <label><input type="checkbox" bind:checked={subtitles} /> Include subtitles</label>
              {#if subtitles}<label class="stack">Languages<input bind:value={subLangs} placeholder="en.*, es, fr" /></label><label><input type="checkbox" bind:checked={subsFile} /> Save as a separate .srt file instead of embedding</label>{/if}
              <label><input type="checkbox" bind:checked={chapters} /> Keep chapter markers</label>
              <label><input type="checkbox" bind:checked={recode} /> Make it play everywhere (re-encode to H.264, slower)</label>
            {/if}
            <label><input type="checkbox" bind:checked={thumbnail} /> Embed the cover image</label>
            <label><input type="checkbox" bind:checked={metadata} /> Embed title and details</label>
            <div class="grp">Trim and name</div>
            <div class="two"><label class="stack">Start at<input bind:value={start} placeholder="1:30" /></label><label class="stack">End at<input bind:value={end} placeholder="2:45" /></label></div>
            <label class="stack">File name<input bind:value={name} placeholder="Blank = the video’s title" /></label>
            <label><input type="checkbox" bind:checked={folders} /> Put each uploader in its own folder</label>
            <div class="grp">Speed and accounts</div>
            <div class="two"><label class="stack">Speed limit<input bind:value={rate} placeholder="e.g. 500K or 2M" /></label><label class="check2"><input type="checkbox" bind:checked={fast} /> Faster (4 connections)</label></div>
            <label><input type="checkbox" bind:checked={archive} /> Skip videos I already downloaded</label>
            <label><input type="checkbox" bind:checked={cookies} /> Use my browser’s login (private or age-restricted posts)</label>
            {#if cookies}<label class="stack">Browser<select bind:value={browser}>{#each BROWSERS as b (b)}<option value={b}>{b[0].toUpperCase() + b.slice(1)}</option>{/each}</select></label>{/if}
          </div>
        </details>
    </div>
    <details class="card advanced" bind:open={advOpen}>
      <summary><b>Advanced</b> <span class="sum faint">connect the helper for real qualities and one-click downloads</span></summary>
    <div class="helper" class:ok={ready}>
      {#if checking && hs.state === 'off'}<span class="dot"></span><span>Looking for the helper…</span>
      {:else if ready}
        <span class="dot on"></span><span><b>Helper connected</b> · yt-dlp {hs.ytdlp ?? 'not found'}{hs.ffmpeg ? ' · ffmpeg ✓' : ' · ffmpeg missing'} · saves to <code>{hs.dir}</code></span>
        <span class="grow"></span><button class="btn ghost" onclick={() => H.reveal(code)}>Open folder</button><button class="btn ghost" onclick={updateYtdlp}>Update yt-dlp</button><button class="btn ghost" onclick={disconnect}>Disconnect</button>
      {:else if hs.state === 'needs-code' || hs.state === 'bad-code'}
        <span class="dot warn"></span><span>Helper found. Enter the pairing code it printed.</span>
        <input class="code-in" type="password" autocomplete="off" bind:value={codeInput} oninput={() => (codeInput = H.normaliseCode(codeInput))} placeholder="XXXX-XXXX-XXXX" aria-label="Pairing code" spellcheck="false" onkeydown={e => { if (e.key === 'Enter') void connect(); }} />
        <button class="btn primary" onclick={connect} disabled={codeInput.replace(/-/g, '').length < 12}>Connect</button>
      {:else}
        <span class="dot"></span><span><b>Optional helper disconnected.</b> Connect it to see each video’s real qualities and download with a progress bar. Until then, copy the command.</span>
        <span class="grow"></span><button class="btn ghost" onclick={() => { helpOpen = !helpOpen; if (helpOpen) void refresh(); }} aria-expanded={helpOpen}>{helpOpen ? 'Hide steps' : 'Set up the helper'}</button>
      {/if}
    </div>
    {#if note}<p class="note" role="status">{note}</p>{/if}
    {#if helpOpen && !ready}
      <div class="card setup">
        <ol>
          <li><a class="btn" href="/helper/convertflow-helper.py" download>Download the helper</a> <small>one small file, needs Python 3 (already on macOS and most Linux)</small></li>
          <li>Open Terminal (or PowerShell) in the download folder and run <code>python3 convertflow-helper.py</code></li>
          <li>First time only: run <code>python3 convertflow-helper.py --install-ytdlp</code> to get yt-dlp (checked against its published checksum), and install ffmpeg: <code>{INSTALLS[os][INSTALLS[os].length - 1]}</code></li>
          <li>Copy the <b>pairing code</b> it prints into the box here. Keep the window open while you download.</li>
        </ol>
        <p class="note">The helper listens on this computer only, answers only this page and your pairing code, and only runs yt-dlp with options it checks first. Use Chrome, Edge or Firefox: Safari blocks pages from reaching local programs. Source: open the file in any text editor, it is about 300 readable lines.</p>
      </div>
    {/if}

    </details>
      <div class="card out">
        {#if ready}<p class="pill"><span class="dot on"></span> Helper connected · downloads save to <code>{hs.dir}</code></p>{:else}<p class="pill"><span class="dot"></span> Copy mode. <button class="link" onclick={() => { advOpen = true; helpOpen = true; }}>Connect the helper in Advanced</button> for one-click downloads.</p>{/if}
        <div class="lab">{ready ? 'Download' : batch ? 'Your commands' : 'Your command'} {#if good.length}<span class="sum">{summary}</span>{/if}</div>
        {#if good.length}
          {#if ready}
            <div class="acts"><button class="btn primary big" onclick={downloadNow}>{batch ? `Download ${good.length} videos` : 'Download'}</button><button class="btn" onclick={() => copy(allCmds, 'cmd')}>{copied === 'cmd' ? '✓ Copied' : 'Copy as command'}</button></div>
          {:else}
            <div class="seg small" role="radiogroup" aria-label="Where will you run it?"><button role="radio" aria-checked={shell === 'posix'} class:on={shell === 'posix'} onclick={() => (shell = 'posix')}>Terminal / PowerShell</button><button role="radio" aria-checked={shell === 'cmd'} class:on={shell === 'cmd'} onclick={() => (shell = 'cmd')}>Command Prompt</button></div>
            <pre class="code" tabindex="0"><code>{allCmds}</code></pre>
            <div class="acts"><button class="btn primary" onclick={() => copy(allCmds, 'cmd')}>{copied === 'cmd' ? '✓ Copied' : batch ? 'Copy all commands' : 'Copy command'}</button><button class="btn" onclick={saveScript} title="A file you run instead of pasting">Get as a {os === 'win' ? '.bat' : '.sh'} script</button>
              {#if !batch && good[0].directFile}<button class="btn" onclick={() => saveHere(good[0])} disabled={saving}>{saving ? 'Saving…' : 'Save the file here'}</button>{/if}</div>
            {#if saved}<p class="ok" role="status">✓ Saved {saved.name} ({human(saved.size)})</p>{/if}
            {#if saveErr}<p class="bad" role="alert">{saveErr}</p>{/if}
            <ol class="steps"><li>Install the tools once (below).</li><li>Open <b>{shell === 'cmd' ? 'Command Prompt' : os === 'win' ? 'PowerShell' : 'Terminal'}</b> in the folder where the video should go.</li><li>Paste the command and press <b>Enter</b>.</li></ol>
          {/if}
        {:else}
          <p class="empty">Paste a link on the left and {ready ? 'the download button appears' : 'your command appears'} here.</p>
        {/if}

        {#if jobs.length}
          <div class="jobs" aria-live="polite">
            {#each jobs as j (j.id)}
              <div class="job" class:err={j.status === 'error'}>
                <div class="jt"><b>{j.status === 'done' ? '✓ Done' : j.status === 'error' ? 'Failed' : j.status === 'cancelled' ? 'Stopped' : j.status === 'processing' ? 'Finishing…' : 'Downloading'}</b><span>{j.item || j.label}</span>
                  {#if active(j)}<button class="btn ghost" onclick={() => stopJob(j)}>Stop</button>{:else if j.status === 'done'}<button class="btn ghost" onclick={() => H.reveal(code, j.files[0])}>Show file</button>{/if}</div>
                {#if active(j)}<div class="bar"><i style:width="{j.percent}%"></i></div><div class="meta">{Math.floor(j.percent)}% {rate$(j.speed)} {eta$(j.eta)}</div>
                {:else if j.status === 'done'}<div class="meta">{j.files.length ? j.files.map(f => f.split(/[\\/]/).pop()).join(', ') : 'Saved to the folder'}</div>
                {:else if j.error}<div class="meta bad">{j.error}</div>{/if}
              </div>
            {/each}
          </div>
        {/if}

        {#if !ready}
          <div class="install">
            <div class="seg small" role="radiogroup" aria-label="Your computer">{#each [['mac', 'macOS'], ['win', 'Windows'], ['linux', 'Linux']] as [k, l] (k)}<button role="radio" aria-checked={os === k} class:on={os === k} onclick={() => (os = k as typeof os)}>{l}</button>{/each}</div>
            {#each INSTALLS[os] as line (line)}<div class="line"><code>{line}</code><button class="btn ghost" onclick={() => copy(line, line)}>{copied === line ? '✓' : 'Copy'}</button></div>{/each}
            <p class="note">Install once. Update later with <code>yt-dlp -U</code> if a site changes.</p>
          </div>
        {/if}
      </div>
    <footer>
      <button class="link" onclick={() => openTool('video-editor')}>Trim, compress, convert or make a GIF from a video you already have →</button>
      <p>{RIGHTS}</p>
    </footer>
  </div>
</section>

<style>
  .video { flex: 1; min-height: 0; overflow-y: auto; background: var(--bg); }
  .wrap { max-width: 1060px; margin: 0 auto; padding: 34px 24px 56px; display: flex; flex-direction: column; gap: 16px; }
  .kick { font-size: 11px; letter-spacing: .1em; text-transform: uppercase; color: var(--accent); font-weight: 600; margin-bottom: 10px; }
  h1 { margin: 0 0 8px; font-size: 28px; letter-spacing: -.02em; } header p { margin: 0; color: var(--ink-dim); font-size: 14px; max-width: 64ch; line-height: 1.6; }
  .helper { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 10px 14px; background: var(--surface); border: 1px solid var(--border); border-radius: 6px; font-size: 12.5px; color: var(--ink-dim); } .helper.ok { border-color: color-mix(in srgb, var(--ok, #4ec9a0) 45%, var(--border)); }
  .helper code, .setup code { background: var(--bg); padding: 1px 6px; border-radius: 3px; font-size: 12px; word-break: break-all; } .grow { flex: 1; }
  .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--muted); flex: none; } .dot.on { background: var(--ok, #4ec9a0); } .dot.warn { background: var(--accent); }
  .code-in { width: 150px; text-align: center; letter-spacing: .08em; }
  .setup ol { margin: 0; padding-left: 20px; display: flex; flex-direction: column; gap: 10px; font-size: 13px; color: var(--ink-dim); line-height: 1.6; } .setup li small { color: var(--muted); margin-left: 8px; } a.btn { text-decoration: none; display: inline-block; }
  .sources { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .sources button { display: flex; flex-direction: column; gap: 3px; text-align: left; padding: 12px 14px; background: var(--surface); border: 1px solid var(--border); border-radius: 6px; color: var(--ink); font: inherit; cursor: pointer; }
  .sources button small { color: var(--muted); font-size: 11.5px; } .sources button:hover { border-color: color-mix(in srgb, var(--accent) 50%, var(--border)); }
  .sources button.on { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, var(--surface)); } .sources button.on b { color: var(--accent); }
  .card { background: var(--surface); border: 1px solid var(--border); border-radius: 6px; padding: 16px 18px; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .saveas .chips { gap: 8px; } .saveas .lab:not(:first-child) { margin-top: 10px; }
  summary { cursor: pointer; } details.card > summary { display: flex; align-items: center; gap: 12px; font-size: 13px; list-style-position: inside; } details.card[open] > summary { margin-bottom: 10px; }
  .opts.cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 18px 28px; } .opts.cols .grp { grid-column: 1 / -1; margin-top: 4px; }
  .pill { margin: 0; display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--ink-dim); } .pill code { background: var(--bg); padding: 1px 6px; border-radius: 3px; font-size: 12px; word-break: break-all; }
  .lab { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); display: flex; align-items: center; gap: 10px; margin-top: 4px; } .sum { margin-left: auto; color: var(--accent); text-transform: none; letter-spacing: 0; font-size: 12px; } .sum.faint { color: var(--muted); }
  .urlrow { display: flex; gap: 8px; align-items: flex-start; } .btncol { display: flex; flex-direction: column; gap: 4px; }
  input:not([type='checkbox']), select, textarea { background: var(--bg); border: 1px solid var(--border); border-radius: 4px; color: var(--ink); font: inherit; font-size: 13px; padding: 9px 11px; min-width: 0; }
  textarea { resize: vertical; box-sizing: border-box; } .urlrow textarea { flex: 1; font-size: 14px; padding: 11px 13px; line-height: 1.5; } textarea.mono { font: 12px/1.5 var(--font-family-mono, ui-monospace, monospace); width: 100%; }
  input:focus-visible, select:focus-visible, textarea:focus-visible, button:focus-visible, .code:focus-visible, a.btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  .btn { background: var(--bg); border: 1px solid var(--border); border-radius: 4px; color: var(--ink); font: inherit; font-size: 13px; padding: 9px 16px; cursor: pointer; white-space: nowrap; } .btn:hover:not(:disabled) { border-color: var(--accent); } .btn:disabled { opacity: .5; cursor: default; }
  .btn.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; } .btn.big { padding: 12px 26px; font-size: 14px; } .btn.ghost { border-color: transparent; background: none; color: var(--ink-dim); padding: 6px 10px; }
  .ok { color: var(--ok, #4ec9a0); margin: 0; font-size: 12.5px; } .bad { color: var(--err, #e5484d); margin: 0; font-size: 12.5px; } .tip, .note, .empty { color: var(--muted); font-size: 12.5px; margin: 0; line-height: 1.55; }
  .link { background: none; border: 0; padding: 0; color: var(--accent); font: inherit; font-size: 12.5px; cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
  .recent { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); }
  .seg { display: inline-flex; flex-wrap: wrap; gap: 4px; padding: 3px; background: var(--bg); border: 1px solid var(--border); border-radius: 6px; align-self: flex-start; }
  .seg button { background: none; border: 0; border-radius: 4px; color: var(--ink-dim); font: inherit; font-size: 12.5px; padding: 7px 13px; cursor: pointer; } .seg button.on { background: var(--accent); color: var(--accent-ink); font-weight: 600; } .seg.small button { padding: 5px 10px; font-size: 12px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { background: var(--bg); border: 1px solid var(--border); border-radius: 999px; color: var(--ink-dim); font: inherit; font-size: 12px; padding: 5px 12px; cursor: pointer; } .chip:hover { border-color: var(--accent); } .chip.on { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent); font-weight: 600; }
  .chip small { display: block; font-size: 10.5px; font-weight: 400; color: var(--muted); } .chip.on small { color: inherit; opacity: .8; }
  .found { display: flex; flex-direction: column; gap: 3px; } .found span { color: var(--muted); font-size: 12.5px; }
  .more { margin-top: 4px; } .more summary { cursor: pointer; font-size: 12.5px; color: var(--ink-dim); } .opts { display: flex; flex-direction: column; gap: 9px; padding-top: 10px; font-size: 12.5px; color: var(--ink-dim); }
  .opts label { display: flex; align-items: center; gap: 8px; } .opts .stack { flex-direction: column; align-items: stretch; gap: 4px; } .opts .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; align-items: end; } .opts .check2 { padding-bottom: 8px; }
  .grp { font-size: 10.5px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--border); } .grp:first-child { border-top: 0; margin-top: 0; padding-top: 0; }
  .code { margin: 0; padding: 14px; background: var(--bg); border: 1px solid var(--border); border-radius: 4px; font: 12.5px/1.65 var(--font-family-mono, ui-monospace, monospace); white-space: pre-wrap; word-break: break-all; color: var(--ink); max-height: 280px; overflow: auto; }
  .acts { display: flex; flex-wrap: wrap; gap: 8px; } .steps { margin: 0; padding-left: 20px; color: var(--ink-dim); font-size: 12.5px; line-height: 1.8; }
  .jobs { display: flex; flex-direction: column; gap: 8px; } .job { background: var(--bg); border: 1px solid var(--border); border-radius: 4px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; } .job.err { border-color: color-mix(in srgb, var(--err, #e5484d) 50%, var(--border)); }
  .jt { display: flex; align-items: center; gap: 10px; font-size: 12.5px; } .jt span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
  .bar { height: 4px; background: var(--border); border-radius: 2px; overflow: hidden; } .bar i { display: block; height: 100%; background: var(--accent); transition: width .3s; } .meta { font-size: 11.5px; color: var(--muted); }
  .install { border-top: 1px solid var(--border); padding-top: 12px; display: flex; flex-direction: column; gap: 8px; } .line { display: flex; align-items: center; gap: 8px; background: var(--bg); border: 1px solid var(--border); border-radius: 4px; padding: 4px 6px 4px 12px; } .line code { flex: 1; font-size: 12.5px; word-break: break-all; }
  footer { display: flex; flex-direction: column; gap: 8px; } footer p { margin: 0; color: var(--muted); font-size: 11.5px; max-width: 80ch; }
  @media (max-width: 860px) { .sources { grid-template-columns: repeat(2, 1fr); } .wrap { padding: 22px 14px 40px; } h1 { font-size: 22px; } }
</style>
