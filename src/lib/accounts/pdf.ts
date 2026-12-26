// An Accounts invoice as a PDF in the company's chosen design (the same ten designs as the Invoice tool).
import { PDFDocument, PAGE_SIZES, winAnsi } from '../toolkit/pdf-core';
import { drawTemplate, templateOf, type DocContent } from '../toolkit/doc-templates';
import { partyLines } from '../toolkit/address-format';
import { getCountry } from '../toolkit/countries';
import { totalsOf, invoiceStatus, fmtMoney, minorDigits, docType, expenseReport, type Books, type Invoice } from './model';
import { invoiceTitle, taxIdName, inStateLabel, regimeOf } from './tax';
import { paymentBlock, qrPng } from './pay';

const WIN_ANSI = /^[\x09\x0a\x0d\x20-\x7e\xa0-\xff‘’“”–—…€ŠšŽžŒœŸƒˆ˜•†‡‰‹›™]*$/u;
const dateFmt = (iso: string, loc: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); if (!m) return iso; try { return new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(+m[1], +m[2] - 1, +m[3])); } catch { return iso; } };
const dataUrlBytes = (u: string) => { const b = atob(u.split(',')[1] ?? ''); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };

export async function loadFonts(): Promise<{ regular: Uint8Array; bold: Uint8Array }> {
  const get = async (w: string) => { const r = await fetch(`/fonts/NotoSans-${w}-subset.ttf`); if (!r.ok) throw new Error('The PDF font could not be loaded.'); return new Uint8Array(await r.arrayBuffer()); };
  const [regular, bold] = await Promise.all([get('Regular'), get('Bold')]); return { regular, bold };
}

/** Everything printed on the invoice, worked out from the books (taxes split by the country's rules). */
export function invoiceContent(books: Books, inv: Invoice, opts: { packingSlip?: boolean } = {}): DocContent {
  const co = books.company, cust = books.contacts.find(c => c.id === inv.customerId), loc = getCountry(co.country).loc || co.locale, cur = inv.currency || co.currency;
  const money = (n: number) => fmtMoney(n, cur, loc), t = totalsOf(books, inv), st = invoiceStatus(inv, books, undefined, minorDigits(cur));
  const country = (code?: string) => (code ? getCountry(code).name : '');
  const from = partyLines({ name: co.name, line1: co.line1 ?? '', line2: co.line2, city: co.city ?? '', region: co.region, postcode: co.postcode, country: co.country, email: co.email, phone: co.phone, taxId: co.taxId }, country(co.country))
    .filter(l => !l.includes(': ') || !co.taxId || !l.endsWith(co.taxId)); // the tax number goes in the footer
  const to = cust ? partyLines({ name: cust.name, company: cust.company, line1: cust.line1 ?? '', line2: cust.line2, city: cust.city ?? '', region: cust.region, postcode: cust.postcode, country: cust.country, email: cust.email, taxId: cust.taxId }, cust.country !== co.country ? country(cust.country) : '') : ['—'];
  const dt = docType(inv), slip = !!opts.packingSlip;
  if (regimeOf(co.country) === 'in-gst' && cust?.country === 'IN' && dt.side === 'sales' && !slip) to.push(`Place of supply: ${inStateLabel(cust.region || co.region)}`);
  const idName = taxIdName(co.country), rows: DocContent['totals'] = [{ label: 'Subtotal', value: money(t.subtotal) }];
  if (t.discount) rows.push({ label: 'Discount', value: '-' + money(t.discount) });
  for (const x of t.taxByRate) if (x.tax) rows.push({ label: x.name, value: money(x.tax) });
  if (t.shipping) rows.push({ label: 'Shipping', value: money(t.shipping) });
  if (t.tcs) rows.push({ label: `TCS @ ${inv.tcsRate}%`, value: money(t.tcs) });
  rows.push({ label: dt.reverses ? 'Credit total' : dt.paidNow ? 'Total paid' : 'Total', value: money(t.total), grand: true });
  if (st.paid && !dt.paidNow && dt.posts && !dt.reverses) { rows.push({ label: 'Paid', value: '-' + money(st.paid) }); rows.push({ label: 'Balance due', value: money(st.balance), grand: true }); }
  const qty = (q: number) => new Intl.NumberFormat(loc, { maximumFractionDigits: 3 }).format(q);
  const hsnCol = regimeOf(co.country) === 'in-gst';
  return {
    title: slip ? 'PACKING SLIP' : dt.type === 'invoice' ? invoiceTitle(co.country, !!co.taxId) : dt.title, numberLabel: slip ? 'Invoice no.' : `${dt.name} no.`, number: inv.number, date: dateFmt(inv.date, loc),
    due: slip || dt.paidNow || dt.reverses ? undefined : dateFmt(inv.due, loc), dueLabel: dt.dueLabel, reference: inv.reference?.trim() || undefined,
    from, to, toLabel: slip ? 'Deliver to' : dt.party, shipTo: !slip && inv.shipTo?.trim() ? inv.shipTo.split('\n').map(x => x.trim()).filter(Boolean) : [],
    contact: [co.email, co.phone, co.taxId ? `${idName} ${co.taxId}` : ''].filter((x): x is string => !!x), taxIdLine: co.taxId ? `${idName}: ${co.taxId}` : undefined,
    columns: { extra: hsnCol && !slip ? 'HSN/SAC' : slip ? 'Packed' : undefined, qty: 'Qty', rates: !slip },
    items: inv.lines.map((l, i) => ({ desc: l.desc + (l.discountPct ? ` (less ${l.discountPct}%)` : ''), extra: hsnCol ? books.items.find(x => x.id === l.itemId)?.hsn ?? '' : undefined, qty: qty(l.qty), price: money(l.rate), amount: money(t.lines[i].net) })),
    payment: slip ? undefined : paymentBlock(books, inv) ?? undefined,
    totals: slip ? [] : rows, amountDue: slip ? undefined : money(st.paid && !dt.paidNow ? st.balance : t.total), notes: inv.notes ?? co.notes ?? '', terms: inv.terms ?? co.terms ?? '',
    logo: co.logo && /^data:image\/(png|jpeg);base64,/.test(co.logo) ? { bytes: dataUrlBytes(co.logo), png: co.logo.startsWith('data:image/png') } : undefined,
  };
}

