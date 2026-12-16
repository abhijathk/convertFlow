import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { SHEETS, backColumn, bannerPages, bookmarkPages, buildNet, certificatePage, coneNet, cuboidNet, cylinderNet, flashPages, labelCells, labelPages, netPage, prismNet, protractorPage, protractorTicks, pyramidNet, rulerPage, rulerTicks, shiftPath, signPage, sheetById, tentCards, ticketNumbers, ticketPages } from '../lib/toolkit/print-sheets';
import { textWidth } from '../lib/toolkit/print-text';
import { pagesToPdf } from '../lib/toolkit/print-pdf';
import type { Page, Prim } from '../lib/toolkit/print-core';

const texts = (p: Page) => p.prims.filter((q): q is Extract<Prim, { t: 'text' }> => q.t === 'text');
const len = (e: number[]) => Math.hypot(e[2] - e[0], e[3] - e[1]);
describe('label sheets', () => {
  it('every template fills its paper exactly as the manufacturer’s layout does', () => {
    for (const s of SHEETS) {
      const cells = labelCells(s);
      expect(cells).toHaveLength(s.cols * s.rows);
      const W = s.paper === 'a4' ? 210 : 215.9, H = s.paper === 'a4' ? 297 : 279.4;
      cells.forEach(([x, y, w, h]) => { expect(x).toBeGreaterThanOrEqual(-1e-9); expect(y).toBeGreaterThanOrEqual(-1e-9); expect(x + w).toBeLessThanOrEqual(W + 1e-9); expect(y + h).toBeLessThanOrEqual(H + 1e-9); });
    }
    const c = labelCells(sheetById('avery5160')!);
    expect(c[0][0]).toBeCloseTo(4.7625, 3);
    expect(c[0][1]).toBeCloseTo(12.7, 3);
    expect(c[1][0] - c[0][0]).toBeCloseTo(69.85, 3);
    expect(c[3][1] - c[0][1]).toBeCloseTo(25.4, 3);
    const l = labelCells(sheetById('l7160')!);
    expect(l[0][0]).toBeCloseTo(7.25, 2);
    expect(l[0][1]).toBeCloseTo(15.15, 2);
  });
  it('lays out labels, copies and skipped slots', () => {
    const sheet = sheetById('avery5160')!, base = { sheet, items: ['Ann Lee|1 High St|Town 3000'], copies: 35, skip: 0, align: 'start' as const, border: true, firstBold: true, maxSize: 14, color: '#000' };
    const pages = labelPages(base);
    expect(pages).toHaveLength(2);
    expect(pages[0].prims.filter((q) => q.t === 'rect')).toHaveLength(30);
    expect(pages[1].prims.filter((q) => q.t === 'rect')).toHaveLength(5);
    expect(labelPages({ ...base, copies: 1, skip: 7 })[0].prims.find((q) => q.t === 'rect')).toMatchObject({ x: expect.closeTo(4.7625 + 69.85, 3), y: expect.closeTo(12.7 + 25.4 * 2, 3) });
    expect(labelPages({ ...base, copies: 1, skip: 30 })).toHaveLength(2);
    const t = texts(pages[0]);
    expect(new Set(t.map((x) => x.size)).size).toBe(1);
    t.forEach((q) => expect(textWidth(q.s, q.size, q.bold) + 2.5).toBeLessThanOrEqual(66.675));
    expect(t.filter((q) => q.bold)).toHaveLength(30);
    expect(() => labelPages({ ...base, items: [] })).toThrow(/Add at least one label/);
    expect(() => labelPages({ ...base, copies: 0 })).toThrow(/Copies/);
  });
  it('shrinks text to fit long labels', () => {
    const sheet = sheetById('avery5160')!, long = labelPages({ sheet, items: ['A very long name that must wrap onto several lines to fit the label'], copies: 1, skip: 0, align: 'middle', border: false, firstBold: false, maxSize: 14, color: '#000' });
    const [x, , w] = labelCells(sheet)[0];
    texts(long[0]).forEach((q) => { expect(textWidth(q.s, q.size)).toBeLessThanOrEqual(w - 5 + 1e-9); expect(q.x).toBeCloseTo(x + w / 2, 6); });
    expect(texts(long[0])[0].size).toBeLessThan(10);
  });
});
describe('certificates', () => {
  it('keeps every line on the page for every style', () => {
    for (const style of ['classic', 'modern', 'simple', 'ribbon'] as const) {
      const p = certificatePage({ paper: 'a4', style, title: 'Certificate of Outstanding Achievement', lead: 'Proudly presented to', name: 'Alexandria Montgomery-Featherstonehaugh', reason: 'For exceptional effort and dedication throughout the whole year, in every subject.', date: '12 June 2026', signer1: 'Ms Rivera', signer2: 'Mr Okafor', color: '#1d4ed8' });
      expect(p.w).toBe(297);
      texts(p).forEach((q) => { const w = textWidth(q.s, q.size, q.bold); expect(q.x - (q.anchor === 'middle' ? w / 2 : 0)).toBeGreaterThan(0); expect(q.x + (q.anchor === 'middle' ? w / 2 : 0)).toBeLessThan(297); expect(q.y).toBeLessThan(210); });
    }
  });
});
describe('rulers and protractors', () => {
  it('has the right ticks', () => {
    const cm = rulerTicks('cm', 150);
    expect(cm).toHaveLength(151);
    expect(cm.filter((t) => t.label).map((t) => t.label)).toEqual(Array.from({ length: 15 }, (_, i) => String(i + 1)));
    expect(cm[10].len).toBeGreaterThan(cm[5].len);
    expect(cm[5].len).toBeGreaterThan(cm[1].len);
    const inch = rulerTicks('inch', 101.6);
    expect(inch).toHaveLength(65);
    expect(inch[16].pos).toBeCloseTo(25.4, 9);
    expect(inch[16].label).toBe('1');
    expect(inch.filter((t) => t.len === 9)).toHaveLength(5);
    expect(protractorTicks()).toHaveLength(181);
    expect(protractorTicks().filter((t) => t.len === 7)).toHaveLength(19);
  });
  it('pages are sized for 1:1 printing', () => {
    const r = rulerPage({ paper: 'a4', landscape: false, lengthCm: 15, units: 'both' });
    const ticks = r.prims.filter((q) => q.t === 'line' && Math.abs(q.y2 - q.y1) > 3 && q.w === 0.2) as Extract<Prim, { t: 'line' }>[];
    expect(ticks.length).toBeGreaterThan(151);
    const xs = ticks.map((q) => q.x1).sort((a, b) => a - b);
    expect(xs[xs.length - 1] - xs[0]).toBeGreaterThan(149);
    expect(() => rulerPage({ paper: 'a4', landscape: false, lengthCm: 25, units: 'cm' })).toThrow(/longer than this paper/);
    expect(() => rulerPage({ paper: 'a4', landscape: false, lengthCm: 2, units: 'cm' })).toThrow(/at least 5 cm/);
    const pr = protractorPage({ paper: 'a4', radius: 80 });
    expect(texts(pr).some((q) => q.s === '90')).toBe(true);
    expect(texts(pr).filter((q) => q.s === '180' || q.s === '0')).toHaveLength(4);
    expect(() => protractorPage({ paper: 'a4', radius: 30 })).toThrow(/at least 40/);
    expect(() => protractorPage({ paper: 'a4', radius: 200 })).toThrow(/does not fit/);
  });
});
describe('paper nets', () => {
  it('cuboid and cube nets have the right faces, folds and matching glue edges', () => {
    const n = cuboidNet(40, 30, 20);
    expect(n.area).toBeCloseTo(2 * (40 * 30 + 40 * 20 + 30 * 20), 6);
    expect(n.faces).toBe(6);
    expect(n.folds).toBe(5);
    expect(n.glues).toHaveLength(7);
    n.glues.forEach(([a, b]) => expect(len(a)).toBeCloseTo(len(b), 9));
    const cube = buildNet('cube', 25, 0.1, 0.1);
    expect(cube.area).toBeCloseTo(6 * 625, 6);
    expect(cube.bbox).toEqual([-9, -9, 109, 84]); // 100 × 75 of faces plus 9 mm tabs on each side
  });
  it('pyramid, prism, cylinder and cone nets add up', () => {
    const p = pyramidNet(40, 30), s = Math.hypot(30, 20);
    expect(p.area).toBeCloseTo(40 * 40 + 4 * 0.5 * 40 * s, 6);
    expect(p.folds).toBe(4);
    p.glues.forEach(([a, b]) => expect(len(a)).toBeCloseTo(len(b), 9));
    const pr = prismNet(30, 50);
    expect(pr.area).toBeCloseTo(3 * 30 * 50 + 2 * ((Math.sqrt(3) / 4) * 900), 6);
    expect(pr.glues).toHaveLength(5);
    pr.glues.forEach(([a, b]) => expect(len(a)).toBeCloseTo(len(b), 9));
    const cy = cylinderNet(20, 60);
    expect(cy.area).toBeCloseTo(2 * Math.PI * 20 * 60 + 2 * Math.PI * 400, 6);
    expect(cy.bbox[2]).toBeCloseTo(2 * Math.PI * 20 + 9, 9); // plus the glue tab
    const co = coneNet(20, 48), slant = 52;
    expect(co.area).toBeCloseTo(Math.PI * 20 * slant + Math.PI * 400, 6);
    expect(co.sizeNote).toContain('sector angle 138.5°');
    expect(() => buildNet('cube', 0, 1, 1)).toThrow(/above zero/);
  });
  it('centres the net on the page and scales big ones down', () => {
    const small = netPage('cube', [30, 1, 1], { paper: 'a4', landscape: true });
    expect(small.scale).toBe(1);
    const xs = small.page.prims.flatMap((q) => (q.t === 'line' ? [q.x1, q.x2] : []));
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(148.5, 0);
    const big = netPage('cube', [120, 1, 1], { paper: 'a4', landscape: false });
    expect(big.scale).toBeLessThan(1);
    big.page.prims.forEach((q) => { if (q.t === 'line') { expect(q.x1).toBeGreaterThan(0); expect(q.x1).toBeLessThan(210); } });
    expect(shiftPath('M0,0 L10,0 A5,5 0 1 1 0,10 Z', 3, 4)).toBe('M3.000,4.000 L13.000,4.000 A5,5 0 1 1 3.000,14.000 Z');
    const cone = netPage('cone', [30, 60, 0.1], { paper: 'a4', landscape: false });
    expect(cone.page.prims.some((q) => q.t === 'path' && /A30\.0*\d*,30/.test(q.d.replace(/(\d)\.?0*,/g, '$1,')) || (q.t === 'path' && q.d.includes('A67.082')))).toBe(true);
  });
});
describe('flashcards', () => {
  const cards = Array.from({ length: 10 }, (_, i) => ({ front: `Term ${i + 1}`, back: `Definition number ${i + 1}` }));
  const o = { paper: 'a4', landscape: false, cols: 2, rows: 4, flip: 'long' as const, maxSize: 14, border: true, numbers: true, color: '#000' };
  it('alternates fronts and backs and mirrors the back for duplex', () => {
    const p = flashPages(cards, o);
    expect(p).toHaveLength(4);
    const front = texts(p[0]).find((t) => t.s === 'Term 1')!, backOf1 = texts(p[1]).find((t) => t.s.startsWith('Definition'))!;
    expect(front.x).toBeLessThan(105);
    expect(backOf1.x).toBeGreaterThan(105);
    expect(backOf1.x - 105).toBeCloseTo(105 - front.x, 6);
    const backLines = texts(p[1]).filter((t) => t.x === backOf1.x && t.y < 70 && t.s !== '1');
    expect((backLines[0].y + backLines[backLines.length - 1].y) / 2).toBeCloseTo(front.y, 6); // same vertical centre (the definition wraps to two lines)
    expect(backColumn(0, 3, false, 'long')).toBe(2);
    expect(backColumn(0, 3, false, 'short')).toBe(0);
    expect(backColumn(0, 3, true, 'short')).toBe(2);
    const sh = flashPages(cards.slice(0, 2), { ...o, flip: 'short' });
    const f2 = texts(sh[0]).find((t) => t.s === 'Term 1')!, b2 = texts(sh[1]).find((t) => t.s.startsWith('Definition'))!;
    expect(b2.x).toBeCloseTo(f2.x, 6);
    expect(b2.y).toBeGreaterThan(f2.y + 100);
    expect(() => flashPages([], o)).toThrow(/at least one card/);
  });
});
describe('tickets, tent cards, bookmarks and signs', () => {
  it('numbers tickets in sequence', () => {
    expect(ticketNumbers(7, 3, 4, 'A-')).toEqual(['A-0007', 'A-0008', 'A-0009']);
    const pages = ticketPages({ paper: 'a4', event: 'School Raffle', lines: 'Draw at 3pm in the hall', numbers: ticketNumbers(1, 25, 3, ''), color: '#b91c1c', cols: 2 });
    expect(pages).toHaveLength(3);
    expect(texts(pages[0]).filter((t) => t.s.startsWith('No. '))).toHaveLength(12);
    expect(texts(pages[2]).filter((t) => t.s.startsWith('No. '))).toHaveLength(1);
    expect(() => ticketNumbers(0, 0, 3, '')).toThrow(/1–2000/);
  });
  it('tent cards read correctly from both sides', () => {
    const pages = tentCards([{ top: 'Alice Johnson', bottom: 'Table 4' }], { paper: 'a4', cardW: 100, cardH: 50, color: '#111', size: 18 });
    const t = texts(pages[0]).filter((q) => q.s === 'Alice Johnson'), up = t.find((q) => !q.rot)!, down = t.find((q) => q.rot === 180)!;
    expect(up.x).toBeCloseTo(down.x, 6);
    const fold = pages[0].prims.find((q) => q.t === 'line' && q.dash) as Extract<Prim, { t: 'line' }>;
    expect((up.y + down.y) / 2).toBeCloseTo(fold.y1, 6);
    expect(() => tentCards([{ top: 'x' }], { paper: 'a4', cardW: 250, cardH: 50, color: '#000', size: 10 })).toThrow(/does not fit/);
  });
  it('bookmarks and signs fit', () => {
    const bm = bookmarkPages({ paper: 'a4', title: 'Happy Reading', quote: 'A reader lives a thousand lives before he dies.', color: '#7c3aed', w: 50, h: 160 });
    expect(bm.prims.filter((q) => q.t === 'rect' && q.h === 160).length).toBeGreaterThanOrEqual(3);
    expect(() => bookmarkPages({ paper: 'a4', title: 'x', quote: 'y', color: '#000', w: 50, h: 400 })).toThrow(/taller/);
    const sign = signPage({ paper: 'a4', landscape: true, text: 'QUIET\nPlease', color: '#000', border: true });
    texts(sign).forEach((q) => expect(textWidth(q.s, q.size, true)).toBeLessThanOrEqual(297 - 32 + 1e-9));
    expect(texts(sign)[0].size).toBeGreaterThan(texts(signPage({ paper: 'a4', landscape: true, text: 'a much longer line of text here', color: '#000', border: false }))[0].size);
    expect(() => signPage({ paper: 'a4', landscape: true, text: ' ', color: '#000', border: false })).toThrow(/Enter the text/);
    const ban = bannerPages('Hi mom', { paper: 'a4', color: '#000', outline: false });
    expect(ban).toHaveLength(6);
    expect(ban[2].prims).toEqual([]);
    expect(texts(ban[0])[0].s).toBe('H');
    expect(() => bannerPages('x'.repeat(41), { paper: 'a4', color: '#000', outline: false })).toThrow(/40/);
  });
  it('every kind of page makes a real PDF', async () => {
    const pages = [certificatePage({ paper: 'a4', style: 'classic', title: 'T', lead: 'L', name: 'N', reason: 'R', date: 'D', signer1: 'S', signer2: '', color: '#000' }), netPage('cone', [20, 48, 1], { paper: 'a4', landscape: false }).page, protractorPage({ paper: 'a4', radius: 80 }), ...tentCards([{ top: 'A' }], { paper: 'a4', cardW: 100, cardH: 50, color: '#000', size: 12 })];
    const doc = await PDFDocument.load(await pagesToPdf(pages, 't'));
    expect(doc.getPageCount()).toBe(4);
  });
});
