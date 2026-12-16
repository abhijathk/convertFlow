// Social media helpers. Links, previews, analytics maths, username rules, calendars and chat formatting: all local.
import { ToolError } from './define';
import { rng } from './more-data';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const escapeHtml = esc;
function httpUrl(s: string): URL {
  let u: URL;
  try { u = new URL(s.trim()); } catch { throw new ToolError(`“${s.trim().slice(0, 60)}” is not a full web address. Start it with https://`); }
  if (!/^https?:$/.test(u.protocol)) throw new ToolError('Only http:// and https:// addresses are supported.');
  return u;
}

// ── UTM and tracking ──
export interface Utm { source: string; medium: string; campaign: string; term?: string; content?: string; id?: string }
const clean = (v: string, lower: boolean) => { const t = v.trim().replace(/\s+/g, '_'); return lower ? t.toLowerCase() : t; };
export function buildUtm(url: string, u: Utm, lower = true): string {
  const x = httpUrl(url);
  for (const k of ['source', 'medium', 'campaign'] as const) if (!u[k]?.trim()) throw new ToolError(`UTM ${k} is required (Google Analytics needs source, medium and campaign).`);
  const set = (k: string, v?: string) => { if (v?.trim()) x.searchParams.set(k, clean(v, lower)); };
  set('utm_source', u.source); set('utm_medium', u.medium); set('utm_campaign', u.campaign); set('utm_id', u.id); set('utm_term', u.term); set('utm_content', u.content);
  return x.toString();
}
const TRACK = /^(utm_[a-z_]+|fbclid|gclid|gclsrc|dclid|gbraid|wbraid|msclkid|mc_eid|mc_cid|igshid|igsh|ref_src|ref_url|_hsenc|_hsmi|__hssc|__hstc|hsctatracking|yclid|twclid|ttclid|li_fat_id|vero_id|mkt_tok|oly_anon_id|oly_enc_id|s_cid|spm|scid|rb_clickid)$/i;
export function stripTracking(text: string): { text: string; removed: number } {
  let removed = 0;
  const out = text.replace(/https?:\/\/[^\s<>"')]+/g, (m) => {
    let u: URL; try { u = new URL(m); } catch { return m; }
    const yt = /(^|\.)(youtube\.com|youtu\.be|spotify\.com)$/.test(u.hostname);
    for (const k of [...u.searchParams.keys()]) if (TRACK.test(k) || (yt && k === 'si') || (/(^|\.)(twitter|x)\.com$/.test(u.hostname) && (k === 's' || k === 't'))) { u.searchParams.delete(k); removed++; }
    return u.toString().replace(/\?$/, '');
  });
  return { text: out, removed };
}
export function checkUtm(url: string): string[] {
  const x = httpUrl(url), p = x.searchParams, warn: string[] = [];
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign']) if (!p.get(k)) warn.push(`Missing ${k}.`);
  for (const [k, v] of p) if (k.startsWith('utm_') && v !== v.toLowerCase()) warn.push(`${k}=${v} has capitals; analytics treats “${v}” and “${v.toLowerCase()}” as different values.`);
  if (/\s/.test(url.trim())) warn.push('The link contains spaces.');
  return warn;
}

// ── Share links ──
export type ShareTarget = 'x' | 'facebook' | 'linkedin' | 'whatsapp' | 'telegram' | 'reddit' | 'pinterest' | 'bluesky' | 'email';
export function shareLink(t: ShareTarget, url: string, text = '', media = ''): string {
  const u = httpUrl(url).toString(), e = encodeURIComponent, tx = text.trim();
  switch (t) {
    case 'x': return `https://twitter.com/intent/tweet?text=${e(tx)}&url=${e(u)}`;
    case 'facebook': return `https://www.facebook.com/sharer/sharer.php?u=${e(u)}`;
    case 'linkedin': return `https://www.linkedin.com/sharing/share-offsite/?url=${e(u)}`;
    case 'whatsapp': return `https://wa.me/?text=${e(tx ? `${tx} ${u}` : u)}`;
    case 'telegram': return `https://t.me/share/url?url=${e(u)}&text=${e(tx)}`;
    case 'reddit': return `https://www.reddit.com/submit?url=${e(u)}&title=${e(tx)}`;
    case 'pinterest': { if (!media.trim()) throw new ToolError('Pinterest needs an image address.'); return `https://pinterest.com/pin/create/button/?url=${e(u)}&media=${e(httpUrl(media).toString())}&description=${e(tx)}`; }
    case 'bluesky': return `https://bsky.app/intent/compose?text=${e(tx ? `${tx} ${u}` : u)}`;
    case 'email': return `mailto:?subject=${e(tx)}&body=${e(u)}`;
  }
}
export function whatsappLink(number: string, text = ''): string {
  const d = number.replace(/[\s()+-]/g, '');
  if (!/^\d{7,15}$/.test(d)) throw new ToolError('Enter the number with its country code, 7–15 digits, for example +61 412 345 678. Do not start with 00.');
  if (d.startsWith('0')) throw new ToolError('Leave out the leading 0 or 00: start with the country code (for example 61 for Australia).');
  return `https://wa.me/${d}${text.trim() ? `?text=${encodeURIComponent(text.trim())}` : ''}`;
}

