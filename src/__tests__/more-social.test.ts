import { describe, expect, it } from 'vitest';
import { adMetrics, auditCard, breakEvenRoas, buildUtm, calendar, cardTags, checkChapters, checkUsername, engagement, fitImage, fmtTime, growth, parseCard, parseOffset, parseTime, pickWinners, ratioText, shareLink, slotsCsv, slotsIcs, stripTracking, thumbnails, toChat, unixFrom, whatsappLink, youtubeEmbed, youtubeId, youtubeLink, checkUtm } from '../lib/toolkit/more-social';

describe('UTM and tracking', () => {
  it('builds and keeps existing parameters', () => {
    expect(buildUtm('https://example.com/shop?a=1#top', { source: 'Newsletter', medium: 'email', campaign: 'Spring Sale', content: 'Hero Button' })).toBe('https://example.com/shop?a=1&utm_source=newsletter&utm_medium=email&utm_campaign=spring_sale&utm_content=hero_button#top');
    expect(buildUtm('https://example.com', { source: 'X', medium: 'social', campaign: 'c' }, false)).toContain('utm_source=X');
    expect(() => buildUtm('example.com', { source: 'a', medium: 'b', campaign: 'c' })).toThrow(/full web address/);
    expect(() => buildUtm('https://example.com', { source: '', medium: 'b', campaign: 'c' })).toThrow(/source is required/);
    expect(() => buildUtm('ftp://example.com', { source: 'a', medium: 'b', campaign: 'c' })).toThrow(/Only http/);
  });
  it('strips tracking but keeps real parameters', () => {
    const r = stripTracking('See https://example.com/p?id=7&utm_source=x&fbclid=abc and https://youtu.be/dQw4w9WgXcQ?si=zzz&t=30 done.');
    expect(r.text).toBe('See https://example.com/p?id=7 and https://youtu.be/dQw4w9WgXcQ?t=30 done.');
    expect(r.removed).toBe(3);
    expect(stripTracking('https://example.com/?utm_medium=a').text).toBe('https://example.com/');
    expect(stripTracking('no links').removed).toBe(0);
  });
  it('audits links', () => {
    expect(checkUtm('https://e.com/?utm_source=A&utm_medium=b')).toEqual(['Missing utm_campaign.', expect.stringContaining('has capitals')]);
    expect(checkUtm('https://e.com/?utm_source=a&utm_medium=b&utm_campaign=c')).toEqual([]);
  });
});
describe('share links, WhatsApp and Discord', () => {
  it('encodes share links', () => {
    expect(shareLink('x', 'https://e.com/a b', 'Hi & bye')).toBe('https://twitter.com/intent/tweet?text=Hi%20%26%20bye&url=https%3A%2F%2Fe.com%2Fa%2520b'); // the address itself contains %20
    expect(shareLink('whatsapp', 'https://e.com', 'Look')).toBe('https://wa.me/?text=Look%20https%3A%2F%2Fe.com%2F');
    expect(shareLink('facebook', 'https://e.com')).toContain('sharer.php?u=https%3A%2F%2Fe.com%2F');
    expect(shareLink('email', 'https://e.com', 'Subj')).toBe('mailto:?subject=Subj&body=https%3A%2F%2Fe.com%2F');
    expect(() => shareLink('pinterest', 'https://e.com')).toThrow(/image address/);
    expect(shareLink('pinterest', 'https://e.com', 'd', 'https://e.com/i.png')).toContain('media=https%3A%2F%2Fe.com%2Fi.png');
  });
  it('builds click-to-chat links', () => {
    expect(whatsappLink('+61 412 345 678', 'Hi there')).toBe('https://wa.me/61412345678?text=Hi%20there');
    expect(() => whatsappLink('0412 345 678')).toThrow(/leading 0/);
    expect(() => whatsappLink('12')).toThrow(/7–15 digits/);
  });
  it('computes Discord timestamps', () => {
    expect(unixFrom('2024-01-01 00:00', 0)).toBe(1704067200);
    expect(unixFrom('2024-01-01 10:00', 600)).toBe(1704067200);
    expect(unixFrom('2024-03-14 18:30:15', parseOffset('-05:00'))).toBe(Date.UTC(2024, 2, 14, 23, 30, 15) / 1000);
    expect(parseOffset('UTC')).toBe(0);
    expect(parseOffset('+5:30')).toBe(330);
    expect(() => unixFrom('2024-02-30 10:00', 0)).toThrow(/does not exist/);
    expect(() => unixFrom('tomorrow', 0)).toThrow(/YYYY-MM-DD/);
    expect(() => parseOffset('Sydney')).toThrow(/offset/);
  });
});
describe('YouTube', () => {
  it('extracts IDs from every link shape', () => {
    for (const u of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10', 'https://youtu.be/dQw4w9WgXcQ?si=a', 'https://m.youtube.com/shorts/dQw4w9WgXcQ', 'https://www.youtube.com/embed/dQw4w9WgXcQ', 'https://music.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube.com/live/dQw4w9WgXcQ', 'dQw4w9WgXcQ']) expect(youtubeId(u)).toBe('dQw4w9WgXcQ');
    expect(() => youtubeId('https://example.com/watch?v=dQw4w9WgXcQ')).toThrow(/Could not find/);
    expect(() => youtubeId('https://youtube.com/watch?v=short')).toThrow(/Could not find/);
    expect(thumbnails('dQw4w9WgXcQ')[0].url).toBe('https://img.youtube.com/vi/dQw4w9WgXcQ/maxresdefault.jpg');
  });
  it('handles times, links and embeds', () => {
    expect(parseTime('1:02:03')).toBe(3723);
    expect(parseTime('2:30')).toBe(150);
    expect(parseTime('90')).toBe(90);
    expect(parseTime('1h2m3s')).toBe(3723);
    expect(parseTime('5m')).toBe(300);
    expect(() => parseTime('soon')).toThrow(/not a time/);
    expect(() => parseTime('1:75')).toThrow(/not a valid time/);
    expect(fmtTime(3723)).toBe('1:02:03');
    expect(fmtTime(150)).toBe('2:30');
    expect(youtubeLink('abc', 0)).toBe('https://youtu.be/abc');
    expect(youtubeLink('abc', 75)).toBe('https://youtu.be/abc?t=75');
    expect(youtubeEmbed('abc', 5, true)).toContain('youtube-nocookie.com/embed/abc?start=5');
  });
  it('validates chapters', () => {
    expect(checkChapters('0:00 Intro\n1:00 Setup\n5:30 Demo').ok).toBe(true);
    expect(checkChapters('0:05 Intro\n1:00 Setup\n5:30 Demo').problems[0]).toContain('0:00');
    expect(checkChapters('0:00 A\n0:05 B\n1:00 C').problems.join()).toContain('shorter than 10 seconds');
    expect(checkChapters('0:00 A\n1:00 B').problems.join()).toContain('at least 3');
    expect(checkChapters('hello').problems[0]).toContain('does not start with a time');
  });
});
describe('Open Graph cards', () => {
  const card = { title: 'My <Post>', description: 'A short summary that is long enough to read well on a card.', url: 'https://e.com/p', image: 'https://e.com/i.png', siteName: 'E', twitterSite: 'e' };
  it('builds escaped tags and parses them back', () => {
    const html = cardTags(card);
    expect(html).toContain('<meta property="og:title" content="My &lt;Post&gt;">');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(html).toContain('content="@e"');
    expect(cardTags({ ...card, image: '' })).toContain('content="summary"');
    const back = parseCard(html);
    expect(back['og:title']).toBe('My <Post>');
    expect(back['og:image']).toBe('https://e.com/i.png');
    expect(back.title).toBe('My <Post>');
    expect(() => cardTags({ ...card, title: ' ' })).toThrow(/Enter a title/);
    expect(() => cardTags({ ...card, url: 'nope' })).toThrow(/full web address/);
  });
  it('audits the tags', () => {
    expect(auditCard({}).filter((f) => f.level === 'high')).toHaveLength(4);
    expect(auditCard({ 'og:title': 'x'.repeat(70), 'og:description': 'short', 'og:url': 'https://e', 'og:image': 'http://e/i.png' }).map((f) => f.text).join('|')).toMatch(/70 characters.*only 5.*https/s);
    expect(auditCard({ 'og:title': 'T', 'og:description': 'd'.repeat(100), 'og:url': 'https://e', 'og:image': 'https://e/i.png', 'og:image:alt': 'a', 'twitter:card': 'summary' })[0].level).toBe('ok');
  });
});
describe('image sizes', () => {
  it('works out crops and upscaling', () => {
    const f = fitImage(4000, 3000, 1080, 1080);
    expect(f.cropAxis).toBe('left and right');
    expect(f.cropPct).toBeCloseTo(25, 6);
    expect(f.upscaled).toBe(false);
    expect(fitImage(1080, 1080, 1080, 1080)).toMatchObject({ exact: true, cropPct: 0 });
    expect(fitImage(500, 500, 1080, 1920)).toMatchObject({ upscaled: true, cropAxis: 'left and right' });
    expect(fitImage(1000, 2000, 1000, 1000).cropAxis).toBe('top and bottom');
    expect(ratioText(1080, 1350)).toBe('4:5');
    expect(ratioText(1920, 1080)).toBe('16:9');
    expect(() => fitImage(0, 1, 1, 1)).toThrow(/above zero/);
  });
});
describe('analytics', () => {
  it('computes rates', () => {
    expect(engagement(250, 10000, 'your followers')).toBe(2.5);
    expect(() => engagement(1, 0, 'your followers')).toThrow(/above zero/);
    const a = adMetrics({ impressions: 100000, clicks: 2000, spend: 500, conversions: 50, revenue: 2500 });
    expect(a).toMatchObject({ ctr: 2, cpm: 5, cpc: 0.25, cvr: 2.5, cpa: 10, roas: 5, roi: 400, aov: 50 });
    expect(adMetrics({ spend: 100, clicks: 50 })).toEqual({ cpc: 2 });
    expect(() => adMetrics({ impressions: 10, clicks: 20 })).toThrow(/more than impressions/);
    expect(breakEvenRoas(25)).toBe(4);
    expect(() => breakEvenRoas(0)).toThrow(/between 0 and 100/);
  });
  it('projects growth', () => {
    const g = growth(1000, 10, 3, 2000);
    expect(g.series[3]).toBeCloseTo(1331, 9);
    expect(g.reach).toBe(8);
    expect(growth(1000, 0, 5).end).toBe(1000);
    expect(() => growth(1000, 0, 5, 2000)).toThrow(/above zero/);
  });
});
describe('usernames', () => {
  const bad = (name: string, key: string) => checkUsername(name, [key])[0].problems;
  it('applies each platform’s rules', () => {
    expect(bad('good_name.1', 'instagram')).toEqual([]);
    expect(bad('bad..name', 'instagram')).toEqual(['no two periods in a row']);
    expect(bad('name.', 'tiktok')).toEqual(['cannot end with a period']);
    expect(bad('abc', 'x')).toEqual(['must be 4–15 characters']);
    expect(bad('my-user', 'x')).toEqual(['only letters, numbers and underscores']);
    expect(bad('-bad-', 'github')).toEqual(['cannot start or end with a hyphen']);
    expect(bad('Caps', 'discord')).toEqual(['only lowercase letters, numbers, underscores and periods']);
    expect(bad('alice.bsky.social', 'bluesky')).toEqual([]);
    expect(bad('alice', 'bluesky')[0]).toContain('domain-style');
    expect(bad('_abc', 'twitch')).toEqual(['cannot start with an underscore']);
    expect(checkUsername('@fine_name').length).toBe(10);
    expect(() => checkUsername(' ')).toThrow(/Enter a username/);
  });
});
describe('calendar', () => {
  it('lays out posts and exports', () => {
    const s = calendar('2026-03-02', 2, ['Mon', 'Wed'], '9:30', ['X', 'LinkedIn'], ['Tip', 'Story', 'Promo']);
    expect(s).toHaveLength(8);
    expect(s[0]).toEqual({ date: '2026-03-02', time: '09:30', platform: 'X', theme: 'Tip' });
    expect(s[2]).toEqual({ date: '2026-03-04', time: '09:30', platform: 'X', theme: 'Story' });
    expect(s[7].date).toBe('2026-03-11');
    expect(slotsCsv(s).split('\n')).toHaveLength(9);
    expect(slotsCsv([{ date: 'd', time: 't', platform: 'p', theme: 'a, "b"' }])).toContain('"a, ""b"""');
    const ics = slotsIcs(s.slice(0, 1));
    expect(ics).toContain('DTSTART:20260302T093000');
    expect(ics).toContain('DTEND:20260302T103000');
    expect(ics).toContain('SUMMARY:Post on X: Tip');
    expect(() => calendar('2026-03-02', 1, ['Funday'], '9:00', ['X'], [])).toThrow(/Days must be/);
    expect(() => calendar('x', 1, ['Mon'], '9:00', ['X'], [])).toThrow(/YYYY-MM-DD/);
    expect(() => calendar('2026-03-02', 1, ['Mon'], '9:00', [], [])).toThrow(/platform/);
  });
});
describe('giveaway', () => {
  const list = 'alice\n@Bob\nCarol\nalice\ndave\nerin\nfrank\n';
  it('is repeatable, de-duplicated and independent of entry order', () => {
    const a = pickWinners(list, 'seed-1', 2, 1), b = pickWinners(list.split('\n').reverse().join('\n'), 'seed-1', 2, 1);
    expect(a.winners).toEqual(b.winners);
    expect(a.fingerprint).toBe(b.fingerprint);
    expect(a.unique).toBe(6);
    expect(a.duplicates).toBe(1);
    expect(new Set([...a.winners, ...a.backups]).size).toBe(3);
    expect(pickWinners(list, 'seed-2', 2, 1).winners).not.toEqual(a.winners);
    expect(() => pickWinners(list, '', 1, 0)).toThrow(/seed/);
    expect(() => pickWinners(list, 's', 5, 5)).toThrow(/only 6 unique/);
    expect(() => pickWinners('', 's', 1, 0)).toThrow(/Paste the entries/);
  });
  it('picks fairly across many seeds', () => {
    const counts: Record<string, number> = {}, names = 'a\nb\nc\nd';
    for (let i = 0; i < 4000; i++) { const w = pickWinners(names, 'k' + i, 1, 0).winners[0]; counts[w] = (counts[w] ?? 0) + 1; }
    Object.values(counts).forEach((n) => { expect(n).toBeGreaterThan(850); expect(n).toBeLessThan(1150); });
  });
});
describe('chat formatting', () => {
  const md = '# Title\nSome **bold**, *italic*, ~~gone~~ and `code`.\n- item one\n[Docs](https://e.com/a_b)';
  it('converts to WhatsApp and Slack', () => {
    expect(toChat(md, 'whatsapp')).toBe('*Title*\nSome *bold*, _italic_, ~gone~ and `code`.\n• item one\nDocs (https://e.com/a_b)');
    expect(toChat(md, 'slack')).toBe('*Title*\nSome *bold*, _italic_, ~gone~ and `code`.\n• item one\n<https://e.com/a_b|Docs>');
  });
  it('escapes Telegram MarkdownV2', () => {
    expect(toChat('Hello. **Bold!** and (x) 1+1=2', 'telegram')).toBe('Hello\\. *Bold\\!* and \\(x\\) 1\\+1\\=2');
    expect(toChat('[a](https://e.com/x_(y))', 'telegram')).toBe('[a](https://e.com/x_(y\\))');
    expect(toChat('- item', 'telegram')).toBe('\\- item');
    expect(toChat('`a\\b`', 'telegram')).toBe('`a\\\\b`');
  });
  it('keeps Discord markdown and handles code fences', () => {
    expect(toChat('# H\n**b** *i* ~~s~~ [t](https://e.com)', 'discord')).toBe('# H\n**b** *i* ~~s~~ t (<https://e.com>)');
    expect(toChat('```js\n**not bold**\n```', 'whatsapp')).toBe('```\n**not bold**\n```');
    expect(toChat('snake_case_word stays', 'whatsapp')).toBe('snake_case_word stays');
  });
});
