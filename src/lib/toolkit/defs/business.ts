import { consumer as c, sel, num, fmt, ToolError } from '../define';
import type { ToolDef, ToolOpts, ToolOutput } from '../types';
import { combine, member } from '../combine';
import { formatMoney } from '../countries';
import { salary, freelance } from './utilities';

const B = 'business' as const;
const NONE = { input: 'none', live: true } as const;
const N = (v: unknown) => Number(v);
const need = (...v: number[]) => { if (v.some(x => !Number.isFinite(x))) throw new ToolError('Fill in every number.'); };
const money = (v: number) => formatMoney(v, 2);
const pct = (v: number, d = 2) => (Number.isFinite(v) ? v.toFixed(d) + '%' : '—');
const calc = (id: string, name: string, icon: string, description: string, options: ToolDef['options'], run: (o: ToolOpts) => ToolOutput): ToolDef => c(B, { id, name, icon, description, ...NONE, options, run: (_s, o) => run(o) });

const margin = calc('profit-margin', 'Profit Margin', 'percent', 'Gross margin and markup from cost and price — or the price needed for a target margin.', [num('cost', 'Cost', 60, 0), num('price', 'Selling price', 100, 0), num('target', 'Target margin % (optional)', 0, 0, 99.9)], o => {
  const [co, pr, tg] = [N(o.cost), N(o.price), N(o.target)]; need(co, pr, tg); if (pr <= 0) throw new ToolError('Selling price must be above zero.');
  const profit = pr - co, st: [string, string][] = [['Profit', money(profit)], ['Margin', pct((profit / pr) * 100)], ['Markup', co > 0 ? pct((profit / co) * 100) : '—']];
  if (tg > 0) st.push([`Price for ${tg}% margin`, money(co / (1 - tg / 100))]);
  return { text: `You keep ${money(profit)} on every ${money(pr)} sale (${pct((profit / pr) * 100, 1)}).`, stats: st };
});
const markup = calc('markup-calculator', 'Markup Calculator', 'percent', 'Selling price from cost and markup %, or the markup you are already charging.', [sel('mode', 'Find', [['price', 'Price from cost + markup %'], ['markup', 'Markup % from cost + price']]), num('cost', 'Cost', 40, 0), num('markup', 'Markup %', 50, 0), num('price', 'Selling price', 60, 0)], o => {
  const co = N(o.cost); need(co);
  if (o.mode === 'markup') { const pr = N(o.price); need(pr); if (co <= 0) throw new ToolError('Cost must be above zero.'); return { text: `Markup ${pct(((pr - co) / co) * 100)}`, stats: [['Markup', pct(((pr - co) / co) * 100)], ['Margin', pr ? pct(((pr - co) / pr) * 100) : '—'], ['Profit', money(pr - co)]] }; }
  const pr = co * (1 + N(o.markup) / 100); return { text: `Sell at ${money(pr)}`, stats: [['Selling price', money(pr)], ['Profit', money(pr - co)], ['Margin', pr ? pct(((pr - co) / pr) * 100) : '—']] };
});
const breakEven = calc('break-even-calculator', 'Break-Even Calculator', 'chart', 'Units and revenue needed to cover fixed costs.', [num('fixed', 'Fixed costs (per period)', 12000, 0), num('price', 'Price per unit', 50, 0), num('var', 'Variable cost per unit', 20, 0), num('target', 'Target profit (optional)', 0, 0)], o => {
  const [f, p, v, t] = [N(o.fixed), N(o.price), N(o.var), N(o.target)]; need(f, p, v, t); const cm = p - v; if (cm <= 0) throw new ToolError('Price must be higher than the variable cost per unit.');
  const be = f / cm, tu = (f + t) / cm; return { text: `Sell ${Math.ceil(be)} units to break even.`, stats: [['Break-even units', fmt(Math.ceil(be), 0)], ['Break-even revenue', money(Math.ceil(be) * p)], ['Contribution / unit', money(cm)], ['Contribution margin', pct((cm / p) * 100)], ...(t > 0 ? [[`Units for ${money(t)} profit`, fmt(Math.ceil(tu), 0)] as [string, string]] : [])] };
});
const roas = calc('roas-calculator', 'ROAS Calculator', 'chart', 'Return on ad spend, with break-even ROAS from your margin.', [num('rev', 'Revenue from ads', 15000, 0), num('spend', 'Ad spend', 3000, 0), num('margin', 'Gross margin % (optional)', 40, 0, 100)], o => {
  const [r, s, m] = [N(o.rev), N(o.spend), N(o.margin)]; need(r, s, m); if (s <= 0) throw new ToolError('Ad spend must be above zero.');
  const ro = r / s; const be = m > 0 ? 100 / m : NaN; return { text: `${ro.toFixed(2)}x return — every 1 spent brings ${ro.toFixed(2)}.`, stats: [['ROAS', ro.toFixed(2) + 'x'], ['Return', pct(((r - s) / s) * 100, 1)], ...(m > 0 ? [['Break-even ROAS', be.toFixed(2) + 'x'] as [string, string], ['Profit after ads', money((r * m) / 100 - s)] as [string, string], ['Status', ro >= be ? 'Profitable' : 'Losing money'] as [string, string]] : [])] };
});
const revenue = calc('revenue-calculator', 'Revenue Calculator', 'chart', 'Projected revenue from price, units and growth.', [num('price', 'Price per unit', 29, 0), num('units', 'Units per month', 400, 0), num('growth', 'Monthly growth %', 5, -50, 100), num('months', 'Months', 12, 1, 120)], o => {
  const [p, u, g, m] = [N(o.price), N(o.units), N(o.growth) / 100, Math.floor(N(o.months))]; need(p, u, g, m); let total = 0, units = u; const rows: string[] = [];
  for (let i = 1; i <= m; i++) { const r = units * p; total += r; if (i <= 24) rows.push(`Month ${String(i).padStart(2)}  ${fmt(Math.round(units), 0).padStart(9)} units  ${money(r).padStart(14)}`); units *= 1 + g; }
  return { text: rows.join('\n'), stats: [['Total revenue', money(total)], ['First month', money(u * p)], ['Last month', money(u * Math.pow(1 + g, m - 1) * p)], ['Average / month', money(total / m)]] };
});
const commission = calc('commission-calculator', 'Commission Calculator', 'percent', 'Commission on a sale: flat rate, tiered, or with a base salary.', [num('sales', 'Sales amount', 25000, 0), sel('type', 'Structure', [['flat', 'Flat rate'], ['tier', 'Tiered (rate rises above threshold)']]), num('rate', 'Rate %', 5, 0, 100), num('thresh', 'Tier threshold', 20000, 0), num('rate2', 'Rate above threshold %', 8, 0, 100), num('base', 'Base salary (optional)', 0, 0)], o => {
  const [s, r, th, r2, b] = [N(o.sales), N(o.rate), N(o.thresh), N(o.rate2), N(o.base)]; need(s, r, th, r2, b);
  const com = o.type === 'tier' ? Math.min(s, th) * (r / 100) + Math.max(0, s - th) * (r2 / 100) : s * (r / 100);
  return { text: `Commission ${money(com)}`, stats: [['Commission', money(com)], ['Effective rate', s ? pct((com / s) * 100) : '—'], ['Total pay', money(com + b)]] };
});
const invoiceHours = calc('invoice-hours', 'Invoice Hours', 'clock', 'Turn hours and minutes into a billable amount, with rounding.', [num('h', 'Hours', 7, 0), num('m', 'Minutes', 40, 0, 59), num('rate', 'Hourly rate', 85, 0), sel('round', 'Round time up to', [['0', 'No rounding'], ['5', '5 minutes'], ['15', '15 minutes'], ['30', '30 minutes'], ['60', '1 hour']]), num('tax', 'Tax %', 0, 0, 100)], o => {
  let min = N(o.h) * 60 + N(o.m); need(min, N(o.rate)); const r = N(o.round); if (r > 0) min = Math.ceil(min / r) * r; const sub = (min / 60) * N(o.rate), tax = sub * (N(o.tax) / 100);
  return { text: `${Math.floor(min / 60)}h ${min % 60}m × ${money(N(o.rate))}/h = ${money(sub)}`, stats: [['Billable time', `${Math.floor(min / 60)}h ${min % 60}m`], ['Decimal hours', (min / 60).toFixed(2)], ['Amount', money(sub)], ['Tax', money(tax)], ['Total', money(sub + tax)]] };
});
const ratioCalc = (id: string, name: string, desc: string, aLabel: string, bLabel: string, aDef: number, bDef: number, out: (a: number, b: number) => [string, string][]): ToolDef =>
  calc(id, name, 'chart', desc, [num('a', aLabel, aDef, 0), num('b', bLabel, bDef, 0)], o => { const [a, b] = [N(o.a), N(o.b)]; need(a, b); const st = out(a, b); return { text: st.map(([k, v]) => `${k}: ${v}`).join('\n'), stats: st }; });
