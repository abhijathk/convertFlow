<script lang="ts">
  // Accounts: invoicing and simple double-entry books in the browser. Everything is saved on this device.
  import { onMount } from 'svelte';
  import { COUNTRY_CHOICES, getCountry, initRegion } from '../lib/toolkit/countries';
  import { TEMPLATES } from '../lib/toolkit/doc-templates';
  import { addressFormat } from '../lib/toolkit/address-format';
  import { saveFile } from '../lib/save-file';
  import AddressFields from './accounts/AddressFields.svelte';
  import { totalsOf, invoiceStatus, receivables, trialBalance, ledgerBalances, groupOf, natureOf, financialYear, isoToday, fmtMoney, minorDigits, AGEING, GROUPS, VOUCHER_TYPES, nextVoucherNumber, validateVoucher, ledgerStatement, openingDifference, ledgerInUse, groupTotals, isCashOrBank, newId, repost, type Books, type Invoice, type Contact, type Item, type Payment, type InvoiceStatus, type Ledger, type Voucher } from '../lib/accounts/model';
  import { regimeOf, IN_STATES, AU_STATES, US_STATES, usRateFor, taxIdName, validGstin, validAbn, validEin } from '../lib/accounts/tax';
  import { gstr1, gstr3b, bas, salesTaxByState, complianceIssues } from '../lib/accounts/tax-reports';
  import { loadBooks, saveBooks, createCompany, blankContact, blankItem, blankInvoice, blankPayment, upsert, remove, exportBackup, importBackup, clearBooks } from '../lib/accounts/store';

  type View = 'dashboard' | 'invoices' | 'customers' | 'items' | 'payments' | 'vouchers' | 'ledgers' | 'reports' | 'settings';
  const NAV: { key: View; label: string }[] = [
    { key: 'dashboard', label: 'Dashboard' }, { key: 'invoices', label: 'Invoices' }, { key: 'customers', label: 'Customers' },
    { key: 'items', label: 'Items' }, { key: 'payments', label: 'Payments' }, { key: 'vouchers', label: 'Vouchers' }, { key: 'ledgers', label: 'Ledgers' }, { key: 'reports', label: 'Reports' }, { key: 'settings', label: 'Company' },
  ];
  let books = $state<Books | null>(null), view = $state<View>('dashboard'), toast = $state(''), loaded = $state(false);
  let editing = $state<{ kind: 'invoice'; rec: Invoice } | { kind: 'contact'; rec: Contact } | { kind: 'item'; rec: Item } | { kind: 'payment'; rec: Payment } | { kind: 'voucher'; rec: Voucher } | { kind: 'ledger'; rec: Ledger } | null>(null);
  let setup = $state({ name: '', country: 'US', region: '', taxId: '', email: '', phone: '', line1: '', line2: '', city: '', postcode: '' });

  onMount(() => { books = loadBooks(); setup.country = initRegion(); loaded = true; });
  function commit() { if (!books) return; books = { ...books }; if (!saveBooks($state.snapshot(books) as Books)) flash('Could not save on this device (storage full or blocked). Download a backup.'); }
  let toastTimer: ReturnType<typeof setTimeout>;
  function flash(m: string) { toast = m; clearTimeout(toastTimer); toastTimer = setTimeout(() => (toast = ''), 3500); }

  const cur = $derived(books?.company.currency ?? 'USD'), loc = $derived(books ? getCountry(books.company.country).loc || books.company.locale : 'en-US');
  const dp = $derived(minorDigits(cur)), regime = $derived(books ? regimeOf(books.company.country) : 'vat');
  const money = (n: number) => fmtMoney(n, cur, loc);
  const day = (iso: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); return m ? new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(+m[1], +m[2] - 1, +m[3])) : iso; };
  const custName = (id: string) => books?.contacts.find(c => c.id === id)?.name ?? '—';
  const regionsFor = (country: string): string[] => (country === 'IN' ? IN_STATES.map(s => s.name) : country === 'AU' ? AU_STATES : country === 'US' ? US_STATES.map(s => s.code) : []);
  const STATUS_LABEL: Record<InvoiceStatus, string> = { draft: 'Draft', void: 'Void', paid: 'Paid', partial: 'Part paid', overdue: 'Overdue', unpaid: 'Unpaid' };

  function startCompany(e: Event) {
    e.preventDefault(); if (!setup.name.trim()) return flash('Enter your business name.');
    books = createCompany(setup); Object.assign(books.company, { line1: setup.line1 || undefined, line2: setup.line2 || undefined, city: setup.city || undefined, postcode: setup.postcode || undefined, phone: setup.phone || undefined }); commit(); flash('Company created.');
  }

  // ── dashboard ──
  const dash = $derived.by(() => {
    if (!books) return null;
    const today = isoToday(), fy = financialYear(today, books.company.fyStartMonth);
    let sales = 0, outstanding = 0, overdue = 0; const counts: Record<string, number> = {};
    for (const inv of books.invoices) { const s = invoiceStatus(inv, books, today, dp); counts[s.status] = (counts[s.status] ?? 0) + 1; if (s.status === 'draft' || s.status === 'void') continue; if (inv.date >= fy.from && inv.date <= fy.to) sales += s.total; outstanding += s.balance; if (s.status === 'overdue') overdue += s.balance; }
    const received = books.payments.filter(p => p.date >= fy.from && p.date <= fy.to).reduce((a, p) => a + p.amount, 0);
    const bal = ledgerBalances(books), cash = (bal.get('cash')?.closing ?? 0) + (bal.get('bank')?.closing ?? 0);
    const recent = [...books.invoices].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
    return { fy, sales, outstanding, overdue, received, cash, counts, recent };
  });

  // ── invoice editing ──
  function newInvoice() { if (!books) return; if (!books.contacts.some(c => c.kind === 'customer')) { flash('Add a customer first.'); view = 'customers'; editing = { kind: 'contact', rec: blankContact(books) }; return; } editing = { kind: 'invoice', rec: blankInvoice(books) }; }
  function editInvoice(inv: Invoice) { editing = { kind: 'invoice', rec: structuredClone($state.snapshot(inv)) as Invoice }; }
  function pickItem(line: Invoice['lines'][number], id: string) { const it = books?.items.find(i => i.id === id); line.itemId = id || undefined; if (it) { line.desc = it.name; line.rate = it.rate; line.taxRateId = it.taxRateId; } }
  function customerChanged(inv: Invoice) {
    // US: a customer in another state is charged that state's rate
    if (!books || regime !== 'us-sales') return; const c = books.contacts.find(x => x.id === inv.customerId); const r = c?.region ? usRateFor(c.region) : undefined; if (!r || c?.taxExempt) return;
    if (!books.taxRates.some(t => t.id === r.id)) { books.taxRates.push(r); flash(`Added ${r.name}. Edit it in Company to include local tax.`); }
    for (const l of inv.lines) { const tr = books.taxRates.find(t => t.id === l.taxRateId); if (tr && tr.rate > 0) l.taxRateId = r.id; }
    const cust = books.contacts.find(x => x.id === inv.customerId); if (cust?.paymentTerms != null) { /* keep the chosen due date */ }
  }
  function saveInvoice(status?: Invoice['status']) {
    if (!books || editing?.kind !== 'invoice') return; const inv = editing.rec;
    if (!inv.customerId) return flash('Choose a customer.'); if (!inv.lines.length || inv.lines.some(l => !l.desc.trim())) return flash('Every line needs a description.');
    if (inv.lines.some(l => !(l.qty >= 0) || !Number.isFinite(l.rate))) return flash('Check the quantities and prices.');
    if (status) inv.status = status; inv.updatedAt = new Date().toISOString();
    upsert(books, 'invoices', inv); commit(); editing = null; flash(inv.status === 'sent' ? `Invoice ${inv.number} saved and posted to the books.` : `Draft ${inv.number} saved.`);
  }
  async function downloadPdf(inv: Invoice) {
    if (!books) return;
    try { const { renderInvoicePdf } = await import('../lib/accounts/pdf'); const bytes = await renderInvoicePdf($state.snapshot(books) as Books, $state.snapshot(inv) as Invoice); await saveFile(`${inv.number}.pdf`, new Blob([bytes as BlobPart], { type: 'application/pdf' })); }
    catch (e) { flash(e instanceof Error ? e.message : 'The PDF could not be made.'); }
  }
  async function printInvoice(inv: Invoice) {
    if (!books) return;
    try {
      const { renderInvoicePdf } = await import('../lib/accounts/pdf'); const bytes = await renderInvoicePdf($state.snapshot(books) as Books, $state.snapshot(inv) as Invoice);
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' })), w = window.open(url, '_blank', 'noopener');
      if (!w) await saveFile(`${inv.number}.pdf`, new Blob([bytes as BlobPart], { type: 'application/pdf' })); setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) { flash(e instanceof Error ? e.message : 'The PDF could not be made.'); }
  }
  const draftTotals = $derived(books && editing?.kind === 'invoice' ? totalsOf(books, editing.rec as Invoice, dp) : null);
  const draftIssues = $derived(books && editing?.kind === 'invoice' && editing.rec.customerId ? complianceIssues(books, editing.rec as Invoice) : []);

  // ── contacts, items, payments ──
  function saveContact() { if (!books || editing?.kind !== 'contact') return; const c = editing.rec; if (!c.name.trim()) return flash('Enter a name.'); upsert(books, 'contacts', c); commit(); editing = null; flash('Customer saved.'); }
  function saveItem() { if (!books || editing?.kind !== 'item') return; const it = editing.rec; if (!it.name.trim()) return flash('Enter a name.'); upsert(books, 'items', it); commit(); editing = null; flash('Item saved.'); }
  function recordPayment(inv?: Invoice) {
    if (!books) return; const s = inv ? invoiceStatus(inv, books, undefined, dp) : null;
    editing = { kind: 'payment', rec: blankPayment(books, inv?.customerId ?? '', s?.balance ?? 0, inv?.id) };
  }
  const openInvoicesFor = (contactId: string) => (books ? books.invoices.filter(i => i.customerId === contactId).map(i => ({ inv: i, s: invoiceStatus(i, books!, undefined, dp) })).filter(x => x.s.balance > 0 && x.s.status !== 'draft' && x.s.status !== 'void') : []);
  function autoAllocate(p: Payment) { let left = p.amount; p.allocations = []; for (const { inv, s } of openInvoicesFor(p.contactId).sort((a, b) => a.inv.due.localeCompare(b.inv.due))) { if (left <= 0) break; const a = Math.min(left, s.balance); p.allocations.push({ invoiceId: inv.id, amount: +a.toFixed(dp) }); left -= a; } }
  function savePayment() {
    if (!books || editing?.kind !== 'payment') return; const p = editing.rec;
    if (!p.contactId) return flash('Choose who paid.'); if (!(p.amount > 0)) return flash('Enter the amount received.');
    const alloc = p.allocations.reduce((a, x) => a + x.amount, 0); if (alloc - p.amount > 0.001) return flash('The amounts applied to invoices are more than the payment.');
    p.allocations = p.allocations.filter(a => a.amount > 0); upsert(books, 'payments', p); commit(); editing = null; flash(`Payment ${p.number} recorded.`);
  }
  function del(key: 'contacts' | 'items' | 'invoices' | 'payments', id: string) { if (!books) return; const err = remove(books, key, id); if (err) return flash(err); commit(); editing = null; flash('Deleted.'); }

  // ── reports ──
  type Report = 'receivables' | 'trial' | 'pl' | 'bs' | 'daybook' | 'tax';
  let report = $state<Report>('receivables');
  let period = $state({ from: '', to: '' });
  $effect(() => { if (books && !period.from) { const fy = financialYear(isoToday(), books.company.fyStartMonth); period = { from: fy.from, to: fy.to }; } });
  const rep = $derived.by(() => {
    if (!books || view !== 'reports') return null; const b = books;
    if (report === 'receivables') return { kind: 'receivables' as const, r: receivables(b, isoToday(), dp) };
    if (report === 'trial') return { kind: 'trial' as const, r: trialBalance(b, period.to) };
    if (report === 'daybook') return { kind: 'daybook' as const, r: b.vouchers.filter(v => v.date >= period.from && v.date <= period.to) };
    if (report === 'pl' || report === 'bs') {
      const bal = ledgerBalances(b, period.to, report === 'pl' ? period.from : undefined), rows = (n: string[]) => b.ledgers.filter(l => n.includes(natureOf(l.group))).map(l => ({ l, v: bal.get(l.id)?.closing ?? 0 })).filter(x => Math.abs(x.v) >= 0.005);
      const income = rows(['income']).map(x => ({ ...x, v: -x.v })), expense = rows(['expense']);
      const profit = income.reduce((a, x) => a + x.v, 0) - expense.reduce((a, x) => a + x.v, 0);
      if (report === 'pl') return { kind: 'pl' as const, income, expense, profit };
      const all = ledgerBalances(b, period.to), allRows = (n: string[]) => b.ledgers.filter(l => n.includes(natureOf(l.group))).map(l => ({ l, v: all.get(l.id)?.closing ?? 0 })).filter(x => Math.abs(x.v) >= 0.005);
      const assets = allRows(['asset']), liab = allRows(['liability', 'equity']).map(x => ({ ...x, v: -x.v }));
      const retained = allRows(['income', 'expense']).reduce((a, x) => a - x.v, 0);
      return { kind: 'bs' as const, assets, liab, retained, totalA: assets.reduce((a, x) => a + x.v, 0), totalL: liab.reduce((a, x) => a + x.v, 0) + retained };
    }
    if (regime === 'in-gst') return { kind: 'gst-in' as const, r1: gstr1(b, period.from, period.to), r3: gstr3b(b, period.from, period.to) };
    if (regime === 'au-gst') return { kind: 'bas' as const, r: bas(b, period.from, period.to) };
    if (regime === 'us-sales') return { kind: 'us' as const, r: salesTaxByState(b, period.from, period.to) };
    const t = new Map<string, number>(); for (const inv of b.invoices) if (inv.status === 'sent' && inv.date >= period.from && inv.date <= period.to) for (const x of totalsOf(b, inv, dp).taxByRate) t.set(x.name, (t.get(x.name) ?? 0) + x.tax);
    return { kind: 'vat' as const, rows: [...t] };
  });
  const ledgerName = (id: string) => books?.ledgers.find(l => l.id === id)?.name ?? id;
  function csvDownload(name: string, rows: (string | number)[][]) { const q = (v: string | number) => (typeof v === 'number' ? v.toFixed(dp) : `"${String(v).replace(/"/g, '""')}"`); void saveFile(name, new Blob([rows.map(r => r.map(q).join(',')).join('\n') + '\n'], { type: 'text/csv' })); }

  // ── company settings ──
  async function pickLogo(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0]; if (!f || !books) return; if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(f.type)) return flash('Choose a PNG, JPEG, WebP or SVG image.');
    const url = URL.createObjectURL(f);
    try {
      const img = new Image(); img.src = url; await img.decode();
      const sc = Math.min(1, 600 / img.naturalWidth, 240 / img.naturalHeight), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * sc)); c.height = Math.max(1, Math.round(img.naturalHeight * sc));
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); books.company.logo = c.toDataURL('image/png'); commit(); flash('Logo added.');
    } catch { flash('That image could not be read.'); } finally { URL.revokeObjectURL(url); }
  }
  const taxIdOk = (country: string, id?: string) => !id || (country === 'IN' ? validGstin(id) : country === 'AU' ? validAbn(id) : country === 'US' ? validEin(id) : true);
  function backup() { if (books) void saveFile(`accounts-${books.company.name.replace(/\W+/g, '-').toLowerCase()}-${isoToday()}.json`, exportBackup($state.snapshot(books) as Books)); }
  async function restore(e: Event) { const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return; try { books = importBackup(await f.text()); commit(); flash('Backup restored.'); } catch (err) { flash(err instanceof Error ? err.message : 'That file could not be read.'); } }
  let confirmReset = $state(false);

  /** The company's country decides currency, tax rates and financial year until the first invoice is made. */
  let lastCountry = '';
  function countryOrAddressChanged() {
    if (!books) return; const co = books.company;
    if (lastCountry && co.country !== lastCountry && !books.invoices.length) {
      const fresh = createCompany({ name: co.name, country: co.country, region: co.region, taxId: co.taxId, email: co.email });
      co.currency = fresh.company.currency; co.locale = fresh.company.locale; co.taxName = fresh.company.taxName; co.fyStartMonth = fresh.company.fyStartMonth; books.taxRates = fresh.taxRates;
      flash(`Switched to ${getCountry(co.country).name}: ${co.currency}, ${books.taxRates.filter(t => t.rate).map(t => t.name).join(', ') || 'no tax'}.`);
    } else if (lastCountry && co.country !== lastCountry) { co.country = lastCountry; flash('The country cannot change once there are invoices. Start a new company instead.'); }
    if (regime === 'us-sales' && co.region && !books.invoices.length) { const r = usRateFor(co.region); if (r && !books.taxRates.some(t => t.id === r.id)) books.taxRates = [r, ...books.taxRates.filter(t => !t.jurisdiction)]; }
    lastCountry = co.country; commit();
  }
  $effect(() => { if (books && !lastCountry) lastCountry = books.company.country; });

  // ── design previews: real PDF pages, rendered with this company's details ──
  let thumbs = $state<Record<string, string>>({}), thumbsKey = '', thumbsBusy = $state(false);
  let preview = $state<{ inv: Invoice | null; template: string; img: string; busy: boolean } | null>(null);
  const designOf = (inv?: Invoice | null) => inv?.template ?? books?.company.template ?? 'minimal';
  async function loadThumbs() {
    if (!books || thumbsBusy) return; const snap = $state.snapshot(books) as Books;
    const key = JSON.stringify([snap.company, snap.taxRates, snap.invoices.length]); if (key === thumbsKey && Object.keys(thumbs).length === TEMPLATES.length) return;
    thumbsBusy = true; thumbsKey = key; thumbs = {};
    try { const P = await import('../lib/accounts/pdf'); const { books: b, inv } = P.sampleInvoice(snap); for (const t of TEMPLATES) thumbs[t.id] = await P.previewImage(b, inv, t.id, 0.5); }
    catch (e) { flash(e instanceof Error ? e.message : 'Previews could not be made.'); thumbsKey = ''; } finally { thumbsBusy = false; }
  }
  $effect(() => { if (view === 'settings' && books && !editing) void loadThumbs(); });
  async function openPreview(inv: Invoice | null, template = designOf(inv)) {
    if (!books) return; preview = { inv, template, img: preview?.template === template ? preview.img : '', busy: true };
    try {
      const P = await import('../lib/accounts/pdf'), snap = $state.snapshot(books) as Books;
      const src = inv ? { books: snap, inv: $state.snapshot(inv) as Invoice } : P.sampleInvoice(snap);
      if (inv && !inv.customerId) { const s = P.sampleInvoice({ ...snap, invoices: [] }); src.books = s.books; src.inv = { ...src.inv, customerId: s.inv.customerId }; }
      const img = await P.previewImage(src.books, src.inv, template, 1.6); if (preview?.template === template) preview = { ...preview, img, busy: false };
      if (!inv && !thumbs[template]) void loadThumbs();
    } catch (e) { flash(e instanceof Error ? e.message : 'The preview could not be made.'); preview = null; }
  }
  function useDesign(id: string) {
    if (!books || !preview) return;
    if (preview.inv && editing?.kind === 'invoice') editing.rec.template = id; else { books.company.template = id; commit(); }
    flash(`${TEMPLATES.find(t => t.id === id)?.name} design selected.`); preview = null;
  }
  function onKey(e: KeyboardEvent) { if (e.key === 'Escape' && preview) preview = null; }

  // ── search and filters ──
  let invQuery = $state(''), invFilter = $state<'all' | 'unpaid' | 'overdue' | 'paid' | 'draft'>('all'), custQuery = $state('');
  const matches = (q: string, ...xs: (string | undefined)[]) => { const v = q.trim().toLowerCase(); return !v || xs.some(x => x?.toLowerCase().includes(v)); };
  const invoiceRows = $derived.by(() => {
    if (!books) return []; const b = books;
    return [...b.invoices].sort((x, y) => y.date.localeCompare(x.date) || y.number.localeCompare(x.number)).map(inv => ({ inv, s: invoiceStatus(inv, b, undefined, dp) }))
      .filter(({ inv, s }) => matches(invQuery, inv.number, custName(inv.customerId), inv.reference) && (invFilter === 'all' || (invFilter === 'unpaid' ? ['unpaid', 'partial', 'overdue'].includes(s.status) : s.status === invFilter)));
  });

  // ── email: share the PDF where the device can, otherwise download it and open the mail app ──
  async function emailInvoice(inv: Invoice) {
    if (!books) return; const c = books.contacts.find(x => x.id === inv.customerId), s = invoiceStatus(inv, books, undefined, dp);
    const subject = `Invoice ${inv.number} from ${books.company.name}`, body = `Hello ${c?.name ?? ''},\n\nPlease find invoice ${inv.number} for ${money(s.balance || s.total)}, due ${day(inv.due)}, attached.\n\nThank you,\n${books.company.name}`;
    try {
      const { renderInvoicePdf } = await import('../lib/accounts/pdf'), bytes = await renderInvoicePdf($state.snapshot(books) as Books, $state.snapshot(inv) as Invoice);
      const file = new File([bytes as BlobPart], `${inv.number}.pdf`, { type: 'application/pdf' });
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: subject, text: body }); }
      else { await saveFile(file.name, file); location.href = `mailto:${encodeURIComponent(c?.email ?? '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body + '\n\n(The PDF was downloaded; attach it to this email.)')}`; flash('PDF downloaded. Attach it to the email that opened.'); }
      if (inv.status === 'draft') { inv.status = 'sent'; upsert(books, 'invoices', $state.snapshot(inv) as Invoice); commit(); }
    } catch (e) { if ((e as Error)?.name !== 'AbortError') flash(e instanceof Error ? e.message : 'The email could not be prepared.'); }
  }
  async function statementPdf(contactId: string) {
    if (!books) return; const fy = financialYear(isoToday(), books.company.fyStartMonth), c = books.contacts.find(x => x.id === contactId);
    try { const { renderStatementPdf } = await import('../lib/accounts/pdf'); const bytes = await renderStatementPdf($state.snapshot(books) as Books, contactId, fy.from, isoToday()); await saveFile(`statement-${(c?.name ?? 'customer').replace(/\W+/g, '-').toLowerCase()}.pdf`, new Blob([bytes as BlobPart], { type: 'application/pdf' })); }
    catch (e) { flash(e instanceof Error ? e.message : 'The statement could not be made.'); }
  }

  // ── phase 2: vouchers and ledgers ──
  const manualVouchers = $derived(books ? [...books.vouchers].filter(v => !v.source).sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number)) : []);
  function newVoucher(type: Voucher['type']) {
    if (!books) return; const cash = type === 'payment' || type === 'receipt' || type === 'contra';
    editing = { kind: 'voucher', rec: { id: newId(), type, number: nextVoucherNumber(books, type), date: isoToday(), narration: '',
      lines: type === 'payment' ? [{ ledger: '', debit: 0, credit: 0 }, { ledger: 'bank', debit: 0, credit: 0 }] : type === 'receipt' ? [{ ledger: 'bank', debit: 0, credit: 0 }, { ledger: '', debit: 0, credit: 0 }] : type === 'contra' ? [{ ledger: 'bank', debit: 0, credit: 0 }, { ledger: 'cash', debit: 0, credit: 0 }] : [{ ledger: '', debit: 0, credit: 0 }, { ledger: '', debit: 0, credit: 0 }] } };
    void cash;
  }
  const vTotals = $derived(editing?.kind === 'voucher' ? { dr: editing.rec.lines.reduce((a, l) => a + (+l.debit || 0), 0), cr: editing.rec.lines.reduce((a, l) => a + (+l.credit || 0), 0) } : { dr: 0, cr: 0 });
  /** Fill the last empty amount so the voucher balances (as Tally does on the last line). */
  function balanceLast(v: Voucher) { const l = v.lines[v.lines.length - 1]; const diff = +(vTotals.dr - vTotals.cr).toFixed(dp); if (!l || l.debit || l.credit || !diff) return; if (diff > 0) l.credit = diff; else l.debit = -diff; }
  function saveVoucher() {
    if (!books || editing?.kind !== 'voucher') return; const v = editing.rec;
    v.lines = v.lines.map(l => ({ ledger: l.ledger, debit: +l.debit || 0, credit: +l.credit || 0 })).filter(l => l.ledger && (l.debit || l.credit));
    const errs = validateVoucher(books, v); if (errs.length) { if (v.lines.length < 2) v.lines.push({ ledger: '', debit: 0, credit: 0 }); return flash(errs[0]); }
    const i = books.vouchers.findIndex(x => x.id === v.id); if (i >= 0) books.vouchers[i] = v; else books.vouchers.push(v);
    repost(books); commit(); editing = null; flash(`${VOUCHER_TYPES.find(t => t.type === v.type)?.name} ${v.number} posted.`);
  }
  function deleteVoucher(id: string) { if (!books) return; books.vouchers = books.vouchers.filter(v => v.id !== id); repost(books); commit(); editing = null; flash('Voucher deleted.'); }
  function saveLedger() {
    if (!books || editing?.kind !== 'ledger') return; const l = editing.rec; if (!l.name.trim()) return flash('Enter a ledger name.');
    if (books.ledgers.some(x => x.id !== l.id && x.name.trim().toLowerCase() === l.name.trim().toLowerCase())) return flash('A ledger with this name already exists.');
    l.opening = +l.opening || 0; const i = books.ledgers.findIndex(x => x.id === l.id); if (i >= 0) books.ledgers[i] = l; else books.ledgers.push(l);
    repost(books); commit(); editing = null; flash('Ledger saved.');
  }
  function deleteLedger(id: string) { if (!books) return; const why = ledgerInUse(books, id); if (why) return flash(why); books.ledgers = books.ledgers.filter(l => l.id !== id); commit(); editing = null; flash('Ledger deleted.'); }
  let ledgerView = $state<string | null>(null), ledgerQuery = $state('');
  const ledgerStmt = $derived(books && ledgerView && period.from ? ledgerStatement(books, ledgerView, period.from, period.to) : null);
  const signed = (n: number) => `${money(Math.abs(n))} ${n >= 0 ? 'Dr' : 'Cr'}`;
  const ledgerOptions = $derived(books ? [...books.ledgers].sort((a, b) => a.name.localeCompare(b.name)) : []);
