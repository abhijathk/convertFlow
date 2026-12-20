<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { shellState } from '../stores/shellState';
  import { openTool } from '../stores/toolkitState';
  import { LinkError, identify, ytdlp, advise, direct, parseUrl, siteOf, siteLabel, scriptFor, RIGHTS, parseInfo, checkCommand, fmtBytes, fmtDuration, mp3Rates, BROWSERS, FORMATS, formatInfo, isVideo, isAudio, type Format, type Tool, type DlOptions, type VideoInfo } from '../lib/toolkit/download-cmd';
  import * as H from '../lib/helper-client';
  import { human } from '../lib/toolkit/files-core';
  import { browserJob, needsNoConversion, BROWSER_UNSUPPORTED } from '../lib/toolkit/browser-convert';
  import RibbonIcon from './ribbon/RibbonIcon.svelte';
  import { isDesktop } from '../lib/tauri-runtime';
  import { Download, ListOrdered, History, PlugZap, CircleHelp, Link2, ClipboardPaste, X, Film, Music, Image, FolderOpen, Copy, FileCode2, Trash2, RotateCcw, Square, Check } from 'lucide';

  // Sites do not let a web page read their video files, so a small helper program on this computer (yt-dlp) does the
  // downloading. With the helper connected, this app reads each link's real qualities and downloads with a progress
  // bar. Without it, the app builds the exact command to copy. Nothing is uploaded either way.
  type Page = 'new' | 'queue' | 'history' | 'helper' | 'help';
  type Pick = Format | 'original';
  /** What a link points at: a known site, any web page, a direct media file, another file, a stream playlist or a gallery. */
  type Kind = 'site' | 'page' | 'media' | 'file' | 'stream' | 'gallery';
  const HEIGHTS: [string, string][] = [['best', 'Best'], ['2160', '4K'], ['1440', '1440p'], ['1080', '1080p'], ['720', '720p'], ['480', '480p'], ['360', '360p'], ['240', '240p'], ['144', '144p']];
  const KBPS: [string, string][] = [['best', 'Best'], ['320', '320'], ['256', '256'], ['192', '192'], ['128', '128'], ['96', '96']];
  const EXAMPLES: [string, string][] = [['YouTube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'], ['TikTok', 'https://www.tiktok.com/@scout2015/video/6718335390845095173'], ['Instagram', 'https://www.instagram.com/reel/C0ABCDEFGHI/'], ['Vimeo', 'https://vimeo.com/76979871'], ['An audio file', 'https://upload.wikimedia.org/wikipedia/commons/c/c8/Example.ogg']];
  const MEDIA = /\.(mp4|webm|mkv|mov|m4v|avi|mp3|m4a|aac|wav|flac|ogg|oga|opus|weba)$/i, VIDEO_FILE = /\.(mp4|webm|mkv|mov|m4v|avi)$/i;
  const GROUPS: { id: 'video' | 'audio' | 'image'; label: string; icon: typeof Film }[] = [{ id: 'video', label: 'Video', icon: Film }, { id: 'audio', label: 'Audio', icon: Music }, { id: 'image', label: 'Other', icon: Image }];
  /** Formats the helper understood before version 1.1.0. */
  const OLD_HELPER = ['mp4', 'webm', 'mp3', 'm4a', 'thumb'];
  const HIST = 'cf-downloader-history', PREFS = 'cf-downloader-prefs', LEGACY = 'cf-video-v1';

  let page = $state<Page>('new');
  let url = $state(''), format = $state<Pick>('mp4'), height = $state('1080'), kbps = $state('192');
  let playlist = $state(false), items = $state(''), subtitles = $state(false), subLangs = $state('en.*'), subsFile = $state(false), thumbnail = $state(false), metadata = $state(false), chapters = $state(false), recode = $state(false);
  let cookies = $state(false), browser = $state('chrome'), start = $state(''), end = $state(''), name = $state(''), rate = $state(''), fast = $state(false), live = $state(false), archive = $state(false), folders = $state(false);
  let tool = $state<'auto' | Tool>('auto'), shell = $state<'posix' | 'cmd'>('posix'), os = $state<'mac' | 'win' | 'linux'>('mac');
  let copied = $state(''), history = $state<{ url: string; at: number; title?: string }[]>([]), toast = $state('');

  // ---- helper connection ------------------------------------------------------------------------------------------
  let code = $state(''), codeInput = $state(''), hs = $state<H.HelperStatus>({ state: 'off' }), checking = $state(false), note = $state('');
  let poll: ReturnType<typeof setInterval> | undefined;
  const ready = $derived(hs.state === 'ready');
  const vnum = (v: string) => v.split('.').map(Number).reduce((n, x) => n * 1000 + (x || 0), 0);
  const helperCurrent = $derived(!!hs.version && vnum(hs.version) >= vnum('1.1.0'));
  /** The newest script helper; older ones (1.2.0 and later) update themselves when they connect. */
  const LATEST_HELPER = '1.2.0';
  const desktop = isDesktop();
  const isApp = $derived(hs.kind === 'app');
  const oldHelper = $derived(!!hs.version && hs.kind !== 'app' && vnum(hs.version) < vnum('1.2.0'));
  let updating = false;
  let firstCheck = $state(true);
  async function refresh() {
    checking = true; hs = await H.status(code); checking = false; firstCheck = false;
    // inside the desktop app the built-in downloader connects by itself, with nothing to approve
    if (desktop && (hs.state === 'needs-code' || hs.state === 'bad-code') && !connecting && !oldHelper) void autoConnect();
    // a script helper that can update itself does so quietly when a newer one is out
    if (hs.state === 'ready' && hs.kind !== 'app' && !updating && hs.version && vnum(hs.version) >= vnum('1.2.0') && vnum(hs.version) < vnum(LATEST_HELPER)) {
      updating = true; try { await H.selfUpdate(code); setTimeout(() => { updating = false; void refresh(); }, 4000); } catch { updating = false; }
    }
  }
  // "Get the app": the installers listed in the site's update manifest
  let installers = $state<{ mac?: string; win?: string; linux?: string }>({});
  const myInstaller = $derived(os === 'win' ? installers.win : os === 'linux' ? installers.linux : installers.mac);
  const osName = $derived(os === 'win' ? 'Windows' : os === 'linux' ? 'Linux' : 'Mac');
  async function connect() {
    if (checking || H.normaliseCode(codeInput).length !== 14) return;
    code = H.normaliseCode(codeInput);
    await refresh();
    H.saveCode(hs.state === 'ready' ? code : '');
    note = hs.state === 'bad-code' ? 'That code was not accepted. Copy it again from the helper window.' : hs.state === 'ready' ? 'Connected. Downloads now start with one click.' : '';
  }
  function disconnect() { code = ''; codeInput = ''; H.saveCode(''); hs = { state: 'needs-code' }; note = ''; }
  // Connect: the helper asks on this computer (Allow / Deny) and hands over its code once allowed
  let connecting = $state(false);
  const found = $derived(hs.state === 'needs-code' || hs.state === 'bad-code');
  async function autoConnect() {
    if (connecting) return;
    if (oldHelper) { note = 'Your downloader helper needs a one-time update. The easiest way is the convertFlow app below, which includes the downloader.'; page = 'helper'; return; }
    connecting = true; note = desktop ? '' : 'Look for the convertFlow window on your computer and click Allow.';
    try { const r = await H.pair(); code = r.code; codeInput = code; await refresh(); H.saveCode(hs.state === 'ready' ? code : ''); note = hs.state === 'ready' ? (desktop ? '' : 'Connected. Downloads now start with one click.') : 'The downloader answered but did not connect. Try again.'; }
    catch (e) { const m = (e as Error).message; note = m === 'Not found.' ? 'Your helper is an older version without Connect. Paste the setup line on the Helper page to update it, or use the pairing code.' : m; }
    connecting = false;
  }
  const SETUP = { mac: 'curl -fsSL https://convertflow.live/helper/install.sh | sh', linux: 'curl -fsSL https://convertflow.live/helper/install.sh | sh', win: 'irm https://convertflow.live/helper/install.ps1 | iex' } as const;
  async function updateYtdlp() { note = 'Updating yt-dlp…'; try { note = (await H.update(code)).message; await refresh(); } catch (e) { note = (e as Error).message; } }

  onMount(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(HIST) ?? 'null') ?? (JSON.parse(localStorage.getItem(LEGACY) ?? '[]') as { url: string }[]).map(r => ({ url: r.url, at: 0 }));
      history = Array.isArray(raw) ? raw.filter(r => typeof r?.url === 'string').slice(0, 30) : [];
      const p = JSON.parse(localStorage.getItem(PREFS) ?? '{}');
      if (FORMATS.some(f => f.id === p.format)) format = p.format;
      if (HEIGHTS.some(h => h[0] === p.height)) height = p.height;
      if (KBPS.some(k => k[0] === p.kbps)) kbps = p.kbps;
    } catch { /* storage unavailable */ }
    os = /Win/i.test(navigator.platform) ? 'win' : /Linux/i.test(navigator.platform) ? 'linux' : 'mac';
    shell = os === 'win' ? 'cmd' : 'posix';
    code = H.savedCode(); codeInput = code; void refresh();
    if (!desktop) fetch('/latest.json', { cache: 'no-store' }).then(r => r.json()).then((m: { platforms?: Record<string, { url?: string }> }) => { const p = m.platforms ?? {}; installers = { mac: p['darwin-universal']?.url, win: p['windows-x86_64']?.url, linux: p['linux-x86_64']?.url }; }).catch(() => {});
    poll = setInterval(() => { if (!checking && $shellState.activeTab === 'video' && document.visibilityState === 'visible' && !ready) void refresh(); }, 6000);
  });
  onDestroy(() => { clearInterval(poll); clearInterval(jobTimer); clearTimeout(toastTimer); });
  // remember the last format and quality for next time
  $effect(() => { const p = { format: format === 'original' ? 'mp4' : format, height, kbps }; try { localStorage.setItem(PREFS, JSON.stringify(p)); } catch { /* storage unavailable */ } });

  // ---- the link(s) ----------------------------------------------------------------------------------------------------
  const links = $derived(url.split(/\n/).map(s => s.trim()).filter(Boolean).slice(0, 25));
  const first = $derived(links[0] ?? '');
  const batch = $derived(links.length > 1);
  function kindOf(u: URL): Kind {
    if (siteOf(u)) return 'site';
    const path = u.pathname.toLowerCase(), adv = advise(u);
    if (/\.(m3u8|mpd)$/.test(path)) return 'stream';
    if (MEDIA.test(path)) return 'media';
    if (adv.tool === 'curl') return 'file';
    if (adv.tool === 'gallery-dl') return 'gallery';
    return 'page';
  }
  const firstUrl = $derived.by(() => { try { return first ? parseUrl(first) : null; } catch { return null; } });
  const kind = $derived<Kind | null>(firstUrl ? kindOf(firstUrl) : null);
  // which choices make sense for this link: a plain file (PDF, ZIP…) can only be saved as it is
  const allowed = $derived.by<Pick[]>(() => {
    if (kind === 'file' || kind === 'gallery') return ['original'];
    // direct media files are converted in the browser, which cannot make every format
    if (kind === 'media') return [...FORMATS.filter(f => (VIDEO_FILE.test(firstUrl!.pathname) || f.group === 'audio') && !BROWSER_UNSUPPORTED.includes(f.id)).map(f => f.id), 'original'];
    return FORMATS.map(f => f.id);
  });
  $effect(() => { if (kind && !allowed.includes(format)) format = allowed[0]; });
  const fmt = $derived(format === 'original' ? null : formatInfo(format));
  const audio = $derived(format !== 'original' && isAudio(format));
  const lossless = $derived(!!fmt?.lossless);
  const showQuality = $derived(format !== 'original' && format !== 'thumb' && !lossless);

  const opts = $derived<DlOptions>({ format: format === 'original' ? 'mp4' : format, quality: audio ? kbps : height, playlist, items, subtitles, subLangs, subsFile, thumbnail, metadata, chapters, recode, cookies, browser: cookies ? browser : '', start, end, name, rate, fast, live, archive, folders });
  type Row = { link: string; ok: true; cmd: string; found: string; tool: Tool; original: boolean; u: URL } | { link: string; ok: false; error: string };
  function plan(link: string): Row {
    try {
      const u = parseUrl(link), site = siteOf(u), k = kindOf(u);
      if (site) { const r = identify(link, site); return { link, ok: true, cmd: ytdlp(r.url.toString(), opts), found: `${siteLabel(u)} ${r.kind}`, tool: 'yt-dlp', original: false, u: r.url }; }
      const adv = advise(u), keep = format === 'original' || k === 'file' || k === 'gallery';
      if (keep) { const pick = (tool === 'auto' ? (adv.tool === 'yt-dlp' ? 'curl' : adv.tool) : tool) as Tool; return { link, ok: true, cmd: direct(u.toString(), pick, links.length === 1 ? name : ''), found: `${siteLabel(u)} · ${adv.why}`, tool: pick, original: true, u }; }
      return { link, ok: true, cmd: ytdlp(u.toString(), opts), found: `${siteLabel(u)} · ${k === 'media' ? 'a media file, converted as you choose' : adv.why}`, tool: 'yt-dlp', original: false, u };
    } catch (e) { return { link, ok: false, error: e instanceof LinkError ? e.message : 'That link could not be read.' }; }
  }
  const rows = $derived(links.map(plan));
  const good = $derived(rows.filter((r): r is Extract<Row, { ok: true }> => r.ok));
  const one = $derived(rows[0] ?? null);
  const quoted = (c: string) => (shell === 'cmd' ? c.replace(/'([^']*)'/g, '"$1"').replace(/\\"/g, '""') : c);
  const allCmds = $derived(good.map(r => quoted(r.cmd)).join('\n'));
  // the helper only runs yt-dlp; files kept as they are download in the browser instead
  const helperTooOld = $derived(ready && !helperCurrent && format !== 'original' && !OLD_HELPER.includes(format));

  // ---- what this link really offers ---------------------------------------------------------------------------------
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
      try { applyInfo(parseInfo(await H.info(code, link)), link); } catch (e) { infoErr = e instanceof Error ? e.message : 'Could not read that link.'; }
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
  const summary = $derived(format === 'original' ? 'Original file, as it is' : format === 'thumb' ? 'Thumbnail · JPG' : lossless ? `${fmt!.label} · lossless` : audio ? `${fmt!.label} · ${kbps === 'best' ? 'best quality' : `${kbps} kbps`}` : `${fmt!.label} · ${height === 'best' ? 'best available' : height === '2160' ? '4K' : `${height}p`}`);
  const formatNote = $derived(format === 'gif' ? 'GIFs have no sound and get large quickly: set a start and end under More options to keep it to a few seconds.'
    : lossless ? `${fmt!.label} keeps exactly what the source has. It cannot add quality the original never had; it only makes a bigger file.`
    : format === 'mov' ? 'MOV uses the same streams as MP4 in an Apple-friendly container, so nothing is re-encoded.'
    : format === 'original' ? (kind === 'file' || kind === 'gallery' ? 'This link is a file, so it is saved exactly as it is.' : 'Saves the file exactly as it is, without converting it.')
    : audio ? 'Higher kbps sounds better and makes a larger file. 192 is a good balance.' : format === 'thumb' ? 'Saves only the cover picture. Nothing else is downloaded.' : 'If your pick is not offered, the closest lower quality is used.');

  // ---- downloads through the helper ---------------------------------------------------------------------------------
  // helper jobs, plus downloads done in this browser (direct files and media links, converted here when needed)
  type Item = H.HelperJob & { label: string; local?: boolean; blob?: Blob };
  let jobs = $state<Item[]>([]), jobTimer: ReturnType<typeof setInterval> | undefined, toastTimer: ReturnType<typeof setTimeout> | undefined;
  const active = (j: Item) => j.status === 'starting' || j.status === 'downloading' || j.status === 'processing';
  const running = $derived(jobs.filter(active).length);
  function say(text: string) { toast = text; clearTimeout(toastTimer); toastTimer = setTimeout(() => (toast = ''), 3200); }
  async function downloadNow(list: Extract<Row, { ok: true }>[] = good) {
    let added = 0;
    for (const r of list) {
      try { const j = await H.start(code, r.u.toString(), opts); jobs = [{ ...j, label: liveInfo && !batch ? liveInfo.title : r.found }, ...jobs]; remember(r.link, liveInfo && !batch ? liveInfo.title : undefined); added++; }
      catch (e) { note = (e as Error).message === 'Unknown format.' ? 'Your helper is too old for this format. Download the new helper on the Helper page and restart it.' : (e as Error).message; }
    }
    if (added) say(added === 1 ? 'Started. Follow it under Downloads.' : `${added} downloads started.`);
    ensureTimer();
  }
  function ensureTimer() {
    if (jobTimer) return;
    jobTimer = setInterval(async () => {
      const live = jobs.filter(active); if (!live.length) { clearInterval(jobTimer); jobTimer = undefined; return; }
      for (const j of live) { try { const n = await H.job(code, j.id); jobs = jobs.map(x => (x.id === j.id ? { ...x, ...n } : x)); } catch { /* keep the last state */ } }
    }, 900);
  }
  const aborts = new Map<string, AbortController>();
  const upd = (id: string, patch: Partial<Item>) => (jobs = jobs.map(x => (x.id === id ? { ...x, ...patch } : x)));
  function saveBlob(blob: Blob, file: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  const cleanName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '-').trim();
  let needHelp = $state(false);
  $effect(() => { void first; void format; needHelp = false; });

  // the helper runs yt-dlp; an older helper only knows the first five formats
  const helperCan = () => ready && (helperCurrent || OLD_HELPER.includes(format));
  /** The one Download button. Files and media links always download right here in the browser (converted here when
   *  needed); site pages such as YouTube go through the helper when it is connected, otherwise a guided fallback. */
  async function downloadAll() {
    note = ''; needHelp = false;
    const here = good.filter(r => r.original || kindOf(r.u) === 'media'), sites = good.filter(r => !here.includes(r));
    for (const r of here) void browserDownload(r, !r.original);
    if (sites.length) { if (helperCan()) await downloadNow(sites); else needHelp = true; }
  }
  async function browserDownload(r: Extract<Row, { ok: true }>, convert: boolean) {
    const id = Math.random().toString(16).slice(2, 12), ctl = new AbortController(), file0 = decodeURIComponent(r.u.pathname.split('/').filter(Boolean).pop() ?? 'download');
    const ext = (file0.match(/\.([a-z0-9]{1,5})$/i)?.[1] ?? '').toLowerCase(), fmtNow = format as Format, q = audio ? kbps : height, s0 = start, e0 = end, wanted = cleanName(name);
    aborts.set(id, ctl);
    jobs = [{ id, status: 'downloading', percent: 0, speed: null, eta: null, files: [], item: file0, error: '', log: [], url: r.u.toString(), label: file0, local: true }, ...jobs];
    try {
      const res = await fetch(r.u.toString(), { mode: 'cors', credentials: 'omit', signal: ctl.signal });
      if (!res.ok) throw new Error(`The server answered ${res.status}.`);
      const total = Number(res.headers.get('content-length') ?? 0), share = convert ? 50 : 100;
      if (total > 500 * 1024 * 1024) throw new Error(`That file is ${human(total)}, too large to handle in a tab. Use the helper or the command.`);
      const reader = res.body!.getReader(), parts: Uint8Array[] = [], t0 = performance.now(); let got = 0;
      for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; const secs = (performance.now() - t0) / 1000; upd(id, { percent: total ? (got / total) * share : 0, speed: secs > 0.3 ? got / secs : null, eta: total && secs > 0.3 ? (total - got) / (got / secs) : null }); }
      let blob = new Blob(parts as BlobPart[], { type: res.headers.get('content-type') ?? '' }), out = wanted ? (/\.[a-z0-9]{1,5}$/i.test(wanted) ? wanted : `${wanted}.${ext || 'bin'}`) : file0;
      if (convert && !needsNoConversion(ext, fmtNow, q, s0, e0)) {
        const job = browserJob(fmtNow, q, s0, e0), base = wanted || file0.replace(/\.[^.]+$/, '') || 'download';
        upd(id, { status: 'processing', percent: 50, speed: null, eta: null });
        const [{ runFfmpeg }, { progressListeners }] = await Promise.all([import('../lib/toolkit/video-core'), import('../lib/toolkit/progress')]);
        const onP = (f: number) => upd(id, { percent: 50 + Math.max(0, Math.min(1, f)) * 50 });
        progressListeners.add(onP);
        try { blob = await runFfmpeg([{ name: `in.${ext || 'bin'}`, data: new Uint8Array(await blob.arrayBuffer()) }], ['-i', `in.${ext || 'bin'}`, ...job.args], `out.${job.ext}`, job.mime); }
        finally { progressListeners.delete(onP); }
        out = `${base}.${job.ext}`;
      } else if (convert && fmtNow !== 'thumb' && ext && ext !== fmtNow) out = out.replace(/\.[^.]+$/, '') + '.' + fmtNow;
      if (ctl.signal.aborted) return;
      saveBlob(blob, out); upd(id, { status: 'done', percent: 100, speed: null, eta: null, files: [out], blob }); remember(r.link); say(`Saved ${out} (${human(blob.size)})`);
    } catch (e) {
      if (ctl.signal.aborted) return upd(id, { status: 'cancelled', speed: null, eta: null });
      const cors = e instanceof TypeError;
      if (cors && helperCan() && !r.original) { jobs = jobs.filter(x => x.id !== id); await downloadNow([r]); return; }
      upd(id, { status: 'error', speed: null, eta: null, error: cors ? 'This site does not let web pages download its files directly. Use the helper or copy the command.' : (e as Error).message });
      if (cors) needHelp = true;
    } finally { aborts.delete(id); }
  }
  const stopJob = async (j: Item) => { if (j.local) { aborts.get(j.id)?.abort(); return; } try { const n = await H.cancel(code, j.id); jobs = jobs.map(x => (x.id === j.id ? { ...x, ...n } : x)); } catch (e) { note = (e as Error).message; } };
  const rate$ = (b: number | null) => (b ? `${human(b)}/s` : '');
  const eta$ = (s: number | null) => (s != null ? fmtDuration(s) + ' left' : '');
  const statusLabel = (j: Item) => (j.status === 'done' ? 'Done' : j.status === 'error' ? 'Failed' : j.status === 'cancelled' ? 'Stopped' : j.status === 'processing' ? 'Converting…' : j.status === 'starting' ? 'Starting…' : 'Downloading');

  // ---- copying, saving, remembering ---------------------------------------------------------------------------------
  const INSTALLS = { mac: ['brew install yt-dlp ffmpeg'], win: ['winget install yt-dlp.yt-dlp', 'winget install Gyan.FFmpeg'], linux: ['pipx install yt-dlp', 'sudo apt install ffmpeg'] } as const;
  async function copy(text: string, id: string) {
    try { await navigator.clipboard.writeText(text); copied = id; setTimeout(() => { if (copied === id) copied = ''; }, 1600); if (id === 'cmd') good.forEach(r => remember(r.link)); } catch { copied = ''; }
  }
  function remember(link: string, title?: string) {
    if (!link) return;
    history = [{ url: link, at: Date.now(), title: title ?? history.find(h => h.url === link)?.title }, ...history.filter(r => r.url !== link)].slice(0, 30);
    try { localStorage.setItem(HIST, JSON.stringify(history)); } catch { /* storage unavailable */ }
  }
  function forget(link?: string) { history = link ? history.filter(h => h.url !== link) : []; try { localStorage.setItem(HIST, JSON.stringify(history)); } catch { /* storage unavailable */ } }
  async function paste() { try { url = (await navigator.clipboard.readText()).trim(); } catch { /* clipboard blocked: paste with ⌘V */ } }
  function use(link: string) { url = link; page = 'new'; }
  function saveScript() {
    const k = os === 'win' ? 'bat' : 'sh', text = scriptFor(k, good.map(r => r.cmd)), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = `convertflow-download.${k}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  const ago = (t: number) => { if (!t) return ''; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString(); };
  // Download, Downloads and History stay locked until a downloader (the app or the helper) is connected and ready
  const gated = $derived(!ready && (page === 'new' || page === 'queue' || page === 'history'));
  const NAV: [Page, string, typeof Download][] = [['new', 'New download', Download], ['queue', 'Downloads', ListOrdered], ['history', 'History', History]];
</script>

<section class="dl" aria-label="Downloader">
  <nav class="side" aria-label="Downloader">
    <div class="brand"><span class="logo"><RibbonIcon node={Download} size={17} /></span><b>Downloader</b></div>
    {#each NAV as [id, label, ic] (id)}
      <button class="nv" class:on={page === id} aria-current={page === id ? 'page' : undefined} onclick={() => (page = id)}><RibbonIcon node={ic} size={17} />{label}{#if id === 'queue' && running}<span class="badge">{running}</span>{/if}</button>
    {/each}
    <div class="lab">Setup</div>
    <button class="nv" class:on={page === 'helper'} aria-current={page === 'helper' ? 'page' : undefined} onclick={() => (page = 'helper')}><RibbonIcon node={PlugZap} size={17} />{desktop ? 'Downloader engine' : 'Get the app'}<span class="dot" class:on={ready} class:warn={hs.state === 'needs-code' || hs.state === 'bad-code'} title={ready ? 'Connected' : 'Not connected'}></span></button>
    <button class="nv" class:on={page === 'help'} aria-current={page === 'help' ? 'page' : undefined} onclick={() => (page = 'help')}><RibbonIcon node={CircleHelp} size={17} />How it works</button>
    <span class="grow"></span>
    <p class="mode">{#if ready}<span class="dot on"></span> {isApp ? 'Downloader ready' : 'Helper connected'}{:else if found && oldHelper}<span class="dot warn"></span> Helper needs an update · <button class="link" onclick={() => (page = 'helper')}>fix</button>{:else if found}<span class="dot warn"></span> {isApp ? 'App found' : 'Helper found'} · <button class="link" onclick={autoConnect} disabled={connecting}>{connecting ? 'waiting…' : 'Connect'}</button>{:else}<span class="dot"></span> No helper · <button class="link" onclick={() => (page = 'helper')}>set up</button>{/if}</p>
  </nav>

  <div class="pgwrap">
  <div class="pg" inert={gated} aria-hidden={gated ? 'true' : undefined}>
    {#if page === 'new'}
      <div class="kick">Downloader</div>
      <h1>Save video, audio or any file from a link</h1>
      <p class="lead">Paste a link from YouTube, TikTok, Instagram, Vimeo, SoundCloud and over a thousand other sites, or a direct file. Pick the format you want and it is converted for you. Everything runs on your computer; nothing is uploaded.</p>

      <!-- 1. the link -->
      <div class="step">
        <div class="sh"><span class="n">1</span><h2>Paste a link</h2>{#if batch}<span class="sum">{good.length} of {links.length} ready</span>{/if}</div>
        <div class="urlrow">
          <span class="ico"><RibbonIcon node={Link2} size={18} /></span>
          <textarea id="dlurl" rows={Math.min(4, Math.max(1, links.length))} bind:value={url} placeholder="https://… (one link per line for several)" autocomplete="off" spellcheck="false" aria-label="Link" aria-invalid={one && !one.ok ? 'true' : undefined}></textarea>
          {#if url}<button class="iconbtn" onclick={() => (url = '')} aria-label="Clear" title="Clear"><RibbonIcon node={X} size={16} /></button>{/if}
          <button class="btn" onclick={paste}><RibbonIcon node={ClipboardPaste} size={15} />Paste</button>
        </div>
        {#if !batch && one && one.ok}
          <div class="found" role="status"><RibbonIcon node={Check} size={15} /><span><b>{liveInfo ? liveInfo.title : `Found: ${one.found}`}</b>{#if reading} · reading what this link offers…{:else if liveInfo}{liveInfo.uploader ? ` · ${liveInfo.uploader}` : ''}{liveInfo.duration ? ` · ${fmtDuration(liveInfo.duration)}` : ''}{/if}</span></div>
        {:else if batch}<p class="ok" role="status">{good.length} of {links.length} links ready{good.length < links.length ? ` · ${links.length - good.length} cannot be read` : ''}</p>
        {:else if one && !one.ok}<p class="bad" role="alert">{one.error}</p>
        {:else}
          <div class="tryrow"><span>Try:</span>{#each EXAMPLES as [l, u] (l)}<button class="chip" onclick={() => (url = u)}>{l}</button>{/each}</div>
        {/if}
        {#if infoErr && ready}<p class="bad" role="alert">{infoErr}</p>{/if}
        {#if !url && history.length}<div class="tryrow"><span>Recent:</span>{#each history.slice(0, 3) as h (h.url)}<button class="chip" title={h.url} onclick={() => (url = h.url)}>{h.title ?? h.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 32)}</button>{/each}<button class="link" onclick={() => (page = 'history')}>All history</button></div>{/if}
      </div>

      <!-- 2. the format -->
      <div class="step">
        <div class="sh"><span class="n">2</span><h2>Choose a format</h2><span class="sum">{summary}</span></div>
        <div class="groups">
          {#each GROUPS as g (g.id)}
            {@const list = FORMATS.filter(f => f.group === g.id && allowed.includes(f.id))}
            {#if list.length || (g.id === 'image' && allowed.includes('original'))}
              <div class="grp" role="radiogroup" aria-label={g.label}>
                <div class="gl"><RibbonIcon node={g.icon} size={15} />{g.label}</div>
                <div class="fmts">
                  {#each list as f (f.id)}<button class="fmt" role="radio" aria-checked={format === f.id} class:on={format === f.id} onclick={() => (format = f.id)}><b>{f.label}</b><small>{f.hint}</small></button>{/each}
                  {#if g.id === 'image' && allowed.includes('original')}<button class="fmt" role="radio" aria-checked={format === 'original'} class:on={format === 'original'} onclick={() => (format = 'original')}><b>Original</b><small>Keep the file as it is</small></button>{/if}
                </div>
              </div>
            {/if}
          {/each}
        </div>
        <p class="note">{formatNote}</p>
      </div>

      <!-- 3. the quality -->
      {#if showQuality}
        <div class="step">
          <div class="sh"><span class="n">3</span><h2>{audio ? 'Audio quality' : 'Video quality'}</h2><span class="sum faint">{liveInfo ? 'from this link' : reading ? 'reading…' : 'typical choices'}</span></div>
          <div class="chips" role="radiogroup" aria-label="Quality">
            {#each chips as c (c.v)}<button class="chip big" role="radio" aria-checked={(audio ? kbps : height) === c.v} class:on={(audio ? kbps : height) === c.v} onclick={() => (audio ? (kbps = c.v) : (height = c.v))}>{c.l}{audio && c.v !== 'best' ? ' kbps' : ''}{#if c.note}<small>{c.note}</small>{/if}</button>{/each}
          </div>
          {#if liveInfo && picked?.note && !audio}<p class="note">About <b>{picked.note}</b> at this quality, sound included.</p>{/if}
          {#if !ready && !batch && one && one.ok && one.tool === 'yt-dlp'}
            <details class="check">
              <summary>See the exact qualities this link has</summary>
              {#if liveInfo}<p class="note">Showing {liveInfo.rungs.length ? `${liveInfo.rungs.length} video qualities` : 'audio only'} from your check. <button class="link" onclick={() => { info = null; infoText = ''; }}>Check again</button></p>
              {:else}
                <p class="note">Run this once and paste what it prints, or connect the helper and it happens by itself.</p>
                <div class="line"><code>{checkCommand(first)}</code><button class="btn ghost" onclick={() => copy(checkCommand(first), 'chk')}>{copied === 'chk' ? 'Copied' : 'Copy'}</button></div>
                <textarea class="mono" bind:value={infoText} rows="3" placeholder="Paste the result here…" aria-label="Result of the check command" spellcheck="false"></textarea>
                <div class="acts"><button class="btn" onclick={readInfo} disabled={!infoText.trim()}>Show the real qualities</button></div>
                {#if infoErr}<p class="bad" role="alert">{infoErr}</p>{/if}
              {/if}
            </details>
          {/if}
        </div>
      {/if}

      <!-- more options -->
      <details class="more">
        <summary>More options <span class="faint">trim, file name, subtitles, playlists, login…</span></summary>
        <div class="opts">
          <div class="og">Trim and name</div>
          <div class="two"><label class="stack">Start at<input bind:value={start} placeholder="1:30" /></label><label class="stack">End at<input bind:value={end} placeholder="2:45" /></label></div>
          <label class="stack">File name<input bind:value={name} placeholder="Blank = the original title" /></label>
          {#if format !== 'original'}
            <div class="og">Playlists and live</div>
            <label><input type="checkbox" bind:checked={playlist} /> Download the whole playlist or profile when the link has one</label>
            {#if playlist}<label class="stack">Only these items<input bind:value={items} placeholder="e.g. 1-5, 8, 10-12 (blank = all)" /></label>{/if}
            <label><input type="checkbox" bind:checked={live} /> Record a live stream from its beginning</label>
            {#if format !== 'thumb'}
              <div class="og">Extras</div>
              {#if isVideo(format)}
                <label><input type="checkbox" bind:checked={subtitles} /> Include subtitles</label>
                {#if subtitles}<label class="stack">Languages<input bind:value={subLangs} placeholder="en.*, es, fr" /></label><label><input type="checkbox" bind:checked={subsFile} /> Save subtitles as a separate .srt file</label>{/if}
                <label><input type="checkbox" bind:checked={chapters} /> Keep chapter markers</label>
                <label><input type="checkbox" bind:checked={recode} /> Make it play everywhere (re-encode to H.264, slower)</label>
              {/if}
              <label><input type="checkbox" bind:checked={thumbnail} /> Add the cover picture to the file</label>
              <label><input type="checkbox" bind:checked={metadata} /> Add the title and details to the file</label>
            {/if}
            <div class="og">Speed and accounts</div>
            <div class="two"><label class="stack">Speed limit<input bind:value={rate} placeholder="e.g. 500K or 2M" /></label><label class="check2"><input type="checkbox" bind:checked={fast} /> Faster (4 connections)</label></div>
            <label><input type="checkbox" bind:checked={archive} /> Skip links I already downloaded</label>
            <label><input type="checkbox" bind:checked={folders} /> Put each uploader in its own folder</label>
            <label><input type="checkbox" bind:checked={cookies} /> Use my browser’s login (private or age-restricted posts)</label>
            {#if cookies}<label class="stack">Browser<select bind:value={browser}>{#each BROWSERS as b (b)}<option value={b}>{b[0].toUpperCase() + b.slice(1)}</option>{/each}</select></label>{/if}
          {:else}
            <div class="og">Program</div>
            <select bind:value={tool} aria-label="Program"><option value="auto">Choose for me</option><option value="curl">curl (any file)</option><option value="wget">wget (any file)</option><option value="aria2c">aria2 (fast, 8 connections)</option><option value="ffmpeg">ffmpeg (.m3u8 stream playlists)</option><option value="gallery-dl">gallery-dl (image galleries)</option></select>
          {/if}
        </div>
      </details>

      <!-- action bar -->
      <div class="action">
        <div class="what"><b>{good.length ? summary : 'Paste a link to start'}</b><small>{good.length ? (batch ? `${good.length} links` : one && one.ok ? one.found : '') : ready ? 'Downloads save to your Downloads folder' : 'Files and media links download right here'}</small></div>
        <button class="btn primary big" onclick={downloadAll} disabled={!good.length}><RibbonIcon node={Download} size={17} />{batch ? `Download ${good.length}` : 'Download'}</button>
        {#if good.length && !ready}<button class="btn" onclick={() => copy(allCmds, 'cmd')}><RibbonIcon node={Copy} size={15} />{copied === 'cmd' ? 'Copied' : batch ? 'Copy commands' : 'Copy command'}</button>{/if}
      </div>
      {#if toast}<p class="ok" role="status">{toast} <button class="link" onclick={() => (page = 'queue')}>Open Downloads</button></p>{/if}
      {#if note}<p class={connecting || ready ? 'note' : 'bad'} role="status">{note}</p>{/if}
      {#if helperTooOld}<p class="warn" role="status">Your helper (version {hs.version ?? 'unknown'}) does not know {fmt?.label} yet, so you get a command instead. <button class="link" onclick={() => (page = 'helper')}>Get the new helper</button></p>{/if}
      {#if needHelp}
        <div class="needhelp" role="alert">
          <b>{one && one.ok && !batch ? siteLabel(one.u) : 'These sites'} {batch ? 'do' : 'does'} not let web pages download {batch ? 'their' : 'its'} videos directly.</b>
          <p>{found && !oldHelper ? 'The downloader on your computer is running: connect it and click Allow, and Download works in one click.' : 'Get the free convertFlow app: it includes the downloader. Install it like any app, then press Download again here.'}</p>
          <div class="acts">{#if found && !oldHelper}<button class="btn primary" onclick={autoConnect} disabled={connecting}><RibbonIcon node={PlugZap} size={15} />{connecting ? 'Waiting for Allow…' : 'Connect'}</button>{:else if myInstaller && !desktop}<a class="btn primary" href={myInstaller}><RibbonIcon node={Download} size={15} />Get the app for {osName}</a><button class="btn" onclick={() => (page = 'helper')}>Other ways</button>{:else}<button class="btn primary" onclick={() => (page = 'helper')}><RibbonIcon node={PlugZap} size={15} />Set up downloading</button>{/if}<button class="btn" onclick={() => copy(allCmds, 'cmd')}><RibbonIcon node={Copy} size={15} />{copied === 'cmd' ? 'Copied' : batch ? 'Copy commands' : 'Copy command'}</button>{#if good.length}<button class="btn ghost" onclick={saveScript}><RibbonIcon node={FileCode2} size={15} />Get a {os === 'win' ? '.bat' : '.sh'} script</button>{/if}</div>
        </div>
      {/if}

      {#if good.length}
        <details class="cmdbox">
          <summary>Prefer the terminal? <span class="faint">see the command to paste into {shell === 'cmd' ? 'Command Prompt' : os === 'win' ? 'PowerShell' : 'Terminal'}</span></summary>
          <div class="seg small" role="radiogroup" aria-label="Where will you run it?"><button role="radio" aria-checked={shell === 'posix'} class:on={shell === 'posix'} onclick={() => (shell = 'posix')}>Terminal / PowerShell</button><button role="radio" aria-checked={shell === 'cmd'} class:on={shell === 'cmd'} onclick={() => (shell = 'cmd')}>Command Prompt</button></div>
          <pre class="code" tabindex="0"><code>{allCmds}</code></pre>
          <div class="acts"><button class="btn" onclick={() => copy(allCmds, 'cmd')}><RibbonIcon node={Copy} size={15} />{copied === 'cmd' ? 'Copied' : 'Copy'}</button><button class="btn" onclick={saveScript}><RibbonIcon node={FileCode2} size={15} />{os === 'win' ? '.bat' : '.sh'} script</button></div>
          <p class="note">First time? Install the free tools once on the <button class="link" onclick={() => (page = 'helper')}>Helper page</button>, or connect the helper and skip commands entirely.</p>
        </details>
      {/if}

      {#if jobs.length}
        <div class="sh mini"><h2>In progress</h2><button class="link" onclick={() => (page = 'queue')}>All downloads</button></div>
        <div class="jobs">{#each jobs.slice(0, 3) as j (j.id)}{@render job(j)}{/each}</div>
      {/if}

    {:else if page === 'queue'}
      <div class="kick">Downloader</div><h1>Downloads</h1>
      <p class="lead">{ready ? 'Downloads run through the helper on this computer and save to your folder.' : 'Connect the helper to download here with a progress bar. In copy mode your downloads run in the terminal instead.'}</p>
      {#if ready}<div class="acts"><button class="btn" onclick={() => H.reveal(code)}><RibbonIcon node={FolderOpen} size={15} />Open the folder</button>{#if jobs.some(j => !active(j))}<button class="btn ghost" onclick={() => (jobs = jobs.filter(active))}>Clear finished</button>{/if}</div>{/if}
      {#if jobs.length}<div class="jobs">{#each jobs as j (j.id)}{@render job(j)}{/each}</div>
      {:else}<div class="empty"><RibbonIcon node={ListOrdered} size={28} /><b>Nothing downloading</b><span>Paste a link under New download and press Download.</span><button class="btn primary" onclick={() => (page = 'new')}>New download</button></div>{/if}

    {:else if page === 'history'}
      <div class="kick">Downloader</div><h1>History</h1>
      <p class="lead">Links you downloaded or copied, kept only in this browser.</p>
      {#if history.length}
        <div class="acts"><button class="btn ghost" onclick={() => forget()}><RibbonIcon node={Trash2} size={15} />Clear history</button></div>
        <div class="hist">
          {#each history as h (h.url)}
            <div class="hrow"><span class="hi"><RibbonIcon node={Link2} size={16} /></span><span class="ht"><b>{h.title ?? h.url.replace(/^https?:\/\/(www\.)?/, '')}</b><small>{h.title ? h.url : ''}{h.at ? `${h.title ? ' · ' : ''}${ago(h.at)}` : ''}</small></span>
              <button class="btn" onclick={() => use(h.url)}><RibbonIcon node={RotateCcw} size={15} />Use again</button><button class="iconbtn" onclick={() => forget(h.url)} aria-label="Remove from history" title="Remove"><RibbonIcon node={X} size={15} /></button></div>
          {/each}
        </div>
      {:else}<div class="empty"><RibbonIcon node={History} size={28} /><b>No history yet</b><span>Links you download or copy appear here.</span></div>{/if}

    {:else if page === 'helper'}
      <div class="kick">Setup</div><h1>{desktop ? 'Downloader engine' : 'Download from any site'}</h1>
      <p class="lead">{desktop ? 'The downloader is built into this app: nothing to install. It fetches its tools the first time you download.' : 'YouTube, TikTok and most video sites do not let a web page save their videos. The free convertFlow app does it for you, and this page uses it with one click.'}</p>
      <div class="status" class:ok={ready}>
        {#if checking && hs.state === 'off'}<span class="dot"></span><span>Looking for the helper…</span>
        {:else if ready}
          <span class="dot on"></span><span><b>Connected</b> · helper {hs.version ?? ''} · yt-dlp {hs.ytdlp ?? 'not found'} · {hs.ffmpeg ? 'ffmpeg ready' : 'ffmpeg missing (needed to convert)'}<br /><small>Saves to <code>{hs.dir}</code></small></span>
          <span class="grow"></span><button class="btn" onclick={() => H.reveal(code)}>Open folder</button><button class="btn" onclick={updateYtdlp}>Update yt-dlp</button><button class="btn ghost" onclick={disconnect}>Disconnect</button>
        {:else if found && oldHelper}
          <span class="dot warn"></span><span><b>Your downloader helper needs a one-time update.</b> Get the app below, or paste the one line under “Other ways”.</span>
        {:else if found}
          <span class="dot warn"></span><span><b>{isApp ? 'convertFlow app found.' : 'Helper found.'}</b> Press Connect, then click <b>Allow</b> in the window that appears on your computer.</span>
          <span class="grow"></span>
          <button class="btn primary" onclick={autoConnect} disabled={connecting}><RibbonIcon node={PlugZap} size={15} />{connecting ? 'Waiting for Allow…' : 'Connect'}</button>
        {:else}<span class="dot"></span><span><b>{desktop ? 'Starting…' : 'Not connected yet.'}</b> {desktop ? 'If this stays, another program is using the downloader’s port; quit it and reopen convertFlow.' : 'Get the app below; this page finds it by itself.'}</span>{/if}
      </div>
      {#if note}<p class="note" role="status">{note}</p>{/if}
      {#if found}<details class="manual"><summary>Use the pairing code instead</summary><div class="coderow"><input class="code-in" type="password" autocomplete="off" bind:value={codeInput} oninput={() => (codeInput = H.normaliseCode(codeInput))} placeholder="XXXX-XXXX-XXXX" aria-label="Pairing code" spellcheck="false" onkeydown={e => { if (e.key === 'Enter') void connect(); }} /><button class="btn" onclick={connect} disabled={codeInput.replace(/-/g, '').length < 12}>Connect with code</button></div><p class="note">The code is printed in the helper’s window, or saved in ~/.convertflow/pairing-code.</p></details>{/if}
      {#if ready && !helperCurrent}<p class="warn">This helper is an older version. Paste the setup line below to update it, then connect again; it adds MKV, MOV, GIF, AAC, Opus, OGG, FLAC and WAV.</p>{/if}
      {#if ready && !hs.ffmpeg}<p class="warn">ffmpeg is missing, so converting will not work. Paste the setup line below again to install it.</p>{/if}

      {#if !desktop}
        <div class="getapp">
          <div class="ga-t"><b>Easiest: get the convertFlow app</b><span>Install it like any other app and open it once. Downloads work inside the app, and this page connects to it with one click.</span></div>
          <div class="acts">{#if myInstaller}<a class="btn primary big" href={myInstaller}><RibbonIcon node={Download} size={17} />Download for {osName}</a>{:else}<a class="btn primary big" href="https://github.com/abhijathk/convertFlow/releases/latest" target="_blank" rel="noopener"><RibbonIcon node={Download} size={17} />Get the app</a>{/if}
            {#each [['mac', 'Mac'], ['win', 'Windows'], ['linux', 'Linux']] as [k, l] (k)}{#if k !== os && installers[k as 'mac' | 'win' | 'linux']}<a class="btn ghost" href={installers[k as 'mac' | 'win' | 'linux']}>{l}</a>{/if}{/each}</div>
          {#if os === 'mac'}<p class="note">First time on a Mac: if it says the app is from an unidentified developer, right-click the app and choose Open.</p>{:else if os === 'win'}<p class="note">If Windows shows “Windows protected your PC”, choose More info, then Run anyway.</p>{/if}
        </div>
        <details class="manual" open={found && oldHelper}><summary>Other ways: install only the helper with one line</summary>
      <div class="sh"><h2>{ready ? 'Update or reinstall' : 'Set it up once'}</h2></div>
      <div class="seg small" role="radiogroup" aria-label="Your computer">{#each [['mac', 'macOS'], ['win', 'Windows'], ['linux', 'Linux']] as [k, l] (k)}<button role="radio" aria-checked={os === k} class:on={os === k} onclick={() => (os = k as typeof os)}>{l}</button>{/each}</div>
      <div class="oneline">
        <p><b>1.</b> Open <b>{os === 'win' ? 'PowerShell' : 'Terminal'}</b>{os === 'mac' ? ' (press ⌘ Space, type Terminal)' : os === 'win' ? ' (Start menu, type PowerShell)' : ''}, paste this line and press Enter:</p>
        <div class="line big"><code>{SETUP[os]}</code><button class="btn primary" onclick={() => copy(SETUP[os], 'setup')}><RibbonIcon node={Copy} size={15} />{copied === 'setup' ? 'Copied' : 'Copy'}</button></div>
        <p><b>2.</b> It installs the helper with yt-dlp and ffmpeg, starts it now and every time you log in, and opens this page.</p>
        <p><b>3.</b> Press <b>Connect</b> and click <b>Allow</b> on your computer. That’s it.</p>
      </div>
      <details class="manual">
        <summary>Set it up by hand instead</summary>
        <ol class="steps">
          <li><b>Download the helper</b> (needs Python 3). <a class="btn" href="/helper/convertflow-helper.py" download><RibbonIcon node={Download} size={15} />convertflow-helper.py</a> <a class="link" href="/helper/{os === 'win' ? 'install.ps1' : 'install.sh'}" target="_blank" rel="noopener">read the setup script</a></li>
          <li><b>Run it</b> in the folder you saved it to:<div class="line"><code>{os === 'win' ? 'py' : 'python3'} convertflow-helper.py --install</code><button class="btn ghost" onclick={() => copy(`${os === 'win' ? 'py' : 'python3'} convertflow-helper.py --install`, 'run')}>{copied === 'run' ? 'Copied' : 'Copy'}</button></div></li>
          <li>Or keep it in a window instead of at login: run it without <code>--install</code>, and install the tools yourself:{#each INSTALLS[os] as line (line)}<div class="line"><code>{line}</code><button class="btn ghost" onclick={() => copy(line, line)}>{copied === line ? 'Copied' : 'Copy'}</button></div>{/each}</li>
          <li>To remove it later: <code>{os === 'win' ? 'py %USERPROFILE%\.convertflow\convertflow-helper.py' : 'python3 ~/.convertflow/convertflow-helper.py'} --uninstall</code></li>
        </ol>
      </details>
        </details>
      {/if}
      <p class="note">The helper listens on this computer only, answers only this site, connects only after you click Allow, and only runs yt-dlp with options it checks first. Use Chrome, Edge or Firefox: Safari blocks pages from reaching programs on your computer. It is about 300 readable lines; open it in any text editor to see what it does.</p>

    {:else}
      <div class="kick">Help</div><h1>How it works</h1>
      <div class="how">
        <div><span class="n">1</span><b>Paste a link</b><span>From a video or music site, or a direct link to a file. The site is detected for you.</span></div>
        <div><span class="n">2</span><b>Pick a format</b><span>Video, audio or just the cover picture. It is converted on your computer as it downloads.</span></div>
        <div><span class="n">3</span><b>Download</b><span>With the helper it saves in one click. Without it you copy a command and run it once.</span></div>
      </div>
      <div class="sh"><h2>Which format should I pick?</h2></div>
      <table class="ft"><thead><tr><th>Format</th><th>Best for</th></tr></thead><tbody>
        {#each FORMATS as f (f.id)}<tr><td><b>{f.label}</b> <small>{f.group === 'image' ? 'picture' : f.group}</small></td><td>{f.hint}{f.lossless ? ': keeps every detail, but cannot improve a lossy source' : ''}</td></tr>{/each}
        <tr><td><b>Original</b> <small>file</small></td><td>Direct file links, saved exactly as they are</td></tr>
      </tbody></table>
      <div class="sh"><h2>Already have the file?</h2></div>
      <div class="acts"><button class="btn" onclick={() => openTool('video-editor')}><RibbonIcon node={Film} size={15} />Convert, trim or make a GIF</button><button class="btn" onclick={() => openTool('audio-editor')}><RibbonIcon node={Music} size={15} />Edit or convert audio</button></div>
      <p class="note rights">{RIGHTS}</p>
    {/if}
  </div>
  {#if gated}
    <div class="gate" role="dialog" aria-modal="true" aria-labelledby="gate-title">
      <div class="gcard">
        {#if firstCheck || (desktop && !found && hs.state !== 'off') || (desktop && found && !oldHelper)}
          <div class="spin" aria-hidden="true"></div>
          <h2 id="gate-title">{desktop ? 'Starting the downloader…' : 'Looking for the convertFlow downloader…'}</h2>
          <p>This takes a second.</p>
        {:else if desktop && hs.state === 'off'}
          <span class="gi"><RibbonIcon node={PlugZap} size={22} /></span>
          <h2 id="gate-title">The downloader could not start</h2>
          <p>Another program is using its port, often an older convertFlow helper. Close it, then reopen convertFlow.</p>
          <div class="acts"><button class="btn primary" onclick={refresh}><RibbonIcon node={RotateCcw} size={15} />Check again</button></div>
        {:else if found && oldHelper}
          <span class="gi"><RibbonIcon node={PlugZap} size={22} /></span>
          <h2 id="gate-title">Your downloader needs a one-time update</h2>
          <p>Get the convertFlow app: it includes the newest downloader and keeps itself up to date. Install it, open it once, and come back here.</p>
          <div class="acts">{#if myInstaller}<a class="btn primary big" href={myInstaller}><RibbonIcon node={Download} size={17} />Get the app for {osName}</a>{/if}<button class="btn" onclick={refresh}><RibbonIcon node={RotateCcw} size={15} />Check again</button></div>
          <button class="link" onclick={() => (page = 'helper')}>Other ways to update</button>
        {:else if found}
          <span class="gi ok"><RibbonIcon node={Check} size={22} /></span>
          <h2 id="gate-title">{isApp ? 'convertFlow is installed on this computer' : 'The convertFlow helper is running'}</h2>
          <p>Connect it to start downloading. Your computer will ask you to <b>Allow</b> this page; it only needs to be done once.</p>
          <div class="acts"><button class="btn primary big" onclick={autoConnect} disabled={connecting}><RibbonIcon node={PlugZap} size={17} />{connecting ? 'Waiting for you to click Allow…' : 'Connect'}</button></div>
          {#if note}<p class="gnote" role="status">{note}</p>{/if}
          <button class="link" onclick={() => (page = 'helper')}>Use a pairing code instead</button>
        {:else}
          <span class="gi"><RibbonIcon node={Download} size={22} /></span>
          <h2 id="gate-title">Get the free convertFlow app to download</h2>
          <p>YouTube, TikTok and most sites do not let a web page save their videos, so a small free app on your computer does it. Install it once, open it, and this page connects with one click.</p>
          <ol class="gsteps"><li>Download and install the app</li><li>Open it once</li><li>Come back and press <b>Connect</b></li></ol>
          <div class="acts">{#if myInstaller}<a class="btn primary big" href={myInstaller}><RibbonIcon node={Download} size={17} />Download for {osName}</a>{:else}<a class="btn primary big" href="https://github.com/abhijathk/convertFlow/releases/latest" target="_blank" rel="noopener"><RibbonIcon node={Download} size={17} />Get the app</a>{/if}<button class="btn" onclick={refresh} disabled={checking}><RibbonIcon node={RotateCcw} size={15} />{checking ? 'Checking…' : 'I installed it, check again'}</button></div>
          <div class="gmore"><button class="link" onclick={() => (page = 'helper')}>Other ways (Linux, terminal)</button><span>·</span><button class="link" onclick={() => (page = 'help')}>How it works</button></div>
        {/if}
      </div>
    </div>
  {/if}
  </div>
</section>

{#snippet job(j: Item)}
  <div class="job" class:err={j.status === 'error'}>
    <div class="jt"><span class="js" class:done={j.status === 'done'}>{statusLabel(j)}</span><span class="jn" title={j.item || j.label}>{j.item || j.label}</span>
      {#if active(j)}<button class="btn ghost" onclick={() => stopJob(j)}><RibbonIcon node={Square} size={13} />Stop</button>{:else if j.status === 'done' && j.local && j.blob}<button class="btn ghost" onclick={() => saveBlob(j.blob!, j.files[0])}><RibbonIcon node={Download} size={14} />Save again</button>{:else if j.status === 'done'}<button class="btn ghost" onclick={() => H.reveal(code, j.files[0])}><RibbonIcon node={FolderOpen} size={14} />Show</button>{/if}</div>
    {#if active(j)}<div class="bar"><i style:width="{j.percent}%"></i></div><div class="meta">{Math.floor(j.percent)}% {rate$(j.speed)} {eta$(j.eta)}</div>
    {:else if j.status === 'done'}<div class="meta">{j.files.length ? j.files.map(f => f.split(/[\\/]/).pop()).join(', ') : 'Saved to the folder'}{j.local ? ' · saved by your browser' : ''}</div>
    {:else if j.error}<div class="meta bad">{j.error}</div>{/if}
  </div>
{/snippet}

<style>
  .dl { flex: 1; min-height: 0; display: flex; background: var(--bg); }
  .side { width: 220px; flex: none; display: flex; flex-direction: column; gap: 2px; padding: 16px 14px; background: var(--surface); border-right: 1px solid var(--border); overflow-y: auto; }
  .brand { display: flex; align-items: center; gap: 10px; padding: 4px 6px 16px; } .logo { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 5px; background: var(--accent); color: var(--accent-ink); }
  .nv { display: flex; align-items: center; gap: 10px; width: 100%; box-sizing: border-box; background: none; border: 1px solid transparent; border-radius: 5px; color: var(--ink-dim); font: inherit; font-size: 13.5px; padding: 9px 12px; cursor: pointer; text-align: left; }
  .nv:hover { color: var(--ink); background: color-mix(in srgb, var(--ink) 6%, transparent); } .nv.on { background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent); font-weight: 600; }
  .nv .dot, .nv .badge { margin-left: auto; }
  .badge { min-width: 18px; height: 18px; padding: 0 5px; box-sizing: border-box; border-radius: 9px; background: var(--accent); color: var(--accent-ink); font-size: 11px; font-weight: 700; display: grid; place-items: center; }
  .lab { font-size: 10.5px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); padding: 14px 12px 6px; } .grow { flex: 1; }
  .mode { margin: 0; padding: 10px 12px; font-size: 12px; color: var(--muted); display: flex; align-items: center; gap: 6px; flex-wrap: wrap; border-top: 1px solid var(--border); }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); flex: none; display: inline-block; } .dot.on { background: var(--ok, #4ec9a0); } .dot.warn { background: var(--accent); }

  .pgwrap { flex: 1; min-width: 0; position: relative; display: flex; }
  .pg { flex: 1; min-width: 0; overflow-y: auto; padding: 36px max(28px, 5vw) 60px; }
  .pg[inert] { filter: blur(3px); opacity: .45; pointer-events: none; user-select: none; }
  .gate { position: absolute; inset: 0; display: grid; place-items: center; padding: 20px; background: color-mix(in srgb, var(--bg) 55%, transparent); z-index: 5; overflow-y: auto; }
  .gcard { width: min(520px, 100%); box-sizing: border-box; padding: 28px 28px 22px; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 20px 50px rgba(0, 0, 0, .35); display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; }
  .gcard h2 { font-size: 19px; } .gcard p { margin: 0; color: var(--ink-dim); font-size: 13.5px; line-height: 1.6; } .gcard .acts { justify-content: center; margin: 4px 0 0; }
  .gi { display: grid; place-items: center; width: 46px; height: 46px; border-radius: 50%; background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent); } .gi.ok { background: color-mix(in srgb, var(--ok, #4ec9a0) 16%, transparent); color: var(--ok, #4ec9a0); }
  .gsteps { margin: 0; padding: 0; list-style: none; counter-reset: g; display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; font-size: 12.5px; color: var(--ink-dim); }
  .gsteps li { counter-increment: g; padding: 5px 10px; border: 1px solid var(--border); border-radius: 999px; } .gsteps li::before { content: counter(g) '. '; color: var(--accent); font-weight: 700; }
  .gmore { display: flex; gap: 8px; align-items: center; font-size: 12.5px; color: var(--muted); } .gnote { color: var(--accent) !important; font-size: 12.5px !important; }
  .spin { width: 28px; height: 28px; border-radius: 50%; border: 3px solid var(--border); border-top-color: var(--accent); animation: spin .9s linear infinite; } @keyframes spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .spin { animation: none; } }
  .pg > * { max-width: 920px; }
  .kick { font-size: 11px; letter-spacing: .1em; text-transform: uppercase; color: var(--accent); font-weight: 600; margin-bottom: 12px; }
  h1 { margin: 0 0 8px; font-size: 30px; letter-spacing: -.02em; } h2 { margin: 0; font-size: 15px; }
  .lead { color: var(--ink-dim); font-size: 14px; line-height: 1.6; margin: 0 0 24px; max-width: 66ch; }
  .step { background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 18px 20px; margin-bottom: 14px; display: flex; flex-direction: column; gap: 12px; }
  .sh { display: flex; align-items: center; gap: 10px; } .sh:not(.step .sh) { margin: 28px 0 12px; } .sh.mini { margin: 22px 0 10px; }
  .n { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: color-mix(in srgb, var(--accent) 18%, transparent); color: var(--accent); font-size: 12px; font-weight: 700; flex: none; }
  .sum { margin-left: auto; color: var(--accent); font-size: 12.5px; } .faint { color: var(--muted); font-weight: 400; } .sum.faint { color: var(--muted); }

  .urlrow { display: flex; align-items: center; gap: 8px; background: var(--bg); border: 1px solid var(--border); border-radius: 6px; padding: 6px 6px 6px 12px; }
  .urlrow:focus-within { border-color: var(--accent); } .ico { color: var(--muted); display: flex; }
  .urlrow textarea { flex: 1; min-width: 0; border: 0; background: none; color: var(--ink); font: inherit; font-size: 15px; line-height: 1.5; padding: 7px 4px; resize: none; outline: none; }
  .found { display: flex; align-items: center; gap: 8px; color: var(--ok, #4ec9a0); font-size: 13px; } .found b { color: var(--ink); font-weight: 600; } .found span { color: var(--muted); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tryrow { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 12.5px; color: var(--muted); }

  .groups { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px; }
  .gl { display: flex; align-items: center; gap: 7px; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); margin-bottom: 8px; }
  .fmts { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 6px; }
  .fmt { display: flex; flex-direction: column; gap: 2px; text-align: left; padding: 9px 11px; background: var(--bg); border: 1px solid var(--border); border-radius: 6px; color: var(--ink); font: inherit; cursor: pointer; }
  .fmt b { font-size: 13.5px; } .fmt small { font-size: 11px; color: var(--muted); line-height: 1.3; }
  .fmt:hover { border-color: color-mix(in srgb, var(--accent) 55%, var(--border)); }
  .fmt.on { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 13%, var(--bg)); } .fmt.on b { color: var(--accent); }

  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { background: var(--bg); border: 1px solid var(--border); border-radius: 999px; color: var(--ink-dim); font: inherit; font-size: 12px; padding: 5px 12px; cursor: pointer; } .chip:hover { border-color: var(--accent); }
  .chip.big { font-size: 13px; padding: 7px 14px; } .chip.on { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent); font-weight: 600; }
  .chip small { display: block; font-size: 10.5px; font-weight: 400; color: var(--muted); } .chip.on small { color: inherit; opacity: .8; }

  details > summary { cursor: pointer; font-size: 13px; color: var(--ink-dim); }
  .check summary { font-size: 12.5px; color: var(--accent); } .check[open] { display: flex; flex-direction: column; gap: 8px; } .check[open] summary { margin-bottom: 2px; }
  .more { background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 14px 20px; margin-bottom: 14px; } .more[open] summary { margin-bottom: 12px; }
  .opts { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 10px 28px; font-size: 13px; color: var(--ink-dim); }
  .opts label { display: flex; align-items: center; gap: 8px; } .opts .stack { flex-direction: column; align-items: stretch; gap: 4px; } .opts .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; align-items: end; } .opts .check2 { padding-bottom: 8px; }
  .og { grid-column: 1 / -1; font-size: 10.5px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); margin-top: 6px; padding-top: 10px; border-top: 1px solid var(--border); } .og:first-child { border-top: 0; margin-top: 0; padding-top: 0; }
  .opts input[type='checkbox'] { accent-color: var(--accent); }
  input:not([type='checkbox']), select, textarea.mono { background: var(--bg); border: 1px solid var(--border); border-radius: 4px; color: var(--ink); font: inherit; font-size: 13px; padding: 8px 10px; min-width: 0; }
  textarea.mono { font: 12px/1.5 var(--font-family-mono, ui-monospace, monospace); width: 100%; box-sizing: border-box; resize: vertical; }
  :is(input, select, textarea, button, .code, a):focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

  .action { position: sticky; bottom: -60px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 14px 18px; background: color-mix(in srgb, var(--accent) 7%, var(--surface)); border: 1px solid color-mix(in srgb, var(--accent) 35%, var(--border)); border-radius: 8px; margin: 18px 0 10px; box-shadow: 0 8px 24px rgba(0, 0, 0, .18); }
  .what { flex: 1; min-width: 180px; display: flex; flex-direction: column; gap: 2px; } .what b { font-size: 14px; } .what small { color: var(--muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .btn { display: inline-flex; align-items: center; gap: 7px; background: var(--bg); border: 1px solid var(--border); border-radius: 5px; color: var(--ink); font: inherit; font-size: 13px; padding: 9px 15px; cursor: pointer; white-space: nowrap; text-decoration: none; }
  .btn:hover:not(:disabled) { border-color: var(--accent); } .btn:disabled { opacity: .5; cursor: default; }
  .btn.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; } .btn.big { padding: 12px 24px; font-size: 14.5px; }
  .btn.ghost { border-color: transparent; background: none; color: var(--ink-dim); padding: 6px 10px; }
  .iconbtn { display: grid; place-items: center; width: 32px; height: 32px; background: none; border: 0; border-radius: 4px; color: var(--muted); cursor: pointer; } .iconbtn:hover { color: var(--ink); background: color-mix(in srgb, var(--ink) 8%, transparent); }
  .link { background: none; border: 0; padding: 0; color: var(--accent); font: inherit; font-size: inherit; cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
  .ok { color: var(--ok, #4ec9a0); margin: 6px 0; font-size: 13px; } .bad { color: var(--err, #e5484d); margin: 6px 0; font-size: 13px; } .warn { color: var(--accent); margin: 6px 0; font-size: 13px; line-height: 1.55; }
  .note { color: var(--muted); font-size: 12.5px; margin: 0; line-height: 1.55; }
  .needhelp { margin-top: 10px; padding: 16px 18px; border: 1px solid color-mix(in srgb, var(--accent) 45%, var(--border)); border-radius: 8px; background: color-mix(in srgb, var(--accent) 8%, var(--surface)); } .needhelp b { font-size: 14px; } .needhelp p { margin: 6px 0 12px; color: var(--ink-dim); font-size: 13px; line-height: 1.55; } .needhelp .acts { margin: 0; }
  .cmdbox { background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 14px 20px; margin-top: 10px; } .cmdbox[open] { display: flex; flex-direction: column; gap: 10px; }
  .seg { display: inline-flex; flex-wrap: wrap; gap: 4px; padding: 3px; background: var(--bg); border: 1px solid var(--border); border-radius: 6px; align-self: flex-start; }
  .seg button { background: none; border: 0; border-radius: 4px; color: var(--ink-dim); font: inherit; font-size: 12px; padding: 5px 10px; cursor: pointer; } .seg button.on { background: var(--accent); color: var(--accent-ink); font-weight: 600; }
  .code { margin: 0; padding: 14px; background: var(--bg); border: 1px solid var(--border); border-radius: 4px; font: 12.5px/1.65 var(--font-family-mono, ui-monospace, monospace); white-space: pre-wrap; word-break: break-all; color: var(--ink); max-height: 260px; overflow: auto; }
  .line { display: flex; align-items: center; gap: 8px; background: var(--bg); border: 1px solid var(--border); border-radius: 4px; padding: 4px 6px 4px 12px; margin-top: 6px; } .line code { flex: 1; font-size: 12.5px; word-break: break-all; }
  .acts { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }

  .jobs { display: flex; flex-direction: column; gap: 8px; }
  .job { background: var(--surface); border: 1px solid var(--border); border-radius: 6px; padding: 12px 14px; display: flex; flex-direction: column; gap: 7px; } .job.err { border-color: color-mix(in srgb, var(--err, #e5484d) 50%, var(--border)); }
  .jt { display: flex; align-items: center; gap: 10px; font-size: 13px; } .js { font-weight: 600; } .js.done { color: var(--ok, #4ec9a0); }
  .jn { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink-dim); }
  .bar { height: 5px; background: var(--border); border-radius: 3px; overflow: hidden; } .bar i { display: block; height: 100%; background: var(--accent); transition: width .3s; } .meta { font-size: 12px; color: var(--muted); }
  .empty { display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; padding: 48px 20px; background: var(--surface); border: 1px dashed var(--border); border-radius: 8px; color: var(--muted); font-size: 13px; } .empty b { color: var(--ink); font-size: 15px; } .empty .btn { margin-top: 8px; }
  .hist { display: flex; flex-direction: column; gap: 6px; }
  .hrow { display: flex; align-items: center; gap: 12px; padding: 10px 12px; background: var(--surface); border: 1px solid var(--border); border-radius: 6px; } .hi { color: var(--muted); display: flex; }
  .ht { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; } .ht b, .ht small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .ht b { font-size: 13px; font-weight: 600; } .ht small { color: var(--muted); font-size: 11.5px; }
  .status { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 14px 16px; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; font-size: 13px; color: var(--ink-dim); line-height: 1.5; }
  .status.ok { border-color: color-mix(in srgb, var(--ok, #4ec9a0) 45%, var(--border)); } .status code { background: var(--bg); padding: 1px 6px; border-radius: 3px; font-size: 12px; word-break: break-all; }
  .code-in { width: 160px; text-align: center; letter-spacing: .08em; }
  .getapp { margin: 16px 0; padding: 18px 20px; border: 1px solid color-mix(in srgb, var(--accent) 45%, var(--border)); border-radius: 8px; background: color-mix(in srgb, var(--accent) 7%, var(--surface)); display: flex; flex-direction: column; gap: 12px; }
  .ga-t { display: flex; flex-direction: column; gap: 4px; } .ga-t b { font-size: 15px; } .ga-t span { color: var(--ink-dim); font-size: 13px; line-height: 1.55; } .getapp .acts { margin: 0; align-items: center; }
  .oneline { margin: 12px 0 8px; padding: 16px 18px; background: var(--surface); border: 1px solid color-mix(in srgb, var(--accent) 35%, var(--border)); border-radius: 8px; display: flex; flex-direction: column; gap: 10px; font-size: 13.5px; color: var(--ink-dim); line-height: 1.55; } .oneline p { margin: 0; } .oneline b { color: var(--ink); }
  .line.big { padding: 6px 6px 6px 14px; } .line.big code { font-size: 13.5px; }
  .manual { margin: 10px 0; } .manual[open] summary { margin-bottom: 8px; } .coderow { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 6px; }
  .steps { margin: 14px 0; padding-left: 20px; display: flex; flex-direction: column; gap: 14px; font-size: 13.5px; color: var(--ink-dim); line-height: 1.6; } .steps b { color: var(--ink); } .steps .btn { margin-left: 6px; }
  .how { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; } .how > div { display: flex; flex-direction: column; gap: 6px; padding: 16px; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; font-size: 13px; color: var(--ink-dim); line-height: 1.5; } .how b { color: var(--ink); font-size: 14px; }
  .ft { width: 100%; border-collapse: collapse; font-size: 13px; } .ft th { text-align: left; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); font-weight: 600; padding: 6px 10px; border-bottom: 1px solid var(--border); }
  .ft td { padding: 8px 10px; border-bottom: 1px solid var(--border); color: var(--ink-dim); } .ft td small { color: var(--muted); margin-left: 4px; }
  .rights { margin-top: 24px; }
  @media (max-width: 760px) {
    .dl { flex-direction: column; }
    .side { width: auto; flex-direction: row; align-items: center; overflow-x: auto; padding: 8px 10px; border-right: 0; border-bottom: 1px solid var(--border); gap: 4px; }
    .brand, .lab, .mode, .side .grow { display: none; } .nv { width: auto; white-space: nowrap; padding: 7px 10px; }
    .pg { padding: 22px 14px 48px; } h1 { font-size: 23px; } .action { bottom: 0; }
  }
</style>
