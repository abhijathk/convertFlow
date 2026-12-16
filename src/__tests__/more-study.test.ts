import { describe, expect, it } from 'vitest';
import { LEITNER, ankiTsv, buildFeed, cloze, feedWarnings, hhmm, invoiceHtml, kanban, newCard, parseClock, parseDeck, parseDuration, parseEpisodes, parseFeed, parseLines, parseTasks, plan, quiz, quizletText, rfc822, sm2, sm2Schedule, totals } from '../lib/toolkit/more-study';

describe('SM-2', () => {
  it('follows the published algorithm', () => {
    let c = sm2(newCard(), 5);
    expect(c).toMatchObject({ interval: 1, repetitions: 1 });
    expect(c.ease).toBeCloseTo(2.6, 12);
    c = sm2(c, 5);
    expect(c).toMatchObject({ interval: 6, repetitions: 2 });
    c = sm2(c, 5);
    expect(c.interval).toBe(Math.round(6 * 2.7)); // uses the ease from before this review
    expect(sm2(newCard(), 4).ease).toBeCloseTo(2.5, 12);
    expect(sm2(newCard(), 3).ease).toBeCloseTo(2.36, 12);
    expect(sm2({ interval: 20, repetitions: 5, ease: 2.5 }, 2)).toMatchObject({ interval: 1, repetitions: 0 });
    expect(sm2({ interval: 1, repetitions: 0, ease: 1.35 }, 0).ease).toBe(1.3);
    expect(() => sm2(newCard(), 6)).toThrow(/0 \(forgot/);
  });
  it('lays out a review schedule', () => {
    const s = sm2Schedule([5, 5, 5, 2, 4]);
    expect(s.map((r) => r.interval)).toEqual([1, 6, 16, 1, 1]);
    expect(s.map((r) => r.day)).toEqual([0, 1, 7, 23, 24]);
    expect(LEITNER).toEqual([1, 2, 4, 8, 16]);
  });
});
describe('decks', () => {
  it('parses several separators', () => {
    expect(parseDeck('cat: a pet\ndog - another pet\nbird;flies\nfish\ta swimmer\nx :: y: z')).toEqual([{ front: 'cat', back: 'a pet' }, { front: 'dog', back: 'another pet' }, { front: 'bird', back: 'flies' }, { front: 'fish', back: 'a swimmer' }, { front: 'x', back: 'y: z' }]);
    expect(() => parseDeck('just words')).toThrow(/Line 1/);
    expect(() => parseDeck('')).toThrow(/at least one card/);
  });
  it('exports', () => {
    const d = [{ front: 'a\tb', back: 'line1\nline2' }];
    expect(ankiTsv(d, 'unit 1')).toBe('#separator:tab\n#html:true\n#tags column:3\na b\tline1<br>line2\tunit_1');
    expect(quizletText(d)).toBe('a b\tline1 line2');
  });
  it('makes cloze deletions on the longest meaningful word', () => {
    const r = cloze('Photosynthesis happens in the chloroplast. Plants absorb carbon dioxide.');
    expect(r.cards[0]).toBe('{{c1::Photosynthesis}} happens in the chloroplast.');
    expect(r.cards[1]).toBe('Plants absorb carbon {{c1::dioxide}}.');
    expect(cloze('One. Two. Three words here.', 2).count).toBe(1);
    expect(() => cloze('  ')).toThrow(/Paste some text/);
  });
  it('builds quizzes with the right answer included once', () => {
    const d = [{ front: 'A', back: '1' }, { front: 'B', back: '2' }, { front: 'C', back: '3' }, { front: 'D', back: '4' }, { front: 'E', back: '5' }];
    const q = quiz(d, 4, 1);
    q.forEach((x, i) => { expect(x.options).toHaveLength(4); expect(new Set(x.options).size).toBe(4); expect(x.options[x.answer]).toBe(d[i].back); });
    expect(quiz(d, 4, 1)).toEqual(q);
    expect(quiz(d.slice(0, 2), 4, 1)[0].options).toHaveLength(2);
    expect(quiz(d, 3, 1, true)[0].options[quiz(d, 3, 1, true)[0].answer]).toBe('A');
    expect(() => quiz([d[0]], 4, 1)).toThrow(/at least 2/);
  });
});
describe('podcast feed', () => {
  const show = { title: 'My Show', link: 'https://e.com', description: 'About & more', language: 'en', author: 'Ann', email: 'a@e.com', image: 'https://e.com/c.jpg', category: 'Technology', explicit: false };
  const eps = parseEpisodes('# comment\nPilot | https://e.com/1.mp3 | 1234567 | 2026-01-05 | 12:30 | First <episode>\nTwo | https://e.com/2.m4a | 999 | 2026-01-12 | 1:02:03 | Second | with pipe');
  it('builds a valid, parseable feed', () => {
    const xml = buildFeed(show, eps);
    expect(xml).toContain('<enclosure url="https://e.com/1.mp3" length="1234567" type="audio/mpeg"/>');
    expect(xml).toContain('<itunes:duration>750</itunes:duration>');
    expect(xml).toContain('<itunes:duration>3723</itunes:duration>');
    expect(xml).toContain('<description>About &amp; more</description>');
    expect(xml).toContain('First &lt;episode&gt;');
    expect(xml.indexOf('<title>Two')).toBeLessThan(xml.indexOf('<title>Pilot'));
    const back = parseFeed(xml);
    expect(back.kind).toBe('RSS 2.0');
    expect(back.title).toBe('My Show');
    expect(back.items.map((i) => i.title)).toEqual(['Two', 'Pilot']);
    expect(back.items[1].summary).toBe('First '); // markup in descriptions is stripped for the preview
    expect(feedWarnings({ ...show, image: '', email: '', category: '' }, eps)).toHaveLength(3);
    expect(feedWarnings(show, eps)).toEqual([]);
  });
  it('validates input', () => {
    expect(rfc822('2026-01-05')).toBe('Mon, 05 Jan 2026 00:00:00 +0000');
    expect(parseDuration('90')).toBe(90);
    expect(() => parseDuration('x')).toThrow(/not a duration/);
    expect(() => rfc822('soon')).toThrow(/not a date/);
    expect(() => parseEpisodes('t | http://e.com/a.mp3 | 1 | 2026-01-01 | 1:00 | d')).toThrow(/https/);
    expect(() => parseEpisodes('t | https://e.com/a.txt | 1 | 2026-01-01 | 1:00 | d')).toThrow(/mp3 or m4a/);
    expect(() => parseEpisodes('t | https://e.com/a.mp3 | big | 2026-01-01 | 1:00 | d')).toThrow(/bytes/);
    expect(() => parseEpisodes('t | u')).toThrow(/title \| audio URL/);
    expect(() => buildFeed({ ...show, title: '' }, eps)).toThrow(/title is required/);
    expect(() => parseFeed('<a>')).toThrow(/valid XML/);
    expect(() => parseFeed('<html><body/></html>')).toThrow(/not an RSS or Atom/);
  });
  it('reads Atom feeds', () => {
    const f = parseFeed('<feed xmlns="http://www.w3.org/2005/Atom"><title>Blog</title><entry><title>Hi</title><link href="https://e.com/hi"/><updated>2026-01-01T00:00:00Z</updated><summary>Short</summary></entry></feed>');
    expect(f).toMatchObject({ kind: 'Atom', title: 'Blog', items: [{ title: 'Hi', link: 'https://e.com/hi', summary: 'Short' }] });
  });
});
describe('invoice', () => {
  it('adds up to the cent', () => {
    const t = totals(parseLines('Design | 10 | 99.99 | 10\nHosting | 1 | 20.50'), 20, 0, false);
    expect(t.rows[0]).toMatchObject({ net: 999.9, tax: 99.99 });
    expect(t.rows[1]).toMatchObject({ net: 20.5, tax: 4.1 });
    expect(t.subtotal).toBe(1020.4);
    expect(t.tax).toBe(104.09);
    expect(t.total).toBe(1124.49);
  });
  it('handles discounts and tax-inclusive prices', () => {
    expect(totals(parseLines('Item | 2 | 50'), 10, 10, false)).toMatchObject({ subtotal: 90, tax: 9, total: 99 });
    expect(totals(parseLines('Item | 1 | 110'), 10, 0, true)).toMatchObject({ subtotal: 100, tax: 10, total: 110 });
    expect(() => totals(parseLines('x | 1 | 1'), 0, 120, false)).toThrow(/between 0 and 100/);
    expect(() => parseLines('Item | 0 | 5')).toThrow(/above zero/);
    expect(() => parseLines('Item | two | 5')).toThrow(/Line 1/);
    const html = invoiceHtml({ kind: 'Invoice', number: 'INV-1', date: '2026-01-01', due: '2026-01-31', from: 'Me <Co>', to: 'You', lines: parseLines('Work | 1 | 100'), tax: 10, discount: 0, included: false, currency: '$', notes: '' });
    expect(html.total).toBe(110);
    expect(html.html).toContain('$110.00');
    expect(html.html).toContain('Me &lt;Co&gt;');
  });
});
describe('planner', () => {
  it('orders by priority and inserts breaks', () => {
    const tasks = parseTasks('Email | 25m | 3\nReport | 1h | 1 | 2026-02-01\nCall | 25 | 2');
    expect(tasks[1]).toMatchObject({ minutes: 60, priority: 1 });
    const p = plan(tasks, 540);
    expect(p.filter((b) => b.kind === 'work').map((b) => b.label)).toEqual(['Report (1/3)', 'Report (2/3)', 'Report (3/3)', 'Call', 'Email']);
    expect(p[0]).toMatchObject({ start: 540, end: 565 });
    expect(p[1]).toMatchObject({ kind: 'break', start: 565, end: 570 });
    expect(p.find((b) => b.label === 'Long break')!.start).toBe(640);
    expect(p[p.length - 1].kind).toBe('work');
    expect(hhmm(p[p.length - 1].end)).toBe('11:20');
    expect(parseClock('9:05')).toBe(545);
    expect(() => parseClock('25:00')).toThrow(/HH:MM/);
    expect(() => parseTasks('Task | soon')).toThrow(/length/);
    expect(() => parseTasks('Task | 30 | 5')).toThrow(/priority/);
  });
  it('lays out a kanban board', () => {
    const k = kanban('Write spec\nBuild @ Doing\nShip it @ done', ['To do', 'Doing', 'Done']);
    expect(k).toBe('## To do (1)\n- [ ] Write spec\n\n## Doing (1)\n- [ ] Build\n\n## Done (1)\n- [x] Ship it');
    expect(() => kanban('a @ nowhere', ['To do'])).toThrow(/not one of your columns/);
  });
});
