// Tax returns worked out from the posted invoices: India GSTR-1 and GSTR-3B summaries, the Australian BAS GST
// labels, and US sales tax collected by state. Purchases and input tax credits arrive with bills (phase 3); until
// then the input side of each return is zero.
import { invoiceTotals, taxContext, minorDigits, roundTo, type Books, type Invoice } from './model';
import { taxParts, inStateCode, inStateLabel, validGstin, validAbn, usState, regimeOf, AU_BUYER_ABN_FROM, taxIdName } from './tax';

const inPeriod = (inv: Invoice, from: string, to: string) => inv.status === 'sent' && inv.date >= from && inv.date <= to;
/** Every line of every invoice in the period, with its net amount and the taxes on it. */
function lines(books: Books, from: string, to: string) {
  const dp = minorDigits(books.company.currency);
  const out: { inv: Invoice; cust: Books['contacts'][number] | undefined; line: Invoice['lines'][number]; item: Books['items'][number] | undefined; net: number; rate: number; parts: ReturnType<typeof taxParts>; total: number; invShipping: number }[] = [];
  for (const inv of books.invoices.filter(i => inPeriod(i, from, to))) {
    const ctx = taxContext(books, inv), t = invoiceTotals(inv, books.taxRates, dp, ctx), cust = books.contacts.find(c => c.id === inv.customerId);
    inv.lines.forEach((l, i) => {
      const tr = books.taxRates.find(x => x.id === l.taxRateId), item = books.items.find(x => x.id === l.itemId), net = t.lines[i].net;
      out.push({ inv, cust, line: l, item, net, rate: tr?.rate ?? 0, parts: tr ? taxParts(tr, net, ctx, item, dp) : [], total: t.total, invShipping: t.shipping });
    });
  }
  return out;
}
const sum = (xs: number[]) => roundTo(xs.reduce((a, b) => a + b, 0));
const of = (parts: { kind: string; amount: number }[], ...kinds: string[]) => sum(parts.filter(p => kinds.includes(p.kind)).map(p => p.amount));

// ── India ──────────────────────────────────────────────────────────────────────────────────────────────────────────
export function gstr1(books: Books, from: string, to: string) {
  const ls = lines(books, from, to), byInv = new Map<string, typeof ls>();
  for (const l of ls) byInv.set(l.inv.id, [...(byInv.get(l.inv.id) ?? []), l]);
  const b2b = [], exports = [], b2c = new Map<string, { pos: string; rate: number; taxable: number; igst: number; cgst: number; sgst: number }>();
  for (const group of byInv.values()) {
    const { inv, cust } = group[0], taxable = sum(group.map(g => g.net)), parts = group.flatMap(g => g.parts);
    const row = { number: inv.number, date: inv.date, customer: cust?.name ?? '', value: group[0].total, pos: inStateLabel(cust?.region || books.company.region), taxable, igst: of(parts, 'igst'), cgst: of(parts, 'cgst'), sgst: of(parts, 'sgst', 'utgst') };
    if (cust && cust.country !== 'IN') exports.push({ ...row, country: cust.country });
    else if (cust?.taxId && validGstin(cust.taxId)) b2b.push({ ...row, gstin: cust.taxId.toUpperCase() });
    else for (const g of group) {
      const k = `${row.pos}|${g.rate}`, e = b2c.get(k) ?? { pos: row.pos, rate: g.rate, taxable: 0, igst: 0, cgst: 0, sgst: 0 };
      e.taxable = roundTo(e.taxable + g.net); e.igst = roundTo(e.igst + of(g.parts, 'igst')); e.cgst = roundTo(e.cgst + of(g.parts, 'cgst')); e.sgst = roundTo(e.sgst + of(g.parts, 'sgst', 'utgst')); b2c.set(k, e);
    }
  }
  const hsn = new Map<string, { hsn: string; desc: string; unit: string; qty: number; taxable: number; igst: number; cgst: number; sgst: number }>();
  for (const l of ls) {
    const code = l.item?.hsn?.trim() || '—', unit = l.item?.unit ?? 'NOS', k = `${code}|${unit}|${l.rate}`, e = hsn.get(k) ?? { hsn: code, desc: l.item?.name ?? l.line.desc, unit, qty: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0 };
    e.qty = roundTo(e.qty + l.line.qty, 3); e.taxable = roundTo(e.taxable + l.net); e.igst = roundTo(e.igst + of(l.parts, 'igst')); e.cgst = roundTo(e.cgst + of(l.parts, 'cgst')); e.sgst = roundTo(e.sgst + of(l.parts, 'sgst', 'utgst')); hsn.set(k, e);
  }
  return { b2b, b2c: [...b2c.values()], exports, hsn: [...hsn.values()] };
}
export function gstr3b(books: Books, from: string, to: string) {
  const ls = lines(books, from, to), dom = ls.filter(l => !l.cust || l.cust.country === 'IN');
  const taxed = dom.filter(l => l.rate > 0), nil = dom.filter(l => l.rate === 0), exp = ls.filter(l => l.cust && l.cust.country !== 'IN'), parts = taxed.flatMap(l => l.parts);
  const outward = { taxable: sum(taxed.map(l => l.net)), igst: of(parts, 'igst'), cgst: of(parts, 'cgst'), sgst: of(parts, 'sgst', 'utgst') };
  const itc = { igst: 0, cgst: 0, sgst: 0 };
  return { outward, zeroRated: { taxable: sum(exp.map(l => l.net)) }, nilRated: { taxable: sum(nil.map(l => l.net)) }, itc,
    payable: { igst: roundTo(outward.igst - itc.igst), cgst: roundTo(outward.cgst - itc.cgst), sgst: roundTo(outward.sgst - itc.sgst) } };
}

