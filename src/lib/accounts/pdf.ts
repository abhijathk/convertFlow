// An Accounts invoice as a PDF in the company's chosen design (the same ten designs as the Invoice tool).
import { PDFDocument, PAGE_SIZES, winAnsi } from '../toolkit/pdf-core';
import { drawTemplate, templateOf, type DocContent } from '../toolkit/doc-templates';
import { partyLines } from '../toolkit/address-format';
import { getCountry } from '../toolkit/countries';
import { totalsOf, invoiceStatus, fmtMoney, minorDigits, type Books, type Invoice } from './model';
import { invoiceTitle, taxIdName, inStateLabel, regimeOf } from './tax';

const WIN_ANSI = /^[\x09\x0a\x0d\x20-\x7e\xa0-\xff‘’“”–—…€ŠšŽžŒœŸƒˆ˜•†‡‰‹›™]*$/u;
const dateFmt = (iso: string, loc: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); if (!m) return iso; try { return new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(+m[1], +m[2] - 1, +m[3])); } catch { return iso; } };
const dataUrlBytes = (u: string) => { const b = atob(u.split(',')[1] ?? ''); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };

export async function loadFonts(): Promise<{ regular: Uint8Array; bold: Uint8Array }> {
  const get = async (w: string) => { const r = await fetch(`/fonts/NotoSans-${w}-subset.ttf`); if (!r.ok) throw new Error('The PDF font could not be loaded.'); return new Uint8Array(await r.arrayBuffer()); };
  const [regular, bold] = await Promise.all([get('Regular'), get('Bold')]); return { regular, bold };
}

/** Everything printed on the invoice, worked out from the books (taxes split by the country's rules). */
export function invoiceContent(books: Books, inv: Invoice): DocContent {
  const co = books.company, cust = books.contacts.find(c => c.id === inv.customerId), loc = getCountry(co.country).loc || co.locale, cur = co.currency;
  const money = (n: number) => fmtMoney(n, cur, loc), t = totalsOf(books, inv), st = invoiceStatus(inv, books, undefined, minorDigits(cur));
  const country = (code?: string) => (code ? getCountry(code).name : '');
  const from = partyLines({ name: co.name, line1: co.line1 ?? '', line2: co.line2, city: co.city ?? '', region: co.region, postcode: co.postcode, country: co.country, email: co.email, phone: co.phone, taxId: co.taxId }, country(co.country))
    .filter(l => !l.includes(': ') || !co.taxId || !l.endsWith(co.taxId)); // the tax number goes in the footer
  const to = cust ? partyLines({ name: cust.name, company: cust.company, line1: cust.line1 ?? '', line2: cust.line2, city: cust.city ?? '', region: cust.region, postcode: cust.postcode, country: cust.country, email: cust.email, taxId: cust.taxId }, cust.country !== co.country ? country(cust.country) : '') : ['—'];
  if (regimeOf(co.country) === 'in-gst' && cust?.country === 'IN') to.push(`Place of supply: ${inStateLabel(cust.region || co.region)}`);
  const idName = taxIdName(co.country), rows: DocContent['totals'] = [{ label: 'Subtotal', value: money(t.subtotal) }];
  if (t.discount) rows.push({ label: 'Discount', value: '-' + money(t.discount) });
  for (const x of t.taxByRate) if (x.tax) rows.push({ label: x.name, value: money(x.tax) });
  if (t.shipping) rows.push({ label: 'Shipping', value: money(t.shipping) });
  rows.push({ label: 'Total', value: money(t.total), grand: true });
  if (st.paid) { rows.push({ label: 'Paid', value: '-' + money(st.paid) }); rows.push({ label: 'Balance due', value: money(st.balance), grand: true }); }
  const qty = (q: number) => new Intl.NumberFormat(loc, { maximumFractionDigits: 3 }).format(q);
  const hsnCol = regimeOf(co.country) === 'in-gst';
  return {
    title: invoiceTitle(co.country, !!co.taxId), numberLabel: 'Invoice no.', number: inv.number, date: dateFmt(inv.date, loc), due: dateFmt(inv.due, loc), dueLabel: 'Due date', reference: inv.reference?.trim() || undefined,
    from, to, toLabel: 'Bill to', shipTo: [],
    contact: [co.email, co.phone, co.taxId ? `${idName} ${co.taxId}` : ''].filter((x): x is string => !!x), taxIdLine: co.taxId ? `${idName}: ${co.taxId}` : undefined,
    columns: { extra: hsnCol ? 'HSN/SAC' : undefined, qty: 'Qty', rates: true },
    items: inv.lines.map((l, i) => ({ desc: l.desc + (l.discountPct ? ` (less ${l.discountPct}%)` : ''), extra: hsnCol ? books.items.find(x => x.id === l.itemId)?.hsn ?? '' : undefined, qty: qty(l.qty), price: money(l.rate), amount: money(t.lines[i].net) })),
    totals: rows, amountDue: money(st.paid ? st.balance : t.total), notes: inv.notes ?? co.notes ?? '', terms: inv.terms ?? co.terms ?? '',
    logo: co.logo && /^data:image\/(png|jpeg);base64,/.test(co.logo) ? { bytes: dataUrlBytes(co.logo), png: co.logo.startsWith('data:image/png') } : undefined,
  };
}

export async function renderInvoicePdf(books: Books, inv: Invoice, fonts?: { regular: Uint8Array; bold: Uint8Array }): Promise<Uint8Array> {
  const c = invoiceContent(books, inv), doc = await PDFDocument.create(); doc.setTitle(`${c.title} ${c.number}`); doc.setCreator('convertFlow Accounts');
  const texts = [c.title, c.number, c.date, c.due ?? '', c.reference ?? '', ...c.from, ...c.to, ...c.contact, ...c.items.flatMap(i => [i.desc, i.extra ?? '', i.qty, i.price ?? '', i.amount ?? '']), ...c.totals.flatMap(r => [r.label, r.value]), c.notes, c.terms];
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