export async function renderInvoicePdf(books: Books, inv: Invoice, fonts?: { regular: Uint8Array; bold: Uint8Array }, opts: { packingSlip?: boolean } = {}): Promise<Uint8Array> {
  const c = invoiceContent(books, inv, opts); if (c.payment?.upi) { const upi = c.payment.upi; c.payment = { ...c.payment, qr: await qrPng(upi) }; }
  const doc = await PDFDocument.create(); doc.setTitle(`${c.title} ${c.number}`); doc.setCreator('convertFlow Accounts');
  const texts = [c.title, c.number, c.date, c.due ?? '', c.reference ?? '', ...c.from, ...c.to, ...c.contact, ...c.items.flatMap(i => [i.desc, i.extra ?? '', i.qty, i.price ?? '', i.amount ?? '']), ...c.totals.flatMap(r => [r.label, r.value]), c.notes, c.terms, ...(c.payment?.lines ?? []), c.payment?.title ?? ''];
  const unicode = !texts.every(x => WIN_ANSI.test(x));
  let f: { regular: Uint8Array; bold: Uint8Array } | undefined;
  if (unicode) { f = fonts ?? await loadFonts(); const fontkit = (await import('@pdf-lib/fontkit')).default; doc.registerFontkit(fontkit); }
  await drawTemplate(doc, templateOf(inv.template ?? books.company.template), c, { unicode, regular: f?.regular, bold: f?.bold, clean: unicode ? (x: string) => x.replace(/\t/g, '    ') : winAnsi }, PAGE_SIZES.A4 as [number, number]);
  return doc.save();
}

