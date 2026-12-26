// Study and productivity: spaced repetition (SM-2), flashcard decks and exports, quizzes, RSS/podcast feeds, invoices and a day planner.
import { ToolError } from './define';
import { rng } from './more-data';

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

// ── SM-2 spaced repetition ──
export interface Card { interval: number; repetitions: number; ease: number }
export const newCard = (): Card => ({ interval: 0, repetitions: 0, ease: 2.5 });
/** SuperMemo-2. `quality` runs 0 (blackout) to 5 (perfect). */
export function sm2(c: Card, quality: number): Card {
  if (!Number.isInteger(quality) || quality < 0 || quality > 5) throw new ToolError('Quality is a whole number from 0 (forgot completely) to 5 (perfect recall).');
  const ease = Math.max(1.3, c.ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
  if (quality < 3) return { interval: 1, repetitions: 0, ease };
  const reps = c.repetitions + 1;
  // as in the reference pseudocode, the next interval uses the ease factor from before this review
  return { interval: reps === 1 ? 1 : reps === 2 ? 6 : Math.round(c.interval * c.ease), repetitions: reps, ease };
}
export function sm2Schedule(ratings: number[]) {
  let c = newCard(), day = 0; const rows: { review: number; day: number; quality: number; interval: number; ease: number }[] = [];
  ratings.forEach((q, i) => { c = sm2(c, q); day += i === 0 ? 0 : rows[i - 1].interval; rows.push({ review: i + 1, day, quality: q, interval: c.interval, ease: +c.ease.toFixed(2) }); });
  return rows;
}
export const LEITNER = [1, 2, 4, 8, 16];

// ── Decks ──
export interface Pair { front: string; back: string }
export function parseDeck(text: string, sep?: string): Pair[] {
  const pairs: Pair[] = [];
  text.split('\n').forEach((raw, i) => {
    const l = raw.trim(); if (!l) return;
    const s = sep || (l.includes('\t') ? '\t' : l.includes(' :: ') ? ' :: ' : l.includes(' - ') ? ' - ' : l.includes(': ') ? ': ' : l.includes(';') ? ';' : '');
    const at = s ? l.indexOf(s) : -1;
    if (at < 1 || !l.slice(at + s.length).trim()) throw new ToolError(`Line ${i + 1} has no term and definition. Write “term: definition”, one card per line.`);
    pairs.push({ front: l.slice(0, at).trim(), back: l.slice(at + s.length).trim() });
  });
  if (!pairs.length) throw new ToolError('Add at least one card.');
  return pairs;
}
const tsv = (s: string) => s.replace(/\t/g, ' ').replace(/\r?\n/g, '<br>');
export const ankiTsv = (p: Pair[], tags = '') => ['#separator:tab', '#html:true', ...(tags ? ['#tags column:3'] : []), ...p.map((c) => `${tsv(c.front)}\t${tsv(c.back)}${tags ? '\t' + tags.trim().replace(/\s+/g, '_') : ''}`)].join('\n');
export const quizletText = (p: Pair[]) => p.map((c) => `${c.front.replace(/\t|\n/g, ' ')}\t${c.back.replace(/\t|\n/g, ' ')}`).join('\n');
export function cloze(text: string, every = 1, words = 4): { cards: string[]; count: number } {
  const sentences = text.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]*/g)?.map((x) => x.trim()).filter(Boolean) ?? [];
  if (!sentences.length) throw new ToolError('Paste some text to turn into fill-in-the-blank cards.');
  const stop = new Set('the a an and or of to in on at is are was were be been it its this that for with as by from which who'.split(' ')), cards: string[] = [];
  sentences.forEach((s, i) => { if (i % every) return; const ws = s.split(' '), cand = ws.map((w, k) => [w.replace(/[^\p{L}\p{N}-]/gu, ''), k] as [string, number]).filter(([w]) => w.length >= words && !stop.has(w.toLowerCase())); if (!cand.length) return; const [w, k] = cand.reduce((a, b) => (b[0].length > a[0].length ? b : a)); ws[k] = ws[k].replace(w, `{{c1::${w}}}`); cards.push(ws.join(' ')); });
  return { cards, count: cards.length };
}
export interface Question { prompt: string; options: string[]; answer: number }
export function quiz(pairs: Pair[], choices: number, seed: number, reverse = false): Question[] {
  if (pairs.length < 2) throw new ToolError('A quiz needs at least 2 cards.');
  const n = Math.min(choices, pairs.length), r = rng(seed), a = (p: Pair) => (reverse ? p.front : p.back);
  return pairs.map((p) => {
    const others = pairs.filter((q) => a(q) !== a(p)).map(a), pick = new Set<string>(); let guard = 0;
    while (pick.size < n - 1 && pick.size < new Set(others).size && guard++ < 1000) pick.add(others[Math.floor(r() * others.length)]);
    const opts = [a(p), ...pick]; for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
    return { prompt: reverse ? p.back : p.front, options: opts, answer: opts.indexOf(a(p)) };
  });
}

