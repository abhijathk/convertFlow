import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import * as Q from '../lib/toolkit/pdf-core2';
import { openZip } from '../lib/toolkit/zip-read';

const zipOf = async (files: Record<string, string | Uint8Array>) => { const z = new JSZip(); for (const [k, v] of Object.entries(files)) z.file(k, v); return new Uint8Array(await z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })); };

describe('zip reader', () => {
  it('reads stored and deflated entries', async () => {
    const z = await openZip(await zipOf({ 'a.txt': 'hello '.repeat(200), 'dir/b.bin': new Uint8Array([1, 2, 3]) }));
    expect(await z.text('a.txt')).toBe('hello '.repeat(200)); expect([...(await z.bytes('dir/b.bin'))]).toEqual([1, 2, 3]); expect(z.has('missing')).toBe(false);
  });
});

describe('HTML → PDF layout', () => {
  it('lays out headings, rich text, lists, tables and page breaks', async () => {
    const html = `<h1>Report</h1><p>Some <b>bold</b>, <i>italic</i> and <a href="https://x.y">link</a> text. ${'Long sentence that wraps. '.repeat(40)}</p><ul><li>One</li><li>Two<ul><li>Nested</li></ul></li></ul><ol><li>First</li><li>Second</li></ol><table><thead><tr><th>Name</th><th>Qty</th></tr></thead><tr><td>Apples</td><td>3</td></tr></table><div style="page-break-before:always"></div><p>Café — naïve “quotes” and ünicode → 日本</p>`;
    const blocks = Q.htmlToBlocks(html); expect(blocks.filter(b => b.k === 'p').length).toBeGreaterThan(6); expect(blocks.some(b => b.k === 'table')).toBe(true); expect(blocks.some(b => b.k === 'break')).toBe(true);
    const li = blocks.filter(b => b.k === 'p' && b.marker); expect(li.map(b => (b as { marker?: string }).marker)).toEqual(['•', '•', '•', '1.', '2.']);
    const bytes = await Q.htmlToPdf(html, { title: 'Report', pageNumbers: true }); const doc = await PDFDocument.load(bytes); expect(doc.getPageCount()).toBeGreaterThanOrEqual(2); expect(doc.getTitle()).toBe('Report');
  });
});

describe('document readers', () => {
  it('RTF', () => {
    const h = Q.rtfToHtml("{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}\\f0 Hello \\b bold\\b0  and \\i italic\\i0 .\\par Caf\\'e9 \\u8364? \\emdash end\\par}");
    expect(h).toContain('<b>bold</b>'); expect(h).toContain('<i>italic</i>'); expect(h).toContain('Café'); expect(h).toContain('€'); expect(h).toContain('—'); expect(h).not.toContain('Arial');
    expect(() => Q.rtfToHtml('plain')).toThrow();
  });
  it('ODT', async () => {
    const content = `<?xml version="1.0"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"><office:automatic-styles><style:style style:name="T1" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style></office:automatic-styles><office:body><office:text><text:h text:outline-level="1">Title</text:h><text:p>Hello <text:span text:style-name="T1">world</text:span><text:s text:c="2"/>!</text:p><text:list><text:list-item><text:p>Item</text:p></text:list-item></text:list><table:table><table:table-row><table:table-cell><text:p>A1</text:p></table:table-cell><table:table-cell><text:p>B1</text:p></table:table-cell></table:table-row></table:table></office:text></office:body></office:document-content>`;
    const r = await Q.odfToHtml(await zipOf({ mimetype: 'application/vnd.oasis.opendocument.text', 'content.xml': content }));
    expect(r.html).toContain('<h1>Title</h1>'); expect(r.html).toContain('Hello <b>world</b>  !'); expect(r.html).toContain('<li>Item</li>'); expect(r.html).toContain('<td>A1</td>');
  });
  it('EPUB', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]);
    const b = await zipOf({ mimetype: 'application/epub+zip', 'META-INF/container.xml': '<container><rootfiles><rootfile full-path="OEBPS/book.opf"/></rootfiles></container>', 'OEBPS/book.opf': '<package><metadata><dc:title xmlns:dc="http://purl.org/dc/elements/1.1/">My Book</dc:title></metadata><manifest><item id="c1" href="text/ch1.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="text/ch2.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c2"/><itemref idref="c1"/></spine></package>', 'OEBPS/text/ch1.xhtml': '<html><body><h2>One</h2><img src="../img/p.png"/></body></html>', 'OEBPS/text/ch2.xhtml': '<html><body><h2>Two</h2></body></html>', 'OEBPS/img/p.png': png });
    const r = await Q.epubToHtml(b); expect(r.title).toBe('My Book'); expect(r.html.indexOf('Two')).toBeLessThan(r.html.indexOf('One')); expect(r.images.has('OEBPS/img/p.png')).toBe(true);
  });
});

describe('PDF/A and repair', () => {
  const sample = async () => { const d = await PDFDocument.create(); const p = d.addPage([300, 300]); p.drawText('Hello', { x: 20, y: 200, font: await d.embedFont(StandardFonts.Helvetica) }); return d.save(); };
  it('adds PDF/A identification, output intent and ID, and the checker sees them', async () => {
    const icc = Q.srgbIcc(); expect(icc.length).toBe(456); expect(String.fromCharCode(...icc.slice(36, 40))).toBe('acsp');
    const before = await Q.checkPdfa(await sample()); expect(before.claims).toBe('none'); expect(before.ok).toBe(false);
    const r = await Q.toPdfa(await sample(), { title: 'Archive', part: 2 }); const after = await Q.checkPdfa(r.bytes);
    expect(after.claims).toBe('PDF/A-2b'); expect(after.issues.filter(x => !/Fonts not embedded/.test(x))).toEqual([]);
    expect(after.fontsMissing).toContain('Helvetica'); expect(r.warnings.join(' ')).toMatch(/not embedded/);
  });
  it('rebuilds a PDF with junk before the header', async () => {
    const good = await sample(), junk = new Uint8Array([...new TextEncoder().encode('garbage\n'), ...good]);
    const r = await Q.rebuildPdf(junk); expect(r?.pages).toBe(1); expect((await PDFDocument.load(r!.bytes)).getPageCount()).toBe(1);
    expect(await Q.rebuildPdf(new TextEncoder().encode('not a pdf at all'))).toBeNull();
  });
  it('builds a DOCX from markdown', async () => {
    const blob = await Q.markdownToDocx('# Title\n\nPara with **bold**.\n\n- a\n- b\n\n1. one\n\n---\n\n## Next page', 'T');
    const z = await openZip(new Uint8Array(await blob.arrayBuffer())); const xml = await z.text('word/document.xml');
    expect(xml).toContain('Title'); expect(xml).toContain('<w:b/>'); expect(xml).toContain('w:pageBreakBefore'); expect(xml).toContain('Heading1');
  });
});