/** The invoice the design previews use: the latest real one, or a sample with this company's details. */
export function sampleInvoice(books: Books): { books: Books; inv: Invoice } {
  const latest = [...books.invoices].filter(i => i.status !== 'void').sort((a, b) => b.date.localeCompare(a.date))[0];
  if (latest && books.contacts.some(c => c.id === latest.customerId)) return { books, inv: latest };
  const taxed = books.taxRates.find(t => t.rate > 0)?.id, today = new Date().toISOString().slice(0, 10);
  const cust = { id: '__sample', kind: 'customer' as const, name: 'Sample Customer', company: 'Customer Co.', line1: '8 Mill Lane', city: books.company.city || 'Town', region: books.company.region, postcode: books.company.postcode, country: books.company.country, createdAt: '' };
  const inv: Invoice = { id: '__sample', number: `${books.company.invoicePrefix}${String(books.company.nextInvoiceNo).padStart(4, '0')}`, date: today, due: today, customerId: cust.id, status: 'sent', createdAt: '', updatedAt: '',
    lines: [{ desc: 'Brand identity design', qty: 1, rate: 1200, taxRateId: taxed }, { desc: 'Website design (10 pages)', qty: 10, rate: 180, taxRateId: taxed }, { desc: 'Hosting, 12 months', qty: 12, rate: 15, taxRateId: taxed }, { desc: 'Copywriting', qty: 6, rate: 45, discountPct: 10, taxRateId: taxed }] };
  return { books: { ...books, contacts: [...books.contacts, cust], payments: [] }, inv };
}

/** Page 1 of the invoice in a design, as an image (for thumbnails and the full-size preview). */
export async function previewImage(books: Books, inv: Invoice, template: string, scale: number): Promise<string> {
  const { renderPages } = await import('../toolkit/pdf-core');
  const bytes = await renderInvoicePdf(books, { ...inv, template });
  let url = '';
  await renderPages(new Blob([bytes as BlobPart], { type: 'application/pdf' }), () => [1], scale, async canvas => { url = canvas.toDataURL('image/png'); });
  return url;
}

/** A customer statement (A4): company and customer, the period's invoices and payments with a running balance,
 *  the amount owed now and how late it is. */