// ── Discord timestamps ──
export const DISCORD_STYLES: [string, string][] = [['t', 'short time'], ['T', 'long time'], ['d', 'short date'], ['D', 'long date'], ['f', 'short date and time'], ['F', 'long date and time'], ['R', 'relative (“2 hours ago”)']];
export function unixFrom(dateTime: string, offsetMinutes: number): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(dateTime.trim());
  if (!m) throw new ToolError('Enter the date and time as YYYY-MM-DD HH:MM, for example 2026-03-14 18:30.');
  const [y, mo, d, h, mi, s] = [+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] ?? 0)];
  const ms = Date.UTC(y, mo - 1, d, h, mi, s), chk = new Date(ms);
  if (chk.getUTCMonth() !== mo - 1 || chk.getUTCDate() !== d || h > 23 || mi > 59) throw new ToolError('That date or time does not exist.');
  return Math.round(ms / 1000) - offsetMinutes * 60;
}
export function parseOffset(s: string): number {
  const t = s.trim().toUpperCase().replace(/^(UTC|GMT)/, '');
  if (!t) return 0;
  const m = /^([+-])(\d{1,2})(?::?(\d{2}))?$/.exec(t);
  if (!m || +m[2] > 14 || +(m[3] ?? 0) > 59) throw new ToolError('Enter the time zone as an offset from UTC, like UTC, +10:00 or -05:30.');
  return (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +(m[3] ?? 0));
}