// ── Australia ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** BAS GST labels. G1 includes GST; the ATO asks for whole dollars, so `whole` drops the cents. */
export function bas(books: Books, from: string, to: string) {
  const ls = lines(books, from, to), invs = [...new Map(ls.map(l => [l.inv.id, l])).values()];
  const g1 = sum(invs.map(l => l.total)), g2 = sum(invs.filter(l => l.cust && l.cust.country !== 'AU').map(l => l.total));
  const g3 = sum(ls.filter(l => (!l.cust || l.cust.country === 'AU') && l.rate === 0).map(l => l.net)), a1 = of(ls.flatMap(l => l.parts), 'gst'), b1 = 0;
  const whole = (n: number) => Math.floor(n);
  return { g1, g2, g3, a1, b1, net: roundTo(a1 - b1), whole: { g1: whole(g1), g2: whole(g2), g3: whole(g3), a1: whole(a1), b1: whole(b1) } };
}

// ── United States ──────────────────────────────────────────────────────────────────────────────────────────────
export function salesTaxByState(books: Books, from: string, to: string) {
  const rows = new Map<string, { state: string; name: string; gross: number; exempt: number; taxable: number; tax: number }>();
  for (const l of lines(books, from, to)) {
    if (l.cust && l.cust.country !== 'US') continue;
    const st = usState(l.cust?.region) ?? usState(books.company.region), code = st?.code ?? '—';
    const e = rows.get(code) ?? { state: code, name: st?.name ?? 'No state', gross: 0, exempt: 0, taxable: 0, tax: 0 };
    const tax = of(l.parts, 'sales'); e.gross = roundTo(e.gross + l.net);
    if (tax > 0) { e.taxable = roundTo(e.taxable + l.net); e.tax = roundTo(e.tax + tax); } else e.exempt = roundTo(e.exempt + l.net);
    rows.set(code, e);
  }
  const list = [...rows.values()].sort((a, b) => a.state.localeCompare(b.state));
  return { rows: list, total: { gross: sum(list.map(r => r.gross)), exempt: sum(list.map(r => r.exempt)), taxable: sum(list.map(r => r.taxable)), tax: sum(list.map(r => r.tax)) } };
}

// ── checks before an invoice is sent ───────────────────────────────────────────────────────────────────────────────
/** Missing details that the country's rules expect on an invoice. Warnings only; the invoice can still be saved. */
export function complianceIssues(books: Books, inv: Invoice): string[] {
  const co = books.company, cust = books.contacts.find(c => c.id === inv.customerId), out: string[] = [], idName = taxIdName(co.country);
  const total = invoiceTotals(inv, books.taxRates, minorDigits(co.currency), taxContext(books, inv)).total;
  switch (regimeOf(co.country)) {
    case 'in-gst':
      if (!co.taxId) out.push(`Add your ${idName} in company settings.`); else if (!validGstin(co.taxId)) out.push(`Your ${idName} does not look right.`);
      if (!inStateCode(co.region)) out.push('Choose your state in company settings; it decides CGST/SGST or IGST.');
      if (cust?.country === 'IN' && !inStateCode(cust.region)) out.push('Choose the customer’s state (place of supply).');
      if (cust?.taxId && !validGstin(cust.taxId)) out.push('The customer’s GSTIN does not look right.');
      if (inv.lines.some(l => !books.items.find(i => i.id === l.itemId)?.hsn)) out.push('Add HSN/SAC codes to the items for GSTR-1.');
      break;
    case 'au-gst':
      if (!co.taxId) out.push('Add your ABN in company settings.'); else if (!validAbn(co.taxId)) out.push('Your ABN does not look right.');
      if (total >= AU_BUYER_ABN_FROM && !cust?.taxId && !cust?.company) out.push('Sales of A$1,000 or more need the buyer’s name or ABN on the tax invoice.');
      if (cust?.taxId && !validAbn(cust.taxId)) out.push('The customer’s ABN does not look right.');
      break;
    case 'us-sales':
      if (cust?.country === 'US' && !usState(cust.region)) out.push('Choose the customer’s state so the right sales tax applies.');
      if (cust?.country === 'US' && usState(cust.region) && !cust.taxExempt && inv.lines.some(l => { const tr = books.taxRates.find(t => t.id === l.taxRateId); return tr?.jurisdiction && tr.jurisdiction !== usState(cust.region)!.code; }))
        out.push(`Some lines use another state’s rate; ${usState(cust.region)!.name} rates apply to this customer.`);
      break;
  }
  return out;
}