export async function renderStatementPdf(books: Books, contactId: string, from: string, to: string, fonts?: { regular: Uint8Array; bold: Uint8Array }): Promise<Uint8Array> {
  const { customerStatement, receivables, isoToday } = await import('./model');
  const { rgb, StandardFonts } = await import('../toolkit/pdf-core');
  const co = books.company, cust = books.contacts.find(c => c.id === contactId)!, loc = getCountry(co.country).loc || co.locale, money = (n: number) => fmtMoney(n, co.currency, loc);
  const st = customerStatement(books, contactId, from, to), age = receivables(books, isoToday(), minorDigits(co.currency)).rows.find(r => r.contact.id === contactId);
  const TYPE: Record<string, string> = { sales: 'Invoice', receipt: 'Payment', journal: 'Journal', 'credit-note': 'Credit note', payment: 'Refund', contra: 'Contra', purchase: 'Bill', 'debit-note': 'Debit note' };
  const doc = await PDFDocument.create(); doc.setTitle(`Statement ${cust.name}`); doc.setCreator('convertFlow Accounts');
  const texts = [co.name, cust.name, ...st.rows.map(r => r.number), money(1234.5)];
  const unicode = !texts.every(x => WIN_ANSI.test(x));
  let reg, bold, clean: (s: string) => string = winAnsi;
  if (unicode) { const f = fonts ?? await loadFonts(); const fontkit = (await import('@pdf-lib/fontkit')).default; doc.registerFontkit(fontkit); reg = await doc.embedFont(f.regular, { subset: true }); bold = await doc.embedFont(f.bold, { subset: true }); clean = x => x; }
  else { reg = await doc.embedFont(StandardFonts.Helvetica); bold = await doc.embedFont(StandardFonts.HelveticaBold); }
  const [W, H] = PAGE_SIZES.A4 as [number, number], M = 46, ink = rgb(0.11, 0.12, 0.14), mute = rgb(0.45, 0.47, 0.5), rule = rgb(0.88, 0.89, 0.9), band = rgb(0.96, 0.96, 0.97);
  let page = doc.addPage([W, H]), y = H - M;
  const t = (s: string, x: number, yy: number, size = 9, f = reg, c = ink, r = false) => { const v = clean(s); page.drawText(v, { x: r ? x - f.widthOfTextAtSize(v, size) : x, y: yy, size, font: f, color: c }); };
  if (co.logo && /^data:image\/(png|jpeg);base64,/.test(co.logo)) { try { const img = co.logo.startsWith('data:image/png') ? await doc.embedPng(dataUrlBytes(co.logo)) : await doc.embedJpg(dataUrlBytes(co.logo)); const sc = Math.min(120 / img.width, 44 / img.height, 1); page.drawImage(img, { x: M, y: y - img.height * sc, width: img.width * sc, height: img.height * sc }); y -= img.height * sc + 12; } catch { /* leave the logo out */ } }
  t(co.name, M, y - 10, 12, bold); [co.line1, [co.city, co.region, co.postcode].filter(Boolean).join(' '), co.email, co.taxId ? `${taxIdName(co.country)} ${co.taxId}` : ''].filter(Boolean).forEach((l, i) => t(l!, M, y - 26 - i * 12, 9, reg, mute));
  t('STATEMENT', W - M, H - M - 18, 20, bold, ink, true); t(`${dateFmt(from, loc)} – ${dateFmt(to, loc)}`, W - M, H - M - 36, 9, reg, mute, true);
  y = Math.min(y - 90, H - M - 100);
  t('ACCOUNT OF', M, y, 7.5, bold, mute); t(cust.name, M, y - 15, 11, bold); [cust.company, cust.line1, [cust.city, cust.region, cust.postcode].filter(Boolean).join(' '), cust.email].filter(Boolean).forEach((l, i) => t(l!, M, y - 29 - i * 12, 9));
  page.drawRectangle({ x: W - M - 190, y: y - 50, width: 190, height: 58, color: band });
  t('AMOUNT DUE', W - M - 12, y - 10, 7.5, bold, mute, true); t(money(Math.max(0, st.closing)), W - M - 12, y - 32, 16, bold, ink, true); t(`as at ${dateFmt(to, loc)}`, W - M - 12, y - 44, 8, reg, mute, true);
  y -= 96;
  const cols = { date: M + 6, type: M + 80, no: M + 150, debit: W - M - 170, credit: W - M - 90, bal: W - M - 6 };
  const head = () => { page.drawRectangle({ x: M, y: y - 7, width: W - 2 * M, height: 20, color: band }); t('DATE', cols.date, y, 7.5, bold, mute); t('TYPE', cols.type, y, 7.5, bold, mute); t('REFERENCE', cols.no, y, 7.5, bold, mute); t('CHARGES', cols.debit, y, 7.5, bold, mute, true); t('PAYMENTS', cols.credit, y, 7.5, bold, mute, true); t('BALANCE', cols.bal, y, 7.5, bold, mute, true); y -= 24; };
  const row = (d: string, ty: string, no: string, dr: string, cr: string, bal: string, b = false) => {
    if (y < M + 60) { page = doc.addPage([W, H]); y = H - M; head(); }
    const f = b ? bold : reg; t(d, cols.date, y, 9, f); t(ty, cols.type, y, 9, f); t(no, cols.no, y, 9, f); t(dr, cols.debit, y, 9, f, ink, true); t(cr, cols.credit, y, 9, f, ink, true); t(bal, cols.bal, y, 9, bold, ink, true);
    page.drawLine({ start: { x: M, y: y - 7 }, end: { x: W - M, y: y - 7 }, thickness: 0.5, color: rule }); y -= 21;
  };
  head(); row(dateFmt(from, loc), 'Opening balance', '', '', '', money(st.opening));
  for (const r of st.rows) row(dateFmt(r.date, loc), TYPE[r.type] ?? r.type, r.number, r.debit ? money(r.debit) : '', r.credit ? money(r.credit) : '', money(r.balance));
  row('', 'Closing balance', '', money(st.debit), money(st.credit), money(st.closing), true);
  if (age) {
    y -= 18; if (y < M + 80) { page = doc.addPage([W, H]); y = H - M; }
    const labels = ['Current', '1–30 days', '31–60 days', '61–90 days', 'Over 90 days'], w = (W - 2 * M) / 5;
    t('UNPAID INVOICES BY AGE', M, y, 7.5, bold, mute); y -= 16;
    labels.forEach((l, i) => { page.drawRectangle({ x: M + i * w + 2, y: y - 30, width: w - 4, height: 40, color: band }); t(l, M + i * w + 10, y - 2, 8, reg, mute); t(money(age.buckets[i]), M + i * w + 10, y - 20, 10, bold); });
    y -= 50;
  }
  if (co.notes) t(co.notes, M, Math.max(y - 10, M + 20), 9, reg, mute);
  const pages = doc.getPages(); pages.forEach((pg, i) => { const v = clean(`Page ${i + 1} of ${pages.length}`); pg.drawText(v, { x: W - M - reg.widthOfTextAtSize(v, 7.5), y: M - 16, size: 7.5, font: reg, color: mute }); });
  return doc.save();
}