</script>

<svelte:window onkeydown={onKey} />
<div class="acc">
  {#if !loaded}
    <div class="center"><span class="spin" aria-label="Loading"></span></div>
  {:else if !books}
    <form class="setup card" onsubmit={startCompany}>
      <h1>Set up Accounts</h1>
      <p class="muted">Invoices, payments and simple books for your business. Everything stays on this device; download a backup from Company any time.</p>
      <label>Business name<input bind:value={setup.name} autocomplete="organization" required /></label>
      <AddressFields bind:value={setup} taxHint="(optional)" />
      <p class="muted small">Currency {getCountry(setup.country).cur}. {#if setup.country === 'IN'}GST is split into CGST + SGST or IGST by state.{:else if setup.country === 'AU'}10% GST with BAS figures.{:else if setup.country === 'US'}Sales tax by your customers’ states.{:else}{getCountry(setup.country).tax ? `${getCountry(setup.country).tax!.name} ${getCountry(setup.country).tax!.rate}%` : 'No tax by default'}.{/if}</p>
      <button class="primary big" type="submit">Create company</button>
    </form>
  {:else}
    <nav class="side" aria-label="Accounts">
      <div class="co">{#if books.company.logo}<img src={books.company.logo} alt="" />{/if}<b>{books.company.name}</b></div>
      {#each NAV as n}<button class:on={view === n.key} onclick={() => { view = n.key; editing = null; }}>{n.label}</button>{/each}
      <button class="primary new" onclick={() => { view = 'invoices'; newInvoice(); }}>+ New invoice</button>
    </nav>

    <section class="main">
      {#if editing?.kind === 'invoice'}
        {@const inv = editing.rec}
        <header class="bar"><h2>{books.invoices.some(i => i.id === inv.id) ? `Invoice ${inv.number}` : 'New invoice'}</h2><button onclick={() => (editing = null)}>Cancel</button></header>
        <div class="grid3">
          <label>Customer<select bind:value={inv.customerId} onchange={() => customerChanged(inv)}><option value="">Choose…</option>{#each books.contacts.filter(c => c.kind === 'customer') as c}<option value={c.id}>{c.name}</option>{/each}</select></label>
          <label>Invoice no.<input bind:value={inv.number} /></label>
          <label>Reference<input bind:value={inv.reference} placeholder="PO number" /></label>
          <label>Date<input type="date" bind:value={inv.date} /></label>
          <label>Due<input type="date" bind:value={inv.due} /></label>
          <label>Design<select bind:value={inv.template}><option value={undefined}>Company default</option>{#each TEMPLATES as t}<option value={t.id}>{t.name}</option>{/each}</select></label>
        </div>
        <div class="lines">
          <div class="lh"><span>Item / description</span><span>Qty</span><span>Price</span><span>Disc %</span><span>Tax</span><span class="r">Amount</span><span></span></div>
          {#each inv.lines as line, i}
            <div class="line">
              <div class="desc">
                {#if books.items.length}<select aria-label="Item" value={line.itemId ?? ''} onchange={e => pickItem(line, (e.target as HTMLSelectElement).value)}><option value="">Custom line</option>{#each books.items as it}<option value={it.id}>{it.name}</option>{/each}</select>{/if}
                <input aria-label="Description" bind:value={line.desc} placeholder="Description" />
              </div>
              <input aria-label="Quantity" type="number" inputmode="decimal" min="0" step="any" bind:value={line.qty} />
              <input aria-label="Price" type="number" inputmode="decimal" step="any" bind:value={line.rate} />
              <input aria-label="Discount percent" type="number" inputmode="decimal" min="0" max="100" step="any" bind:value={line.discountPct} />
              <select aria-label="Tax" bind:value={line.taxRateId}><option value={undefined}>No tax</option>{#each books.taxRates as t}<option value={t.id}>{t.name}</option>{/each}</select>
              <span class="r amt">{money(draftTotals?.lines[i]?.net ?? 0)}</span>
              <button class="x" aria-label="Remove line" onclick={() => inv.lines.splice(i, 1)} disabled={inv.lines.length < 2}>×</button>
            </div>
          {/each}
          <button onclick={() => inv.lines.push({ desc: '', qty: 1, rate: 0, taxRateId: books!.taxRates.find(t => t.rate > 0)?.id })}>+ Add line</button>
        </div>
        <div class="foot2">
          <div class="grid1">
            <label>Notes<textarea rows="3" bind:value={inv.notes} placeholder={books.company.notes}></textarea></label>
            <label>Terms<textarea rows="2" bind:value={inv.terms} placeholder={books.company.terms}></textarea></label>
            {#each draftIssues as m}<p class="warn">{m}</p>{/each}
          </div>
          {#if draftTotals}
            <dl class="totals">
              <dt>Subtotal</dt><dd>{money(draftTotals.subtotal)}</dd>
              {#if draftTotals.discount}<dt>Discount</dt><dd>-{money(draftTotals.discount)}</dd>{/if}
              {#each draftTotals.taxByRate.filter(t => t.tax) as t}<dt>{t.name}</dt><dd>{money(t.tax)}</dd>{/each}
              <dt>Shipping</dt><dd><input aria-label="Shipping" type="number" inputmode="decimal" step="any" bind:value={inv.shipping} /></dd>
              <dt class="g">Total</dt><dd class="g">{money(draftTotals.total)}</dd>
            </dl>
          {/if}
        </div>
        <div class="actions">
          <button class="primary" onclick={() => saveInvoice('sent')}>Save and post</button>
          <button onclick={() => saveInvoice('draft')}>Save as draft</button>
          <button onclick={() => openPreview(inv)}>Preview</button>
          {#if inv.customerId}<button onclick={() => emailInvoice(inv)}>Email</button>{/if}
          <button onclick={() => downloadPdf(inv)}>Download PDF</button>
          {#if books.invoices.some(i => i.id === inv.id)}<button class="danger" onclick={() => saveInvoice('void')}>Void</button><button class="danger" onclick={() => del('invoices', inv.id)}>Delete</button>{/if}
        </div>

      {:else if editing?.kind === 'contact'}
        {@const c = editing.rec}{@const af = addressFormat(c.country)}
        <header class="bar"><h2>{c.name || 'New customer'}</h2><button onclick={() => (editing = null)}>Cancel</button></header>
        <div class="grid2">
          <label>Name<input bind:value={c.name} /></label><label>Company<input bind:value={c.company} /></label>
        </div>
        <h3>Address and tax</h3>
        <AddressFields bind:value={editing.rec} />
        <div class="grid2" style="margin-top:12px">
          <label>Payment terms (days)<input type="number" inputmode="numeric" min="0" bind:value={c.paymentTerms} placeholder={String(books.company.paymentTerms)} /></label>
          <label>Opening balance (owed to you)<input type="number" inputmode="decimal" step="any" bind:value={c.opening} placeholder="0" /></label>
          {#if regime === 'us-sales'}<label class="check"><input type="checkbox" bind:checked={c.taxExempt} /> Tax exempt (resale or exemption certificate)</label>{/if}
        </div>
        <div class="actions"><button class="primary" onclick={saveContact}>Save customer</button>{#if books.contacts.some(x => x.id === c.id)}<button onclick={() => statementPdf(c.id)}>Statement PDF</button><button onclick={() => { const id = c.id; editing = null; view = 'invoices'; invQuery = c.name; void id; }}>Invoices</button><button class="danger" onclick={() => del('contacts', c.id)}>Delete</button>{/if}</div>

      {:else if editing?.kind === 'item'}
        {@const it = editing.rec}
        <header class="bar"><h2>{it.name || 'New item'}</h2><button onclick={() => (editing = null)}>Cancel</button></header>
        <div class="grid2">
          <label>Name<input bind:value={it.name} /></label>
          <label>Type<select bind:value={it.kind}><option value="service">Service</option><option value="goods">Goods</option></select></label>
          <label>Price<input type="number" inputmode="decimal" step="any" bind:value={it.rate} /></label>
          <label>Unit<input bind:value={it.unit} /></label>
          <label>Tax<select bind:value={it.taxRateId}><option value={undefined}>No tax</option>{#each books.taxRates as t}<option value={t.id}>{t.name}</option>{/each}</select></label>
          <label>SKU<input bind:value={it.sku} /></label>
          {#if regime === 'in-gst'}<label>{it.kind === 'service' ? 'SAC code' : 'HSN code'}<input inputmode="numeric" bind:value={it.hsn} /></label>{/if}
          {#if regime === 'us-sales'}<label class="check"><input type="checkbox" checked={it.taxable !== false} onchange={e => (it.taxable = (e.target as HTMLInputElement).checked)} /> Subject to sales tax</label>{/if}
        </div>
        <div class="actions"><button class="primary" onclick={saveItem}>Save item</button>{#if books.items.some(x => x.id === it.id)}<button class="danger" onclick={() => del('items', it.id)}>Delete</button>{/if}</div>

      {:else if editing?.kind === 'payment'}
        {@const p = editing.rec}
        <header class="bar"><h2>Record payment</h2><button onclick={() => (editing = null)}>Cancel</button></header>
        <div class="grid2">
          <label>Received from<select bind:value={p.contactId} onchange={() => autoAllocate(p)}><option value="">Choose…</option>{#each books.contacts.filter(c => c.kind === 'customer') as c}<option value={c.id}>{c.name}</option>{/each}</select></label>
          <label>Amount<input type="number" inputmode="decimal" step="any" min="0" bind:value={p.amount} onchange={() => autoAllocate(p)} /></label>
          <label>Date<input type="date" bind:value={p.date} /></label>
          <label>Deposit to<select bind:value={p.ledger}><option value="bank">Bank</option><option value="cash">Cash</option></select></label>
          <label>Method<select bind:value={p.method}>{#each ['Bank transfer', 'Cash', 'Card', 'Cheque', 'UPI', 'Other'] as m}<option>{m}</option>{/each}</select></label>
          <label>Reference<input bind:value={p.reference} /></label>
        </div>
        {#if p.contactId}
          <h3>Apply to invoices</h3>
          {#each openInvoicesFor(p.contactId) as { inv, s }}
            {@const a = p.allocations.find(x => x.invoiceId === inv.id)}
            <div class="alloc"><span>{inv.number} · due {day(inv.due)} · balance {money(s.balance)}</span>
              <input aria-label="Amount for {inv.number}" type="number" inputmode="decimal" step="any" min="0" value={a?.amount ?? 0} onchange={e => { const v = +(e.target as HTMLInputElement).value || 0; if (a) a.amount = v; else p.allocations.push({ invoiceId: inv.id, amount: v }); }} /></div>
          {:else}<p class="muted">No unpaid invoices. The payment is kept as a credit for this customer.</p>{/each}
        {/if}
        <div class="actions"><button class="primary" onclick={savePayment}>Save payment</button>{#if books.payments.some(x => x.id === p.id)}<button class="danger" onclick={() => del('payments', p.id)}>Delete</button>{/if}</div>

      {:else if editing?.kind === 'voucher'}
        {@const v = editing.rec}{@const vt = VOUCHER_TYPES.find(t => t.type === v.type)}
        <header class="bar"><h2>{vt?.name} voucher</h2><button onclick={() => (editing = null)}>Cancel</button></header>
        <p class="muted small">{vt?.hint}</p>
        <div class="grid3"><label>Number<input bind:value={v.number} /></label><label>Date<input type="date" bind:value={v.date} /></label><label>Type<select bind:value={v.type}>{#each VOUCHER_TYPES as t}<option value={t.type}>{t.name}</option>{/each}</select></label></div>
        <div class="vlines">
          <div class="vh"><span>Ledger</span><span class="r">Debit</span><span class="r">Credit</span><span></span></div>
          {#each v.lines as l, i}
            <div class="vl">
              <select aria-label="Ledger" bind:value={l.ledger}><option value="">Choose ledger…</option>{#each GROUPS as g}{@const ls = ledgerOptions.filter(x => x.group === g.id && (v.type !== 'contra' || isCashOrBank(books!, x.id)))}{#if ls.length}<optgroup label={g.name}>{#each ls as x}<option value={x.id}>{x.name}</option>{/each}</optgroup>{/if}{/each}</select>
              <input aria-label="Debit" type="number" inputmode="decimal" step="any" min="0" bind:value={l.debit} oninput={() => { if (+l.debit) l.credit = 0; }} />
              <input aria-label="Credit" type="number" inputmode="decimal" step="any" min="0" bind:value={l.credit} oninput={() => { if (+l.credit) l.debit = 0; }} onfocus={() => balanceLast(v)} />
              <button class="x" aria-label="Remove line" onclick={() => v.lines.splice(i, 1)} disabled={v.lines.length < 3}>×</button>
            </div>
          {/each}
          <div class="vl tot"><span>Total {Math.abs(vTotals.dr - vTotals.cr) < 0.005 ? '' : `(difference ${money(Math.abs(vTotals.dr - vTotals.cr))})`}</span><span class="r">{money(vTotals.dr)}</span><span class="r">{money(vTotals.cr)}</span><span></span></div>
          <button onclick={() => v.lines.push({ ledger: '', debit: 0, credit: 0 })}>+ Add line</button>
        </div>
        <label>Narration<textarea rows="2" bind:value={v.narration} placeholder="What this entry is for"></textarea></label>
        <div class="actions"><button class="primary" onclick={saveVoucher}>Post voucher</button>{#if books.vouchers.some(x => x.id === v.id)}<button class="danger" onclick={() => deleteVoucher(v.id)}>Delete</button>{/if}</div>

      {:else if editing?.kind === 'ledger'}
        {@const l = editing.rec}{@const n = natureOf(l.group)}
        <header class="bar"><h2>{l.name || 'New ledger'}</h2><button onclick={() => (editing = null)}>Cancel</button></header>
        <div class="grid2">
          <label>Name<input bind:value={l.name} disabled={!!l.contactId} /></label>
          <label>Under group<select bind:value={l.group} disabled={!!l.system || !!l.contactId}>{#each GROUPS as g}<option value={g.id}>{g.parent ? '— ' : ''}{g.name}</option>{/each}</select></label>
          <label>Opening balance ({n === 'asset' || n === 'expense' ? 'debit' : 'credit'})<input type="number" inputmode="decimal" step="any" bind:value={l.opening} disabled={!!l.contactId} /></label>
        </div>
        {#if l.contactId}<p class="muted small">This is a customer's ledger; change it from Customers.</p>{/if}
        <div class="actions"><button class="primary" onclick={saveLedger} disabled={!!l.contactId}>Save ledger</button>{#if books.ledgers.some(x => x.id === l.id) && !l.system && !l.contactId}<button class="danger" onclick={() => deleteLedger(l.id)}>Delete</button>{/if}</div>

      {:else if view === 'vouchers'}
        <header class="bar"><h2>Vouchers</h2><div class="acts">{#each VOUCHER_TYPES as t}<button class={t.type === 'payment' ? 'primary' : ''} onclick={() => newVoucher(t.type)}>+ {t.name}</button>{/each}</div></header>
        <p class="muted small">Invoices and customer payments post their own entries (see Reports → Day Book). Record expenses, cash and bank movements and adjustments here.</p>
        {#if manualVouchers.length}
          <table class="list"><thead><tr><th>Date</th><th>Type</th><th>No.</th><th>Ledgers</th><th>Narration</th><th class="r">Amount</th></tr></thead><tbody>
            {#each manualVouchers as v}<tr onclick={() => (editing = { kind: 'voucher', rec: structuredClone($state.snapshot(v)) as Voucher })}><td>{day(v.date)}</td><td>{VOUCHER_TYPES.find(t => t.type === v.type)?.name ?? v.type}</td><td><button class="link">{v.number}</button></td><td>{v.lines.map(l => ledgerName(l.ledger)).join(' / ')}</td><td class="muted">{v.narration}</td><td class="r">{money(v.lines.reduce((a, l) => a + l.debit, 0))}</td></tr>{/each}
          </tbody></table>
        {:else}<div class="empty"><p>No vouchers yet. Record rent, wages, bank charges or a cash deposit to see them here.</p><button class="primary" onclick={() => newVoucher('payment')}>Record a payment</button></div>{/if}

      {:else if view === 'ledgers'}
        {#if ledgerView && ledgerStmt}
          {@const L = books.ledgers.find(x => x.id === ledgerView)}
          <header class="bar"><h2>{L?.name}</h2><div class="period"><input type="date" aria-label="From" bind:value={period.from} /><span>to</span><input type="date" aria-label="To" bind:value={period.to} /><button onclick={() => (ledgerView = null)}>All ledgers</button></div></header>
          <p class="muted small">{groupOf(L?.group ?? '')?.name}</p>
          <table class="list"><thead><tr><th>Date</th><th>Particulars</th><th>Type</th><th>No.</th><th class="r">Debit</th><th class="r">Credit</th><th class="r">Balance</th></tr></thead><tbody>
            <tr><td>{day(period.from)}</td><td class="b">Opening balance</td><td></td><td></td><td></td><td></td><td class="r">{signed(ledgerStmt.opening)}</td></tr>
            {#each ledgerStmt.rows as r}<tr><td>{day(r.date)}</td><td>{r.against}{#if r.narration}<span class="muted"> · {r.narration}</span>{/if}</td><td>{VOUCHER_TYPES.find(t => t.type === r.type)?.name ?? (r.type === 'sales' ? 'Sales' : r.type)}</td><td>{r.number}</td><td class="r">{r.debit ? money(r.debit) : ''}</td><td class="r">{r.credit ? money(r.credit) : ''}</td><td class="r">{signed(r.balance)}</td></tr>{/each}
          </tbody><tfoot><tr><td colspan="4">Closing balance</td><td class="r">{money(ledgerStmt.debit)}</td><td class="r">{money(ledgerStmt.credit)}</td><td class="r">{signed(ledgerStmt.closing)}</td></tr></tfoot></table>
          <button onclick={() => csvDownload(`ledger-${(L?.name ?? '').replace(/\W+/g, '-').toLowerCase()}.csv`, [['Date', 'Particulars', 'Type', 'No.', 'Debit', 'Credit', 'Balance'], ['', 'Opening balance', '', '', 0, 0, ledgerStmt.opening], ...ledgerStmt.rows.map(r => [r.date, r.against, r.type, r.number, r.debit, r.credit, r.balance])])}>Download CSV</button>
        {:else}
          {@const gt = groupTotals(books)}{@const bal = ledgerBalances(books)}
          <header class="bar"><h2>Ledgers</h2><button class="primary" onclick={() => (editing = { kind: 'ledger', rec: { id: newId(), name: '', group: 'indirect-expenses', opening: 0 } })}>+ New ledger</button></header>
          <div class="filters"><input type="search" placeholder="Search ledgers" aria-label="Search ledgers" bind:value={ledgerQuery} /></div>
          {#if openingDifference(books)}<p class="warn">Opening balances differ by {signed(openingDifference(books))}. Enter the other side (usually Capital) so the books balance.</p>{/if}
          <table class="list"><thead><tr><th>Ledger</th><th class="r">Closing balance</th><th></th></tr></thead><tbody>
            {#each GROUPS.filter(g => !g.parent || gt.get(g.id)) as g}
              {@const ls = books.ledgers.filter(l => l.group === g.id && matches(ledgerQuery, l.name))}
              {#if ls.length || (!ledgerQuery && !g.parent)}
                <tr class="grp"><td>{g.parent ? '— ' : ''}{g.name}</td><td class="r">{gt.get(g.id) ? signed(gt.get(g.id)!) : ''}</td><td></td></tr>
                {#each ls as l}<tr><td class="indent"><button class="link" onclick={() => (ledgerView = l.id)}>{l.name}</button></td><td class="r">{signed(bal.get(l.id)?.closing ?? 0)}</td><td class="acts"><button onclick={() => (editing = { kind: 'ledger', rec: structuredClone($state.snapshot(l)) as Ledger })}>Edit</button></td></tr>{/each}
              {/if}
            {/each}
          </tbody></table>
        {/if}

      {:else if view === 'dashboard' && dash}
        <header class="bar"><h2>Dashboard</h2><span class="muted">Financial year {dash.fy.label}</span></header>
        <div class="kpis">
          <div class="kpi"><span>Sales this year</span><b>{money(dash.sales)}</b></div>
          <div class="kpi"><span>Received this year</span><b>{money(dash.received)}</b></div>
          <div class="kpi"><span>Outstanding</span><b>{money(dash.outstanding)}</b></div>
          <div class="kpi" class:alert={dash.overdue > 0}><span>Overdue</span><b>{money(dash.overdue)}</b></div>
          <div class="kpi"><span>Cash and bank</span><b>{money(dash.cash)}</b></div>
        </div>
        <h3>Recent invoices</h3>
        {#if dash.recent.length}
          <table class="list"><thead><tr><th>No.</th><th>Customer</th><th>Date</th><th>Status</th><th class="r">Total</th></tr></thead><tbody>
            {#each dash.recent as inv}{@const s = invoiceStatus(inv, books, undefined, dp)}<tr onclick={() => editInvoice(inv)}><td>{inv.number}</td><td>{custName(inv.customerId)}</td><td>{day(inv.date)}</td><td><span class="pill {s.status}">{STATUS_LABEL[s.status]}</span></td><td class="r">{money(s.total)}</td></tr>{/each}
          </tbody></table>
        {:else}
          <div class="empty"><p>No invoices yet.</p><button class="primary" onclick={newInvoice}>Create your first invoice</button></div>
        {/if}

      {:else if view === 'invoices'}
        <header class="bar"><h2>Invoices</h2><button class="primary" onclick={newInvoice}>+ New invoice</button></header>
        {#if books.invoices.length}
          <div class="filters"><input type="search" placeholder="Search number, customer or reference" aria-label="Search invoices" bind:value={invQuery} />
            {#each [['all', 'All'], ['unpaid', 'Unpaid'], ['overdue', 'Overdue'], ['paid', 'Paid'], ['draft', 'Drafts']] as [k, l]}<button class:on={invFilter === k} onclick={() => (invFilter = k as typeof invFilter)}>{l}</button>{/each}</div>
          <table class="list"><thead><tr><th>No.</th><th>Customer</th><th>Date</th><th>Due</th><th>Status</th><th class="r">Total</th><th class="r">Balance</th><th></th></tr></thead><tbody>
            {#each invoiceRows as { inv, s }}
              <tr><td><button class="link" onclick={() => editInvoice(inv)}>{inv.number}</button></td><td>{custName(inv.customerId)}</td><td>{day(inv.date)}</td><td>{day(inv.due)}</td>
                <td><span class="pill {s.status}">{STATUS_LABEL[s.status]}{s.daysOverdue ? ` · ${s.daysOverdue}d` : ''}</span></td><td class="r">{money(s.total)}</td><td class="r">{money(s.balance)}</td>
                <td class="acts"><button onclick={() => openPreview(inv)}>View</button><button onclick={() => downloadPdf(inv)}>PDF</button><button onclick={() => emailInvoice(inv)}>Email</button><button onclick={() => printInvoice(inv)}>Print</button>{#if s.balance > 0 && inv.status === 'sent'}<button onclick={() => recordPayment(inv)}>Record payment</button>{/if}</td></tr>
            {:else}<tr><td colspan="8" class="muted">No invoices match.</td></tr>{/each}
          </tbody></table>
        {:else}<div class="empty"><p>No invoices yet.</p><button class="primary" onclick={newInvoice}>Create an invoice</button></div>{/if}

      {:else if view === 'customers'}
        <header class="bar"><h2>Customers</h2><button class="primary" onclick={() => (editing = { kind: 'contact', rec: blankContact(books!) })}>+ New customer</button></header>
        {#if books.contacts.length}
          {@const r = receivables(books, isoToday(), dp)}
          <div class="filters"><input type="search" placeholder="Search customers" aria-label="Search customers" bind:value={custQuery} /></div>
          <table class="list"><thead><tr><th>Name</th><th>Email</th><th>Location</th><th class="r">Owes you</th></tr></thead><tbody>
            {#each books.contacts.filter(c => matches(custQuery, c.name, c.company, c.email, c.city)) as c}<tr onclick={() => (editing = { kind: 'contact', rec: structuredClone($state.snapshot(c)) as Contact })}><td>{c.name}{#if c.company}<span class="muted"> · {c.company}</span>{/if}</td><td>{c.email ?? ''}</td><td>{[c.city, c.region, c.country !== books.company.country ? getCountry(c.country).name : ''].filter(Boolean).join(', ')}</td><td class="r">{money(r.rows.find(x => x.contact.id === c.id)?.total ?? 0)}</td></tr>{/each}
          </tbody></table>
        {:else}<div class="empty"><p>No customers yet.</p><button class="primary" onclick={() => (editing = { kind: 'contact', rec: blankContact(books!) })}>Add a customer</button></div>{/if}

      {:else if view === 'items'}
        <header class="bar"><h2>Items</h2><button class="primary" onclick={() => (editing = { kind: 'item', rec: blankItem(books!) })}>+ New item</button></header>
        {#if books.items.length}
          <table class="list"><thead><tr><th>Name</th><th>Type</th>{#if regime === 'in-gst'}<th>HSN/SAC</th>{/if}<th>Tax</th><th class="r">Price</th></tr></thead><tbody>
            {#each books.items as it}<tr onclick={() => (editing = { kind: 'item', rec: structuredClone($state.snapshot(it)) as Item })}><td>{it.name}</td><td>{it.kind === 'service' ? 'Service' : 'Goods'}</td>{#if regime === 'in-gst'}<td>{it.hsn ?? ''}</td>{/if}<td>{books.taxRates.find(t => t.id === it.taxRateId)?.name ?? 'No tax'}</td><td class="r">{money(it.rate)} / {it.unit}</td></tr>{/each}
          </tbody></table>
        {:else}<div class="empty"><p>Save the products and services you sell to fill invoices faster.</p><button class="primary" onclick={() => (editing = { kind: 'item', rec: blankItem(books!) })}>Add an item</button></div>{/if}

      {:else if view === 'payments'}
        <header class="bar"><h2>Payments received</h2><button class="primary" onclick={() => recordPayment()}>+ Record payment</button></header>
        {#if books.payments.length}
          <table class="list"><thead><tr><th>No.</th><th>Date</th><th>From</th><th>Method</th><th>Applied to</th><th class="r">Amount</th></tr></thead><tbody>
            {#each [...books.payments].sort((a, b) => b.date.localeCompare(a.date)) as p}<tr onclick={() => (editing = { kind: 'payment', rec: structuredClone($state.snapshot(p)) as Payment })}><td>{p.number}</td><td>{day(p.date)}</td><td>{custName(p.contactId)}</td><td>{p.method ?? ''}</td><td>{p.allocations.map(a => books!.invoices.find(i => i.id === a.invoiceId)?.number).filter(Boolean).join(', ') || 'Credit'}</td><td class="r">{money(p.amount)}</td></tr>{/each}
          </tbody></table>
        {:else}<div class="empty"><p>No payments recorded.</p></div>{/if}

      {:else if view === 'reports'}
        <header class="bar"><h2>Reports</h2>
          <div class="period"><input type="date" aria-label="From" bind:value={period.from} /><span>to</span><input type="date" aria-label="To" bind:value={period.to} /></div></header>
        <div class="tabs">
          {#each [['receivables', 'Receivables'], ['pl', 'Profit & Loss'], ['bs', 'Balance Sheet'], ['trial', 'Trial Balance'], ['daybook', 'Day Book'], ['tax', regime === 'in-gst' ? 'GST returns' : regime === 'au-gst' ? 'BAS' : regime === 'us-sales' ? 'Sales tax' : 'Tax summary']] as [k, l]}
            <button class:on={report === k} onclick={() => (report = k as Report)}>{l}</button>{/each}
        </div>
        {#if rep?.kind === 'receivables'}
          <table class="list"><thead><tr><th>Customer</th>{#each AGEING as a}<th class="r">{a.label}</th>{/each}<th class="r">Total</th></tr></thead><tbody>
            {#each rep.r.rows as row}<tr><td>{row.contact.name}</td>{#each row.buckets as v}<td class="r">{v ? money(v) : '—'}</td>{/each}<td class="r b">{money(row.total)}</td></tr>{/each}
          </tbody><tfoot><tr><td>Total</td>{#each rep.r.totals as v}<td class="r">{money(v)}</td>{/each}<td class="r">{money(rep.r.total)}</td></tr></tfoot></table>
          <button onclick={() => csvDownload('receivables.csv', [['Customer', ...AGEING.map(a => a.label), 'Total'], ...rep.r.rows.map(r => [r.contact.name, ...r.buckets, r.total])])}>Download CSV</button>
        {:else if rep?.kind === 'trial'}
          <table class="list"><thead><tr><th>Ledger</th><th>Group</th><th class="r">Debit</th><th class="r">Credit</th></tr></thead><tbody>
            {#each rep.r.rows as row}<tr><td>{row.ledger.name}</td><td class="muted">{groupOf(row.ledger.group)?.name}</td><td class="r">{row.debit ? money(row.debit) : ''}</td><td class="r">{row.credit ? money(row.credit) : ''}</td></tr>{/each}
            {#if openingDifference(books)}{@const d = openingDifference(books)}<tr><td>Difference in opening balances</td><td class="muted">Set the other side in Ledgers</td><td class="r">{d < 0 ? money(-d) : ''}</td><td class="r">{d > 0 ? money(d) : ''}</td></tr>{/if}
          </tbody><tfoot><tr><td colspan="2">Total {rep.r.debit === rep.r.credit ? '(balanced)' : '(does not balance)'}</td><td class="r">{money(rep.r.debit)}</td><td class="r">{money(rep.r.credit)}</td></tr></tfoot></table>
          <button onclick={() => csvDownload('trial-balance.csv', [['Ledger', 'Group', 'Debit', 'Credit'], ...rep.r.rows.map(r => [r.ledger.name, groupOf(r.ledger.group)?.name ?? '', r.debit, r.credit])])}>Download CSV</button>
        {:else if rep?.kind === 'pl'}
          <div class="twocol">
            <table class="list"><thead><tr><th>Income</th><th class="r"></th></tr></thead><tbody>{#each rep.income as x}<tr><td>{x.l.name}</td><td class="r">{money(x.v)}</td></tr>{/each}</tbody></table>
            <table class="list"><thead><tr><th>Expenses</th><th class="r"></th></tr></thead><tbody>{#each rep.expense as x}<tr><td>{x.l.name}</td><td class="r">{money(x.v)}</td></tr>{:else}<tr><td class="muted">None yet (bills and expenses come next)</td><td></td></tr>{/each}</tbody></table>
          </div>
          <p class="big-total">{rep.profit >= 0 ? 'Net profit' : 'Net loss'} <b>{money(Math.abs(rep.profit))}</b></p>
        {:else if rep?.kind === 'bs'}
          <div class="twocol">
            <table class="list"><thead><tr><th>Liabilities and equity</th><th></th></tr></thead><tbody>{#each rep.liab as x}<tr><td>{x.l.name}</td><td class="r">{money(x.v)}</td></tr>{/each}<tr><td>Profit & Loss account</td><td class="r">{money(rep.retained)}</td></tr></tbody><tfoot><tr><td>Total</td><td class="r">{money(rep.totalL)}</td></tr></tfoot></table>
            <table class="list"><thead><tr><th>Assets</th><th></th></tr></thead><tbody>{#each rep.assets as x}<tr><td>{x.l.name}</td><td class="r">{money(x.v)}</td></tr>{/each}</tbody><tfoot><tr><td>Total</td><td class="r">{money(rep.totalA)}</td></tr></tfoot></table>
          </div>
        {:else if rep?.kind === 'daybook'}
          <table class="list"><thead><tr><th>Date</th><th>Type</th><th>No.</th><th>Ledger</th><th class="r">Debit</th><th class="r">Credit</th></tr></thead><tbody>
            {#each rep.r as v}{#each v.lines as l, i}<tr class:first={i === 0}><td>{i ? '' : day(v.date)}</td><td>{i ? '' : v.type}</td><td>{i ? '' : v.number}</td><td>{ledgerName(l.ledger)}</td><td class="r">{l.debit ? money(l.debit) : ''}</td><td class="r">{l.credit ? money(l.credit) : ''}</td></tr>{/each}{:else}<tr><td colspan="6" class="muted">No entries in this period.</td></tr>{/each}
          </tbody></table>
        {:else if rep?.kind === 'gst-in'}
          <h3>GSTR-3B summary</h3>
          <table class="list"><thead><tr><th></th><th class="r">Taxable value</th><th class="r">IGST</th><th class="r">CGST</th><th class="r">SGST/UTGST</th></tr></thead><tbody>
            <tr><td>3.1(a) Outward taxable supplies</td><td class="r">{money(rep.r3.outward.taxable)}</td><td class="r">{money(rep.r3.outward.igst)}</td><td class="r">{money(rep.r3.outward.cgst)}</td><td class="r">{money(rep.r3.outward.sgst)}</td></tr>
            <tr><td>3.1(b) Zero rated (exports)</td><td class="r">{money(rep.r3.zeroRated.taxable)}</td><td></td><td></td><td></td></tr>
            <tr><td>3.1(c) Nil rated</td><td class="r">{money(rep.r3.nilRated.taxable)}</td><td></td><td></td><td></td></tr>
            <tr><td>Tax payable (input credit comes with bills)</td><td></td><td class="r b">{money(rep.r3.payable.igst)}</td><td class="r b">{money(rep.r3.payable.cgst)}</td><td class="r b">{money(rep.r3.payable.sgst)}</td></tr>
          </tbody></table>
          <h3>GSTR-1 · B2B</h3>
          <table class="list"><thead><tr><th>GSTIN</th><th>Customer</th><th>Invoice</th><th>Place of supply</th><th class="r">Taxable</th><th class="r">IGST</th><th class="r">CGST</th><th class="r">SGST</th></tr></thead><tbody>
            {#each rep.r1.b2b as x}<tr><td>{x.gstin}</td><td>{x.customer}</td><td>{x.number}</td><td>{x.pos}</td><td class="r">{money(x.taxable)}</td><td class="r">{money(x.igst)}</td><td class="r">{money(x.cgst)}</td><td class="r">{money(x.sgst)}</td></tr>{:else}<tr><td colspan="8" class="muted">None</td></tr>{/each}</tbody></table>
          <h3>GSTR-1 · B2C (by place of supply and rate)</h3>
          <table class="list"><thead><tr><th>Place of supply</th><th class="r">Rate</th><th class="r">Taxable</th><th class="r">IGST</th><th class="r">CGST</th><th class="r">SGST</th></tr></thead><tbody>
            {#each rep.r1.b2c as x}<tr><td>{x.pos}</td><td class="r">{x.rate}%</td><td class="r">{money(x.taxable)}</td><td class="r">{money(x.igst)}</td><td class="r">{money(x.cgst)}</td><td class="r">{money(x.sgst)}</td></tr>{:else}<tr><td colspan="6" class="muted">None</td></tr>{/each}</tbody></table>
          <h3>HSN summary</h3>
          <table class="list"><thead><tr><th>HSN/SAC</th><th>Description</th><th>Unit</th><th class="r">Qty</th><th class="r">Taxable</th><th class="r">Tax</th></tr></thead><tbody>
            {#each rep.r1.hsn as x}<tr><td>{x.hsn}</td><td>{x.desc}</td><td>{x.unit}</td><td class="r">{x.qty}</td><td class="r">{money(x.taxable)}</td><td class="r">{money(x.igst + x.cgst + x.sgst)}</td></tr>{:else}<tr><td colspan="6" class="muted">None</td></tr>{/each}</tbody></table>
          <button onclick={() => csvDownload('gstr1-b2b.csv', [['GSTIN', 'Customer', 'Invoice', 'Date', 'Invoice value', 'Place of supply', 'Taxable', 'IGST', 'CGST', 'SGST'], ...rep.r1.b2b.map(x => [x.gstin, x.customer, x.number, x.date, x.value, x.pos, x.taxable, x.igst, x.cgst, x.sgst])])}>Download B2B CSV</button>
        {:else if rep?.kind === 'bas'}
          <table class="list"><thead><tr><th>BAS label</th><th class="r">Amount</th><th class="r">Report (whole $)</th></tr></thead><tbody>
            <tr><td>G1 Total sales (incl. GST)</td><td class="r">{money(rep.r.g1)}</td><td class="r">{rep.r.whole.g1}</td></tr>
            <tr><td>G2 Export sales</td><td class="r">{money(rep.r.g2)}</td><td class="r">{rep.r.whole.g2}</td></tr>
            <tr><td>G3 Other GST-free sales</td><td class="r">{money(rep.r.g3)}</td><td class="r">{rep.r.whole.g3}</td></tr>
            <tr><td>1A GST on sales</td><td class="r">{money(rep.r.a1)}</td><td class="r">{rep.r.whole.a1}</td></tr>
            <tr><td>1B GST on purchases (comes with bills)</td><td class="r">{money(rep.r.b1)}</td><td class="r">{rep.r.whole.b1}</td></tr>
          </tbody><tfoot><tr><td>GST payable</td><td class="r">{money(rep.r.net)}</td><td></td></tr></tfoot></table>
        {:else if rep?.kind === 'us'}
          <table class="list"><thead><tr><th>State</th><th class="r">Gross sales</th><th class="r">Exempt</th><th class="r">Taxable</th><th class="r">Tax collected</th></tr></thead><tbody>
            {#each rep.r.rows as x}<tr><td>{x.name} ({x.state})</td><td class="r">{money(x.gross)}</td><td class="r">{money(x.exempt)}</td><td class="r">{money(x.taxable)}</td><td class="r">{money(x.tax)}</td></tr>{:else}<tr><td colspan="5" class="muted">No sales in this period.</td></tr>{/each}
          </tbody><tfoot><tr><td>Total</td><td class="r">{money(rep.r.total.gross)}</td><td class="r">{money(rep.r.total.exempt)}</td><td class="r">{money(rep.r.total.taxable)}</td><td class="r">{money(rep.r.total.tax)}</td></tr></tfoot></table>
          <button onclick={() => csvDownload('sales-tax-by-state.csv', [['State', 'Gross', 'Exempt', 'Taxable', 'Tax'], ...rep.r.rows.map(x => [x.state, x.gross, x.exempt, x.taxable, x.tax])])}>Download CSV</button>
        {:else if rep?.kind === 'vat'}
          <table class="list"><thead><tr><th>Tax</th><th class="r">Collected</th></tr></thead><tbody>{#each rep.rows as [n, v]}<tr><td>{n}</td><td class="r">{money(v)}</td></tr>{:else}<tr><td colspan="2" class="muted">No tax in this period.</td></tr>{/each}</tbody></table>
        {/if}

      {:else if view === 'settings'}
        {@const co = books.company}{@const af = addressFormat(co.country)}
        <header class="bar"><h2>Company</h2></header>
        <div class="logo-row">
          {#if co.logo}<img src={co.logo} alt="Company logo" />{:else}<div class="logo-ph">Logo</div>{/if}
          <label class="btn">Upload logo<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onchange={pickLogo} hidden /></label>
          {#if co.logo}<button onclick={() => { co.logo = undefined; commit(); }}>Remove</button>{/if}
        </div>
        <div class="grid2">
          <label>Business name<input bind:value={co.name} onchange={commit} /></label>
        </div>
        <h3>Address and tax</h3>
        <AddressFields bind:value={books.company} onchange={countryOrAddressChanged} />
        {#if books.invoices.length}<p class="muted small">Changing the country after invoicing keeps the currency and tax rates; start a new company for a different country.</p>{/if}
        <h3>Numbering and defaults</h3>
        <div class="grid2">
          <label>Invoice prefix<input bind:value={co.invoicePrefix} onchange={commit} /></label>
          <label>Next invoice number<input type="number" inputmode="numeric" min="1" bind:value={co.nextInvoiceNo} onchange={commit} /></label>
          <label>Payment terms (days)<input type="number" inputmode="numeric" min="0" bind:value={co.paymentTerms} onchange={commit} /></label>
          <label>Financial year starts<select bind:value={co.fyStartMonth} onchange={commit}>{#each Array.from({ length: 12 }, (_, i) => i + 1) as m}<option value={m}>{new Intl.DateTimeFormat(loc, { month: 'long' }).format(new Date(2026, m - 1, 1))}</option>{/each}</select></label>
          <label>Default notes<textarea rows="2" bind:value={co.notes} onchange={commit}></textarea></label>
          <label>Default terms<textarea rows="2" bind:value={co.terms} onchange={commit}></textarea></label>
        </div>
        <h3>Invoice design</h3>
        <p class="muted small">Previews use your logo and details{books.invoices.length ? ' with your latest invoice' : ' with a sample invoice'}. Tap one to see it full size.</p>
        <div class="designs">{#each TEMPLATES as t}
          <div class="design" class:on={co.template === t.id}>
            <button class="thumb" aria-label="Preview {t.name}" onclick={() => openPreview(null, t.id)}>{#if thumbs[t.id]}<img src={thumbs[t.id]} alt="{t.name} invoice design" />{:else}<span class="spin" aria-hidden="true"></span>{/if}</button>
            <div class="dmeta"><b>{t.name}</b>{#if co.template === t.id}<span class="tick">Default</span>{:else}<button class="use" onclick={() => { co.template = t.id; commit(); flash(`${t.name} is now the default design.`); }}>Use</button>{/if}</div>
            <span class="muted small">{t.desc}</span>
          </div>{/each}</div>
        <h3>Tax rates</h3>
        <table class="list"><thead><tr><th>Name</th><th class="r">Rate %</th>{#if regime === 'us-sales'}<th>State</th>{/if}<th></th></tr></thead><tbody>
          {#each co && books.taxRates as t, i}<tr><td><input aria-label="Tax name" bind:value={t.name} onchange={commit} /></td><td class="r"><input aria-label="Rate" type="number" inputmode="decimal" step="any" min="0" bind:value={t.rate} onchange={commit} /></td>{#if regime === 'us-sales'}<td>{t.jurisdiction ?? ''}</td>{/if}<td><button class="x" aria-label="Remove rate" onclick={() => { if (books!.invoices.some(inv => inv.lines.some(l => l.taxRateId === t.id))) return flash('This rate is used on invoices.'); books!.taxRates.splice(i, 1); commit(); }}>×</button></td></tr>{/each}
        </tbody></table>
        <button onclick={() => { books!.taxRates.push({ id: crypto.randomUUID(), name: `${co.taxName} `, rate: 0 }); commit(); }}>+ Add tax rate</button>
        <h3>Backup</h3>
        <p class="muted">Your books are saved in this browser only. Download a backup regularly, and restore it on another device.</p>
        <div class="actions"><button onclick={backup}>Download backup</button><label class="btn">Restore backup<input type="file" accept="application/json,.json" onchange={restore} hidden /></label>
          {#if !confirmReset}<button class="danger" onclick={() => (confirmReset = true)}>Delete company…</button>{:else}<button class="danger" onclick={() => { clearBooks(); books = null; confirmReset = false; }}>Yes, delete all data on this device</button><button onclick={() => (confirmReset = false)}>Keep it</button>{/if}</div>
      {/if}
    </section>
  {/if}
  {#if preview}
    {@const cur2 = TEMPLATES.find(t => t.id === preview!.template)}
    <div class="pv-back" role="presentation" onclick={() => (preview = null)}></div>
    <div class="pv" role="dialog" aria-modal="true" aria-label="Invoice design preview">
      <header><b>{cur2?.name}</b><span class="muted small">{cur2?.desc}</span>
        <span class="grow"></span>
        {#if preview.inv}<button onclick={() => downloadPdf({ ...preview!.inv!, template: preview!.template })}>Download PDF</button>{/if}
        <button class="primary" onclick={() => useDesign(preview!.template)} disabled={designOf(preview.inv) === preview.template}>{designOf(preview.inv) === preview.template ? 'In use' : preview.inv ? 'Use for this invoice' : 'Make default'}</button>
        <button class="x" aria-label="Close preview" onclick={() => (preview = null)}>×</button></header>
      <div class="pv-body">
        <div class="pv-page">{#if preview.img}<img src={preview.img} alt="Invoice preview" class:dim={preview.busy} />{/if}{#if preview.busy}<span class="spin pv-spin" aria-label="Making preview"></span>{/if}</div>
        <div class="pv-list">{#each TEMPLATES as t}<button class:on={preview.template === t.id} onclick={() => openPreview(preview!.inv, t.id)}>{#if thumbs[t.id]}<img src={thumbs[t.id]} alt="" />{/if}<span>{t.name}</span></button>{/each}</div>
      </div>
    </div>
  {/if}
  {#if toast}<div class="toast" role="status">{toast}</div>{/if}
</div>

<style>
  .acc { --line: var(--border); display: flex; min-height: calc(100vh - 120px); color: var(--ink); background: var(--bg); font-size: 14px; position: relative; }
  .center { flex: 1; display: grid; place-items: center; }
  .spin { width: 28px; height: 28px; border-radius: 50%; border: 3px solid color-mix(in srgb, var(--accent) 25%, transparent); border-top-color: var(--accent); animation: sp .8s linear infinite; }
  @keyframes sp { to { transform: rotate(360deg); } }
  .muted { color: var(--muted); } .small { font-size: 12.5px; } .r { text-align: right; } .b { font-weight: 700; }
  .card { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; }
  .setup { margin: 40px auto; max-width: 460px; width: calc(100% - 32px); padding: 28px; display: grid; gap: 14px; align-self: flex-start; }
  .setup h1 { margin: 0; font-size: 22px; } .setup p { margin: 0; }
  label { display: grid; gap: 5px; font-size: 12.5px; color: var(--ink-dim); }
  label.check { display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--ink); }
  input, select, textarea { font: inherit; font-size: 14px; color: var(--ink); background: var(--bg); border: 1px solid var(--line); border-radius: 8px; padding: 9px 10px; min-height: 40px; width: 100%; box-sizing: border-box; }
  input[type=checkbox] { width: 18px; min-height: 18px; }
  input:focus-visible, select:focus-visible, textarea:focus-visible, button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  button, .btn { font: inherit; font-size: 13.5px; color: var(--ink); background: var(--surface); border: 1px solid var(--line); border-radius: 8px; padding: 8px 14px; min-height: 38px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
  button:hover, .btn:hover { border-color: color-mix(in srgb, var(--accent) 45%, var(--line)); }
  button:disabled { opacity: .4; cursor: default; }
  .primary { background: var(--accent); color: var(--accent-ink, #fff); border-color: var(--accent); font-weight: 600; }
  .primary:hover { filter: brightness(1.06); border-color: var(--accent); }
  .big { min-height: 46px; font-size: 15px; }
  .danger { color: #d24b4b; }
  .link { background: none; border: 0; padding: 0; min-height: 0; color: var(--accent); font-weight: 600; }
  .x { width: 36px; padding: 0; font-size: 18px; }
  .side { width: 210px; flex: none; border-right: 1px solid var(--line); padding: 14px 10px; display: flex; flex-direction: column; gap: 3px; background: var(--surface); }
  .side .co { display: flex; align-items: center; gap: 8px; padding: 6px 8px 14px; font-size: 15px; } .side .co img { width: 28px; height: 28px; object-fit: contain; }
  .side button { justify-content: flex-start; border: 0; background: none; padding: 9px 10px; }
  .side button.on { background: color-mix(in srgb, var(--accent) 14%, transparent); color: var(--accent); font-weight: 600; }
  .side .new { margin-top: 12px; justify-content: center; background: var(--accent); }
  .main { flex: 1; min-width: 0; padding: 20px 26px 60px; overflow-x: auto; }
  .bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 16px; }
  .bar h2 { margin: 0; font-size: 20px; } h3 { margin: 24px 0 10px; font-size: 15px; }
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; }
  .kpi { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; display: grid; gap: 4px; }
  .kpi span { color: var(--muted); font-size: 12.5px; } .kpi b { font-size: 20px; font-variant-numeric: tabular-nums; } .kpi.alert b { color: #d24b4b; }
  table.list { width: 100%; border-collapse: collapse; background: var(--surface); border: 1px solid var(--line); border-radius: 10px; overflow: hidden; font-variant-numeric: tabular-nums; margin-bottom: 10px; }
  .list th { text-align: left; font-size: 11.5px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); padding: 10px 12px; border-bottom: 1px solid var(--line); font-weight: 600; }
  .list th.r { text-align: right; } .list td { padding: 10px 12px; border-bottom: 1px solid var(--line); }
  .list tbody tr:last-child td { border-bottom: 0; } .list tbody tr[onclick], .list tbody tr:hover { cursor: default; }
  .list tbody tr:hover td { background: color-mix(in srgb, var(--accent) 5%, transparent); }
  .list tfoot td { font-weight: 700; border-top: 1px solid var(--line); border-bottom: 0; }
  .list td input { min-height: 34px; padding: 6px 8px; } .list .acts { text-align: right; white-space: nowrap; } .list .acts button { min-height: 32px; padding: 4px 10px; margin-left: 4px; }
  .pill { display: inline-block; padding: 2px 9px; border-radius: 99px; font-size: 12px; font-weight: 600; background: color-mix(in srgb, var(--muted) 18%, transparent); }
  .pill.paid { background: color-mix(in srgb, #2fa36b 20%, transparent); color: #2fa36b; } .pill.overdue { background: color-mix(in srgb, #d24b4b 18%, transparent); color: #d24b4b; }
  .pill.partial { background: color-mix(in srgb, #e0a84e 22%, transparent); color: #c98a1f; } .pill.unpaid { background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent); }
  .empty { text-align: center; padding: 50px 20px; border: 1px dashed var(--line); border-radius: 12px; color: var(--muted); }
  .grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; } .grid2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; } .grid1 { display: grid; gap: 12px; align-content: start; }
  .lines { margin: 20px 0; display: grid; gap: 8px; }
  .lh, .line { display: grid; grid-template-columns: minmax(220px, 1fr) 80px 110px 80px 150px 120px 36px; gap: 8px; align-items: center; }
  .lh { font-size: 11.5px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); }
  .line .desc { display: grid; gap: 4px; } .amt { font-weight: 600; font-variant-numeric: tabular-nums; }
  .lines > button { justify-self: start; }
  .foot2 { display: grid; grid-template-columns: 1fr 320px; gap: 24px; }
  .totals { margin: 0; display: grid; grid-template-columns: 1fr auto; gap: 8px 16px; align-content: start; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 16px; font-variant-numeric: tabular-nums; }
  .totals dt { color: var(--muted); } .totals dd { margin: 0; text-align: right; } .totals dd input { width: 110px; text-align: right; min-height: 32px; padding: 4px 8px; }
  .totals .g { font-size: 17px; font-weight: 700; color: var(--ink); border-top: 1px solid var(--line); padding-top: 10px; }
  .warn { margin: 0; color: #c98a1f; font-size: 13px; }
  .actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 20px; }
  .alloc { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--line); } .alloc input { width: 140px; }
  .tabs { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 16px; } .tabs button.on { background: color-mix(in srgb, var(--accent) 14%, transparent); color: var(--accent); border-color: var(--accent); font-weight: 600; }
  .period { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; } .period input { width: 160px; }
  .filters { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; } .filters input { max-width: 340px; }
  .filters button.on { background: color-mix(in srgb, var(--accent) 14%, transparent); color: var(--accent); border-color: var(--accent); font-weight: 600; }
  .bar .acts { display: flex; gap: 6px; flex-wrap: wrap; }
  .vlines { margin: 16px 0; display: grid; gap: 8px; } .vh, .vl { display: grid; grid-template-columns: minmax(220px, 1fr) 150px 150px 36px; gap: 8px; align-items: center; }
  .vh { font-size: 11.5px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); } .vl input { text-align: right; } .vl.tot { font-weight: 700; border-top: 1px solid var(--line); padding-top: 8px; } .vlines > button { justify-self: start; }
  .list tr.grp td { font-weight: 700; background: color-mix(in srgb, var(--accent) 4%, transparent); } .list td.indent { padding-left: 28px; }
  @media (max-width: 860px) { .vh { display: none; } .vl { grid-template-columns: 1fr 1fr 36px; } .vl select { grid-column: 1 / -1; } }
  .twocol { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; align-items: start; }
  .big-total { font-size: 16px; } .big-total b { font-size: 20px; margin-left: 8px; }
  .logo-row { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; } .logo-row img { max-width: 160px; max-height: 64px; object-fit: contain; background: #fff; border-radius: 8px; padding: 6px; border: 1px solid var(--line); }
  .logo-ph { width: 120px; height: 56px; border: 1px dashed var(--line); border-radius: 8px; display: grid; place-items: center; color: var(--muted); }
  .designs { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 14px; }
  .design { display: grid; gap: 6px; align-content: start; }
  .thumb { padding: 0; aspect-ratio: 210 / 297; width: 100%; background: #fff; border-radius: 8px; overflow: hidden; display: grid; place-items: center; box-shadow: 0 2px 10px rgba(0,0,0,.18); }
  .thumb img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform .15s; } .thumb:hover img { transform: scale(1.02); }
  .design.on .thumb { outline: 3px solid var(--accent); outline-offset: 2px; }
  .dmeta { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .dmeta .use { min-height: 30px; padding: 2px 12px; font-size: 12.5px; } .tick { font-size: 12px; font-weight: 600; color: var(--accent); }
  .pv-back { position: fixed; inset: 0; background: rgba(0,0,0,.55); z-index: 60; }
  .pv { position: fixed; inset: 3vh 3vw; z-index: 61; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 20px 60px rgba(0,0,0,.4); }
  .pv header { display: flex; align-items: center; gap: 12px; padding: 10px 12px 10px 18px; border-bottom: 1px solid var(--line); flex-wrap: wrap; } .pv .grow { flex: 1; }
  .pv-body { flex: 1; min-height: 0; display: grid; grid-template-columns: 1fr 150px; }
  .pv-page { overflow: auto; padding: 20px; display: flex; justify-content: center; align-items: flex-start; position: relative; background: color-mix(in srgb, var(--bg) 70%, #000); }
  .pv-page img { width: min(100%, 760px); height: auto; background: #fff; box-shadow: 0 6px 24px rgba(0,0,0,.3); border-radius: 3px; transition: opacity .15s; } .pv-page img.dim { opacity: .45; }
  .pv-spin { position: absolute; top: 40%; left: 50%; margin-left: -14px; }
  .pv-list { overflow-y: auto; border-left: 1px solid var(--line); padding: 10px; display: grid; gap: 10px; align-content: start; }
  .pv-list button { flex-direction: column; padding: 6px; gap: 4px; font-size: 12px; } .pv-list img { width: 100%; border-radius: 3px; background: #fff; }
  .pv-list button.on { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); color: var(--accent); font-weight: 600; }
  @media (max-width: 860px) { .pv { inset: 0; border-radius: 0; } .pv-body { grid-template-columns: 1fr; grid-template-rows: 1fr auto; } .pv-list { grid-auto-flow: column; grid-auto-columns: 92px; overflow-x: auto; border-left: 0; border-top: 1px solid var(--line); } .pv-page { padding: 10px; } }
  .toast { position: fixed; left: 50%; bottom: 60px; transform: translateX(-50%); background: var(--ink); color: var(--bg); padding: 10px 16px; border-radius: 10px; font-size: 13.5px; z-index: 50; max-width: calc(100% - 32px); }
  @media (max-width: 860px) {
    .acc { flex-direction: column; } .side { width: auto; flex-direction: row; overflow-x: auto; border-right: 0; border-bottom: 1px solid var(--line); padding: 8px; }
    .side .co { display: none; } .side button { flex: none; } .side .new { margin: 0 0 0 auto; }
    .main { padding: 16px; } .grid3, .grid2, .foot2, .twocol { grid-template-columns: 1fr; }
    .lh { display: none; } .line { grid-template-columns: 1fr 1fr; background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 10px; } .line .desc { grid-column: 1 / -1; }
    input, select, textarea { font-size: 16px; min-height: 44px; } button, .btn { min-height: 44px; }
  }
</style>