const conversion = ratioCalc('conversion-rate', 'Conversion Rate', 'Share of visitors who take the action you want.', 'Conversions', 'Visitors', 120, 4800, (a, b) => { if (b <= 0) throw new ToolError('Visitors must be above zero.'); if (a > b) throw new ToolError('Conversions cannot exceed visitors.'); return [['Conversion rate', pct((a / b) * 100)], ['Visitors per conversion', fmt(b / (a || NaN), 1)]]; });
const ctr = ratioCalc('ctr-calculator', 'CTR Calculator', 'Click-through rate: clicks divided by impressions.', 'Clicks', 'Impressions', 340, 25000, (a, b) => { if (b <= 0) throw new ToolError('Impressions must be above zero.'); if (a > b) throw new ToolError('Clicks cannot exceed impressions.'); return [['CTR', pct((a / b) * 100)], ['Impressions per click', fmt(b / (a || NaN), 1)]]; });
const cpm = ratioCalc('cpm-calculator', 'CPM Calculator', 'Cost per thousand impressions (or the spend for a CPM).', 'Ad spend', 'Impressions', 500, 120000, (a, b) => { if (b <= 0) throw new ToolError('Impressions must be above zero.'); return [['CPM', money((a / b) * 1000)], ['Cost per impression', (a / b).toFixed(5)]]; });
const cpc = ratioCalc('cpc-calculator', 'CPC Calculator', 'Cost per click from spend and clicks.', 'Ad spend', 'Clicks', 500, 340, (a, b) => { if (b <= 0) throw new ToolError('Clicks must be above zero.'); return [['CPC', money(a / b)], ['Clicks per 100 spend', fmt((b / a) * 100, 1)]]; });

