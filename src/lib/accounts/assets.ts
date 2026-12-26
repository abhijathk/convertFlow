// Fixed assets: a register, a yearly depreciation schedule (straight line or written-down value, pro-rata by days in the
// first and last year), the journal entries that post it, and the entry for selling or scrapping an asset.
// An asset's cost is posted the usual way (a bill or journal to its asset ledger); the register adds the depreciation.
import { financialYear, daysBetween, roundTo, isLocked, minorDigits, isoToday, type Books, type FixedAsset, type Voucher, type Id } from './model';

export interface DepRow { fy: string; from: string; to: string; opening: number; depreciation: number; accumulated: number; closing: number }

/** The depreciation of one asset for every financial year it is in service, up to and including `upTo`.
 *  A year is the full financial year, or ends on the disposal date. `opening` and `closing` are written-down values. */
export function assetSchedule(books: Books, a: FixedAsset, upTo = '9999-12-31'): DepRow[] {
  const dp = minorDigits(books.company.currency), start = books.company.fyStartMonth, salvage = Math.max(0, a.salvage ?? 0), depreciable = Math.max(0, roundTo(a.cost - salvage, dp));
  const rows: DepRow[] = []; let accumulated = 0, fy = financialYear(a.purchaseDate, start);
  for (let guard = 0; guard < 120 && fy.from <= upTo && (!a.disposedOn || fy.from <= a.disposedOn); guard++) {
    const from = a.purchaseDate > fy.from ? a.purchaseDate : fy.from, to = a.disposedOn && a.disposedOn < fy.to ? a.disposedOn : fy.to;
    if (to >= from && to <= upTo) {
      const frac = (daysBetween(from, to) + 1) / (daysBetween(fy.from, fy.to) + 1), base = a.method === 'wdv' ? a.cost - accumulated : depreciable;
      const raw = base * (a.ratePct / 100) * frac, room = Math.max(0, depreciable - accumulated), dep = roundTo(Math.min(raw, room), dp), opening = roundTo(a.cost - accumulated, dp);
      accumulated = roundTo(accumulated + dep, dp); rows.push({ fy: fy.label, from, to, opening, depreciation: dep, accumulated, closing: roundTo(a.cost - accumulated, dp) });
    }
    const next = new Date(Date.parse(fy.to + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10); fy = financialYear(next, start);
  }
  return rows;
}

function ensureLedgers(books: Books) {
  const add = (id: string, name: string, group: string) => { if (!books.ledgers.some(l => l.id === id)) books.ledgers.push({ id, name, group, opening: 0, system: id }); };
  add('depreciation', 'Depreciation', 'indirect-expenses'); add('accum-dep', 'Accumulated depreciation', 'fixed-assets'); add('asset-sale', 'Profit or loss on sale of assets', 'indirect-expenses');
}
const sorted = (vs: Voucher[]) => vs.sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number));

/** Post depreciation for every year that ended on or before `upTo`. Safe to run again: unlocked entries are rebuilt, entries in a
 *  locked or closed period are left as they are, and anything that would land in a locked period is reported. */
export function postDepreciation(books: Books, upTo: string): { posted: number; skipped: string[] } {
  ensureLedgers(books);
  const want = new Map<string, Voucher>(), skipped: string[] = [];
  (books.assets ?? []).forEach((a, i) => {
    for (const r of assetSchedule(books, a, upTo)) if (r.depreciation > 0) {
      const id = `dep-${a.id}-${r.to}`;
      want.set(id, { id, type: 'journal', number: `DEP-${r.fy}-${i + 1}`, date: r.to, ref: 'depreciation', narration: `Depreciation ${r.fy}: ${a.name}`, lines: [{ ledger: 'depreciation', debit: r.depreciation, credit: 0 }, { ledger: 'accum-dep', debit: 0, credit: r.depreciation }] });
    }
  });
  const keep = books.vouchers.filter(v => v.ref !== 'depreciation' || v.date > upTo || isLocked(books, v.date)), have = new Set(keep.map(v => v.id));
  // `posted` counts entries that are new or different; rebuilding an identical one changes nothing
  const old = new Map(books.vouchers.filter(v => v.ref === 'depreciation').map(v => [v.id, JSON.stringify(v)]));
  let posted = 0; const add: Voucher[] = [];
  for (const [id, v] of want) {
    if (have.has(id)) continue;
    if (isLocked(books, v.date)) { skipped.push(`${v.narration} (${v.date} is locked)`); continue; }
    add.push(v); if (old.get(id) !== JSON.stringify(v)) posted++;
  }
  books.vouchers = sorted([...keep, ...add]);
  return { posted, skipped };
}