// ── YouTube ──
export function youtubeId(s: string): string {
  const t = s.trim();
  if (/^[\w-]{11}$/.test(t)) return t;
  let u: URL; try { u = new URL(/^https?:\/\//i.test(t) ? t : 'https://' + t); } catch { throw new ToolError('Paste a YouTube link or an 11-character video ID.'); }
  const host = u.hostname.replace(/^(www|m|music)\./, ''); let id = '';
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') id = u.searchParams.get('v') ?? (/^\/(embed|shorts|live|v)\/([\w-]{11})/.exec(u.pathname)?.[2] ?? '');
  if (!/^[\w-]{11}$/.test(id)) throw new ToolError('Could not find a video ID in that link.');
  return id;
}
export const THUMBS = ['maxresdefault', 'sddefault', 'hqdefault', 'mqdefault', 'default'];
export const thumbnails = (id: string) => THUMBS.map((n) => ({ name: n, url: `https://img.youtube.com/vi/${id}/${n}.jpg` }));
export function parseTime(s: string): number {
  const t = s.trim().toLowerCase();
  let m = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/.exec(t);
  if (m) { if (+m[3] > 59 || (m[1] !== undefined && +m[2] > 59)) throw new ToolError(`“${s}” is not a valid time.`); return +(m[1] ?? 0) * 3600 + +m[2] * 60 + +m[3]; }
  m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(t);
  if (m && t) return +(m[1] ?? 0) * 3600 + +(m[2] ?? 0) * 60 + +(m[3] ?? 0);
  throw new ToolError(`“${s}” is not a time. Use 1:02:03, 2:30, 90 or 1h2m3s.`);
}
export const fmtTime = (sec: number) => { const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60; return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + `:${String(s).padStart(2, '0')}`; };
export const youtubeLink = (id: string, sec: number) => `https://youtu.be/${id}${sec > 0 ? `?t=${sec}` : ''}`;
export function youtubeEmbed(id: string, start: number, privacy: boolean, w = 560, h = 315) { return `<iframe width="${w}" height="${h}" src="https://www.youtube${privacy ? '-nocookie' : ''}.com/embed/${id}${start > 0 ? `?start=${start}` : ''}" title="YouTube video player" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>`; }
export function checkChapters(text: string): { ok: boolean; problems: string[]; chapters: [number, string][] } {
  const ch: [number, string][] = [], problems: string[] = [];
  text.split('\n').map((l) => l.trim()).filter(Boolean).forEach((l, i) => { const m = /^(\d+(?::\d{2}){1,2})\s*[-–—:]?\s*(.+)$/.exec(l); if (!m) { problems.push(`Line ${i + 1} does not start with a time: “${l.slice(0, 40)}”.`); return; } ch.push([parseTime(m[1]), m[2]]); });
  if (ch.length && ch[0][0] !== 0) problems.push('The first chapter must start at 0:00.');
  if (ch.length < 3) problems.push('YouTube needs at least 3 chapters.');
  ch.forEach(([t, n], i) => { if (i && t <= ch[i - 1][0]) problems.push(`“${n}” is not after the previous chapter.`); else if (i && t - ch[i - 1][0] < 10) problems.push(`The chapter before “${n}” is shorter than 10 seconds.`); });
  return { ok: !problems.length, problems, chapters: ch };
}

// ── Open Graph and Twitter cards ──
export interface Card { title: string; description: string; url: string; image?: string; siteName?: string; type?: string; card?: 'summary' | 'summary_large_image'; twitterSite?: string; alt?: string }
export function cardTags(c: Card): string {
  if (!c.title.trim()) throw new ToolError('Enter a title.');
  httpUrl(c.url); if (c.image?.trim()) httpUrl(c.image);
  const m = (a: 'property' | 'name', k: string, v?: string) => (v?.trim() ? `<meta ${a}="${k}" content="${esc(v.trim())}">` : '');
  return [`<title>${esc(c.title.trim())}</title>`, m('name', 'description', c.description), m('property', 'og:type', c.type || 'website'), m('property', 'og:title', c.title), m('property', 'og:description', c.description), m('property', 'og:url', c.url), m('property', 'og:site_name', c.siteName), m('property', 'og:image', c.image), c.image?.trim() ? m('property', 'og:image:alt', c.alt) : '', m('name', 'twitter:card', c.image?.trim() ? c.card || 'summary_large_image' : 'summary'), m('name', 'twitter:title', c.title), m('name', 'twitter:description', c.description), m('name', 'twitter:image', c.image), m('name', 'twitter:site', c.twitterSite ? '@' + c.twitterSite.replace(/^@/, '') : ''), `<link rel="canonical" href="${esc(c.url.trim())}">`].filter(Boolean).join('\n');
}
export function parseCard(html: string): Record<string, string> {
  const out: Record<string, string> = {}, un = (s: string) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  for (const m of html.matchAll(/<meta\s+[^>]*>/gi)) {
    const tag = m[0], key = /(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1], val = /content\s*=\s*"([^"]*)"|content\s*=\s*'([^']*)'/i.exec(tag);
    if (key && val) out[key.toLowerCase()] = un(val[1] ?? val[2] ?? '');
  }
  const t = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]; if (t) out.title = un(t.trim());
  return out;
}
export function auditCard(tags: Record<string, string>): { level: 'high' | 'medium' | 'ok'; text: string }[] {
  const r: { level: 'high' | 'medium' | 'ok'; text: string }[] = [], need = (k: string, why: string) => { if (!tags[k]) r.push({ level: 'high', text: `Missing ${k}: ${why}` }); };
  need('og:title', 'shown as the headline of the shared link.'); need('og:image', 'links without an image get a much smaller preview.'); need('og:url', 'tells platforms the canonical address.'); need('og:description', 'the line under the headline.');
  const t = tags['og:title'] ?? tags.title ?? '', d = tags['og:description'] ?? tags.description ?? '';
  if (t.length > 60) r.push({ level: 'medium', text: `Title is ${t.length} characters; many platforms and search results cut it near 60.` });
  if (d.length > 160) r.push({ level: 'medium', text: `Description is ${d.length} characters; keep it near 155 or less.` });
  else if (d && d.length < 50) r.push({ level: 'medium', text: `Description is only ${d.length} characters; 70–155 reads best.` });
  if (tags['og:image'] && !/^https:\/\//i.test(tags['og:image'])) r.push({ level: 'high', text: 'og:image should be a full https:// address.' });
  if (tags['og:image'] && !tags['og:image:alt']) r.push({ level: 'medium', text: 'Add og:image:alt for accessibility.' });
  if (!tags['twitter:card']) r.push({ level: 'medium', text: 'No twitter:card: X falls back to Open Graph but may pick a small card.' });
  if (!r.length) r.push({ level: 'ok', text: 'All the key tags are present and sensibly sized.' });
  return r;
}

// ── Image sizes ──
export interface SizeSpec { platform: string; use: string; w: number; h: number; note?: string }
export const SIZES: SizeSpec[] = [
  { platform: 'Instagram', use: 'Square post', w: 1080, h: 1080 }, { platform: 'Instagram', use: 'Portrait post (4:5)', w: 1080, h: 1350 }, { platform: 'Instagram', use: 'Landscape post', w: 1080, h: 566 }, { platform: 'Instagram', use: 'Story / Reel', w: 1080, h: 1920 }, { platform: 'Instagram', use: 'Profile photo', w: 320, h: 320 },
  { platform: 'Facebook', use: 'Shared link image', w: 1200, h: 630 }, { platform: 'Facebook', use: 'Page cover', w: 820, h: 312 }, { platform: 'Facebook', use: 'Story', w: 1080, h: 1920 }, { platform: 'Facebook', use: 'Event cover', w: 1920, h: 1005 },
  { platform: 'X', use: 'Profile photo', w: 400, h: 400 }, { platform: 'X', use: 'Header', w: 1500, h: 500 }, { platform: 'X', use: 'Post image (16:9)', w: 1600, h: 900 }, { platform: 'X', use: 'Large link card', w: 1200, h: 628 },
  { platform: 'LinkedIn', use: 'Profile photo', w: 400, h: 400 }, { platform: 'LinkedIn', use: 'Profile banner', w: 1584, h: 396 }, { platform: 'LinkedIn', use: 'Shared image / link', w: 1200, h: 627 }, { platform: 'LinkedIn', use: 'Company logo', w: 300, h: 300 }, { platform: 'LinkedIn', use: 'Company cover', w: 1128, h: 191 },
  { platform: 'YouTube', use: 'Video thumbnail', w: 1280, h: 720, note: 'under 2 MB' }, { platform: 'YouTube', use: 'Channel banner', w: 2560, h: 1440, note: 'keep text inside the central 1546 × 423' }, { platform: 'YouTube', use: 'Channel photo', w: 800, h: 800 }, { platform: 'YouTube', use: 'Short', w: 1080, h: 1920 },
  { platform: 'TikTok', use: 'Video', w: 1080, h: 1920 }, { platform: 'TikTok', use: 'Profile photo', w: 200, h: 200 }, { platform: 'Pinterest', use: 'Pin (2:3)', w: 1000, h: 1500 }, { platform: 'Pinterest', use: 'Profile photo', w: 165, h: 165 },
  { platform: 'Any website', use: 'Open Graph preview', w: 1200, h: 630, note: 'also works for most chat apps' }, { platform: 'Any website', use: 'Favicon', w: 512, h: 512 },
];
export function fitImage(iw: number, ih: number, tw: number, th: number) {
  if (!(iw > 0 && ih > 0 && tw > 0 && th > 0)) throw new ToolError('Sizes must be above zero.');
  const ir = iw / ih, tr = tw / th, scale = Math.max(tw / iw, th / ih), cropW = ir > tr ? 1 - tr / ir : 0, cropH = ir < tr ? 1 - ir / tr : 0;
  return { imageRatio: ir, targetRatio: tr, scale, upscaled: scale > 1, cropPct: (cropW || cropH) * 100, cropAxis: ir > tr ? 'left and right' : ir < tr ? 'top and bottom' : 'none', exact: Math.abs(ir - tr) < 0.005 };
}
export const ratioText = (w: number, h: number) => { const g = (a: number, b: number): number => (b ? g(b, a % b) : a), d = g(w, h); return `${w / d}:${h / d}`; };

// ── Analytics maths ──
export function engagement(interactions: number, base: number, label: string) {
  if (!(base > 0)) throw new ToolError(`Enter ${label} above zero.`);
  if (interactions < 0) throw new ToolError('Interactions cannot be negative.');
  return (interactions / base) * 100;
}
export interface AdIn { impressions?: number; clicks?: number; spend?: number; conversions?: number; revenue?: number }
export function adMetrics(a: AdIn) {
  const n = (v?: number) => (v !== undefined && Number.isFinite(v) && v > 0 ? v : undefined), imp = n(a.impressions), clk = n(a.clicks), sp = n(a.spend), cv = n(a.conversions), rv = n(a.revenue);
  if (clk && imp && clk > imp) throw new ToolError('Clicks cannot be more than impressions.');
  if (cv && clk && cv > clk) throw new ToolError('Conversions cannot be more than clicks in this model.');
  const out: Record<string, number> = {};
  if (imp && clk) out.ctr = (clk / imp) * 100;
  if (imp && sp) out.cpm = (sp / imp) * 1000;
  if (clk && sp) out.cpc = sp / clk;
  if (clk && cv) out.cvr = (cv / clk) * 100;
  if (cv && sp) out.cpa = sp / cv;
  if (rv && sp) { out.roas = rv / sp; out.roi = ((rv - sp) / sp) * 100; }
  if (rv && cv) out.aov = rv / cv;
  return out;
}
export const breakEvenRoas = (marginPct: number) => { if (!(marginPct > 0 && marginPct <= 100)) throw new ToolError('Profit margin must be between 0 and 100%.'); return 100 / marginPct; };
export function growth(start: number, ratePct: number, periods: number, target?: number) {
  if (!(start > 0) || !(periods >= 1)) throw new ToolError('Followers and periods must be above zero.');
  const g = ratePct / 100, series = Array.from({ length: Math.floor(periods) + 1 }, (_, i) => start * (1 + g) ** i);
  let reach: number | null = null;
  if (target && target > start) { if (g <= 0) throw new ToolError('A growth rate above zero is needed to reach a bigger target.'); reach = Math.ceil(Math.log(target / start) / Math.log(1 + g)); }
  return { series, end: series[series.length - 1], reach };
}

// ── Usernames ──
export const NAME_RULES: Record<string, { label: string; test: (s: string) => string[] }> = {
  instagram: { label: 'Instagram / Threads', test: (s) => [...(s.length < 1 || s.length > 30 ? ['must be 1–30 characters'] : []), ...(/[^A-Za-z0-9._]/.test(s) ? ['only letters, numbers, periods and underscores'] : []), ...(/\.\./.test(s) ? ['no two periods in a row'] : []), ...(s.endsWith('.') ? ['cannot end with a period'] : [])] },
  x: { label: 'X / Twitter', test: (s) => [...(s.length < 4 || s.length > 15 ? ['must be 4–15 characters'] : []), ...(/[^A-Za-z0-9_]/.test(s) ? ['only letters, numbers and underscores'] : []), ...(/twitter|admin/i.test(s) ? ['cannot contain “twitter” or “admin”'] : [])] },
  tiktok: { label: 'TikTok', test: (s) => [...(s.length < 2 || s.length > 24 ? ['must be 2–24 characters'] : []), ...(/[^A-Za-z0-9_.]/.test(s) ? ['only letters, numbers, underscores and periods'] : []), ...(s.endsWith('.') ? ['cannot end with a period'] : [])] },
  youtube: { label: 'YouTube handle', test: (s) => [...(s.length < 3 || s.length > 30 ? ['must be 3–30 characters'] : []), ...(/[^A-Za-z0-9._-]/.test(s) ? ['only letters, numbers, underscores, hyphens and periods'] : [])] },
  reddit: { label: 'Reddit', test: (s) => [...(s.length < 3 || s.length > 20 ? ['must be 3–20 characters'] : []), ...(/[^A-Za-z0-9_-]/.test(s) ? ['only letters, numbers, underscores and hyphens'] : [])] },
  github: { label: 'GitHub', test: (s) => [...(s.length < 1 || s.length > 39 ? ['must be 1–39 characters'] : []), ...(/[^A-Za-z0-9-]/.test(s) ? ['only letters, numbers and hyphens'] : []), ...(/^-|-$/.test(s) ? ['cannot start or end with a hyphen'] : []), ...(/--/.test(s) ? ['no two hyphens in a row'] : [])] },
  twitch: { label: 'Twitch', test: (s) => [...(s.length < 4 || s.length > 25 ? ['must be 4–25 characters'] : []), ...(/[^A-Za-z0-9_]/.test(s) ? ['only letters, numbers and underscores'] : []), ...(s.startsWith('_') ? ['cannot start with an underscore'] : [])] },
  discord: { label: 'Discord', test: (s) => [...(s.length < 2 || s.length > 32 ? ['must be 2–32 characters'] : []), ...(/[^a-z0-9_.]/.test(s) ? ['only lowercase letters, numbers, underscores and periods'] : []), ...(/\.\./.test(s) ? ['no two periods in a row'] : [])] },
  mastodon: { label: 'Mastodon', test: (s) => [...(s.length < 1 || s.length > 30 ? ['must be 1–30 characters'] : []), ...(/[^A-Za-z0-9_]/.test(s) ? ['only letters, numbers and underscores'] : [])] },
  bluesky: { label: 'Bluesky handle', test: (s) => { const p: string[] = [], l = s.split('.'); if (s.length > 253) p.push('too long'); if (l.length < 2) p.push('must be a domain-style name like name.bsky.social'); if (l.some((x) => !/^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(x))) p.push('each part is 1–63 letters, numbers or hyphens, not starting or ending with a hyphen'); if (/^\d/.test(l[l.length - 1] ?? '')) p.push('the last part cannot start with a number'); return p; } },
};
export function checkUsername(name: string, only?: string[]) {
  const n = name.trim().replace(/^@/, '');
  if (!n) throw new ToolError('Enter a username.');
  return Object.entries(NAME_RULES).filter(([k]) => !only?.length || only.includes(k)).map(([k, r]) => ({ key: k, label: r.label, problems: r.test(n) }));
}

// ── Content calendar ──
export interface Slot { date: string; time: string; platform: string; theme: string }
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export function calendar(start: string, weeks: number, days: string[], time: string, platforms: string[], themes: string[]): Slot[] {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(start.trim());
  if (!m) throw new ToolError('Enter the start date as YYYY-MM-DD.');
  if (!(weeks >= 1 && weeks <= 52)) throw new ToolError('Plan 1 to 52 weeks.');
  const idx = days.map((d) => DAYS.indexOf(d.trim().slice(0, 3).toLowerCase())); if (!idx.length || idx.includes(-1)) throw new ToolError('Days must be names like Mon, Wed, Fri.');
  if (!/^\d{1,2}:\d{2}$/.test(time.trim())) throw new ToolError('Enter the time as HH:MM.');
  if (!platforms.length) throw new ToolError('Add at least one platform.');
  const t0 = Date.UTC(+m[1], +m[2] - 1, +m[3]), out: Slot[] = []; let k = 0;
  for (let d = 0; d < weeks * 7; d++) {
    const dt = new Date(t0 + d * 86400000);
    if (!idx.includes(dt.getUTCDay())) continue;
    for (const p of platforms) { out.push({ date: dt.toISOString().slice(0, 10), time: time.trim().padStart(5, '0'), platform: p, theme: themes.length ? themes[k % themes.length] : '' }); }
    k++;
  }
  return out;
}
export const slotsCsv = (s: Slot[]) => ['Date,Time,Platform,Theme', ...s.map((x) => [x.date, x.time, x.platform, x.theme].map((v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(','))].join('\n');
export function slotsIcs(s: Slot[]): string {
  const ics = (v: string) => v.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ConvertFlow//Content Calendar//EN', 'CALSCALE:GREGORIAN', ...s.flatMap((x, i) => { const d = x.date.replace(/-/g, ''), t = x.time.replace(':', '') + '00', h = +x.time.slice(0, 2), end = `${d}T${String((h + 1) % 24).padStart(2, '0')}${x.time.slice(3, 5)}00`; return ['BEGIN:VEVENT', `UID:post-${i}-${d}-${t}@convertflow`, `DTSTAMP:${d}T000000Z`, `DTSTART:${d}T${t}`, `DTEND:${end}`, `SUMMARY:${ics(`Post on ${x.platform}${x.theme ? ': ' + x.theme : ''}`)}`, 'END:VEVENT']; }), 'END:VCALENDAR'].join('\r\n');
}

// ── Giveaway ──
const fnv = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export function pickWinners(entries: string, seed: string, winners: number, backups: number) {
  const seen = new Set<string>(), list: string[] = [];
  for (const raw of entries.split('\n')) { const t = raw.trim().replace(/^@/, ''); if (!t) continue; const k = t.toLowerCase(); if (!seen.has(k)) { seen.add(k); list.push(t); } }
  if (!list.length) throw new ToolError('Paste the entries, one per line.');
  if (!seed.trim()) throw new ToolError('Enter a seed (for example the closing date and a public number such as a lottery draw) so anyone can re-run the draw.');
  const total = winners + backups; if (!(winners >= 1) || backups < 0 || total > list.length) throw new ToolError(`You asked for ${total} names but there are only ${list.length} unique entries.`);
  const sorted = [...list].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())), r = rng(fnv(seed.trim()));
  for (let i = 0; i < total; i++) { const j = i + Math.floor(r() * (sorted.length - i)); [sorted[i], sorted[j]] = [sorted[j], sorted[i]]; }
  return { winners: sorted.slice(0, winners), backups: sorted.slice(winners, total), unique: list.length, duplicates: entries.split('\n').filter((l) => l.trim()).length - list.length, fingerprint: fnv([...list].map((x) => x.toLowerCase()).sort().join('\n')).toString(16).padStart(8, '0') };
}

// ── Chat formatting ──
export type Chat = 'whatsapp' | 'slack' | 'telegram' | 'discord';
type Node = { k: 'text'; v: string } | { k: 'b' | 'i' | 's'; c: Node[] } | { k: 'code'; v: string } | { k: 'link'; c: Node[]; url: string };
function inline(s: string): Node[] {
  const out: Node[] = [], re = /(`[^`\n]+`)|\*\*(.+?)\*\*|__(.+?)__|~~(.+?)~~|\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)|\*(?![\s*])(.+?)\*|(?<![\w])_(?![\s_])(.+?)_(?![\w])/gs;
  let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push({ k: 'text', v: s.slice(last, m.index) });
    if (m[1]) out.push({ k: 'code', v: m[1].slice(1, -1) });
    else if (m[2] ?? m[3]) out.push({ k: 'b', c: inline(m[2] ?? m[3]) });
    else if (m[4]) out.push({ k: 's', c: inline(m[4]) });
    else if (m[5]) out.push({ k: 'link', c: inline(m[5]), url: m[6] });
    else out.push({ k: 'i', c: inline(m[7] ?? m[8]) });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ k: 'text', v: s.slice(last) });
  return out;
}
const TG_SPECIAL = /[_*[\]()~`>#+\-=|{}.!\\]/g;
function render(ns: Node[], t: Chat): string {
  const plain = (c: Node[]): string => c.map((n) => (n.k === 'text' ? n.v : n.k === 'code' ? n.v : plain(n.c))).join('');
  return ns.map((n) => {
    if (n.k === 'text') return t === 'telegram' ? n.v.replace(TG_SPECIAL, '\\$&') : n.v;
    if (n.k === 'code') return t === 'telegram' ? `\`${n.v.replace(/[`\\]/g, '\\$&')}\`` : `\`${n.v}\``;
    if (n.k === 'link') { const label = render(n.c, t); return t === 'slack' ? `<${n.url}|${plain(n.c)}>` : t === 'telegram' ? `[${label}](${n.url.replace(/[)\\]/g, '\\$&')})` : t === 'discord' ? `${label} (<${n.url}>)` : `${label} (${n.url})`; }
    const inner = render(n.c, t);
    if (n.k === 'b') return t === 'discord' ? `**${inner}**` : `*${inner}*`;
    if (n.k === 'i') return t === 'discord' ? `*${inner}*` : `_${inner}_`;
    return t === 'discord' ? `~~${inner}~~` : `~${inner}~`;
  }).join('');
}
export function toChat(md: string, t: Chat): string {
  let inFence = false;
  return md.split('\n').map((line) => {
    if (/^```/.test(line)) { inFence = !inFence; return '```'; }
    if (inFence) return t === 'telegram' ? line.replace(/[`\\]/g, '\\$&') : line;
    const h = /^#{1,6}\s+(.+)$/.exec(line);
    if (h) return t === 'discord' ? line : render([{ k: 'b', c: inline(h[1]) }], t);
    const li = /^(\s*)[-*+]\s+(.+)$/.exec(line);
    if (li) return `${li[1]}${t === 'telegram' ? '\\-' : '•'} ${render(inline(li[2]), t)}`;
    return render(inline(line), t);
  }).join('\n');
}