/** The expense report as a PDF in the company's design: each expense as a line, the category in the second column. */
export async function renderExpenseReportPdf(books: Books, from: string, to: string): Promise<Uint8Array> {
  const co = books.company, loc = getCountry(co.country).loc || co.locale, money = (n: number) => fmtMoney(n, co.currency, loc), r = expenseReport(books, from, to, minorDigits(co.currency));
  const c: DocContent = {
    title: 'EXPENSE REPORT', numberLabel: 'Period', number: `${dateFmt(from, loc)} – ${dateFmt(to, loc)}`, date: dateFmt(new Date().toISOString().slice(0, 10), loc), dueLabel: '',
    from: [co.name, co.line1 ?? '', [co.city, co.region, co.postcode].filter(Boolean).join(' ')].filter(Boolean), to: r.byCategory.map(([k, v]) => `${k}: ${money(v)}`), toLabel: 'By category', shipTo: [],
    contact: [co.email, co.phone].filter((x): x is string => !!x), columns: { extra: 'Category', qty: 'Tax', rates: true, price: 'Net', amount: 'Total' },
    items: r.rows.map(x => ({ desc: `${dateFmt(x.date, loc)} · ${x.vendor ? x.vendor + ' · ' : ''}${x.desc}`, extra: x.category, qty: money(x.tax), price: money(x.net), amount: money(x.total) })),
    totals: [{ label: 'Total expenses', value: money(r.total), grand: true }], notes: '', terms: '',
    logo: co.logo && /^data:image\/(png|jpeg);base64,/.test(co.logo) ? { bytes: dataUrlBytes(co.logo), png: co.logo.startsWith('data:image/png') } : undefined,
  };
  const doc = await PDFDocument.create(); doc.setTitle('Expense report');
  const texts = [...c.from, ...c.to, ...c.items.flatMap(i => [i.desc, i.extra ?? '', i.amount ?? ''])], unicode = !texts.every(x => WIN_ANSI.test(x));
  let f: { regular: Uint8Array; bold: Uint8Array } | undefined;
  if (unicode) { f = await loadFonts(); const fontkit = (await import('@pdf-lib/fontkit')).default; doc.registerFontkit(fontkit); }
  await drawTemplate(doc, templateOf(co.template), c, { unicode, regular: f?.regular, bold: f?.bold, clean: unicode ? (x: string) => x : winAnsi }, PAGE_SIZES.A4 as [number, number]);
  return doc.save();
}

/** A summary certificate of tax deducted from one vendor in a period, from the books. The official Form 16A comes from the
 *  tax portal (TRACES) once the deductions are deposited and reported; this is a record to give the vendor in the meantime. */