const B0 = { category: B, audience: 'consumer', countryAware: true } as const;
const documents = c(B, { id: 'document-generator', name: 'Invoice & Document Generator', icon: 'briefcase', input: 'none', custom: 'document', keywords: ['invoice', 'receipt', 'quote', 'purchase order', 'proforma', 'bill', 'expense report', 'packing slip', 'credit note'], description: 'Create an invoice, receipt, quote, purchase order, proforma invoice, bill, expense report, packing slip or credit note — download as PDF.', run: () => '' });
const bizCalcs = combine({ id: 'business-calculators', name: 'Margin, Break-even & Revenue', description: 'Profit margin and markup, break-even point, revenue projections and sales commission.', icon: 'chart', keywords: ['profit margin', 'markup', 'break even', 'revenue', 'commission'], ...B0 }, [member('margin', 'Profit margin', margin), member('markup', 'Markup', markup), member('breakeven', 'Break-even', breakEven), member('revenue', 'Revenue projection', revenue), member('commission', 'Commission', commission)]);
const adMetrics = combine({ id: 'ad-metrics', name: 'Ad & Marketing Metrics', description: 'ROAS, CTR, CPC, CPM and conversion rate.', icon: 'chart', keywords: ['roas', 'ctr', 'cpc', 'cpm', 'conversion rate', 'click through rate'], ...B0 }, [member('roas', 'ROAS', roas), member('ctr', 'Click-through rate (CTR)', ctr), member('cpc', 'Cost per click (CPC)', cpc), member('cpm', 'Cost per 1000 views (CPM)', cpm), member('conversion', 'Conversion rate', conversion)]);
const payTools = combine({ id: 'work-pay-calculators', name: 'Salary, Freelance Rate & Billable Hours', description: 'Convert pay between hourly and yearly, work out a freelance rate, or bill time with rounding.', icon: 'briefcase', keywords: ['salary', 'hourly rate', 'freelance rate', 'invoice hours'], ...B0 }, [member('salary', 'Salary converter', salary), member('freelance', 'Freelance rate', freelance), member('hours', 'Billable hours', invoiceHours)]);