/** Sell or scrap an asset: depreciation to the date is posted, then the cost and accumulated depreciation come off and the
 *  difference with the money received is the profit or loss. Returns an error message, or null. */
export function disposeAsset(books: Books, id: Id, date: string, proceeds: number, proceedsLedger: Id): string | null {
  const a = books.assets?.find(x => x.id === id); if (!a) return 'Asset not found.';
  if (a.disposedOn) return 'This asset is already disposed of.';
  if (date < a.purchaseDate) return 'The disposal date is before the purchase date.';
  if (isLocked(books, date)) return `${date} is in a locked period.`;
  if (!(proceeds >= 0) || !Number.isFinite(proceeds)) return 'Enter the amount received (0 if scrapped).';
  if (proceeds > 0 && !books.ledgers.some(l => l.id === proceedsLedger)) return 'Choose where the money went.';
  a.disposedOn = date; a.proceeds = roundTo(proceeds); a.proceedsLedger = proceeds > 0 ? proceedsLedger : undefined;
  const r = postDepreciation(books, date); if (r.skipped.length) { a.disposedOn = a.proceeds = a.proceedsLedger = undefined; return `Depreciation cannot be posted: ${r.skipped[0]}`; }
  const accum = assetSchedule(books, a).at(-1)?.accumulated ?? 0, lines = [] as Voucher['lines'];
  if (a.proceeds) lines.push({ ledger: proceedsLedger, debit: a.proceeds, credit: 0 });
  if (accum) lines.push({ ledger: 'accum-dep', debit: accum, credit: 0 });
  lines.push({ ledger: a.ledger, debit: 0, credit: a.cost });
  const diff = roundTo(lines.reduce((s, l) => s + l.debit - l.credit, 0)); // debits short → a gain
  if (diff) lines.push(diff > 0 ? { ledger: 'asset-sale', debit: 0, credit: diff } : { ledger: 'asset-sale', debit: -diff, credit: 0 });
  books.vouchers = sorted([...books.vouchers, { id: `disp-${a.id}`, type: 'journal', number: `DISP-${a.id.slice(0, 6)}`, date, ref: 'disposal', narration: `${a.proceeds ? 'Sale' : 'Scrapping'} of ${a.name}`, lines }]);
  return null;
}
/** Undo a disposal (depreciation after the disposal date is rebuilt the next time it is posted). */
export function reverseDisposal(books: Books, id: Id): string | null {
  const a = books.assets?.find(x => x.id === id); if (!a?.disposedOn) return 'This asset is not disposed of.';
  if (isLocked(books, a.disposedOn)) return `${a.disposedOn} is in a locked period.`;
  books.vouchers = books.vouchers.filter(v => v.id !== `disp-${a.id}` && !(v.ref === 'depreciation' && v.id.startsWith(`dep-${a.id}-`) && v.date >= a.disposedOn!));
  a.disposedOn = a.proceeds = a.proceedsLedger = undefined; return null;
}

/** Every asset with its cost, depreciation to a date and written-down value. */
export function assetRegister(books: Books, upTo = isoToday()) {
  const rows = (books.assets ?? []).map(a => { const s = assetSchedule(books, a, upTo), accumulated = s.at(-1)?.accumulated ?? 0; return { asset: a, accumulated, wdv: a.disposedOn && a.disposedOn <= upTo ? 0 : roundTo(a.cost - accumulated), thisYear: s.at(-1)?.depreciation ?? 0, schedule: s }; });
  const live = rows.filter(r => !(r.asset.disposedOn && r.asset.disposedOn <= upTo));
  return { rows, cost: roundTo(live.reduce((s, r) => s + r.asset.cost, 0)), accumulated: roundTo(live.reduce((s, r) => s + r.accumulated, 0)), wdv: roundTo(live.reduce((s, r) => s + r.wdv, 0)) };
}
