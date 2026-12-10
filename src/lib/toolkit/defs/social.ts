import { consumer as c, sel, num, chk, ToolError } from '../define';
import type { ToolDef } from '../types';
import { lines } from '../text-core';

const SO = 'social' as const;
const L = { live: true } as const;
const LIMITS: Record<string, [string, number]> = { x: ['X / Twitter', 280], threads: ['Threads', 500], bluesky: ['Bluesky', 300], mastodon: ['Mastodon', 500], linkedin: ['LinkedIn post', 3000], instagram: ['Instagram caption', 2200], facebook: ['Facebook post', 63206], tiktok: ['TikTok caption', 2200], youtube: ['YouTube title', 100], ytdesc: ['YouTube description', 5000], pinterest: ['Pinterest pin', 500], reddit: ['Reddit title', 300] };
/** X counts every URL as 23 chars and most emoji as 2. */
const weighted = (s: string, urls23: boolean) => { let t = s; if (urls23) t = t.replace(/https?:\/\/\S+/g, 'x'.repeat(23)); return [...t].reduce((n, ch) => n + ((ch.codePointAt(0) ?? 0) > 0x2fff ? 2 : 1), 0); };

const counter = c(SO, {
  id: 'social-character-counter', name: 'Social Character Counter', icon: 'count', ...L, example: 'Launching our new tool today! 🚀 Try it free at https://example.com/launch #launch #buildinpublic',
  description: 'See how your post fits every platform’s limit — with X’s URL and emoji counting rules.',
  run: s => {
    const len = [...s].length, rows = Object.entries(LIMITS).map(([k, [n, max]]) => { const l = k === 'x' || k === 'bluesky' || k === 'threads' ? (k === 'x' ? weighted(s, true) : len) : len; return `${n.padEnd(20)} ${String(l).padStart(5)} / ${max}  ${l <= max ? `${max - l} left` : `✗ over by ${l - max}`}`; });
    return { text: rows.join('\n'), stats: [['Characters', String(len)], ['Words', String((s.match(/\S+/g) ?? []).length)], ['Hashtags', String((s.match(/#[\p{L}\p{N}_]+/gu) ?? []).length)], ['Mentions', String((s.match(/@\w+/g) ?? []).length)], ['Links', String((s.match(/https?:\/\/\S+/g) ?? []).length)]] };
  },
});

function splitThread(text: string, max: number, numbering: string, prefer: string): string[] {
  const clean = text.replace(/\r\n?/g, '\n').trim(); if (!clean) throw new ToolError('Paste the text you want to split.');
  const tag = (i: number, n: number) => numbering === 'none' ? '' : numbering === 'slash' ? ` ${i}/${n}` : numbering === 'paren' ? ` (${i}/${n})` : numbering === 'emoji' ? ` 🧵${i}/${n}` : '';
  const budget = (n: number) => max - [...tag(n, n)].length - (n > 1 ? 0 : 0);
  const pieces = (limit: number): string[] => {
    const out: string[] = []; let cur = '';
    const units = prefer === 'paragraph' ? clean.split(/\n{2,}/) : prefer === 'sentence' ? clean.split(/(?<=[.!?])\s+/) : clean.split(/(\s+)/);
    const glue = prefer === 'paragraph' ? '\n\n' : prefer === 'sentence' ? ' ' : '';
    for (let u of units) {
      if (!u) continue;
      while ([...u].length > limit) { const cut = u.slice(0, limit).lastIndexOf(' '); const k = cut > limit * 0.5 ? cut : limit; if (cur) { out.push(cur.trim()); cur = ''; } out.push(u.slice(0, k).trim()); u = u.slice(k).trim(); }
      const next = cur ? cur + glue + u : u;
      if ([...next].length > limit) { out.push(cur.trim()); cur = u; } else cur = next;
    }
    if (cur.trim()) out.push(cur.trim()); return out.filter(Boolean);
  };
  let n = pieces(max).length; for (let i = 0; i < 4; i++) { const p = pieces(budget(n)); if (p.length === n) break; n = p.length; }
  const parts = pieces(budget(n)); return parts.map((p, i) => p + tag(i + 1, parts.length));
}
const thread = c(SO, {
  id: 'thread-splitter', name: 'Thread Splitter', icon: 'share', ...L, example: 'Most people start a side project and stop within a month. Here is what finally worked for me after five failed attempts. First, I stopped planning and shipped something ugly in a weekend.\n\nSecond, I told one friend what I was building and when it would be done. Having someone to answer to changed everything.\n\nThird, I made the goal tiny: one user, not one thousand. When the first person said thanks, I was hooked.',
  description: 'Split a long post into numbered thread posts that each fit the limit, breaking on paragraphs, sentences or words.',
  options: [sel('platform', 'Platform', Object.entries(LIMITS).filter(([k]) => ['x', 'threads', 'bluesky', 'mastodon', 'linkedin'].includes(k)).map(([k, [n, m]]) => [k, `${n} (${m})`] as [string, string])), sel('numbering', 'Numbering', [['slash', '1/5'], ['paren', '(1/5)'], ['emoji', '🧵1/5'], ['none', 'None']]), sel('prefer', 'Break on', [['sentence', 'Sentences'], ['paragraph', 'Paragraphs'], ['word', 'Words']])],
  run: (s, o) => { const max = LIMITS[String(o.platform)][1], parts = splitThread(s, max, String(o.numbering), String(o.prefer)); const w = (p: string) => (o.platform === 'x' ? weighted(p, true) : [...p].length); return { text: parts.map((p, i) => `${p}`).join('\n\n———\n\n'), stats: [['Posts', String(parts.length)], ['Longest', `${Math.max(...parts.map(w))} / ${max}`], ['Total characters', String([...s].length)]] }; },
});
const caption = c(SO, {
  id: 'caption-formatter', name: 'Caption & Line Break Formatter', icon: 'lorem', ...L, example: 'New menu is live!\nTry the seasonal special.\nOpen daily 8–5.\n#coffee #cafe',
  description: 'Format captions for Instagram, TikTok and LinkedIn: keep line breaks with invisible spacers, bullet lines, move hashtags to the bottom, or escape / join line breaks.',
  options: [sel('mode', 'Style', [['spacers', 'Keep blank lines (invisible spacer)'], ['dots', 'Blank lines with a dot'], ['bullets', 'Turn lines into bullets'], ['escape', 'Escape line breaks as \\n (JSON/code)'], ['unescape', 'Convert \\n back to line breaks'], ['single', 'Join into one line'], ['double', 'Double-space every line']]), chk('hashtagsBottom', 'Move hashtags to the bottom'), num('dotsBefore', 'Blank lines before hashtags', 3, 0, 8)],
  run: (s, o) => {
    if (o.mode === 'escape') return s.replace(/\r\n?/g, '\n').replace(/\n/g, '\\n');
    if (o.mode === 'unescape') return s.replace(/\\n/g, '\n');
    if (o.mode === 'single') return s.replace(/\s*\r?\n\s*/g, ' ').trim();
    if (o.mode === 'double') return s.replace(/\r\n?/g, '\n').split('\n').join('\n\n');
    let body = s.replace(/\r\n?/g, '\n').trim(); let tags: string[] = [];
    if (o.hashtagsBottom) { tags = [...new Set(body.match(/#[\p{L}\p{N}_]+/gu) ?? [])]; body = body.replace(/#[\p{L}\p{N}_]+/gu, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); }
    const sp = o.mode === 'dots' ? '.' : '⠀'; let out = o.mode === 'bullets' ? lines(body).filter(l => l.trim()).map(l => '• ' + l.replace(/^[-•*]\s*/, '')).join('\n') : lines(body).map(l => (l.trim() ? l : sp)).join('\n');
    if (tags.length) out += '\n' + Array.from({ length: N(o.dotsBefore) }, () => sp).join('\n') + '\n' + tags.join(' ');
    return { text: out, stats: [['Characters', String([...out].length)], ['Hashtags', String((out.match(/#[\p{L}\p{N}_]+/gu) ?? []).length)]] };
  },
});
const N = (v: unknown) => Number(v);
const hashtags = c(SO, { id: 'hashtag-formatter', name: 'Hashtag Formatter', icon: 'hash', ...L, example: 'summer sale\nBuild in Public\nsmall business tips\nAI', description: 'Turn words and phrases into clean hashtags (CamelCase, lowercase, deduped).', options: [sel('style', 'Style', [['pascal', 'PascalCase (#BuildInPublic) — easiest for screen readers'], ['camel', 'camelCase (#buildInPublic)'], ['lower', 'lowercase (#buildinpublic)']]), sel('sep', 'Output', [['space', 'One line'], ['newline', 'One per line']]), chk('unique', 'Remove duplicates', true), num('max', 'Max hashtags', 30, 1, 100)], run: (s, o) => { let tags = s.split(/[\n,]+/).map(x => x.trim().replace(/^#+/, '')).filter(Boolean).map(x => { const w = x.split(/[^\p{L}\p{N}]+/u).filter(Boolean); const t = o.style === 'lower' ? w.join('').toLowerCase() : w.map((p, i) => { const acronym = p.length > 1 && p === p.toUpperCase() && /\p{Lu}/u.test(p); return acronym ? p : o.style === 'camel' && i === 0 ? p[0].toLowerCase() + p.slice(1) : p[0].toUpperCase() + p.slice(1); }).join(''); return t ? '#' + t : ''; }).filter(Boolean); if (o.unique) tags = [...new Map(tags.map(t => [t.toLowerCase(), t])).values()]; tags = tags.slice(0, N(o.max)); return { text: tags.join(o.sep === 'space' ? ' ' : '\n'), stats: [['Hashtags', String(tags.length)], ['Characters', String(tags.join(' ').length)]] }; } });

export const socialTools: ToolDef[] = [counter, thread, caption, hashtags];