// GST and VAT: add tax to a price or take it out, with country presets. India splits GST into CGST + SGST within a
// state and charges IGST between states; each part is rounded to the cent, as on a tax invoice.
const GST_FIXED: Record<string, [number, string]> = { au: [10, 'GST'], nz: [15, 'GST'], sg: [9, 'GST'], ae: [5, 'VAT'], my: [8, 'SST'] };
const gstVat = c(B, { id: 'gst-vat-calculator', name: 'GST & VAT Calculator', icon: 'percent', ...NONE,
  description: 'Add GST or VAT to a price, or take it out of a tax-inclusive one. Presets for India (CGST + SGST or IGST), Australia, New Zealand, the UK, Canada, Singapore and the UAE.',
  keywords: ['gst', 'vat', 'cgst', 'sgst', 'igst', 'hst', 'tax inclusive', 'tax exclusive', 'remove gst', 'add vat', 'reverse gst', 'bas', 'tax invoice'],
  options: [
    sel('country', 'Country', [['in', 'India GST'], ['au', 'Australia GST 10%'], ['nz', 'New Zealand GST 15%'], ['gb', 'United Kingdom VAT'], ['ca', 'Canada GST/HST'], ['sg', 'Singapore GST 9%'], ['ae', 'UAE VAT 5%'], ['my', 'Malaysia SST 8%'], ['other', 'Other rate']]),
    sel('mode', 'I have the price', [['add', 'Before tax (add tax)'], ['remove', 'Including tax (take tax out)']]),
    num('amount', 'Amount', 1000, 0),
    num('rate', 'Rate % (India, UK, Canada, other)', 18, 0),
    sel('supply', 'India: supply', [['intra', 'Within the same state (CGST + SGST)'], ['inter', 'Between states or UTs (IGST)']]),
  ],
  run: (_s, o) => {
    const amount = N(o.amount), country = String(o.country), fixed = GST_FIXED[country];
    const rate = fixed ? fixed[0] : N(o.rate), name = fixed ? fixed[1] : country === 'in' ? 'GST' : country === 'gb' ? 'VAT' : country === 'ca' ? 'GST/HST' : 'Tax';
    need(amount, rate); if (rate < 0 || rate > 100) throw new ToolError('The rate must be between 0 and 100%.');
    const r2 = (x: number) => Math.round((x + Number.EPSILON * Math.sign(x)) * 100) / 100;
    const net = r2(o.mode === 'remove' ? amount / (1 + rate / 100) : amount);
    const parts: [string, number][] = country === 'in' && o.supply !== 'inter'
      ? [[`CGST ${+(rate / 2).toFixed(3)}%`, r2(net * rate / 200)], [`SGST ${+(rate / 2).toFixed(3)}%`, r2(net * rate / 200)]]
      : [[country === 'in' ? `IGST ${rate}%` : `${name} ${rate}%`, r2(net * rate / 100)]];
    const tax = r2(parts.reduce((a, [, v]) => a + v, 0)), gross = o.mode === 'remove' ? r2(amount) : r2(net + tax), netOut = o.mode === 'remove' ? r2(gross - tax) : net;
    return {
      text: o.mode === 'remove' ? `${money(gross)} includes ${money(tax)} ${country === 'in' ? 'GST' : name}; the price before tax is ${money(netOut)}.` : `${money(netOut)} plus ${money(tax)} ${country === 'in' ? 'GST' : name} is ${money(gross)}.`,
      stats: [['Price before tax', money(netOut)], ...parts.map(([l, v]) => [l, money(v)] as [string, string]), ['Total tax', money(tax)], ['Price including tax', money(gross)],
        ['Tax fraction of the total', gross ? pct((tax / gross) * 100) : '—']],
    };
  },
});

export const businessTools: ToolDef[] = [documents, bizCalcs, adMetrics, payTools, gstVat];