// ── RSS / podcast ──
export interface Episode { title: string; url: string; bytes: number; type: string; date: string; duration: string; description: string; guid?: string }
export interface Show { title: string; link: string; description: string; language: string; author: string; email?: string; image?: string; category?: string; explicit: boolean }
export const rfc822 = (iso: string) => { const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso + 'T00:00:00Z' : iso); if (isNaN(+d)) throw new ToolError(`“${iso}” is not a date. Use YYYY-MM-DD.`); return d.toUTCString().replace('GMT', '+0000'); };
export function parseDuration(s: string): number { const m = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/.exec(s.trim()); if (m) return +(m[1] ?? 0) * 3600 + +m[2] * 60 + +m[3]; if (/^\d+$/.test(s.trim())) return +s; throw new ToolError(`“${s}” is not a duration. Use HH:MM:SS, MM:SS or seconds.`); }
export function parseEpisodes(text: string): Episode[] {
  return text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l, i) => {
    const p = l.split('|').map((x) => x.trim());
    if (p.length < 6) throw new ToolError(`Episode line ${i + 1}: use “title | audio URL | size in bytes | date | duration | description”.`);
    const url = p[1]; if (!/^https:\/\//i.test(url)) throw new ToolError(`Episode ${i + 1}: the audio address must start with https://`);
    const ext = url.split('?')[0].split('.').pop()?.toLowerCase() ?? '', type = ({ mp3: 'audio/mpeg', m4a: 'audio/x-m4a', mp4: 'video/mp4', aac: 'audio/aac', ogg: 'audio/ogg', wav: 'audio/wav' } as Record<string, string>)[ext];
    if (!type) throw new ToolError(`Episode ${i + 1}: the audio file type “.${ext}” is not one podcast apps accept (use mp3 or m4a).`);
    const bytes = Number(p[2]); if (!Number.isInteger(bytes) || bytes <= 0) throw new ToolError(`Episode ${i + 1}: size must be the file size in bytes (a whole number).`);
    return { title: p[0], url, bytes, type, date: p[3], duration: p[4], description: p.slice(5).join('|').trim() };
  });
}
export function buildFeed(show: Show, eps: Episode[]): string {
  for (const [k, v] of [['title', show.title], ['link', show.link], ['description', show.description], ['author', show.author]] as const) if (!v.trim()) throw new ToolError(`Show ${k} is required.`);
  if (!/^https?:\/\//.test(show.link)) throw new ToolError('The show link must be a full web address.');
  if (!eps.length) throw new ToolError('Add at least one episode.');
  const item = (e: Episode, i: number) => `    <item>\n      <title>${xml(e.title)}</title>\n      <description>${xml(e.description)}</description>\n      <pubDate>${rfc822(e.date)}</pubDate>\n      <enclosure url="${xml(e.url)}" length="${e.bytes}" type="${e.type}"/>\n      <guid isPermaLink="false">${xml(e.guid ?? e.url)}</guid>\n      <itunes:duration>${parseDuration(e.duration)}</itunes:duration>\n      <itunes:episode>${eps.length - i}</itunes:episode>\n      <itunes:explicit>${show.explicit ? 'true' : 'false'}</itunes:explicit>\n    </item>`;
  const sorted = [...eps].sort((a, b) => +new Date(b.date) - +new Date(a.date));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:atom="http://www.w3.org/2005/Atom">\n  <channel>\n    <title>${xml(show.title)}</title>\n    <link>${xml(show.link)}</link>\n    <description>${xml(show.description)}</description>\n    <language>${xml(show.language || 'en')}</language>\n    <itunes:author>${xml(show.author)}</itunes:author>\n${show.email ? `    <itunes:owner><itunes:name>${xml(show.author)}</itunes:name><itunes:email>${xml(show.email)}</itunes:email></itunes:owner>\n` : ''}${show.image ? `    <itunes:image href="${xml(show.image)}"/>\n` : ''}${show.category ? `    <itunes:category text="${xml(show.category)}"/>\n` : ''}    <itunes:explicit>${show.explicit ? 'true' : 'false'}</itunes:explicit>\n${sorted.map(item).join('\n')}\n  </channel>\n</rss>\n`;
}
export function feedWarnings(show: Show, eps: Episode[]): string[] {
  const w: string[] = [];
  if (!show.image) w.push('No cover art: Apple Podcasts requires a square image between 1400 and 3000 pixels.');
  if (!show.email) w.push('No owner email: directories use it to verify you own the show.');
  if (!show.category) w.push('No category: directories require one.');
  if (show.description.length > 4000) w.push('Show description is over 4000 characters.');
  eps.forEach((e, i) => { if (e.title.length > 255) w.push(`Episode ${i + 1} title is over 255 characters.`); });
  return w;
}
export interface FeedItem { title: string; link: string; date: string; summary: string }
export function parseFeed(text: string): { title: string; items: FeedItem[]; kind: string } {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror') || !doc.documentElement) throw new ToolError('That is not valid XML. Paste the whole feed.');
  const root = doc.documentElement.localName, kind = root === 'rss' ? 'RSS 2.0' : root === 'feed' ? 'Atom' : root === 'RDF' ? 'RSS 1.0' : '';
  if (!kind) throw new ToolError('This is XML but not an RSS or Atom feed.');
  const t = (el: Element | null, n: string) => Array.from(el?.children ?? []).find((c) => c.localName === n)?.textContent?.trim() ?? '';
  const chan = kind === 'RSS 2.0' ? doc.querySelector('channel') : doc.documentElement, ents = Array.from(doc.getElementsByTagNameNS('*', kind === 'Atom' ? 'entry' : 'item'));
  return { kind, title: t(chan, 'title'), items: ents.map((e) => ({ title: t(e, 'title'), link: kind === 'Atom' ? (Array.from(e.children).find((c) => c.localName === 'link')?.getAttribute('href') ?? '') : t(e, 'link'), date: t(e, kind === 'Atom' ? 'updated' : 'pubDate') || t(e, 'published') || t(e, 'date'), summary: (t(e, 'description') || t(e, 'summary') || t(e, 'content')).replace(/<[^>]+>/g, '').slice(0, 300) })) };
}

// ── Invoice ──
export interface Line { desc: string; qty: number; price: number; taxRate?: number }
export function parseLines(text: string): Line[] {
  const out = text.split('\n').map((l) => l.trim()).filter(Boolean).map((l, i) => {
    const p = l.split('|').map((x) => x.trim()), qty = Number(p[1]), price = Number(p[2]), tax = p[3] === undefined || p[3] === '' ? undefined : Number(p[3]);
    if (p.length < 3 || !p[0] || !Number.isFinite(qty) || !Number.isFinite(price) || (tax !== undefined && !Number.isFinite(tax))) throw new ToolError(`Line ${i + 1}: use “description | quantity | unit price | tax % (optional)”.`);
    if (qty <= 0) throw new ToolError(`Line ${i + 1}: quantity must be above zero.`);
    return { desc: p[0], qty, price, taxRate: tax };
  });
  if (!out.length) throw new ToolError('Add at least one line item.');
  return out;
}
const c2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export function totals(lines: Line[], defaultTax: number, discountPct: number, taxIncluded: boolean) {
  if (!(discountPct >= 0 && discountPct <= 100)) throw new ToolError('Discount must be between 0 and 100%.');
  const rows = lines.map((l) => { const rate = l.taxRate ?? defaultTax, gross = c2(l.qty * l.price), net0 = taxIncluded ? gross / (1 + rate / 100) : gross, net = c2(net0 * (1 - discountPct / 100)); return { ...l, rate, net, tax: c2(net * (rate / 100)) }; });
  const subtotal = c2(rows.reduce((a, r) => a + r.net, 0)), tax = c2(rows.reduce((a, r) => a + r.tax, 0));
  return { rows, subtotal, tax, total: c2(subtotal + tax), discount: c2(lines.reduce((a, l) => a + (taxIncluded ? c2(l.qty * l.price) / (1 + (l.taxRate ?? defaultTax) / 100) : c2(l.qty * l.price)), 0) - rows.reduce((a, r) => a + (r.net / (1 - discountPct / 100 || 1)), 0) * 0) };
}
export function invoiceHtml(o: { kind: string; number: string; date: string; due: string; from: string; to: string; lines: Line[]; tax: number; discount: number; included: boolean; currency: string; notes: string }): { html: string; total: number } {
  const t = totals(o.lines, o.tax, o.discount, o.included), e = xml, m = (n: number) => `${o.currency}${n.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const html = `<div style="font-family:system-ui,sans-serif;max-width:720px;margin:auto;color:#111;padding:24px"><div style="display:flex;justify-content:space-between"><h1 style="margin:0;text-transform:uppercase;letter-spacing:.06em">${e(o.kind)}</h1><div style="text-align:right">No. ${e(o.number)}<br>Date: ${e(o.date)}${o.due ? `<br>Due: ${e(o.due)}` : ''}</div></div><div style="display:flex;gap:40px;margin:24px 0"><div><b>From</b><br>${e(o.from).replace(/\n/g, '<br>')}</div><div><b>To</b><br>${e(o.to).replace(/\n/g, '<br>')}</div></div><table style="width:100%;border-collapse:collapse"><tr style="background:#f3f4f6;text-align:right"><th style="text-align:left;padding:6px">Description</th><th style="padding:6px">Qty</th><th style="padding:6px">Unit price</th><th style="padding:6px">Tax</th><th style="padding:6px">Amount</th></tr>${t.rows.map((r) => `<tr style="text-align:right;border-bottom:1px solid #e5e7eb"><td style="text-align:left;padding:6px">${e(r.desc)}</td><td style="padding:6px">${r.qty}</td><td style="padding:6px;white-space:nowrap">${m(r.price)}</td><td style="padding:6px;white-space:nowrap">${r.rate}%</td><td style="padding:6px;white-space:nowrap">${m(r.net)}</td></tr>`).join('')}</table><table style="margin:16px 0 0 auto;text-align:right"><tr><td>Subtotal</td><td style="padding-left:24px">${m(t.subtotal)}</td></tr><tr><td>Tax</td><td style="padding-left:24px">${m(t.tax)}</td></tr><tr style="font-weight:700;font-size:18px"><td>Total</td><td style="padding-left:24px">${m(t.total)}</td></tr></table>${o.notes ? `<p style="margin-top:24px;color:#444">${e(o.notes).replace(/\n/g, '<br>')}</p>` : ''}</div>`;
  return { html, total: t.total };
}

// ── Day planner ──
export interface Task { name: string; minutes: number; priority: number; due?: string }
export function parseTasks(text: string): Task[] {
  const out = text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l, i) => {
    const p = l.split('|').map((x) => x.trim()), mins = parseDuration2(p[1] ?? ''), pr = p[2] === undefined || p[2] === '' ? 2 : Number(p[2]);
    if (!p[0] || mins === null) throw new ToolError(`Task ${i + 1}: use “name | length (45m, 1h30m or minutes) | priority 1-3 (1 = highest) | due date (optional)”.`);
    if (![1, 2, 3].includes(pr)) throw new ToolError(`Task ${i + 1}: priority must be 1, 2 or 3.`);
    return { name: p[0], minutes: mins, priority: pr, due: p[3] || undefined };
  });
  if (!out.length) throw new ToolError('Add at least one task.');
  return out;
}
function parseDuration2(s: string): number | null { const t = s.toLowerCase().replace(/\s+/g, ''), m = /^(?:(\d+(?:\.\d+)?)h)?(?:(\d+)m?)?$/.exec(t); if (!m || !t) return null; const v = Math.round(+(m[1] ?? 0) * 60 + +(m[2] ?? 0)); return v > 0 ? v : null; }
export interface Block { start: number; end: number; label: string; kind: 'work' | 'break' }
/** Orders tasks by priority then due date and lays them out with a break after each work session (a longer one after every fourth). */
export function plan(tasks: Task[], startMin: number, work = 25, brk = 5, longBreak = 15): Block[] {
  if (!(work >= 5 && brk >= 0)) throw new ToolError('Work sessions must be at least 5 minutes.');
  const order = [...tasks].sort((a, b) => a.priority - b.priority || (a.due ?? '9999').localeCompare(b.due ?? '9999')), out: Block[] = []; let t = startMin, sessions = 0;
  for (const k of order) {
    let left = k.minutes, part = 1; const parts = Math.ceil(k.minutes / work);
    while (left > 0) { const m = Math.min(work, left); out.push({ start: t, end: t + m, label: parts > 1 ? `${k.name} (${part}/${parts})` : k.name, kind: 'work' }); t += m; left -= m; part++; sessions++; if (left > 0 || k !== order[order.length - 1]) { const b = sessions % 4 === 0 ? longBreak : brk; if (b > 0) { out.push({ start: t, end: t + b, label: b === longBreak && sessions % 4 === 0 ? 'Long break' : 'Break', kind: 'break' }); t += b; } } }
  }
  return out;
}
export const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export function parseClock(s: string): number { const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim()); if (!m || +m[1] > 23 || +m[2] > 59) throw new ToolError('Enter the time as HH:MM, for example 09:00.'); return +m[1] * 60 + +m[2]; }
export function kanban(text: string, columns: string[]): string {
  if (!columns.length) throw new ToolError('Add at least one column.');
  const cols: Record<string, string[]> = Object.fromEntries(columns.map((c) => [c, []]));
  for (const l of text.split('\n').map((x) => x.trim()).filter(Boolean)) { const m = /^(.*?)\s*@\s*(.+)$/.exec(l), col = m ? columns.find((c) => c.toLowerCase() === m[2].toLowerCase()) : columns[0]; if (m && !col) throw new ToolError(`“${m[2]}” is not one of your columns (${columns.join(', ')}).`); cols[col!].push(m ? m[1] : l); }
  return columns.map((c) => `## ${c} (${cols[c].length})\n${cols[c].map((x) => `- [${/done|complete/i.test(c) ? 'x' : ' '}] ${x}`).join('\n') || '_empty_'}`).join('\n\n');
}
