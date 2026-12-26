// Closing a financial year: the profit (or loss) moves from the income and expense ledgers into retained earnings, so the
// next year starts with those ledgers at zero and the balance sheet carries the result forward. The year is then locked.
// The closing entry is marked, so reports for the closed year itself still show its income and expenses.
import { ledgerBalances, natureOf, financialYear, roundTo, isoToday, openingDifference, docType, type Books, type Voucher, type VoucherLine, type Id } from './model';
import { assetSchedule } from './assets';

const RETAINED = 'retained';
function retainedLedger(books: Books): Id {
  if (!books.ledgers.some(l => l.id === RETAINED)) books.ledgers.push({ id: RETAINED, name: 'Retained earnings (closed years)', group: 'reserves', opening: 0, system: RETAINED });
  return RETAINED;
}
const closed = (books: Books) => books.closedYears ?? [];

/** The first financial year that has ended and is not closed yet, or null. */
export function nextYearToClose(books: Books, today = isoToday()): string | null {
  const last = closed(books).at(-1)?.to, start = books.company.fyStartMonth;
  const first = [...books.invoices.map(i => i.date), ...books.payments.map(p => p.date), ...books.vouchers.map(v => v.date)].sort()[0];
  const to = last ? addYear(last, start) : first ? financialYear(first, start).to : null;
  return to && to < today ? to : null;
}
function addYear(prevEnd: string, startMonth: number): string {
  const [y, m, d] = prevEnd.split('-').map(Number), next = new Date(Date.UTC(y, m - 1, d + 1));
  return financialYear(next.toISOString().slice(0, 10), startMonth).to;
}

/** Things worth fixing before a year is closed. They are warnings; the year can still be closed. */
export function closeYearIssues(books: Books, to: string): string[] {
  const out: string[] = [], fy = financialYear(to, books.company.fyStartMonth);
  const drafts = books.invoices.filter(i => i.status === 'draft' && docType(i).posts && i.date >= fy.from && i.date <= fy.to).length;
  if (drafts) out.push(`${drafts} draft ${drafts === 1 ? 'document is' : 'documents are'} dated in this year and will not be in the books. Send or delete ${drafts === 1 ? 'it' : 'them'} first.`);
  const unposted = (books.assets ?? []).filter(a => assetSchedule(books, a, to).some(r => r.to <= to && r.depreciation > 0 && !books.vouchers.some(v => v.id === `dep-${a.id}-${r.to}`)));
  if (unposted.length) out.push(`Depreciation for ${unposted.map(a => a.name).join(', ')} is not posted for this year.`);
  if (Math.abs(openingDifference(books)) >= 0.005) out.push('The opening balances do not balance.');
  return out;
}

export type CloseResult = { ok: true; profit: number; voucher: Voucher | null } | { ok: false; error: string };
/** Close the financial year ending on `to`. Years must be closed in order and only once they have ended. */
export function closeYear(books: Books, to: string, today = isoToday(), at = new Date().toISOString()): CloseResult {
  const fy = financialYear(to, books.company.fyStartMonth);
  if (fy.to !== to) return { ok: false, error: `${to} is not the last day of a financial year.` };
  if (to >= today) return { ok: false, error: 'A year can be closed only after it has ended.' };
  const done = closed(books), last = done.at(-1);
  if (done.some(c => c.to === to)) return { ok: false, error: 'This year is already closed.' };
  if (last && to < last.to) return { ok: false, error: 'Years are closed in order; a later year is already closed.' };
  const bal = ledgerBalances(books, to), lines: VoucherLine[] = [];
  for (const l of books.ledgers) {
    const n = natureOf(l.group); if (n !== 'income' && n !== 'expense') continue;
    const c = roundTo(bal.get(l.id)?.closing ?? 0); if (Math.abs(c) < 0.005) continue;
    lines.push(c > 0 ? { ledger: l.id, debit: 0, credit: c } : { ledger: l.id, debit: -c, credit: 0 });
  }
  let voucher: Voucher | null = null, profit = 0;
  if (lines.length) {
    const diff = roundTo(lines.reduce((a, l) => a + l.debit - l.credit, 0)), r = retainedLedger(books);
    lines.push(diff > 0 ? { ledger: r, debit: 0, credit: diff } : { ledger: r, debit: -diff, credit: 0 }); profit = diff;
    voucher = { id: `close-${to}`, type: 'journal', number: `CLS-${fy.label}`, date: to, lines, closing: true, narration: `Year-end close ${fy.label}: ${profit >= 0 ? 'profit' : 'loss'} moved to retained earnings` };
    books.vouchers = [...books.vouchers, voucher].sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number));
  }
  books.closedYears = [...done, { to, profit, at, prevLock: books.company.lockedUntil }];
  if (!books.company.lockedUntil || books.company.lockedUntil < to) books.company.lockedUntil = to;
  return { ok: true, profit, voucher };
}

/** Undo the most recent close (only the latest year can be reopened): removes the closing entry and restores the earlier lock. */
export function reopenYear(books: Books, to: string): string | null {
  const done = closed(books), last = done.at(-1);
  if (!last || last.to !== to) return last ? `Only the latest closed year (${last.to}) can be reopened.` : 'No year is closed.';
  books.vouchers = books.vouchers.filter(v => v.id !== `close-${to}`);
  books.closedYears = done.slice(0, -1);
  books.company.lockedUntil = last.prevLock;
  return null;
}