export async function renderTdsCertificatePdf(books: Books, contactId: string, from: string, to: string, fonts?: { regular: Uint8Array; bold: Uint8Array }): Promise<Uint8Array> {
  const { tdsCertificateRows, panOf } = await import('./tds'), { rgb, StandardFonts } = await import('../toolkit/pdf-core');
  const co = books.company, v = books.contacts.find(c => c.id === contactId); if (!v) throw new Error('Choose a vendor.');
  const rows = tdsCertificateRows(books, contactId, from, to); if (!rows.length) throw new Error('No tax was deducted from this vendor in the period.');
  const loc = getCountry(co.country).loc || co.locale, money = (n: number) => fmtMoney(n, co.currency, loc);
  const doc = await PDFDocument.create(); doc.setTitle(`TDS certificate ${v.name}`); doc.setCreator('convertFlow Accounts');
  const unicode = ![co.name, v.name, ...rows.map(r => r.number)].every(x => WIN_ANSI.test(x));
  let reg, bold, clean: (s: string) => string = winAnsi;
  if (unicode) { const f = fonts ?? await loadFonts(); const fontkit = (await import('@pdf-lib/fontkit')).default; doc.registerFontkit(fontkit); reg = await doc.embedFont(f.regular, { subset: true }); bold = await doc.embedFont(f.bold, { subset: true }); clean = x => x; }
  else { reg = await doc.embedFont(StandardFonts.Helvetica); bold = await doc.embedFont(StandardFonts.HelveticaBold); }
  const [W, H] = PAGE_SIZES.A4 as [number, number], M = 46, ink = rgb(0.11, 0.12, 0.14), mute = rgb(0.45, 0.47, 0.5), rule = rgb(0.88, 0.89, 0.9), band = rgb(0.96, 0.96, 0.97);
  let page = doc.addPage([W, H]), y = H - M;
  const t = (s: string, x: number, yy: number, size = 9, f = reg, c = ink, r = false) => { const s2 = clean(s); page.drawText(s2, { x: r ? x - f.widthOfTextAtSize(s2, size) : x, y: yy, size, font: f, color: c }); };
  t('TDS CERTIFICATE (SUMMARY)', M, y - 14, 16, bold); t(`${dateFmt(from, loc)} – ${dateFmt(to, loc)}`, M, y - 30, 9, reg, mute); y -= 62;
  const party = (label: string, name: string, pan: string, x: number) => { t(label, x, y, 7.5, bold, mute); t(name, x, y - 14, 11, bold); t(`PAN: ${pan || 'not recorded'}`, x, y - 28, 9); };
  party('DEDUCTOR (PAID BY)', co.name, panOf(co.taxId), M); party('DEDUCTEE (PAID TO)', v.name, panOf(v.taxId), W / 2 + 10); y -= 60;
  const c = { date: M + 6, no: M + 90, sec: M + 190, gross: W - M - 120, tds: W - M - 6 };
  const head = () => { page.drawRectangle({ x: M, y: y - 7, width: W - 2 * M, height: 20, color: band }); t('DATE', c.date, y, 7.5, bold, mute); t('PAYMENT', c.no, y, 7.5, bold, mute); t('SECTION', c.sec, y, 7.5, bold, mute); t('PAID (GROSS)', c.gross, y, 7.5, bold, mute, true); t('TDS DEDUCTED', c.tds, y, 7.5, bold, mute, true); y -= 24; };
  head();
  for (const r of rows) { if (y < M + 90) { page = doc.addPage([W, H]); y = H - M; head(); } t(dateFmt(r.date, loc), c.date, y); t(r.number, c.no, y); t(r.section || '—', c.sec, y); t(money(r.gross), c.gross, y, 9, reg, ink, true); t(money(r.tds), c.tds, y, 9, reg, ink, true); page.drawLine({ start: { x: M, y: y - 7 }, end: { x: W - M, y: y - 7 }, thickness: 0.5, color: rule }); y -= 21; }
  const gross = rows.reduce((a, r) => a + r.gross, 0), tds = rows.reduce((a, r) => a + r.tds, 0);
  t('Total', c.sec, y, 9, bold); t(money(gross), c.gross, y, 9, bold, ink, true); t(money(tds), c.tds, y, 9, bold, ink, true); y -= 36;
  for (const line of ['This is a summary prepared from the deductor’s books. It is not Form 16A.', 'The official certificate is issued from the tax portal (TRACES) after the tax is deposited and the quarterly return is filed.']) { t(line, M, y, 8.5, reg, mute); y -= 12; }
  return doc.save();
}
