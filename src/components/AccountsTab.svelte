<script lang="ts">
  // Accounts: invoicing and simple double-entry books in the browser. Everything is saved on this device.
  import { onMount } from 'svelte';
  import { COUNTRY_CHOICES, getCountry, initRegion } from '../lib/toolkit/countries';
  import { TEMPLATES } from '../lib/toolkit/doc-templates';
  import { addressFormat } from '../lib/toolkit/address-format';
  import { saveFile } from '../lib/save-file';
  import AddressFields from './accounts/AddressFields.svelte';
  import { appSettings } from '../stores/appSettings';
  import { totalsOf, invoiceStatus, receivables, trialBalance, ledgerBalances, groupOf, natureOf, financialYear, isoToday, fmtMoney, minorDigits, AGEING, GROUPS, VOUCHER_TYPES, DOC_TYPES, fxRate, runRecurring, addPeriod, overdueInvoices, reminderText, searchBooks, isLocked, docCurrency, type Recurring, profitAndLoss, balanceSheet, stockSummary, stockAt, stockMoves, negativeCash, reconciliation, parseStatementCsv, autoMatch, cashBankLedgers, type StatementLine, docType, convertDoc, payables, expenseReport, type DocType, nextVoucherNumber, validateVoucher, ledgerStatement, openingDifference, ledgerInUse, groupTotals, isCashOrBank, newId, repost, type Books, type Invoice, type Contact, type Item, type Payment, type InvoiceStatus, type Ledger, type Voucher } from '../lib/accounts/model';
  import { regimeOf, IN_STATES, AU_STATES, US_STATES, usRateFor, taxIdName, validGstin, validAbn, validEin } from '../lib/accounts/tax';
  import { gstr1, gstr3b, bas, salesTaxByState, complianceIssues, vatReturn } from '../lib/accounts/tax-reports';
  import * as V from "../lib/accounts/vault";
  import type { FixedAsset, Attachment, PayDetails } from '../lib/accounts/model';
  import { closeYear, reopenYear, closeYearIssues, nextYearToClose } from '../lib/accounts/year-end';
  import { assetRegister, postDepreciation, disposeAsset, reverseDisposal } from '../lib/accounts/assets';
  import { tdsTcsReport, TDS_SECTIONS, TCS_RATES } from '../lib/accounts/tds';
  import { makeAttachment, attachmentBlob, ATTACH_MAX_COUNT } from '../lib/accounts/attachments';
  import { bankCodeInfo, payProblems } from '../lib/accounts/pay';
  import { migrateLegacy, activeCompanyId, createCompany, blankContact, blankItem, blankInvoice, blankPayment, upsert, remove, exportBackup, importBackup, setActiveCompany, type CompanyEntry } from '../lib/accounts/store';

  type View = 'dashboard' | 'invoices' | 'customers' | 'items' | 'payments' | 'vouchers' | 'ledgers' | 'reports' | 'settings' | 'stock' | 'banking' | 'reminders' | 'recurring';
  // the menu, grouped like Zoho: sales, purchases, then the accountant's tools
  let docKind = $state<DocType>('invoice'), contactKind = $state<'customer' | 'vendor'>('customer'), payDir = $state<'in' | 'out'>('in');
  type NavItem = { label: string; view: View; doc?: DocType; contact?: 'customer' | 'vendor'; pay?: 'in' | 'out'; icon: string };
  const NAV: { group: string; items: NavItem[] }[] = [
    { group: '', items: [{ label: 'Dashboard', view: 'dashboard', icon: 'home' }] },
    { group: 'Sales', items: [
      { label: 'Customers', view: 'customers', contact: 'customer', icon: 'people' }, { label: 'Quotes', view: 'invoices', doc: 'quote', icon: 'quote' },
      { label: 'Proforma invoices', view: 'invoices', doc: 'proforma', icon: 'proforma' }, { label: 'Invoices', view: 'invoices', doc: 'invoice', icon: 'invoice' },
      { label: 'Sales receipts', view: 'invoices', doc: 'sales-receipt', icon: 'receipt' }, { label: 'Credit notes', view: 'invoices', doc: 'credit-note', icon: 'credit' },
      { label: 'Payments received', view: 'payments', pay: 'in', icon: 'in' }, { label: 'Reminders', view: 'reminders', icon: 'bell' }, { label: 'Recurring', view: 'recurring', icon: 'repeat' }] },
    { group: 'Purchases', items: [
      { label: 'Vendors', view: 'customers', contact: 'vendor', icon: 'store' }, { label: 'Purchase orders', view: 'invoices', doc: 'purchase-order', icon: 'po' },
      { label: 'Bills', view: 'invoices', doc: 'bill', icon: 'bill' }, { label: 'Expenses', view: 'invoices', doc: 'expense', icon: 'wallet' },
      { label: 'Vendor credits', view: 'invoices', doc: 'vendor-credit', icon: 'vcredit' }, { label: 'Payments made', view: 'payments', pay: 'out', icon: 'out' }] },
    { group: 'Stock and banking', items: [{ label: 'Items', view: 'items', icon: 'tag' }, { label: 'Stock', view: 'stock', icon: 'box' }, { label: 'Banking', view: 'banking', icon: 'bank' }] },
    { group: 'Accountant', items: [{ label: 'Vouchers', view: 'vouchers', icon: 'journal' }, { label: 'Ledgers', view: 'ledgers', icon: 'book' }, { label: 'Reports', view: 'reports', icon: 'chart' }] },
  ];
  // 24×24 outline glyphs in the convertFlow style
  const IC: Record<string, string> = {
    vcredit: '<path d="M3.5 8.5 12 4l8.5 4.5v7L12 20l-8.5-4.5z"/><path d="m3.5 8.5 8.5 4.5 8.5-4.5M12 13v7"/><path d="M8 6.2l8.5 4.5"/>',
    home: '<rect x="3.5" y="3.5" width="7" height="8" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="5" rx="1.5"/><rect x="13.5" y="11.5" width="7" height="9" rx="1.5"/><rect x="3.5" y="14.5" width="7" height="6" rx="1.5"/>',
    people: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.6 3.6-5.6 7-5.6s6.2 2 7 5.6"/>',
    quote: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 14.5z"/><path d="M9 8.5v2.2c0 .9-.6 1.5-1.4 1.6M14 8.5v2.2c0 .9-.6 1.5-1.4 1.6"/>',
    proforma: '<path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21H11"/><path d="M14 3l5 5v2"/><path d="M14 3v5h5"/><circle cx="17" cy="17" r="4"/><path d="M17 15v2l1.3 1"/>',
    invoice: '<path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3v5h5"/><path d="M8.5 12.5h3M8.5 16h7"/><path d="M15 10.8v3.4M13.8 11.6c0-.5.5-.8 1.2-.8s1.2.3 1.2.9-.6.8-1.2.9-1.2.3-1.2.9.5.9 1.2.9 1.2-.3 1.2-.8"/>',
    receipt: '<path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21z"/><path d="m9 11.5 2 2 4-4.5"/>',
    credit: '<path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3v5h5"/><path d="M15.5 15H9m0 0 2.2-2.2M9 15l2.2 2.2"/>',
    in: '<path d="M3.5 13.5 6 5.5A1.5 1.5 0 0 1 7.4 4.5h9.2A1.5 1.5 0 0 1 18 5.5l2.5 8"/><path d="M3.5 13.5v5A1.5 1.5 0 0 0 5 20h14a1.5 1.5 0 0 0 1.5-1.5v-5h-5a3.5 3.5 0 0 1-7 0z"/><path d="M12 7v5.5M9.8 10.3 12 12.5l2.2-2.2"/>',
    out: '<path d="M3.5 13.5v5A1.5 1.5 0 0 0 5 20h14a1.5 1.5 0 0 0 1.5-1.5v-5"/><path d="M12 15V4M8 8l4-4 4 4"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/><path d="M12 3v2"/>',
    repeat: '<path d="M17 2.5 20 5.5l-3 3"/><path d="M4 11.5V10a4.5 4.5 0 0 1 4.5-4.5H20"/><path d="M7 21.5 4 18.5l3-3"/><path d="M20 12.5V14a4.5 4.5 0 0 1-4.5 4.5H4"/>',
    store: '<path d="M4 9.5 5.3 4.6A1 1 0 0 1 6.3 4h11.4a1 1 0 0 1 1 .6L20 9.5"/><path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0"/><path d="M5.5 12v8h13v-8"/><path d="M10 20v-4.5h4V20"/>',
    po: '<circle cx="9" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/><path d="M2.5 3.5h2.4l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6"/>',
    bill: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9.5h18"/><path d="M14.5 14.5h3"/><circle cx="8" cy="14.5" r="1.6"/>',
    wallet: '<path d="M19 7.5V6a2 2 0 0 0-2-2H5.5A2.5 2.5 0 0 0 3 6.5v11A2.5 2.5 0 0 0 5.5 20H19a2 2 0 0 0 2-2V9.5a2 2 0 0 0-2-2H5.5"/><path d="M16.5 13.8h.01"/><circle cx="16.5" cy="13.8" r="1.1"/>',
    tag: '<path d="M3.5 12.4V4.9a1.4 1.4 0 0 1 1.4-1.4h7.5l8.4 8.4a1.4 1.4 0 0 1 0 2l-7.5 7.5a1.4 1.4 0 0 1-2 0z"/><circle cx="8" cy="8" r="1.5"/>',
    box: '<path d="M3 9.5 7.5 7 12 9.5 7.5 12z"/><path d="M3 9.5v5L7.5 17V12M12 9.5v5L7.5 17"/><path d="M12 9.5 16.5 7 21 9.5 16.5 12z"/><path d="M21 9.5v5L16.5 17V12M12 14.5l4.5 2.5"/><path d="M7.5 7 12 4.5 16.5 7"/>',
    bank: '<path d="M3 9.5 12 4l9 5.5"/><path d="M4.5 9.5h15"/><path d="M6.5 12v5.5M10 12v5.5M14 12v5.5M17.5 12v5.5"/><path d="M3.5 20.5h17"/>',
    journal: '<path d="M6 3.5h11A1.5 1.5 0 0 1 18.5 5v14a1.5 1.5 0 0 1-1.5 1.5H6z"/><path d="M6 3.5v17M3.5 7.5H6M3.5 12H6M3.5 16.5H6"/><path d="M10 8.5h5M10 12h3"/><path d="m13.5 17 3.3-3.3 1.2 1.2-3.3 3.3h-1.2z"/>',
    book: '<path d="M12 6.5C10.5 5 8 4.5 4 4.5v14c4 0 6.5.5 8 2 1.5-1.5 4-2 8-2v-14c-4 0-6.5.5-8 2z"/><path d="M12 6.5v14"/>',
    chart: '<path d="M12 3.5v8.5h8.5A8.5 8.5 0 1 1 12 3.5z"/><path d="M15 3.8A8.5 8.5 0 0 1 20.2 9H15z"/>',
    company: '<path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16"/><path d="M15 9h4a1 1 0 0 1 1 1v11"/><path d="M3 21h18"/><path d="M8 8h3M8 12h3M8 16h3M17.5 13h0M17.5 17h0"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    chev: '<path d="m8 10 4 4 4-4"/>', rail: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5"/><path d="M5 20h14"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    print: '<path d="M7 8V3h10v5"/><rect x="3" y="8" width="18" height="9" rx="2"/><path d="M7 14h10v7H7z"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    convert: '<path d="M6 3h7l4 4v4"/><path d="M6 3v18h6"/><path d="M15 17h6M18 14l3 3-3 3"/>',
    pay: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18"/><path d="M7 15h3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
    pause: '<path d="M8 5v14M16 5v14"/>', play: '<path d="M7 4.5v15l12-7.5z"/>', ban: '<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>',
    scale: '<path d="M12 4v16M6 20h12M4 8h16"/><path d="m6 8-3 6a3 3 0 0 0 6 0zM18 8l-3 6a3 3 0 0 0 6 0z"/>', send: '<path d="M21 3 10 14"/><path d="m21 3-7 18-4-7-7-4z"/>',
    statement: '<path d="M6 3h12v18H6z"/><path d="M9 7h6M9 11h6M9 15h4"/>', slip: '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="m3 7.5 9 4.5 9-4.5"/><path d="m8 10 .01 0"/>', swap: '<path d="M7 7h12l-3-3M17 17H5l3 3"/>',
  };

  // counts beside menu items: what needs attention
  const badges = $derived.by(() => {
    const out: Record<string, { n: number; tone: 'red' | 'amber' | 'plain' }> = {}; if (!books) return out; const b = books, today = isoToday();
    let overdue = 0, unpaid = 0, billsDue = 0, drafts = 0;
    for (const inv of b.invoices) { const k = inv.kind ?? 'invoice'; if (inv.status === 'draft') { drafts++; continue; } if (k !== 'invoice' && k !== 'bill') continue; const st = invoiceStatus(inv, b, today, dp); if (k === 'invoice') { if (st.status === 'overdue') overdue++; else if (st.balance > 0) unpaid++; } else if (st.balance > 0) billsDue++; }
    if (overdue) out['invoices:invoice'] = { n: overdue, tone: 'red' }; else if (unpaid) out['invoices:invoice'] = { n: unpaid, tone: 'plain' };
    if (overdue) out['reminders'] = { n: overdue, tone: 'red' };
    if (billsDue) out['invoices:bill'] = { n: billsDue, tone: 'amber' };
    const low = b.items.filter(i => i.trackStock && i.reorderLevel != null && stockAt(b, i).qty <= i.reorderLevel).length; if (low) out['stock'] = { n: low, tone: 'amber' };
    const rec = (b.recurring ?? []).filter(r => r.active).length; if (rec) out['recurring'] = { n: rec, tone: 'plain' };
    const q = b.invoices.filter(i => i.kind === 'quote' && i.status === 'sent' && !i.convertedTo && !i.response).length; if (q) out['invoices:quote'] = { n: q, tone: 'plain' };
    if (drafts) out['drafts'] = { n: drafts, tone: 'plain' };
    return out;
  });
  const badgeOf = (n: NavItem) => badges[n.doc ? `invoices:${n.doc}` : n.view];
  // which groups are folded, and the icon-only rail, are remembered on this device
  const loadPref = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
  const savePref = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } };
  let folded = $state<Record<string, boolean>>(loadPref('cf-accounts:nav-folded', {})), rail = $state<boolean>(loadPref('cf-accounts:nav-rail', !!$appSettings.acctRail)), createOpen = $state(false);
  function fold(g: string) { folded = { ...folded, [g]: !folded[g] }; savePref('cf-accounts:nav-folded', folded); }
  // collapsed panel: each icon's name floats beside the panel (outside its scroll area, so it is never clipped)
  let railTip = $state<{ text: string; top: number; left: number } | null>(null);
  function railLabel(node: HTMLElement, text: string) {
    let label = text;
    const show = () => { if (!rail) return; const r = node.getBoundingClientRect(); railTip = { text: label, top: r.top + r.height / 2, left: r.right + 10 }; };
    const hide = () => { railTip = null; };
    node.addEventListener('pointerenter', show); node.addEventListener('focus', show); node.addEventListener('pointerleave', hide); node.addEventListener('blur', hide); node.addEventListener('click', hide);
    return { update(t: string) { label = t; }, destroy() { node.removeEventListener('pointerenter', show); node.removeEventListener('focus', show); node.removeEventListener('pointerleave', hide); node.removeEventListener('blur', hide); node.removeEventListener('click', hide); } };
  }
  function toggleRail() { railTip = null; rail = !rail; savePref('cf-accounts:nav-rail', rail); switcher = false; createOpen = false; }
  const initials = (name: string) => name.split(/\s+/).filter(w => /[A-Za-z0-9]/.test(w[0] ?? '')).slice(0, 2).map(w => w[0]!.toUpperCase()).join('') || '?';
  const CREATE: { label: string; icon: string; group: 'Sales' | 'Purchases' | 'Other'; run: () => void }[] = [
    { group: 'Sales', label: 'Invoice', icon: 'invoice', run: () => newInvoice('invoice') }, { group: 'Sales', label: 'Quote', icon: 'quote', run: () => newInvoice('quote') },
    { group: 'Sales', label: 'Sales receipt', icon: 'receipt', run: () => newInvoice('sales-receipt') }, { group: 'Sales', label: 'Payment received', icon: 'in', run: () => { view = 'payments'; recordPayment(undefined, 'in'); } },
    { group: 'Sales', label: 'Customer', icon: 'people', run: () => { view = 'customers'; contactKind = 'customer'; editing = { kind: 'contact', rec: blankContact(books!, 'customer') }; } },
    { group: 'Purchases', label: 'Bill', icon: 'bill', run: () => newInvoice('bill') }, { group: 'Purchases', label: 'Expense', icon: 'wallet', run: () => newInvoice('expense') },
    { group: 'Purchases', label: 'Purchase order', icon: 'po', run: () => newInvoice('purchase-order') }, { group: 'Purchases', label: 'Payment made', icon: 'out', run: () => { view = 'payments'; recordPayment(undefined, 'out'); } },
    { group: 'Purchases', label: 'Vendor', icon: 'store', run: () => { view = 'customers'; contactKind = 'vendor'; editing = { kind: 'contact', rec: blankContact(books!, 'vendor') }; } },
    { group: 'Other', label: 'Item', icon: 'tag', run: () => { view = 'items'; editing = { kind: 'item', rec: blankItem(books!) }; } },
    { group: 'Other', label: 'Journal voucher', icon: 'journal', run: () => { view = 'vouchers'; newVoucher('journal'); } },
    { group: 'Other', label: 'Bank transfer', icon: 'bank', run: () => { view = 'vouchers'; newVoucher('contra'); } },
  ];
  function create(c: typeof CREATE[number]) { createOpen = false; navOpen = false; c.run(); }
  const navOn = (n: NavItem) => view === n.view && (!n.doc || n.doc === docKind) && (!n.contact || n.contact === contactKind) && (!n.pay || n.pay === payDir);
  $effect(() => { if (loaded) savePref('cf-accounts:last-page', { view, doc: docKind }); }); // only after the start page is restored
  function go(n: NavItem) { view = n.view; if (n.doc) docKind = n.doc; if (n.contact) contactKind = n.contact; if (n.pay) payDir = n.pay; editing = null; invQuery = ''; invFilter = 'all'; navOpen = false; }
  let navOpen = $state(false);

  // ── companies ──
  let companies = $state<CompanyEntry[]>([]), adding = $state(false), switcher = $state(false);
  let current = $state.raw<V.Entry>(), previous: V.Payload | undefined, secret: V.Secret | undefined;
  let history = $state.raw<V.Change[]>([]), lockedEntry = $state.raw<V.Entry>();
  let pending = $state(0), failed = $state(''), busy = $state(false), password = $state(''), repeat = $state('');
  let queue = Promise.resolve();
  const message = (err: unknown) => err instanceof Error ? err.message : 'Device storage unavailable.';
  function warnExit(e: BeforeUnloadEvent) {
    if (pending || failed || busy) { e.preventDefault(); e.returnValue = true; }
  }
  async function initialize() {
    try {
      await migrateLegacy();
      companies = await V.directory();
      const id = companies.find(c => c.id === preferred)?.id ?? companies[0]?.id;
      if (id) await switchCompany(id,true);
    } catch (err) { failed = message(err); }
    finally { loaded = true; }
  }
  let preferred: string | null = null;
  async function switchCompany(id: string, initial = false) {
    if (busy || pending || failed) return;
    if (!lockedEntry) password = repeat = "";
    busy = true;
    try {
      const entry = (await V.directory()).find(x => x.id === id);
      if (!entry) throw Error('Company unavailable. Reload Accounts.');
      const key = entry.salt && password ? await V.derive(password,entry.salt) : undefined;
      const data = entry.salt && !key ? undefined : await V.read(entry,key);
      secret = key; current = entry; previous = data; history = data?.audit ?? [];
      lockedEntry = data ? undefined : entry;
      books = data ? structuredClone(data.books) : null;
      setActiveCompany(id); lastCountry = ''; thumbsKey = ''; editing = null; switcher = false;
      stmt = []; stmtBalance = null; reconLedger = null; adjust = null; recur = null;
      globalOpen = false; globalQ = ''; thumbs = {}; encryptedFile = undefined;
      navOpen = false; adding = false; preview = null; period = { from:'',to:'' };
      if (!initial) view = 'dashboard';
      if (books) makeDue();
    } catch (err) { flash(message(err)); }
    finally { busy = false; password = repeat = ''; }
  }
  function persist(snapshot: Books, action = 'Saved', key = secret) {
    pending++;
    queue = queue.then(async () => {
      if (failed) return;
      const saved = await V.write(current,previous,snapshot,action,key);
      current = saved.entry; previous = saved.payload; history = previous.audit; secret = key;
      setActiveCompany(current.id);
      companies = await V.directory();
    }).catch(err => {
      failed = message(err); toast = '';
    }).finally(() => { pending--; });
    return queue;
  }
  async function protect() {
    if (!books || pending || failed || busy) return;
    if (password.length < 12 || password !== repeat) return flash('Use matching passwords of at least 12 characters.');
    if (!await confirmAction('Protect these books?', 'Older unencrypted recovery copies will be removed. There is no password reset. Keep your password safe.', 'Protect',false)) return;
    busy = true;
    try {
      const key = await V.derive(password);
      await persist($state.snapshot(books) as Books,'Password enabled',key);
    } catch (err) { flash(message(err)); }
    finally { busy = false; password = repeat = ''; }
  }
  async function recover(index: number) {
    if (!current || failed || busy || pending) return;
    if (!await confirmAction('Recover this version?', 'The current books will remain in recovery history.', 'Recover',false)) return;
    busy = true;
    try {
      const data = await V.read(current,secret,index);
      await persist(data.books,'Recovered '+current.versions[index].at);
      if (!failed) { books = structuredClone(data.books); flash('Version recovered.'); }
    } catch (err) { flash(message(err)); }
    finally { busy = false; }
  }
  async function eraseCurrent() {
    if (!current || busy || pending || failed) return;
    busy = true;
    try {
      await V.erase(current);
      books = null; current = previous = secret = undefined; history = [];
      companies = await V.directory();
      busy = false;
      if (companies.length) await switchCompany(companies[0].id);
      flash('Company deleted from this device.');
    } catch (err) { flash(message(err)); }
    finally { busy = false; }
  }
  function addCompany() { adding = true; switcher = false; setup = { name: '', country: books?.company.country ?? setup.country, region: '', taxId: '', email: '', phone: '', line1: '', line2: '', city: '', postcode: '' }; }
  let books = $state<Books | null>(null), view = $state<View>('dashboard'), toast = $state(''), loaded = $state(false);
  let editing = $state<{ kind: 'invoice'; rec: Invoice } | { kind: 'contact'; rec: Contact } | { kind: 'item'; rec: Item } | { kind: 'payment'; rec: Payment } | { kind: 'voucher'; rec: Voucher } | { kind: 'ledger'; rec: Ledger } | null>(null);
  let setup = $state({ name: '', country: 'US', region: '', taxId: '', email: '', phone: '', line1: '', line2: '', city: '', postcode: '' });

  onMount(() => {
    // Settings → Accounts: which page to open on
    const start = $appSettings.acctStart; if (start === 'invoice') { view = 'invoices'; docKind = 'invoice'; } else if (start === 'last') { const last = loadPref<{ view?: View; doc?: DocType } | null>('cf-accounts:last-page', null); if (last?.view) { view = last.view; if (last.doc) docKind = last.doc; } }
    try { if (matchMedia('(max-width: 860px)').matches) rail = false; } catch { /* old browser */ } setup.country = initRegion(); preferred = activeCompanyId(); void initialize(); });
  /** Recurring documents due since the app was last opened are made when it opens (or the company is switched). */
  function makeDue() {
    // run on a plain copy: documents are cloned, and the live (reactive) books cannot be
    if (!books || !$appSettings.acctRecurring) return; const copy = $state.snapshot(books) as Books, made = runRecurring(copy); if (made.length) { books = copy; commit(); flash(`${made.length} recurring ${made.length === 1 ? 'document was' : 'documents were'} created: ${made.map(d => d.number).join(', ')}.`); }
  }
  function commit() {
    if (!books) return; books = { ...books }; void persist($state.snapshot(books) as Books);
    // like Tally: warn (but allow) when cash would go below zero or stock runs out
    setTimeout(() => {
      if (!books || !$appSettings.acctWarnings) return; const neg = negativeCash(books)[0];
      if (neg) flash(`Warning: ${neg.ledger.name} goes below zero (${money(neg.balance)}) on ${day(neg.date)}. Check the entries.`);
      else { const low = books.items.filter(i => i.trackStock).map(i => ({ i, q: stockAt(books!, i).qty })).find(x => x.q < 0); if (low) flash(`Warning: ${low.i.name} stock is below zero (${low.q} ${low.i.unit}).`); }
    }, 3600);
  }
  let toastTimer: ReturnType<typeof setTimeout>;
  function flash(m: string) {
    if (failed) return;
    if (pending) { void queue.then(() => { if (!failed && !pending) flash(m); }); return; }
    toast = m; clearTimeout(toastTimer); toastTimer = setTimeout(() => (toast = ''), 3500); }

  const cur = $derived(books?.company.currency ?? 'USD'), loc = $derived(books ? getCountry(books.company.country).loc || books.company.locale : 'en-US');
  const dp = $derived(minorDigits(cur)), regime = $derived(books ? regimeOf(books.company.country) : 'vat');
  const money = (n: number, currency = cur) => fmtMoney(n, currency, loc);
  const dm = (inv: { currency?: string }) => (n: number) => money(n, inv.currency || cur);
  const day = (iso: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); return m ? new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(+m[1], +m[2] - 1, +m[3])) : iso; };
  const custName = (id: string) => books?.contacts.find(c => c.id === id)?.name ?? '—';
  const regionsFor = (country: string): string[] => (country === 'IN' ? IN_STATES.map(s => s.name) : country === 'AU' ? AU_STATES : country === 'US' ? US_STATES.map(s => s.code) : []);
  const STATUS_LABEL: Record<InvoiceStatus, string> = { draft: 'Draft', void: 'Void', paid: 'Paid', partial: 'Part paid', overdue: 'Overdue', unpaid: 'Unpaid', open: 'Open', accepted: 'Accepted', declined: 'Declined', converted: 'Converted', applied: 'Applied' };

  function startCompany(e: Event) {
    e.preventDefault(); if (!setup.name.trim()) return flash('Enter your business name.');
    if (busy || pending || failed) return;
    current = previous = secret = undefined; history = []; password = repeat = '';
    books = createCompany(setup); Object.assign(books.company, { line1: setup.line1 || undefined, line2: setup.line2 || undefined, city: setup.city || undefined, postcode: setup.postcode || undefined, phone: setup.phone || undefined });
    books.company.template = $appSettings.acctDesign || 'minimal'; books.company.paymentTerms = Number($appSettings.acctTerms) || 14;
    commit(); adding = false; lastCountry = ''; thumbsKey = ''; view = 'dashboard'; period = { from: '', to: '' }; flash('Company created.');
  }

  // ── dashboard ──
  const dash = $derived.by(() => {
    if (!books) return null;
    const today = isoToday(), fy = financialYear(today, books.company.fyStartMonth);
    let sales = 0, outstanding = 0, overdue = 0; const counts: Record<string, number> = {};
    let spent = 0;
    for (const inv of books.invoices) {
      const s = invoiceStatus(inv, books, today, dp), dt = docType(inv); counts[s.status] = (counts[s.status] ?? 0) + 1; if (!dt.posts || s.status === 'draft' || s.status === 'void') continue;
      const inYear = inv.date >= fy.from && inv.date <= fy.to, fx = fxRate(books, inv), sign = (dt.reverses ? -1 : 1) * fx;
      if (dt.side === 'sales') { if (inYear) sales += sign * s.total; if (dt.type === 'invoice') { outstanding += s.balance * fx; if (s.status === 'overdue') overdue += s.balance * fx; } }
      else if (inYear) spent += sign * s.total;
    }
    const received = books.payments.filter(p => p.direction !== 'out' && p.date >= fy.from && p.date <= fy.to).reduce((a, p) => a + p.amount * fxRate(books!, p), 0);
    const bal = ledgerBalances(books), cash = books.ledgers.filter(l => l.group === 'cash-in-hand' || l.group === 'bank-accounts').reduce((a, l) => a + (bal.get(l.id)?.closing ?? 0), 0);
    const recent = [...books.invoices].filter(i => (i.kind ?? 'invoice') === 'invoice').sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6), owe = payables(books, today, dp).total;
    return { fy, sales, outstanding, overdue, received, cash, counts, recent, spent, owe };
  });

  // ── invoice editing ──
  function newInvoice(kind: DocType = docKind) {
    if (!books) return; const dt = DOC_TYPES[kind], ck = dt.side === 'sales' ? 'customer' : 'vendor';
    if (kind !== 'expense' && !books.contacts.some(c => c.kind === ck)) { flash(`Add a ${ck} first.`); view = 'customers'; contactKind = ck; editing = { kind: 'contact', rec: blankContact(books, ck) }; return; }
    docKind = kind; view = 'invoices'; editing = { kind: 'invoice', rec: blankInvoice(books, kind) };
  }
  /** Quote → invoice, proforma → invoice, PO → bill, invoice → credit note, bill → vendor credit. */
  function convert(src: Invoice, to: DocType) {
    if (!books) return; const d = convertDoc(books, $state.snapshot(src) as Invoice, to);
    if (!DOC_TYPES[to].reverses) { const orig = books.invoices.find(i => i.id === src.id); if (orig) { orig.convertedTo = d.id; if (orig.kind === 'quote') orig.response = 'accepted'; } }
    docKind = to; view = 'invoices'; editing = { kind: 'invoice', rec: d }; flash(`${DOC_TYPES[to].name} made from ${src.number}. Check it and save.`);
  }
  function setResponse(inv: Invoice, r: 'accepted' | 'declined') { if (!books) return; const o = books.invoices.find(i => i.id === inv.id); if (o) { o.response = r; commit(); flash(`Quote ${inv.number} marked ${r}.`); } }
  async function packingSlip(inv: Invoice) {
    if (!books) return;
    try { const { renderInvoicePdf } = await import('../lib/accounts/pdf'); const bytes = await renderInvoicePdf($state.snapshot(books) as Books, $state.snapshot(inv) as Invoice, undefined, { packingSlip: true }); await saveFile(`packing-slip-${inv.number}.pdf`, new Blob([bytes as BlobPart], { type: 'application/pdf' })); }
    catch (e) { flash(e instanceof Error ? e.message : 'The packing slip could not be made.'); }
  }
  const cashLedgers = $derived(books ? books.ledgers.filter(l => l.group === 'cash-in-hand' || l.group === 'bank-accounts') : []);
  const expenseLedgers = $derived(books ? books.ledgers.filter(l => ['purchases', 'direct-expenses', 'indirect-expenses', 'fixed-assets'].includes(l.group)).sort((a, b) => a.name.localeCompare(b.name)) : []);
  function editInvoice(inv: Invoice) { editing = { kind: 'invoice', rec: structuredClone($state.snapshot(inv)) as Invoice }; }
  function pickItem(line: Invoice['lines'][number], id: string, purchase = false) { const it = books?.items.find(i => i.id === id); line.itemId = id || undefined; if (it) { line.desc = it.name; line.rate = purchase ? it.purchaseRate ?? it.rate : it.rate; line.taxRateId = it.taxRateId; if (purchase && it.expenseLedger) line.ledger = it.expenseLedger; } }
  const stockNote = (id?: string) => { const it = id ? books?.items.find(i => i.id === id) : undefined; if (!books || !it?.trackStock) return ''; const q = stockAt(books, it).qty; return `${q} ${it.unit} in stock`; };

  // ── stock adjustments ──
  let adjust = $state<{ itemId: string; date: string; qty: number; value: number; reason: string } | null>(null), stockItem = $state<string | null>(null);
  function saveAdjust() {
    if (!books || !adjust) return; if (!adjust.itemId || !adjust.qty) return flash('Choose the item and quantity.'); if (locked(adjust.date)) return;
    books.adjustments = [...(books.adjustments ?? []), { id: newId(), date: adjust.date, itemId: adjust.itemId, qty: +adjust.qty, value: adjust.qty > 0 ? +adjust.value || undefined : undefined, reason: adjust.reason || (adjust.qty > 0 ? 'Stock added' : 'Stock removed') }];
    commit(); adjust = null; flash('Stock adjusted.');
  }

  // ── banking ──
  /** a voucher being recorded from a bank statement line is marked as already on the statement when posted */
  let fromStatement: { id: string; ledger: string; date: string } | null = null;
  let reconLedger = $state<string | null>(null), reconTo = $state(isoToday()), stmt = $state<StatementLine[]>([]), stmtBalance = $state<number | null>(null);
  const recon = $derived(books && reconLedger ? reconciliation(books, reconLedger, reconTo) : null);
  const unmatched = $derived(books && reconLedger && stmt.length ? stmt.filter(s => !Object.entries(books!.cleared ?? {}).some(([k, d]) => k.endsWith('|' + reconLedger) && d === s.date && recon?.rows.find(r => r.key === k && Math.abs(r.debit - r.credit - s.amount) < 0.005))) : []);
  function setCleared(key: string, date: string | null) { if (!books) return; const c = { ...(books.cleared ?? {}) }; if (date) c[key] = date; else delete c[key]; books.cleared = c; commit(); }
  async function importStatement(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0]; if (!f || !books || !reconLedger) return;
    try { stmt = parseStatementCsv(await f.text()); if (!stmt.length) return flash('No dated amounts found. The CSV needs Date and Amount (or Debit/Credit) columns.');
      const m = autoMatch(books, reconLedger, stmt); books.cleared = { ...(books.cleared ?? {}), ...m }; commit(); flash(`${stmt.length} statement lines read; ${Object.keys(m).length} matched.`); }
    catch { flash('That file could not be read.'); } finally { (e.target as HTMLInputElement).value = ''; }
  }
  /** A statement line with no entry in the books (bank fees, interest): record it as a payment or receipt voucher. */
  function recordStatementLine(s: StatementLine) {
    if (!books || !reconLedger) return; const out = s.amount < 0, type = out ? 'payment' : 'receipt';
    // fees go to Bank charges and interest to Interest received, created the first time they are needed
    const sys = out ? 'bank-charges' : 'interest-received';
    if (!books.ledgers.some(l => l.id === sys)) books.ledgers.push({ id: sys, name: out ? 'Bank charges' : 'Interest received', group: out ? 'indirect-expenses' : 'indirect-income', opening: 0 });
    const vid = newId(); fromStatement = { id: vid, ledger: reconLedger, date: s.date };
    editing = { kind: 'voucher', rec: { id: vid, type, number: nextVoucherNumber(books, type), date: s.date, narration: s.desc,
      lines: out ? [{ ledger: sys, debit: -s.amount, credit: 0 }, { ledger: reconLedger, debit: 0, credit: -s.amount }] : [{ ledger: reconLedger, debit: s.amount, credit: 0 }, { ledger: sys, debit: 0, credit: s.amount }] } };
  }
  function addBank() { if (!books) return; editing = { kind: 'ledger', rec: { id: newId(), name: '', group: 'bank-accounts', opening: 0 } }; }
  function customerChanged(inv: Invoice) {
    // US: a customer in another state is charged that state's rate
    if (!books || regime !== 'us-sales') return; const c = books.contacts.find(x => x.id === inv.customerId); const r = c?.region ? usRateFor(c.region) : undefined; if (!r || c?.taxExempt) return;
    if (!books.taxRates.some(t => t.id === r.id)) { books.taxRates.push(r); flash(`Added ${r.name}. Edit it in Company to include local tax.`); }
    for (const l of inv.lines) { const tr = books.taxRates.find(t => t.id === l.taxRateId); if (tr && tr.rate > 0) l.taxRateId = r.id; }
    const cust = books.contacts.find(x => x.id === inv.customerId); if (cust?.paymentTerms != null) { /* keep the chosen due date */ }
  }
  function saveInvoice(status?: Invoice['status']) {
    if (!books || editing?.kind !== 'invoice') return; const inv = editing.rec, dt = docType(inv);
    if (!inv.customerId && inv.kind !== 'expense') return flash(`Choose the ${dt.side === 'sales' ? 'customer' : 'vendor'}.`); if (!inv.lines.length || inv.lines.some(l => !l.desc.trim())) return flash('Every line needs a description.');
    if (inv.lines.some(l => !(l.qty >= 0) || !Number.isFinite(l.rate))) return flash('Check the quantities and prices.');
    if (locked(inv.date) || (books.invoices.some(i => i.id === inv.id) && locked(books.invoices.find(i => i.id === inv.id)!.date))) return;
    if (inv.currency === books.company.currency) { inv.currency = undefined; inv.rate = undefined; } else if (inv.currency && !(inv.rate! > 0)) return flash(`Enter the exchange rate for ${inv.currency}.`);
    if (!(inv.tcsRate! > 0) || regime !== 'in-gst') inv.tcsRate = undefined; else if (inv.tcsRate! > 100) return flash('TCS cannot be more than 100%.');
    if (status) inv.status = status; inv.updatedAt = new Date().toISOString();
    upsert(books, 'invoices', inv); commit(); editing = null; flash(inv.status === 'draft' ? `Draft ${inv.number} saved.` : inv.status === 'void' ? `${dt.name} ${inv.number} voided.` : dt.posts ? `${dt.name} ${inv.number} saved and posted to the books.` : `${dt.name} ${inv.number} saved.`);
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
  function saveContact() { if (!books || editing?.kind !== 'contact') return; const c = editing.rec; if (!c.name.trim()) return flash('Enter a name.'); upsert(books, 'contacts', c); commit(); editing = null; flash(`${c.kind === 'vendor' ? 'Vendor' : 'Customer'} saved.`); }
  function saveItem() { if (!books || editing?.kind !== 'item') return; const it = editing.rec; if (!it.name.trim()) return flash('Enter a name.'); upsert(books, 'items', it); commit(); editing = null; flash('Item saved.'); }
  function recordPayment(inv?: Invoice, dir: 'in' | 'out' = inv ? (docType(inv).side === 'purchase' ? 'out' : 'in') : payDir) {
    if (!books) return; const s = inv ? invoiceStatus(inv, books, undefined, dp) : null; payDir = dir;
    editing = { kind: 'payment', rec: blankPayment(books, inv?.customerId ?? '', s?.balance ?? 0, inv?.id, dir) };
  }
  const openInvoicesFor = (contactId: string, dir: 'in' | 'out' = 'in') => (books ? books.invoices.filter(i => i.customerId === contactId && (i.kind ?? 'invoice') === (dir === 'out' ? 'bill' : 'invoice')).map(i => ({ inv: i, s: invoiceStatus(i, books!, undefined, dp) })).filter(x => x.s.balance > 0 && x.s.status !== 'draft' && x.s.status !== 'void') : []);
  function autoAllocate(p: Payment) { let left = p.amount + (p.tds ?? 0); p.allocations = []; for (const { inv, s } of openInvoicesFor(p.contactId, p.direction ?? 'in').sort((a, b) => a.inv.due.localeCompare(b.inv.due))) { if (left <= 0) break; const a = Math.min(left, s.balance); p.allocations.push({ invoiceId: inv.id, amount: +a.toFixed(dp) }); left -= a; } }
  function savePayment() {
    if (!books || editing?.kind !== 'payment') return; const p = editing.rec;
    if (!p.contactId) return flash(p.direction === 'out' ? 'Choose the vendor.' : 'Choose who paid.'); if (!(p.amount > 0)) return flash('Enter the amount.');
    if (p.tds !== undefined && !(p.tds > 0)) { p.tds = undefined; p.tdsSection = undefined; } else if (p.tds && regime !== 'in-gst') p.tds = p.tdsSection = undefined;
    const alloc = p.allocations.reduce((a, x) => a + x.amount, 0); if (alloc - (p.amount + (p.tds ?? 0)) > 0.001) return flash(`The amounts applied to invoices are more than the payment${p.tds ? ' plus tax deducted' : ''}.`);
    if (locked(p.date)) return; if (p.currency === books.company.currency) { p.currency = undefined; p.rate = undefined; } else if (p.currency && !(p.rate! > 0)) return flash(`Enter the exchange rate for ${p.currency}.`);
    p.allocations = p.allocations.filter(a => a.amount > 0); upsert(books, 'payments', p); commit(); editing = null; flash(`Payment ${p.number} recorded.`);
  }
  /** Closed periods cannot change (Company → Lock entries up to). */
  function locked(date: string) { if (books && isLocked(books, date)) { flash(`The books are locked up to ${day(books.company.lockedUntil!)}. Unlock in Company to change this entry.`); return true; } return false; }
  async function del(key: 'contacts' | 'items' | 'invoices' | 'payments', id: string) {
    if (!books) return;
    const what = key === 'invoices' ? books.invoices.find(i => i.id === id) : null, name = what ? `${docType(what).name.toLowerCase()} ${what.number}` : key === 'contacts' ? books.contacts.find(c => c.id === id)?.name ?? 'this contact' : key === 'items' ? books.items.find(i => i.id === id)?.name ?? 'this item' : books.payments.find(p => p.id === id)?.number ?? 'this payment';
    if (!(await confirmAction(`Delete ${name}?`, key === 'invoices' && what?.status === 'sent' ? 'Its entries are removed from the books. To keep a record instead, void it. This cannot be undone.' : 'This cannot be undone.'))) return; const d = key === 'invoices' ? books.invoices.find(i => i.id === id)?.date : key === 'payments' ? books.payments.find(p => p.id === id)?.date : undefined; if (d && locked(d)) return; const err = remove(books, key, id); if (err) return flash(err); commit(); editing = null; flash('Deleted.'); }

  // ── reports ──
  type Report = 'receivables' | 'payables' | 'expenses' | 'trial' | 'pl' | 'bs' | 'daybook' | 'tax' | 'stock' | 'assets' | 'tds' | 'audit';
  async function expenseReportPdf() {
    if (!books) return;
    try { const { renderExpenseReportPdf } = await import('../lib/accounts/pdf'); const bytes = await renderExpenseReportPdf($state.snapshot(books) as Books, period.from, period.to); await saveFile(`expense-report-${period.from}-${period.to}.pdf`, new Blob([bytes as BlobPart], { type: 'application/pdf' })); }
    catch (e) { flash(e instanceof Error ? e.message : 'The report could not be made.'); }
  }
  let report = $state<Report>('receivables');
  let period = $state({ from: '', to: '' });
  $effect(() => { if (books && !period.from) { const fy = financialYear(isoToday(), books.company.fyStartMonth); period = { from: fy.from, to: fy.to }; } });
  const rep = $derived.by(() => {
    if (!books || view !== 'reports') return null; const b = books;
    if (report === 'receivables') return { kind: 'receivables' as const, r: receivables(b, isoToday(), dp) };
    if (report === 'payables') return { kind: 'payables' as const, r: payables(b, isoToday(), dp) };
    if (report === 'expenses') return { kind: 'expenses' as const, r: expenseReport(b, period.from, period.to, dp) };
    if (report === 'trial') return { kind: 'trial' as const, r: trialBalance(b, period.to) };
    if (report === 'daybook') return { kind: 'daybook' as const, r: b.vouchers.filter(v => v.date >= period.from && v.date <= period.to) };
    if (report === 'pl') return { kind: 'pl' as const, ...profitAndLoss(b, period.from, period.to) };
    if (report === 'bs') return { kind: 'bs' as const, ...balanceSheet(b, period.to) };
    if (report === 'stock') return { kind: 'stock' as const, r: stockSummary(b, period.from, period.to) };
    if (report === 'assets') return { kind: 'assets' as const, r: assetRegister(b, period.to || isoToday()) };
    if (report === 'tds') return { kind: 'tds' as const, r: tdsTcsReport(b, period.from, period.to) };
    if (report === 'audit') return { kind: 'audit' as const };
    if (regime === 'in-gst') return { kind: 'gst-in' as const, r1: gstr1(b, period.from, period.to), r3: gstr3b(b, period.from, period.to) };
    if (regime === 'au-gst') return { kind: 'bas' as const, r: bas(b, period.from, period.to) };
    if (regime === 'us-sales') return { kind: 'us' as const, r: salesTaxByState(b, period.from, period.to) };
    return { kind: 'vat' as const, r: vatReturn(b, period.from, period.to) };
  });
  const ledgerName = (id: string) => books?.ledgers.find(l => l.id === id)?.name ?? id;
  async function xlsxDownload(name: string, rows: (string | number)[][]) {
    try { const { xlsxBlob } = await import('../lib/accounts/excel'); await saveFile(name.replace(/\.csv$/, '.xlsx'), await xlsxBlob([{ name: name.replace(/\.csv$/, '').replace(/-/g, ' '), rows }])); }
    catch { flash('The Excel file could not be made.'); }
  }
  /** Every main report for the period in one workbook. */
  async function exportAll() {
    if (!books) return; const b = books, { xlsxBlob } = await import('../lib/accounts/excel'), tb = trialBalance(b, period.to), pl = profitAndLoss(b, period.from, period.to), bs = balanceSheet(b, period.to);
    const rc = receivables(b, isoToday(), dp), py = payables(b, isoToday(), dp), ex = expenseReport(b, period.from, period.to, dp), ss = stockSummary(b, period.from, period.to);
    const sheets = [
      { name: 'Trial Balance', rows: [['Ledger', 'Group', 'Debit', 'Credit'], ...tb.rows.map(r => [r.ledger.name, groupOf(r.ledger.group)?.name ?? '', r.debit, r.credit]), ['Total', '', tb.debit, tb.credit]] },
      { name: 'Profit and Loss', rows: [['Item', 'Amount'], ...pl.income.map(x => [x.l.name, x.v]), ['Closing stock', pl.closeStock], ['Opening stock', -pl.openStock], ...pl.expense.map(x => [x.l.name, -x.v]), ['Net profit', pl.profit]] },
      { name: 'Balance Sheet', rows: [['Liabilities and equity', 'Amount'], ...bs.liab.map(x => [x.l.name, x.v]), ['Profit & Loss account', bs.profit], ['Difference in opening balances', bs.openingDiff], ['Total', bs.totalL], [], ['Assets', 'Amount'], ...bs.assets.map(x => [x.l.name, x.v]), ['Closing stock', bs.stock], ['Total', bs.totalA]] },
      { name: 'Receivables', rows: [['Customer', ...AGEING.map(a => a.label), 'Total'], ...rc.rows.map(r => [r.contact.name, ...r.buckets, r.total])] },
      { name: 'Payables', rows: [['Vendor', ...AGEING.map(a => a.label), 'Total'], ...py.rows.map(r => [r.contact.name, ...r.buckets, r.total])] },
      { name: 'Day Book', rows: [['Date', 'Type', 'No.', 'Ledger', 'Debit', 'Credit', 'Narration'], ...b.vouchers.filter(v => v.date >= period.from && v.date <= period.to).flatMap(v => v.lines.map(l => [v.date, v.type, v.number, ledgerName(l.ledger), l.debit, l.credit, v.narration ?? '']))] },
      { name: 'Expenses', rows: [['Date', 'No.', 'Vendor', 'Category', 'Description', 'Net', 'Tax', 'Total'], ...ex.rows.map(x => [x.date, x.number, x.vendor, x.category, x.desc, x.net, x.tax, x.total])] },
      { name: 'Stock', rows: [['Item', 'Opening qty', 'In', 'Out', 'Closing qty', 'Avg cost', 'Value'], ...ss.rows.map(x => [x.item.name, x.openingQty, x.inQty, x.outQty, x.qty, x.avgCost, x.value])] },
      { name: 'Sales documents', rows: [['Type', 'No.', 'Date', 'Customer', 'Currency', 'Total', 'Balance', 'Status'], ...b.invoices.filter(i => docType(i).side === 'sales').map(i => { const s = invoiceStatus(i, b, undefined, dp); return [docType(i).name, i.number, i.date, custName(i.customerId), i.currency || b.company.currency, s.total, s.balance, STATUS_LABEL[s.status]]; })] },
      { name: 'Purchase documents', rows: [['Type', 'No.', 'Date', 'Vendor', 'Currency', 'Total', 'Balance', 'Status'], ...b.invoices.filter(i => docType(i).side === 'purchase').map(i => { const s = invoiceStatus(i, b, undefined, dp); return [docType(i).name, i.number, i.date, i.customerId ? custName(i.customerId) : '', i.currency || b.company.currency, s.total, s.balance, STATUS_LABEL[s.status]]; })] },
    ];
    await saveFile(`${b.company.name.replace(/\W+/g, '-').toLowerCase()}-${period.from}-to-${period.to}.xlsx`, await xlsxBlob(sheets)); flash('Workbook downloaded.');
  }
  // a leading ' stops a spreadsheet running text such as =HYPERLINK() as a formula
  function csvDownload(name: string, rows: (string | number)[][]) { const q = (v: string | number) => (typeof v === 'number' ? v.toFixed(dp) : `"${(/^[=+\-@\t\r]/.test(String(v)) ? "'" : '') + String(v).replace(/"/g, '""')}"`); void saveFile(name, new Blob([rows.map(r => r.map(q).join(',')).join('\n') + '\n'], { type: 'text/csv' })); }

  // ── attachments on bills and expenses ──
  async function addAttachments(e: Event) {
    const input = e.target as HTMLInputElement, files = [...(input.files ?? [])]; input.value = ''; if (!books || editing?.kind !== 'invoice') return; const inv = editing.rec;
    for (const f of files) { try { inv.attachments = [...(inv.attachments ?? []), await makeAttachment(f, inv.attachments?.length ?? 0)]; } catch (err) { flash(err instanceof Error ? err.message : 'That file could not be attached.'); break; } }
  }
  const val = (e: Event) => (e.target as HTMLInputElement).value;
  const attachSize = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  const downloadAttachment = (a: Attachment) => void saveFile(a.name, attachmentBlob(a));
  function removeAttachment(inv: Invoice, id: string) { inv.attachments = (inv.attachments ?? []).filter(x => x.id !== id); if (!inv.attachments.length) inv.attachments = undefined; }

  // ── how customers pay ──
  function setPay(key: keyof PayDetails, value: string) {
    if (!books) return; const v = value.trim(), pay: PayDetails = { ...(books.company.pay ?? {}) };
    if (v) pay[key] = key === 'swift' || (key === 'bankCode' && books.company.country === 'IN') ? v.toUpperCase() : v; else delete pay[key];
    books.company.pay = Object.keys(pay).length ? pay : undefined; commit();
  }

  // ── closing a financial year ──
  const yearToClose = $derived(books ? nextYearToClose(books) : null);
  const closePreview = $derived(books && yearToClose ? { to: yearToClose, issues: closeYearIssues(books, yearToClose), fy: financialYear(yearToClose, books.company.fyStartMonth) } : null);
  async function closeBooksYear() {
    if (!books || !closePreview || busy || pending || failed) return; const { to, issues, fy } = closePreview;
    if (!await confirmAction(`Close ${fy.label}?`, `${issues.length ? issues.join(' ') + ' ' : ''}The year’s profit or loss moves to retained earnings, the income and expense ledgers start the new year at zero, and entries up to ${day(to)} are locked. You can reopen the latest closed year.`, 'Close year', false)) return;
    const copy = $state.snapshot(books) as Books, r = closeYear(copy, to); if (!r.ok) return flash(r.error);
    books = copy; commit(); flash(`${fy.label} closed. ${r.profit >= 0 ? 'Profit' : 'Loss'} of ${money(Math.abs(r.profit))} carried to retained earnings.`);
  }
  async function reopenLastYear() {
    const last = books?.closedYears?.at(-1); if (!books || !last || busy || pending || failed) return;
    if (!await confirmAction(`Reopen the year to ${day(last.to)}?`, 'The closing entry is removed and the lock goes back to what it was. Do this only to correct entries in that year; close it again afterwards.', 'Reopen', false)) return;
    const copy = $state.snapshot(books) as Books, err = reopenYear(copy, last.to); if (err) return flash(err); books = copy; commit(); flash('Year reopened.');
  }

  // ── fixed assets ──
  let assetForm = $state<(FixedAsset & { newLedger?: boolean }) | null>(null), disposeForm = $state<{ id: string; date: string; proceeds: number; ledger: string } | null>(null);
  const assetLedgers = $derived(books ? books.ledgers.filter(l => l.group === 'fixed-assets' && l.system !== 'accum-dep') : []);
  const lastYearEnd = $derived(books ? dayBefore(financialYear(isoToday(), books.company.fyStartMonth).from) : isoToday());
  function dayBefore(iso: string) { const t = new Date(Date.parse(iso + 'T00:00:00Z') - 864e5); return t.toISOString().slice(0, 10); }
  function newAsset() { if (books) assetForm = { id: newId(), name: '', ledger: assetLedgers[0]?.id ?? '', newLedger: !assetLedgers.length, cost: 0, purchaseDate: isoToday(), salvage: 0, method: 'slm', ratePct: 15 }; }
  function saveAsset() {
    if (!books || !assetForm) return; const { newLedger, ...a } = assetForm;
    if (!a.name.trim()) return flash('Enter a name for the asset.'); if (!(a.cost > 0)) return flash('Enter what the asset cost.'); if (!(a.ratePct > 0 && a.ratePct <= 100)) return flash('The depreciation rate is between 0 and 100%.');
    if (!(a.salvage! >= 0) || a.salvage! >= a.cost) return flash('The salvage value must be less than the cost.'); if (!a.purchaseDate) return flash('Choose the purchase date.');
    const copy = $state.snapshot(books) as Books;
    if (newLedger || !a.ledger) { a.ledger = newId(); copy.ledgers.push({ id: a.ledger, name: a.name.trim(), group: 'fixed-assets', opening: 0 }); }
    a.name = a.name.trim(); a.salvage = a.salvage || undefined; copy.assets = [...(copy.assets ?? []).filter(x => x.id !== a.id), a]; books = copy; commit(); assetForm = null; flash('Asset saved. Post its cost with a bill or a journal if you have not.');
  }
  function runDepreciation() {
    if (!books) return; const copy = $state.snapshot(books) as Books, r = postDepreciation(copy, lastYearEnd);
    books = copy; commit(); flash(r.skipped.length ? `${r.posted} posted. Not posted: ${r.skipped[0]}${r.skipped.length > 1 ? ` and ${r.skipped.length - 1} more` : ''}.` : r.posted ? `Depreciation up to ${day(lastYearEnd)} posted (${r.posted}).` : `Depreciation is already posted up to ${day(lastYearEnd)}.`);
  }
  function saveDisposal() {
    if (!books || !disposeForm) return; const copy = $state.snapshot(books) as Books, err = disposeAsset(copy, disposeForm.id, disposeForm.date, +disposeForm.proceeds || 0, disposeForm.ledger); if (err) return flash(err);
    books = copy; commit(); disposeForm = null; flash('Disposal recorded.');
  }
  async function undoDisposal(id: string) {
    if (!books || !await confirmAction('Undo this disposal?', 'The sale entry is removed and the asset goes back on the register.', 'Undo', false)) return;
    const copy = $state.snapshot(books) as Books, err = reverseDisposal(copy, id); if (err) return flash(err); books = copy; commit();
  }

  // ── audit trail ──
  let auditQuery = $state(''), auditCheck = $state<{ ok: boolean; text: string } | null>(null);
  const auditRows = $derived.by(() => { const q = auditQuery.trim().toLowerCase(); return [...history].reverse().filter(c => !q || `${c.action} ${c.details.join(' ')} ${c.at}`.toLowerCase().includes(q)); });
  async function verifyHistory() {
    const r = await V.verifyAudit(history);
    auditCheck = r.ok ? { ok: true, text: r.linked ? `Intact: ${r.linked} linked ${r.linked === 1 ? 'entry' : 'entries'} check out${r.unlinked ? `; ${r.unlinked} older ${r.unlinked === 1 ? 'entry was' : 'entries were'} saved before linking and cannot be checked` : ''}.` : 'No linked entries yet. New saves are linked from now on.' }
      : { ok: false, text: `The history does not match: entry ${r.firstBad! + 1} was changed, removed or reordered after it was saved.` };
  }
  const auditCsv = () => csvDownload(`${books!.company.name.replace(/\W+/g, '-').toLowerCase()}-audit-trail.csv`, [['When', 'Action', 'Change'], ...[...history].flatMap(c => (c.details.length ? c.details : ['']).map(d => [c.at, c.action, d]))]);

  // ── TDS / TCS ──
  const tdsCsv = (r: ReturnType<typeof tdsTcsReport>) => csvDownload('tds-tcs.csv', [['Type', 'Date', 'No.', 'Party', 'PAN', 'Section / rate', 'Gross or value', 'Tax'],
    ...r.deducted.map(x => ['TDS deducted by you', x.date, x.number, x.party, x.pan, x.section, x.gross, x.tds]), ...r.suffered.map(x => ['TDS deducted from you', x.date, x.number, x.party, x.pan, x.section, x.gross, x.tds]),
    ...r.collected.map(x => ['TCS collected', x.date, x.number, x.party, x.pan, `${x.rate}%`, x.value, x.tcs]), ...r.paid.map(x => ['TCS paid to vendors', x.date, x.number, x.party, x.pan, `${x.rate}%`, x.value, x.tcs])]);
  async function tdsCertificate(contactId: string) {
    if (!books) return; try { const { renderTdsCertificatePdf } = await import('../lib/accounts/pdf'); const bytes = await renderTdsCertificatePdf($state.snapshot(books) as Books, contactId, period.from, period.to); await saveFile(`tds-certificate-${custName(contactId).replace(/\W+/g, '-').toLowerCase()}.pdf`, new Blob([bytes as BlobPart], { type: 'application/pdf' })); }
    catch (e) { flash(e instanceof Error ? e.message : 'The certificate could not be made.'); }
  }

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
  async function backup() {
    if (!books) return;
    try {
      const raw = exportBackup($state.snapshot(books) as Books);
      const blob = secret ? new Blob([JSON.stringify(await V.seal(JSON.parse(await raw.text()),secret))],{type:'application/json'}) : raw;
      await saveFile('accounts-'+isoToday()+(secret ? '.encrypted' : '')+'.json',blob);
    } catch (err) { flash(message(err)); }
  }
  let encryptedFile = $state.raw<Awaited<ReturnType<typeof V.seal>>>();
  async function restore(e: Event) {
    const input = e.target as HTMLInputElement, file = input.files?.[0]; input.value = '';
    if (!file || pending || busy || failed) return;
    if (file.size > 192*1024*1024) return flash('Backup exceeds 192 MiB.');
    try {
      const text = await file.text(), raw = JSON.parse(text);
      if (raw?.format === 'cf-accounts-aes-gcm-v1') { password = repeat = ''; encryptedFile = raw; return; }
      await replaceBooks(importBackup(text));
    } catch (err) { flash(message(err)); }
  }
  async function unlockBackup() {
    if (!encryptedFile || busy) return;
    busy = true;
    try {
      const key = await V.derive(password,encryptedFile.salt);
      const restored = importBackup(JSON.stringify(await V.unseal(encryptedFile,key)));
      encryptedFile = undefined; busy = false;
      await replaceBooks(restored,key);
    } catch (err) { flash(message(err)); }
    finally { password = ''; busy = false; }
  }
  async function replaceBooks(data: Books,key?: V.Secret) {
    if (busy || failed || pending) return;
    const match = data.company.id === current?.id;
    if (!match && companies.some(c => c.id === data.company.id)) return flash('Open that company before restoring its backup.');
    if (match && !secret && key && !await confirmAction('Enable encryption?', 'Restoring this encrypted backup will remove earlier plaintext recovery versions. Use the backup password to unlock these books.', 'Continue',false)) return;
    if (!await confirmAction('Restore '+data.company.name+'?',match && !secret && key ? 'Replace matching company ID and encrypt these books?' : match ? 'This replaces '+current!.name+' (matching company ID). The previous version stays available.' : 'This creates a separate company. Existing companies are unchanged.', 'Restore',false)) return;
    busy = true;
    try {
      if (!match) { current = undefined; previous = undefined; secret = key; }
      books = structuredClone(data); lastCountry = data.company.country;
      await persist(data,'Restored backup',secret ?? key);
      if (!failed) { adding = false; view = 'dashboard'; editing = null; flash('Backup restored.'); }
    } finally { busy = false; }
  }
  // Floating confirmation for anything that deletes, voids or replaces data (no inline confirm buttons).
  let ask = $state<{ title: string; message: string; ok: string; danger: boolean; resolve: (v: boolean) => void } | null>(null);
  function confirmAction(title: string, message: string, ok = 'Delete', danger = true): Promise<boolean> {
    return new Promise(resolve => { ask = { title, message, ok, danger, resolve }; });
  }
  const focusOk = (n: HTMLElement) => { setTimeout(() => n.focus(), 0); };
  function answer(v: boolean) { const a = ask; ask = null; a?.resolve(v); }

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
    try { const P = await import('../lib/accounts/pdf'); const { books: b, inv } = P.sampleInvoice(snap); for (const t of TEMPLATES) { const img = await P.previewImage(b, inv, t.id, 0.5); if (key !== thumbsKey) break; thumbs[t.id] = img; } }
    catch (e) { flash(e instanceof Error ? e.message : 'Previews could not be made.'); thumbsKey = ''; } finally { thumbsBusy = false; }
  }
  // thumbnails are made only when a preview is opened (they fill the design strip in the preview window)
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
  function onKey(e: KeyboardEvent) {
    if (busy) { e.preventDefault(); return; }
    if (ask) { if (e.key === 'Escape') { e.preventDefault(); answer(false); } return; }
    if (e.key !== 'Escape') return;
    // Esc closes the innermost thing: preview, menus, then the editor (unless typing in a field)
    if (preview) { preview = null; return; }
    if (createOpen || switcher || globalOpen) { createOpen = false; switcher = false; globalOpen = false; return; }
    const t = e.target as HTMLElement | null; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) { t.blur(); return; }
    if (editing && document.getElementById('panel-accounts')?.hidden === false) editing = null;
  }

  // ── other currencies ──
  const CURRENCIES = ['AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'EUR', 'GBP', 'HKD', 'IDR', 'INR', 'JPY', 'KRW', 'MXN', 'MYR', 'NOK', 'NZD', 'PHP', 'PLN', 'SEK', 'SGD', 'THB', 'TRY', 'USD', 'ZAR', 'AED', 'SAR'];
  /** Today's rate from the European Central Bank (via Frankfurter); the field stays editable. */
  async function fetchRate(d: { currency?: string; rate?: number }) {
    if (!books || !d.currency) return;
    try { const r = await fetch(`https://api.frankfurter.dev/v1/latest?base=${d.currency}&symbols=${books.company.currency}`); if (!r.ok) throw 0; const j = await r.json(); const v = j?.rates?.[books.company.currency]; if (!(v > 0)) throw 0; d.rate = +(+v).toFixed(6); flash(`1 ${d.currency} = ${d.rate} ${books.company.currency} (ECB, ${j.date}).`); }
    catch { flash(`No live rate for ${d.currency} → ${books.company.currency}. Enter it by hand.`); }
  }

  // ── recurring ──
  let recur = $state<{ every: Recurring['every']; next: string; end: string; post: boolean } | null>(null);
  function saveRecurring(inv: Invoice) {
    if (!books || !recur) return; if (!books.invoices.some(i => i.id === inv.id)) return flash('Save the document first.');
    const list = (books.recurring ?? []).filter(r => r.sourceId !== inv.id);
    list.push({ id: newId(), sourceId: inv.id, every: recur.every, next: recur.next, end: recur.end || undefined, post: recur.post, active: true, made: 0 });
    books.recurring = list; commit(); recur = null; flash(`Repeats every ${list.at(-1)!.every} from ${day(list.at(-1)!.next)}.`); makeDue();
  }
  function toggleRecurring(id: string) { if (!books?.recurring) return; const r = books.recurring.find(x => x.id === id); if (r) { r.active = !r.active; commit(); } }
  async function deleteRecurring(id: string) { if (!books?.recurring) return; if (!(await confirmAction('Delete this schedule?', 'Documents already made stay. No new ones will be created.'))) return; books.recurring = books.recurring.filter(x => x.id !== id); commit(); }

  // ── reminders ──
  async function sendReminder(inv: Invoice) {
    if (!books) return; const s = invoiceStatus(inv, books, undefined, dp), c = books.contacts.find(x => x.id === inv.customerId), t = reminderText(books, inv, s.daysOverdue, dm(inv)(s.balance), day(inv.due));
    try {
      const { renderInvoicePdf } = await import('../lib/accounts/pdf'), bytes = await renderInvoicePdf($state.snapshot(books) as Books, $state.snapshot(inv) as Invoice), file = new File([bytes as BlobPart], `${inv.number}.pdf`, { type: 'application/pdf' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: t.subject, text: t.body });
      else { await saveFile(file.name, file); location.href = `mailto:${encodeURIComponent(c?.email ?? '')}?subject=${encodeURIComponent(t.subject)}&body=${encodeURIComponent(t.body)}`; }
      const o = books.invoices.find(i => i.id === inv.id); if (o) { o.reminders = [...(o.reminders ?? []), isoToday()]; commit(); } flash(`Reminder for ${inv.number} prepared.`);
    } catch (e) { if ((e as Error)?.name !== 'AbortError') flash('The reminder could not be prepared.'); }
  }
  let reminderPreview = $state<string | null>(null);

  // ── search everything ──
  let globalQ = $state(''), globalOpen = $state(false);
  const globalHits = $derived(books && globalQ.trim().length > 1 ? searchBooks(books, globalQ) : []);
  function openHit(h: { kind: string; id: string }) {
    if (!books) return; globalOpen = false; globalQ = '';
    const d = books.invoices.find(i => i.id === h.id); if (d) { docKind = d.kind ?? 'invoice'; view = 'invoices'; editInvoice(d); return; }
    const c = books.contacts.find(x => x.id === h.id); if (c) { contactKind = c.kind; view = 'customers'; editing = { kind: 'contact', rec: structuredClone($state.snapshot(c)) as Contact }; return; }
    const it = books.items.find(x => x.id === h.id); if (it) { view = 'items'; editing = { kind: 'item', rec: structuredClone($state.snapshot(it)) as Item }; return; }
    const p = books.payments.find(x => x.id === h.id); if (p) { payDir = p.direction ?? 'in'; view = 'payments'; editing = { kind: 'payment', rec: structuredClone($state.snapshot(p)) as Payment }; return; }
    const v = books.vouchers.find(x => x.id === h.id); if (v) { view = 'vouchers'; editing = { kind: 'voucher', rec: structuredClone($state.snapshot(v)) as Voucher }; return; }
    if (books.ledgers.some(l => l.id === h.id)) { view = 'ledgers'; editing = null; ledgerView = h.id; }
  }

  // ── search and filters ──
  let invQuery = $state(''), invFilter = $state<'all' | 'unpaid' | 'overdue' | 'paid' | 'draft'>('all'), custQuery = $state('');
  const matches = (q: string, ...xs: (string | undefined)[]) => { const v = q.trim().toLowerCase(); return !v || xs.some(x => x?.toLowerCase().includes(v)); };
  const invoiceRows = $derived.by(() => {
    if (!books) return []; const b = books;
    return [...b.invoices].filter(i => (i.kind ?? 'invoice') === docKind).sort((x, y) => y.date.localeCompare(x.date) || y.number.localeCompare(x.number)).map(inv => ({ inv, s: invoiceStatus(inv, b, undefined, dp) }))
      .filter(({ inv, s }) => matches(invQuery, inv.number, custName(inv.customerId), inv.reference) && (invFilter === 'all' || (invFilter === 'unpaid' ? ['unpaid', 'partial', 'overdue', 'open'].includes(s.status) : s.status === invFilter)));
  });

  // ── email: share the PDF where the device can, otherwise download it and open the mail app ──
  async function emailInvoice(inv: Invoice) {
    if (!books) return; const c = books.contacts.find(x => x.id === inv.customerId), s = invoiceStatus(inv, books, undefined, dp);
    const subject = `Invoice ${inv.number} from ${books.company.name}`, body = `Hello ${c?.name ?? ''},\n\nPlease find invoice ${inv.number} for ${dm(inv)(s.balance || s.total)}, due ${day(inv.due)}, attached.\n\nThank you,\n${books.company.name}`;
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
    if (locked(v.date)) return; const errs = validateVoucher(books, v); if (errs.length) { if (v.lines.length < 2) v.lines.push({ ledger: '', debit: 0, credit: 0 }); return flash(errs[0]); }
    const i = books.vouchers.findIndex(x => x.id === v.id); if (i >= 0) books.vouchers[i] = v; else books.vouchers.push(v);
    if (fromStatement?.id === v.id && v.lines.some(l => l.ledger === fromStatement!.ledger)) books.cleared = { ...(books.cleared ?? {}), [`${v.id}|${fromStatement.ledger}`]: fromStatement.date }; fromStatement = null;
    repost(books); commit(); editing = null; flash(`${VOUCHER_TYPES.find(t => t.type === v.type)?.name} ${v.number} posted.`);
  }
  async function deleteVoucher(id: string) { if (!books) return; if (!(await confirmAction(`Delete voucher ${books.vouchers.find(v => v.id === id)?.number ?? ''}?`, 'Its entries are removed from the ledgers. This cannot be undone.'))) return; const d = books.vouchers.find(v => v.id === id)?.date; if (d && locked(d)) return; books.vouchers = books.vouchers.filter(v => v.id !== id); repost(books); commit(); editing = null; flash('Voucher deleted.'); }
  function saveLedger() {
    if (!books || editing?.kind !== 'ledger') return; const l = editing.rec; if (!l.name.trim()) return flash('Enter a ledger name.');
    if (books.ledgers.some(x => x.id !== l.id && x.name.trim().toLowerCase() === l.name.trim().toLowerCase())) return flash('A ledger with this name already exists.');
    l.opening = +l.opening || 0; const i = books.ledgers.findIndex(x => x.id === l.id); if (i >= 0) books.ledgers[i] = l; else books.ledgers.push(l);
    repost(books); commit(); editing = null; flash('Ledger saved.');
  }
  async function deleteLedger(id: string) { if (!books) return; const why = ledgerInUse(books, id); if (why) return flash(why); if (!(await confirmAction(`Delete ledger ${books.ledgers.find(l => l.id === id)?.name ?? ''}?`, 'This cannot be undone.'))) return; books.ledgers = books.ledgers.filter(l => l.id !== id); commit(); editing = null; flash('Ledger deleted.'); }
  let ledgerView = $state<string | null>(null), ledgerQuery = $state('');
  const ledgerStmt = $derived(books && ledgerView && period.from ? ledgerStatement(books, ledgerView, period.from, period.to) : null);
  const signed = (n: number) => `${money(Math.abs(n))} ${n >= 0 ? 'Dr' : 'Cr'}`;
  const ledgerOptions = $derived(books ? [...books.ledgers].sort((a, b) => a.name.localeCompare(b.name)) : []);
</script>

<svelte:window onkeydown={onKey} onbeforeunload={warnExit} />
<div class="acc" class:compact={$appSettings.acctCompact}>
  {#if busy}<div class="saving" role="status">Working…</div>{/if}
  {#if !loaded}
    <div class="center"><span class="spin" aria-label="Loading"></span></div>
  {:else if lockedEntry}
    <form class="setup card" onsubmit={e => {e.preventDefault(); if (lockedEntry) void switchCompany(lockedEntry.id);}}>
      <h1>Unlock {lockedEntry.name}</h1>
      <label>Password<input type="password" required bind:value={password} autocomplete="current-password" /></label>
      <button class="primary" disabled={busy}>Unlock</button>
      {#each companies.filter(c => c.id !== lockedEntry?.id) as company}
        <button type="button" onclick={() => {password = ''; void switchCompany(company.id)}}>Open {company.name}</button>
      {/each}
      <button type="button" onclick={() => {lockedEntry = undefined; current = undefined; password = ''; addCompany()}}>Add company</button>
    </form>
  {:else if !books || adding}
    <form class="setup card" onsubmit={startCompany}>
      <h1>{books ? 'Add a company' : 'Set up Accounts'}</h1>
      <p class="muted">Invoices, payments and simple books for your business. Everything stays on this device; download a backup from Company any time.</p>
      <label>Business name<input bind:value={setup.name} autocomplete="organization" required /></label>
      <AddressFields bind:value={setup} taxHint="(optional)" />
      <p class="muted small">Currency {getCountry(setup.country).cur}. {#if setup.country === 'IN'}GST is split into CGST + SGST or IGST by state.{:else if setup.country === 'AU'}10% GST with BAS figures.{:else if setup.country === 'US'}Sales tax by your customers’ states.{:else}{getCountry(setup.country).tax ? `${getCountry(setup.country).tax!.name} ${getCountry(setup.country).tax!.rate}%` : 'No tax by default'}.{/if}</p>
      <button class="primary big" type="submit">Create company</button>
      {#if !books}<label class="btn">Restore backup<input type="file" accept=".json" onchange={restore} hidden /></label>
        {#each companies as company}<button type="button" onclick={() => switchCompany(company.id)}>Open {company.name}</button>{/each}
      {/if}
      {#if books}<button type="button" onclick={() => (adding = false)}>Cancel</button>{/if}
    </form>
  {:else}
    {#snippet act(ic: string, label: string, run: () => void, tone = '', show = true)}{#if show}<button class="ib {tone}" data-tip={label} aria-label={label} onclick={run}>{@render icon(ic, 17)}</button>{:else}<span class="ib ghost" aria-hidden="true"></span>{/if}{/snippet}
    {#snippet icon(name: string, size = 18)}<svg class="ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{@html IC[name] ?? ''}</svg>{/snippet}
    <div class="mtop"><button class="mbtn" aria-label="Open menu" onclick={() => (navOpen = true)}>{@render icon('menu', 20)}</button><b>{books.company.name}</b><button class="mbtn" aria-label="Create" onclick={() => { navOpen = true; createOpen = true; }}>{@render icon('plus', 20)}</button></div>
    {#if navOpen}<div class="scrim" role="presentation" onclick={() => { navOpen = false; createOpen = false; switcher = false; }}></div>{/if}
    <nav class="anav" class:open={navOpen} class:rail aria-label="Accounts">
      <div class="cosw">
        <button class="cocard" aria-expanded={switcher} aria-haspopup="menu" aria-label={rail ? `${books.company.name}: switch company` : undefined} use:railLabel={books.company.name} onclick={() => { switcher = !switcher; createOpen = false; }}>
          <span class="avatar">{#if books.company.logo}<img src={books.company.logo} alt="" />{:else}{initials(books.company.name)}{/if}</span>
          {#if !rail}<span class="coname"><b>{books.company.name}</b><small>{books.company.currency} · FY {financialYear(isoToday(), books.company.fyStartMonth).label}</small></span><span class="chev">{@render icon('chev', 16)}</span>{/if}
        </button>
        {#if switcher}<div class="pop" role="menu">
          <div class="pophead">Companies</div>
          {#each companies as c}<button role="menuitemradio" aria-checked={c.id === books.company.id} class:on={c.id === books.company.id} onclick={() => switchCompany(c.id)}>
            <span class="avatar sm">{#if c.logo}<img src={c.logo} alt="" />{:else}{initials(c.name)}{/if}</span><span class="coname"><b>{c.name}</b><small>{getCountry(c.country).name}</small></span>{#if c.id === books.company.id}<span class="tickmark">{@render icon('check', 16)}</span>{/if}</button>{/each}
          <div class="popsep"></div>
          <button role="menuitem" onclick={() => { switcher = false; navOpen = false; view = 'settings'; editing = null; }}>{@render icon('company', 16)}<span>Company settings</span></button>
          <button role="menuitem" onclick={addCompany}>{@render icon('plus', 16)}<span>Add company</span></button>
        </div>{/if}
      </div>

      <div class="createw">
        <button class="create" aria-expanded={createOpen} aria-haspopup="menu" aria-label="New" use:railLabel={'New'} onclick={() => { createOpen = !createOpen; switcher = false; }}>{@render icon('plus', 18)}{#if !rail}<span>New</span><span class="chev">{@render icon('chev', 16)}</span>{/if}</button>
        {#if createOpen}<div class="pop newmenu" role="menu">
          {#each ['Sales', 'Purchases', 'Other'] as g}<div class="ncol" class:wide={g === 'Other'}><div class="pophead">{g}</div>
            <div class="nitems">{#each CREATE.filter(c => c.group === g) as c}<button role="menuitem" onclick={() => create(c)}><span class="nic">{@render icon(c.icon, 16)}</span><span>{c.label}</span></button>{/each}</div></div>{/each}
        </div>{/if}
      </div>

      {#if rail}<button class="item" aria-label="Search everything" use:railLabel={'Search everything'} onclick={() => { toggleRail(); setTimeout(() => (document.querySelector('.gsearch input') as HTMLInputElement | null)?.focus(), 50); }}>{@render icon('search')}</button>{/if}
      {#if !rail}
        <div class="gsearch">{@render icon('search', 16)}<input type="search" placeholder="Search everything" aria-label="Search everything" bind:value={globalQ} onfocus={() => (globalOpen = true)} onkeydown={e => { if (e.key === 'Enter' && globalHits[0]) openHit(globalHits[0]); if (e.key === 'Escape') globalOpen = false; }} />
          {#if globalOpen && globalQ.trim().length > 1}<div class="ghits" role="listbox">{#each globalHits as h}<button role="option" aria-selected="false" onclick={() => { openHit(h); navOpen = false; }}><span class="gk">{h.kind}</span><b>{h.title}</b><span class="muted small">{h.sub}{h.date ? ` · ${day(h.date)}` : ''}</span></button>{:else}<p class="muted small" style="padding:8px">Nothing found.</p>{/each}</div>{/if}
        </div>
      {/if}

      <div class="navlist">
        {#each NAV as g}
          {#if g.group && !rail}<button class="ng" aria-expanded={!folded[g.group]} onclick={() => fold(g.group)}><span>{g.group}</span><span class="chev" class:shut={folded[g.group]}>{@render icon('chev', 14)}</span></button>{:else if g.group}<div class="ngsep"></div>{/if}
          {#if !folded[g.group] || rail}
            {#each g.items as n}{@const bd = badgeOf(n)}
              <button class="item" class:on={navOn(n)} aria-current={navOn(n) ? 'page' : undefined} aria-label={rail ? `${n.label}${bd ? ` (${bd.n})` : ''}` : undefined} use:railLabel={bd ? `${n.label} · ${bd.n}` : n.label} onclick={() => go(n)}>
                {@render icon(n.icon)}{#if !rail}<span class="lbl">{n.label}</span>{/if}{#if bd}<span class="badge {bd.tone}" class:dot={rail}>{rail ? '' : bd.n}</span>{/if}
              </button>
            {/each}
          {/if}
        {/each}
      </div>

      <div class="navfoot">
        <button class="item" class:on={view === 'settings'} aria-label={rail ? 'Company settings' : undefined} use:railLabel={'Company settings'} onclick={() => go({ label: 'Company', view: 'settings', icon: 'company' })}>{@render icon('company')}{#if !rail}<span class="lbl">Company settings</span>{/if}</button>
        {#if !rail}<div class="saved"><span class="dotok"></span><span>{failed ? 'Unsaved' : pending ? 'Saving…' : 'Saved on this device'}</span><button class="link" onclick={backup}>Backup</button></div>{/if}
        <button class="railbtn" aria-label={rail ? 'Expand menu' : 'Collapse menu'} use:railLabel={'Expand menu'} onclick={toggleRail}>{@render icon('rail', 16)}{#if !rail}<span>Collapse</span>{/if}</button>
      </div>
    </nav>
    {#if railTip && rail}<div class="railtip" role="tooltip" style="top:{railTip.top}px;left:{railTip.left}px">{railTip.text}</div>{/if}

    <section class="main">
      {#if editing?.kind === 'invoice'}
        {@const inv = editing.rec}{@const dt = docType(inv)}{@const purchase = dt.side === 'purchase'}
        {@const saved = books.invoices.find(i => i.id === inv.id)}
        <nav class="crumbs" aria-label="Breadcrumb"><button class="link" onclick={() => (editing = null)}>{dt.plural}</button><span>/</span><span>{saved ? inv.number : `New ${dt.name.toLowerCase()}`}</span></nav>
        <header class="bar"><h2>{saved ? `${dt.name} ${inv.number}` : `New ${dt.name.toLowerCase()}`}{#if saved}{@const st = invoiceStatus(saved, books, undefined, dp)}<span class="pill {st.status} hpill">{STATUS_LABEL[st.status]}</span>{/if}</h2><button onclick={() => (editing = null)}>Cancel</button></header>
        <div class="grid3">
          <label>{dt.party}{inv.kind === 'expense' ? ' (optional)' : ''}<select bind:value={inv.customerId} onchange={() => customerChanged(inv)}><option value="">Choose…</option>{#each books.contacts.filter(c => c.kind === (purchase ? 'vendor' : 'customer')) as c}<option value={c.id}>{c.name}</option>{/each}</select></label>
          <label>{dt.name} no.<input bind:value={inv.number} /></label>
          <label>Reference<input bind:value={inv.reference} placeholder={purchase ? 'Vendor’s invoice number' : 'PO number'} /></label>
          <label>Date<input type="date" bind:value={inv.date} /></label>
          {#if dt.paidNow}<label>{dt.side === 'sales' ? 'Paid into' : 'Paid from'}<select bind:value={inv.depositTo}>{#each cashLedgers as l}<option value={l.id}>{l.name}</option>{/each}</select></label>
          {:else if dt.reverses}<label>Against {purchase ? 'bill' : 'invoice'}<select bind:value={inv.againstId}><option value={undefined}>Not applied (keep as credit)</option>{#each books.invoices.filter(i => i.customerId === inv.customerId && i.kind === (purchase ? 'bill' : 'invoice') || (!i.kind && !purchase && i.customerId === inv.customerId)) as i}<option value={i.id}>{i.number} · {money(totalsOf(books, i, dp).total)}</option>{/each}</select></label>
          {:else}<label>{dt.dueLabel}<input type="date" bind:value={inv.due} /></label>{/if}
          <label>Currency<select value={inv.currency || books.company.currency} onchange={e => { const v = (e.target as HTMLSelectElement).value; inv.currency = v === books!.company.currency ? undefined : v; if (inv.currency) void fetchRate(inv); }}>{#each CURRENCIES as c}<option value={c}>{c}</option>{/each}</select></label>
          {#if inv.currency && inv.currency !== books.company.currency}<label>1 {inv.currency} = ? {books.company.currency}<span class="rate"><input type="number" inputmode="decimal" step="any" min="0" bind:value={inv.rate} /><button onclick={() => fetchRate(inv)} title="Today’s rate from the European Central Bank">Get rate</button></span></label>{/if}
          {#if !purchase || inv.kind === 'purchase-order'}<label>Design<select bind:value={inv.template}><option value={undefined}>Company default</option>{#each TEMPLATES as t}<option value={t.id}>{t.name}</option>{/each}</select></label>{/if}
        </div>
        <div class="lines">
          <div class="lh"><span>Item / description</span><span>Qty</span><span>Price</span><span>Disc %</span><span>Tax</span><span class="r">Amount</span><span></span></div>
          {#each inv.lines as line, i}
            <div class="line">
              <div class="desc">
                {#if books.items.length}<select aria-label="Item" value={line.itemId ?? ''} onchange={e => pickItem(line, (e.target as HTMLSelectElement).value, purchase)}><option value="">Custom line</option>{#each books.items as it}<option value={it.id}>{it.name}</option>{/each}</select>{/if}
                <input aria-label="Description" bind:value={line.desc} placeholder="Description" />
                {#if stockNote(line.itemId)}<small class="muted">{stockNote(line.itemId)}</small>{/if}
                {#if purchase}<select aria-label="Account" bind:value={line.ledger}>{#each expenseLedgers as l}<option value={l.id}>{l.name}</option>{/each}</select>{/if}
              </div>
              <input aria-label="Quantity" type="number" inputmode="decimal" min="0" step="any" bind:value={line.qty} />
              <input aria-label="Price" type="number" inputmode="decimal" step="any" bind:value={line.rate} />
              <input aria-label="Discount percent" type="number" inputmode="decimal" min="0" max="100" step="any" bind:value={line.discountPct} />
              <select aria-label="Tax" bind:value={line.taxRateId}><option value={undefined}>No tax</option>{#each books.taxRates as t}<option value={t.id}>{t.name}</option>{/each}</select>
              <span class="r amt">{dm(inv)(draftTotals?.lines[i]?.net ?? 0)}</span>
              <button class="x" aria-label="Remove line" onclick={() => inv.lines.splice(i, 1)} disabled={inv.lines.length < 2}>×</button>
            </div>
          {/each}
          <button onclick={() => inv.lines.push({ desc: '', qty: 1, rate: 0, taxRateId: books!.taxRates.find(t => t.rate > 0)?.id, ledger: purchase ? 'purchases' : undefined })}>+ Add line</button>
        </div>
        <div class="foot2">
          <div class="grid1">
            {#if !purchase && (inv.kind ?? 'invoice') !== 'credit-note'}<label>Ship to (optional)<textarea rows="2" bind:value={inv.shipTo} placeholder="Delivery address, if different"></textarea></label>{/if}
            <label>Notes<textarea rows="3" bind:value={inv.notes} placeholder={purchase ? '' : books.company.notes}></textarea></label>
            <label>Terms<textarea rows="2" bind:value={inv.terms} placeholder={books.company.terms}></textarea></label>
            {#each draftIssues as m}<p class="warn">{m}</p>{/each}
          </div>
          {#if draftTotals}
            <dl class="totals">
              <dt>Subtotal</dt><dd>{dm(inv)(draftTotals.subtotal)}</dd>
              {#if draftTotals.discount}<dt>Discount</dt><dd>-{dm(inv)(draftTotals.discount)}</dd>{/if}
              {#each draftTotals.taxByRate.filter(t => t.tax) as t}<dt>{t.name}</dt><dd>{money(t.tax)}</dd>{/each}
              <dt>Shipping</dt><dd><input aria-label="Shipping" type="number" inputmode="decimal" step="any" bind:value={inv.shipping} /></dd>
              {#if regime === 'in-gst' && dt.posts && !dt.reverses}<dt>TCS %</dt><dd><input aria-label="TCS percent" list="tcs-rates" type="number" inputmode="decimal" step="any" min="0" max="100" bind:value={inv.tcsRate} placeholder="0" /><datalist id="tcs-rates">{#each TCS_RATES as r}<option value={r.rate}>{r.label}</option>{/each}</datalist></dd>{/if}
              {#if draftTotals.tcs}<dt>TCS @ {inv.tcsRate}%</dt><dd>{dm(inv)(draftTotals.tcs)}</dd>{/if}
              <dt class="g">{dt.reverses ? 'Credit total' : 'Total'}</dt><dd class="g">{dm(inv)(draftTotals.total)}</dd>
            </dl>
          {/if}
        </div>
        {#if purchase}
          <div class="card adj"><h3 style="margin-top:0">Attachments</h3>
            {#each inv.attachments ?? [] as a (a.id)}<div class="alloc"><span>{a.name} · {attachSize(a.size)}</span><span class="acts"><button onclick={() => downloadAttachment(a)}>Download</button><button class="x" aria-label="Remove {a.name}" onclick={() => removeAttachment(inv, a.id)}>×</button></span></div>{/each}
            {#if (inv.attachments?.length ?? 0) < ATTACH_MAX_COUNT}<label class="btn">Add a receipt or file<input type="file" multiple accept="application/pdf,image/png,image/jpeg,image/webp,image/gif" onchange={addAttachments} hidden /></label>{/if}
            <p class="muted small">PDF or image, up to 3 MB each and {ATTACH_MAX_COUNT} per document. Kept inside your books and encrypted with them when a password is set. Save the {dt.name.toLowerCase()} to keep them.</p></div>
        {/if}
        {#if recur}
          <div class="card adj"><h3 style="margin-top:0">Repeat this {dt.name.toLowerCase()}</h3><div class="grid3">
            <label>Every<select bind:value={recur.every}><option value="week">Week</option><option value="month">Month</option><option value="quarter">Quarter</option><option value="year">Year</option></select></label>
            <label>Next one on<input type="date" bind:value={recur.next} /></label>
            <label>Stop after (optional)<input type="date" bind:value={recur.end} /></label>
          </div><label class="check" style="margin-top:10px"><input type="checkbox" bind:checked={recur.post} /> Post them straight away (otherwise they wait as drafts for you to check)</label>
          <div class="actions"><button class="primary" onclick={() => saveRecurring(inv)}>Save schedule</button><button onclick={() => (recur = null)}>Cancel</button></div></div>
        {/if}
        <div class="actions">
          <button class="primary" onclick={() => saveInvoice('sent')}>{dt.posts ? 'Save and post' : 'Save'}</button>
          <button onclick={() => saveInvoice('draft')}>Save as draft</button>
          <span class="actsep"></span>
          {@render act('eye', 'Preview', () => openPreview(inv))}
          {#if inv.customerId && (!purchase || inv.kind === 'purchase-order')}{@render act('mail', 'Email', () => emailInvoice(inv))}{/if}
          {@render act('download', 'Download PDF', () => downloadPdf(inv))}
          {#if books.invoices.some(i => i.id === inv.id) && ['invoice', 'bill', 'expense', 'sales-receipt'].includes(inv.kind ?? 'invoice')}{@render act('repeat', books.recurring?.some(r => r.sourceId === inv.id && r.active) ? 'Recurring (change schedule)' : 'Make recurring', () => (recur = recur ? null : { every: 'month', next: addPeriod(inv.date, 'month'), end: '', post: false }), books.recurring?.some(r => r.sourceId === inv.id && r.active) ? 'accent' : '')}{/if}
          {#if books.invoices.some(i => i.id === inv.id)}{@render act('ban', 'Void', async () => { if (await confirmAction(`Void ${inv.number}?`, 'A voided document stays on file but is taken out of the books and reports.', 'Void')) saveInvoice('void'); }, 'danger')}{@render act('trash', 'Delete', () => del('invoices', inv.id), 'danger')}{/if}
        </div>

      {:else if editing?.kind === 'contact'}
        {@const c = editing.rec}{@const af = addressFormat(c.country)}
        <nav class="crumbs" aria-label="Breadcrumb"><button class="link" onclick={() => (editing = null)}>{c.kind === 'vendor' ? 'Vendors' : 'Customers'}</button><span>/</span><span>{c.name || 'New'}</span></nav>
        <header class="bar"><h2>{c.name || (c.kind === 'vendor' ? 'New vendor' : 'New customer')}</h2><button onclick={() => (editing = null)}>Cancel</button></header>
        <div class="grid2">
          <label>Name<input bind:value={c.name} /></label><label>Company<input bind:value={c.company} /></label>
        </div>
        <h3>Address and tax</h3>
        <AddressFields bind:value={editing.rec} />
        <div class="grid2" style="margin-top:12px">
          <label>Payment terms (days)<input type="number" inputmode="numeric" min="0" bind:value={c.paymentTerms} placeholder={String(books.company.paymentTerms)} /></label>
          <label>Opening balance ({c.kind === 'vendor' ? 'you owe them' : 'owed to you'})<input type="number" inputmode="decimal" step="any" bind:value={c.opening} placeholder="0" /></label>
          {#if regime === 'us-sales' && c.kind === 'customer'}<label class="check"><input type="checkbox" bind:checked={c.taxExempt} /> Tax exempt (resale or exemption certificate)</label>{/if}
        </div>
        <div class="actions"><button class="primary" onclick={saveContact}>Save {c.kind === 'vendor' ? 'vendor' : 'customer'}</button>{#if books.contacts.some(x => x.id === c.id)}<span class="actsep"></span>{@render act('statement', 'Statement PDF', () => statementPdf(c.id))}{@render act(c.kind === 'vendor' ? 'bill' : 'invoice', c.kind === 'vendor' ? 'Their bills' : 'Their invoices', () => { editing = null; view = 'invoices'; docKind = c.kind === 'vendor' ? 'bill' : 'invoice'; invQuery = c.name; })}{@render act('trash', 'Delete', () => del('contacts', c.id), 'danger')}{/if}</div>

      {:else if editing?.kind === 'item'}
        {@const it = editing.rec}
        <nav class="crumbs" aria-label="Breadcrumb"><button class="link" onclick={() => (editing = null)}>Items</button><span>/</span><span>{it.name || 'New item'}</span></nav>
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
          <label>Cost price (on bills)<input type="number" inputmode="decimal" step="any" bind:value={it.purchaseRate} placeholder="Optional" /></label>
          <label>Purchase account<select bind:value={it.expenseLedger}><option value={undefined}>Purchases</option>{#each expenseLedgers as l}<option value={l.id}>{l.name}</option>{/each}</select></label>
        </div>
        {#if it.kind === 'goods'}
          <h3>Stock</h3>
          <label class="check"><input type="checkbox" bind:checked={it.trackStock} /> Track stock for this item</label>
          {#if it.trackStock}<div class="grid3" style="margin-top:10px">
            <label>Opening quantity<input type="number" inputmode="decimal" step="any" bind:value={it.openingQty} placeholder="0" /></label>
            <label>Opening stock value (cost)<input type="number" inputmode="decimal" step="any" bind:value={it.openingValue} placeholder="0" /></label>
            <label>Reorder level<input type="number" inputmode="decimal" step="any" bind:value={it.reorderLevel} placeholder="Optional" /></label>
          </div>{#if books.items.some(x => x.id === it.id)}<p class="muted small">{stockNote(it.id)}.</p>{/if}{/if}
        {/if}
        <div class="actions"><button class="primary" onclick={saveItem}>Save item</button>{#if books.items.some(x => x.id === it.id)}<span class="actsep"></span>{@render act('trash', 'Delete item', () => del('items', it.id), 'danger')}{/if}</div>

      {:else if editing?.kind === 'payment'}
        {@const p = editing.rec}
        {@const out = p.direction === 'out'}
        <nav class="crumbs" aria-label="Breadcrumb"><button class="link" onclick={() => (editing = null)}>{out ? 'Payments made' : 'Payments received'}</button><span>/</span><span>{p.number}</span></nav>
        <header class="bar"><h2>{out ? 'Pay a vendor' : 'Record payment'}</h2><button onclick={() => (editing = null)}>Cancel</button></header>
        <div class="grid2">
          <label>{out ? 'Paid to' : 'Received from'}<select bind:value={p.contactId} onchange={() => autoAllocate(p)}><option value="">Choose…</option>{#each books.contacts.filter(c => c.kind === (out ? 'vendor' : 'customer')) as c}<option value={c.id}>{c.name}</option>{/each}</select></label>
          <label>{regime === 'in-gst' ? (out ? 'Amount paid (cash or bank)' : 'Amount received (cash or bank)') : 'Amount'}<input type="number" inputmode="decimal" step="any" min="0" bind:value={p.amount} onchange={() => autoAllocate(p)} /></label>
          {#if regime === 'in-gst'}
            <label>{out ? 'TDS you deducted' : 'TDS the customer deducted'}<input type="number" inputmode="decimal" step="any" min="0" bind:value={p.tds} onchange={() => autoAllocate(p)} placeholder="0" /></label>
            {#if p.tds}<label>TDS section<select bind:value={p.tdsSection}><option value={undefined}>Choose…</option>{#each TDS_SECTIONS as t}<option value={t.code}>{t.code} · {t.name}{t.rate ? ` · ${t.rate}%` : ''}</option>{/each}</select></label>{/if}
          {/if}
          <label>Date<input type="date" bind:value={p.date} /></label>
          <label>{out ? 'Paid from' : 'Deposit to'}<select bind:value={p.ledger}>{#each cashLedgers as l}<option value={l.id}>{l.name}</option>{/each}</select></label>
          <label>Method<select bind:value={p.method}>{#each ['Bank transfer', 'Cash', 'Card', 'Cheque', 'UPI', 'Other'] as m}<option>{m}</option>{/each}</select></label>
          <label>Reference<input bind:value={p.reference} /></label>
          <label>Currency<select value={p.currency || books.company.currency} onchange={e => { const v = (e.target as HTMLSelectElement).value; p.currency = v === books!.company.currency ? undefined : v; if (p.currency) void fetchRate(p); }}>{#each CURRENCIES as c}<option value={c}>{c}</option>{/each}</select></label>
          {#if p.currency && p.currency !== books.company.currency}<label>1 {p.currency} = ? {books.company.currency} (on the payment date)<span class="rate"><input type="number" inputmode="decimal" step="any" min="0" bind:value={p.rate} /><button onclick={() => fetchRate(p)}>Get rate</button></span></label>{/if}
        </div>
        {#if p.contactId}
          <h3>Apply to {out ? 'bills' : 'invoices'}</h3>
          {#if p.tds}<p class="muted small">The {money(p.amount + p.tds)} applied below is the {money(p.amount)} {out ? 'paid' : 'received'} plus {money(p.tds)} tax deducted. {out ? 'The tax deducted is owed to the government until you deposit it.' : 'The tax deducted is a credit you claim in your own return.'}</p>{/if}
          {#each openInvoicesFor(p.contactId, p.direction ?? 'in') as { inv, s }}
            {@const a = p.allocations.find(x => x.invoiceId === inv.id)}
            <div class="alloc"><span>{inv.number} · due {day(inv.due)} · balance {dm(inv)(s.balance)}</span>
              <input aria-label="Amount for {inv.number}" type="number" inputmode="decimal" step="any" min="0" value={a?.amount ?? 0} onchange={e => { const v = +(e.target as HTMLInputElement).value || 0; if (a) a.amount = v; else p.allocations.push({ invoiceId: inv.id, amount: v }); }} /></div>
          {:else}<p class="muted">Nothing unpaid. The payment is kept as an advance for this {out ? 'vendor' : 'customer'}.</p>{/each}
        {/if}
        <div class="actions"><button class="primary" onclick={savePayment}>Save payment</button>{#if books.payments.some(x => x.id === p.id)}<span class="actsep"></span>{@render act('trash', 'Delete payment', () => del('payments', p.id), 'danger')}{/if}</div>

      {:else if editing?.kind === 'voucher'}
        {@const v = editing.rec}{@const vt = VOUCHER_TYPES.find(t => t.type === v.type)}
        <nav class="crumbs" aria-label="Breadcrumb"><button class="link" onclick={() => (editing = null)}>Vouchers</button><span>/</span><span>{v.number}</span></nav>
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
        <div class="actions"><button class="primary" onclick={saveVoucher}>Post voucher</button>{#if books.vouchers.some(x => x.id === v.id)}<span class="actsep"></span>{@render act('trash', 'Delete voucher', () => deleteVoucher(v.id), 'danger')}{/if}</div>

      {:else if editing?.kind === 'ledger'}
        {@const l = editing.rec}{@const n = natureOf(l.group)}
        <nav class="crumbs" aria-label="Breadcrumb"><button class="link" onclick={() => (editing = null)}>Ledgers</button><span>/</span><span>{l.name || 'New ledger'}</span></nav>
        <header class="bar"><h2>{l.name || 'New ledger'}</h2><button onclick={() => (editing = null)}>Cancel</button></header>
        <div class="grid2">
          <label>Name<input bind:value={l.name} disabled={!!l.contactId} /></label>
          <label>Under group<select bind:value={l.group} disabled={!!l.system || !!l.contactId}>{#each GROUPS as g}<option value={g.id}>{g.parent ? '— ' : ''}{g.name}</option>{/each}</select></label>
          <label>Opening balance ({n === 'asset' || n === 'expense' ? 'debit' : 'credit'})<input type="number" inputmode="decimal" step="any" bind:value={l.opening} disabled={!!l.contactId} /></label>
        </div>
        {#if l.contactId}<p class="muted small">This is a customer's ledger; change it from Customers.</p>{/if}
        <div class="actions"><button class="primary" onclick={saveLedger} disabled={!!l.contactId}>Save ledger</button>{#if books.ledgers.some(x => x.id === l.id) && !l.system && !l.contactId}<span class="actsep"></span>{@render act('trash', 'Delete ledger', () => deleteLedger(l.id), 'danger')}{/if}</div>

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
          <button onclick={() => csvDownload(`ledger-${(L?.name ?? '').replace(/\W+/g, '-').toLowerCase()}.csv`, [['Date', 'Particulars', 'Type', 'No.', 'Debit', 'Credit', 'Balance'], ['', 'Opening balance', '', '', 0, 0, ledgerStmt.opening], ...ledgerStmt.rows.map(r => [r.date, r.against, r.type, r.number, r.debit, r.credit, r.balance])])}>Download CSV</button><button onclick={() => xlsxDownload(`ledger-${(L?.name ?? '').replace(/\W+/g, '-').toLowerCase()}.csv`, [['Date', 'Particulars', 'Type', 'No.', 'Debit', 'Credit', 'Balance'], ['', 'Opening balance', '', '', 0, 0, ledgerStmt.opening], ...ledgerStmt.rows.map(r => [r.date, r.against, r.type, r.number, r.debit, r.credit, r.balance])])}>Excel</button>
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
                {#each ls as l}<tr><td class="indent"><button class="link" onclick={() => (ledgerView = l.id)}>{l.name}</button></td><td class="r">{signed(bal.get(l.id)?.closing ?? 0)}</td><td class="acts"><div class="ibs">{@render act('eye', 'Open ledger', () => (ledgerView = l.id))}{@render act('edit', 'Edit ledger', () => (editing = { kind: 'ledger', rec: structuredClone($state.snapshot(l)) as Ledger }))}</div></td></tr>{/each}
              {/if}
            {/each}
          </tbody></table>
        {/if}

      {:else if view === 'reminders'}
        {@const od = overdueInvoices(books)}
        <header class="bar"><h2>Payment reminders</h2><span class="muted">{od.length} overdue</span></header>
        {#if od.length}
          <table class="list"><thead><tr><th>Invoice</th><th>Customer</th><th>Due</th><th class="r">Days late</th><th class="r">Balance</th><th>Last reminder</th><th></th></tr></thead><tbody>
            {#each od as x}{@const t = reminderText(books, x.inv, x.s.daysOverdue, dm(x.inv)(x.s.balance), day(x.inv.due))}<tr>
              <td><button class="link" onclick={() => { docKind = 'invoice'; view = 'invoices'; editInvoice(x.inv); }}>{x.inv.number}</button></td><td>{x.contact?.name ?? '—'}{#if !x.contact?.email}<span class="muted small"> · no email</span>{/if}</td><td>{day(x.inv.due)}</td>
              <td class="r"><span class="pill overdue">{x.s.daysOverdue}</span></td><td class="r">{dm(x.inv)(x.s.balance)}</td><td>{x.last ? day(x.last) : 'Never'}{#if x.inv.reminders?.length}<span class="muted small"> ({x.inv.reminders.length})</span>{/if}</td>
              <td class="acts"><div class="ibs">{@render act('eye', 'Preview message', () => (reminderPreview = reminderPreview === x.inv.id ? null : x.inv.id))}{@render act('send', `Send ${t.subject.split(':')[0].toLowerCase()} reminder`, () => sendReminder(x.inv), 'accent')}</div></td></tr>
              {#if reminderPreview === x.inv.id}<tr><td colspan="7"><pre class="mail"><b>{t.subject}</b>{'\n\n'}{t.body}</pre></td></tr>{/if}
            {/each}
          </tbody></table>
          <p class="muted small">Reminders open your email (or the share sheet on a phone) with the invoice PDF; the tone becomes firmer after 14 and 45 days.</p>
        {:else}<div class="empty"><p>No overdue invoices. Every customer is up to date.</p></div>{/if}

      {:else if view === 'recurring'}
        <header class="bar"><h2>Recurring</h2></header>
        {#if books.recurring?.length}
          <table class="list"><thead><tr><th>Document</th><th>Party</th><th>Every</th><th>Next</th><th>Ends</th><th class="r">Made</th><th>Mode</th><th></th></tr></thead><tbody>
            {#each books.recurring as r}{@const src = books.invoices.find(i => i.id === r.sourceId)}<tr class:done={!r.active}>
              <td>{src ? `${docType(src).name} ${src.number}` : 'Deleted document'}</td><td>{src?.customerId ? custName(src.customerId) : '—'}</td><td>{r.every}</td><td>{r.active ? day(r.next) : 'Stopped'}</td><td>{r.end ? day(r.end) : 'Never'}</td><td class="r">{r.made}</td><td>{r.post ? 'Posts' : 'Drafts'}</td>
              <td class="acts"><div class="ibs">{#if src}{@render act('eye', 'Open document', () => { docKind = src.kind ?? 'invoice'; view = 'invoices'; editInvoice(src); })}{/if}{@render act(r.active ? 'pause' : 'play', r.active ? 'Pause' : 'Resume', () => toggleRecurring(r.id))}{@render act('trash', 'Delete schedule', () => deleteRecurring(r.id), 'danger')}</div></td></tr>{/each}
          </tbody></table>
        {:else}<div class="empty"><p>Nothing repeats yet. Open a saved invoice, bill or expense and choose “Make recurring”.</p></div>{/if}

      {:else if view === 'stock'}
        {#if stockItem}
          {@const it = books.items.find(i => i.id === stockItem)}
          {#if it}{@const moves = stockMoves(books, it.id)}
            <header class="bar"><h2>{it.name}</h2><button onclick={() => (stockItem = null)}>All stock</button></header>
            <table class="list"><thead><tr><th>Date</th><th>Entry</th><th>Ref.</th><th>Party</th><th class="r">In</th><th class="r">Out</th></tr></thead><tbody>
              <tr><td></td><td class="b">Opening stock</td><td></td><td></td><td class="r">{it.openingQty ?? 0}</td><td></td></tr>
              {#each moves as m}<tr><td>{day(m.date)}</td><td>{m.kind}</td><td>{m.ref}</td><td>{m.party ?? ''}</td><td class="r">{m.qty > 0 ? m.qty : ''}</td><td class="r">{m.qty < 0 ? -m.qty : ''}</td></tr>{/each}
            </tbody><tfoot><tr><td colspan="4">In stock now</td><td colspan="2" class="r">{stockAt(books, it).qty} {it.unit} · {money(stockAt(books, it).value)}</td></tr></tfoot></table>
          {/if}
        {:else}
          {@const ss = stockSummary(books)}
          <header class="bar"><h2>Stock</h2><button class="primary" onclick={() => (adjust = { itemId: '', date: isoToday(), qty: 0, value: 0, reason: '' })}>Adjust stock</button></header>
          {#if adjust}
            <div class="card adj"><div class="grid3">
              <label>Item<select bind:value={adjust.itemId}><option value="">Choose…</option>{#each books.items.filter(i => i.trackStock) as i}<option value={i.id}>{i.name}</option>{/each}</select></label>
              <label>Quantity (+ add, − remove)<input type="number" inputmode="decimal" step="any" bind:value={adjust.qty} /></label>
              <label>Date<input type="date" bind:value={adjust.date} /></label>
              {#if adjust.qty > 0}<label>Cost of stock added<input type="number" inputmode="decimal" step="any" bind:value={adjust.value} placeholder="Uses average cost if blank" /></label>{/if}
              <label>Reason<input bind:value={adjust.reason} placeholder="Damaged, stock count, sample…" /></label>
            </div><div class="actions"><button class="primary" onclick={saveAdjust}>Save adjustment</button><button onclick={() => (adjust = null)}>Cancel</button></div></div>
          {/if}
          {#if ss.rows.length}
            <div class="kpis"><div class="kpi"><span>Stock value</span><b>{money(ss.value)}</b></div><div class="kpi" class:alert={ss.rows.some(r => r.low)}><span>Low or out of stock</span><b>{ss.rows.filter(r => r.low || r.negative).length}</b></div><div class="kpi"><span>Items tracked</span><b>{ss.rows.length}</b></div></div>
            <table class="list" style="margin-top:14px"><thead><tr><th>Item</th><th class="r">In stock</th><th class="r">Reorder at</th><th class="r">Avg cost</th><th class="r">Value</th></tr></thead><tbody>
              {#each ss.rows as x}<tr><td><button class="link" onclick={() => (stockItem = x.item.id)}>{x.item.name}</button>{#if x.negative}<span class="pill overdue" style="margin-left:6px">Below zero</span>{:else if x.low}<span class="pill partial" style="margin-left:6px">Reorder</span>{/if}</td><td class="r b">{x.qty} {x.item.unit}</td><td class="r">{x.item.reorderLevel ?? '—'}</td><td class="r">{money(x.avgCost)}</td><td class="r">{money(x.value)}</td></tr>{/each}
            </tbody></table>
          {:else}<div class="empty"><p>No stock items yet. Open a goods item in Items and tick “Track stock”.</p><button class="primary" onclick={() => { view = 'items'; }}>Go to Items</button></div>{/if}
        {/if}

      {:else if view === 'banking'}
        {#if reconLedger && recon}
          {@const L = books.ledgers.find(l => l.id === reconLedger)}
          <header class="bar"><h2>Reconcile {L?.name}</h2><div class="period"><span class="muted">as at</span><input type="date" aria-label="As at" bind:value={reconTo} /><button onclick={() => { reconLedger = null; stmt = []; }}>All accounts</button></div></header>
          <div class="kpis">
            <div class="kpi"><span>Balance in your books</span><b>{money(recon.bookBalance)}</b></div>
            <div class="kpi"><span>Deposits not yet in bank</span><b>{money(recon.deposits)}</b></div>
            <div class="kpi"><span>Payments not yet in bank</span><b>{money(recon.withdrawals)}</b></div>
            <div class="kpi"><span>Should match the bank</span><b>{money(recon.bankBalance)}</b></div>
            <div class="kpi" class:alert={stmtBalance != null && Math.abs(stmtBalance - recon.bankBalance) > 0.005}><span>Bank statement balance</span><input type="number" inputmode="decimal" step="any" aria-label="Bank statement balance" bind:value={stmtBalance} placeholder="Enter to compare" />{#if stmtBalance != null}<small>{Math.abs(stmtBalance - recon.bankBalance) < 0.005 ? 'Reconciled' : `Difference ${money(stmtBalance - recon.bankBalance)}`}</small>{/if}</div>
          </div>
          <div class="actions"><label class="btn">Import bank statement (CSV)<input type="file" accept=".csv,text/csv" onchange={importStatement} hidden /></label><span class="muted small">Matches entries with the same amount within 4 days.</span></div>
          {#if unmatched.length}
            <h3>On the statement but not in your books</h3>
            <table class="list"><tbody>{#each unmatched as s}<tr><td>{day(s.date)}</td><td>{s.desc}</td><td class="r">{money(s.amount)}</td><td class="acts"><div class="ibs">{@render act('plus', 'Record in the books', () => recordStatementLine(s), 'accent')}</div></td></tr>{/each}</tbody></table>
          {/if}
          <h3>Entries</h3>
          <table class="list"><thead><tr><th>Date</th><th>No.</th><th>Particulars</th><th class="r">Deposit</th><th class="r">Payment</th><th>Bank date</th></tr></thead><tbody>
            {#each recon.rows as r}<tr class:done={!!r.cleared}><td>{day(r.date)}</td><td>{r.number}</td><td class="muted">{r.narration}</td><td class="r">{r.debit ? money(r.debit) : ''}</td><td class="r">{r.credit ? money(r.credit) : ''}</td>
              <td><input type="date" aria-label="Bank date for {r.number}" value={r.cleared ?? ''} onchange={e => setCleared(r.key, (e.target as HTMLInputElement).value || null)} /></td></tr>{:else}<tr><td colspan="6" class="muted">No entries yet.</td></tr>{/each}
          </tbody></table>
        {:else}
          {@const bal = ledgerBalances(books)}
          <header class="bar"><h2>Banking</h2><button class="primary" onclick={addBank}>+ Add bank account</button></header>
          <table class="list"><thead><tr><th>Account</th><th>Type</th><th class="r">Balance</th><th></th></tr></thead><tbody>
            {#each cashBankLedgers(books) as l}{@const v = bal.get(l.id)?.closing ?? 0}<tr><td><button class="link" onclick={() => { view = 'ledgers'; ledgerView = l.id; }}>{l.name}</button></td><td>{l.group === 'cash-in-hand' ? 'Cash' : 'Bank'}</td><td class="r" class:warn={v < 0}>{money(v)}</td>
              <td class="acts"><div class="ibs">{@render act('book', l.group === 'cash-in-hand' ? 'Cash book' : 'Bank book', () => { view = 'ledgers'; ledgerView = l.id; })}{#if l.group === 'bank-accounts'}{@render act('scale', 'Reconcile', () => { reconLedger = l.id; stmt = []; stmtBalance = null; }, 'accent')}{/if}</div></td></tr>{/each}
          </tbody></table>
          <div class="quick"><button onclick={() => { view = 'vouchers'; newVoucher('contra'); }}>Transfer / deposit cash (contra)</button><button onclick={() => { view = 'vouchers'; newVoucher('payment'); }}>Bank charges or other payment</button></div>
        {/if}

      {:else if view === 'dashboard' && dash}
        <header class="bar"><h2>Dashboard</h2><span class="muted">Financial year {dash.fy.label}</span></header>
        <div class="kpis">
          <div class="kpi"><span>Sales this year</span><b>{money(dash.sales)}</b></div>
          <div class="kpi"><span>Received this year</span><b>{money(dash.received)}</b></div>
          <div class="kpi"><span>Outstanding</span><b>{money(dash.outstanding)}</b></div>
          <div class="kpi" class:alert={dash.overdue > 0}><span>Overdue</span><b>{money(dash.overdue)}</b></div>
          <div class="kpi"><span>Cash and bank</span><b>{money(dash.cash)}</b></div>
          <div class="kpi"><span>Spent this year</span><b>{money(dash.spent)}</b></div>
          <div class="kpi"><span>You owe vendors</span><b>{money(dash.owe)}</b></div>
          {#if books.items.some(i => i.trackStock)}{@const ss = stockSummary(books)}<button class="kpi kbtn" class:alert={ss.rows.some(r => r.low || r.negative)} onclick={() => (view = 'stock')}><span>Stock value{ss.rows.some(r => r.low || r.negative) ? ` · ${ss.rows.filter(r => r.low || r.negative).length} to reorder` : ''}</span><b>{money(ss.value)}</b></button>{/if}
        </div>
        <div class="quick">{#each ['quote', 'invoice', 'sales-receipt', 'bill', 'expense'] as k}<button onclick={() => newInvoice(k as DocType)}>+ {DOC_TYPES[k as DocType].name}</button>{/each}<button onclick={() => { view = 'payments'; recordPayment(undefined, 'in'); }}>+ Payment received</button></div>
        <h3>Recent invoices</h3>
        {#if dash.recent.length}
          <table class="list"><thead><tr><th>No.</th><th>Customer</th><th>Date</th><th>Status</th><th class="r">Total</th></tr></thead><tbody>
            {#each dash.recent as inv}{@const s = invoiceStatus(inv, books, undefined, dp)}<tr onclick={() => { docKind = inv.kind ?? 'invoice'; view = 'invoices'; editInvoice(inv); }}><td>{inv.number}</td><td>{custName(inv.customerId)}</td><td>{day(inv.date)}</td><td><span class="pill {s.status}">{STATUS_LABEL[s.status]}</span></td><td class="r">{dm(inv)(s.total)}</td></tr>{/each}
          </tbody></table>
        {:else}
          <div class="empty"><p>No invoices yet.</p><button class="primary" onclick={() => newInvoice("invoice")}>Create your first invoice</button></div>
        {/if}

      {:else if view === 'invoices'}
        {@const DT = DOC_TYPES[docKind]}{@const purchase = DT.side === 'purchase'}
        <header class="bar"><h2>{DT.plural}</h2><button class="primary" onclick={() => newInvoice(docKind)}>+ New {DT.name.toLowerCase()}</button></header>
        {#if books.invoices.some(i => (i.kind ?? 'invoice') === docKind)}
          <div class="filters"><input type="search" placeholder="Search number, {purchase ? 'vendor' : 'customer'} or reference" aria-label="Search" bind:value={invQuery} />
            {#each (DT.posts && !DT.paidNow && !DT.reverses ? [['all', 'All'], ['unpaid', 'Unpaid'], ['overdue', 'Overdue'], ['paid', 'Paid'], ['draft', 'Drafts']] : !DT.posts ? [['all', 'All'], ['open', 'Open'], ['accepted', 'Accepted'], ['converted', 'Converted'], ['draft', 'Drafts']] : [['all', 'All'], ['draft', 'Drafts']]) as [k, l]}<button class:on={invFilter === k} onclick={() => (invFilter = k as typeof invFilter)}>{l}</button>{/each}</div>
          <table class="list"><thead><tr><th>No.</th><th>{purchase ? 'Vendor' : 'Customer'}</th><th>Date</th>{#if !DT.paidNow && !DT.reverses}<th>{DT.dueLabel}</th>{/if}<th>Status</th><th class="r">Total</th>{#if DT.posts && !DT.paidNow && !DT.reverses}<th class="r">Balance</th>{/if}<th></th></tr></thead><tbody>
            {#each invoiceRows as { inv, s }}{@const live = inv.status === 'sent'}{@const open = live && !inv.convertedTo}
              <tr><td><button class="link" onclick={() => editInvoice(inv)}>{inv.number}</button></td><td>{inv.customerId ? custName(inv.customerId) : '—'}</td><td>{day(inv.date)}</td>{#if !DT.paidNow && !DT.reverses}<td>{day(inv.due)}</td>{/if}
                <td><span class="pill {s.status}">{STATUS_LABEL[s.status]}{s.daysOverdue ? ` · ${s.daysOverdue}d` : ''}</span></td><td class="r" data-label="Total">{dm(inv)(s.total)}</td>{#if DT.posts && !DT.paidNow && !DT.reverses}<td class="r" data-label="Due">{dm(inv)(s.balance)}</td>{/if}
                <td class="acts"><div class="ibs">
                  {@render act('eye', 'View', () => openPreview(inv))}{@render act('download', 'Download PDF', () => downloadPdf(inv))}
                  {#if !purchase || docKind === 'purchase-order'}{@render act('mail', 'Email', () => emailInvoice(inv))}{@render act('print', 'Print', () => printInvoice(inv))}{/if}
                  {#if docKind === 'quote'}{@render act('check', 'Mark accepted', () => setResponse(inv, 'accepted'), '', open && !inv.response)}{@render act('x', 'Mark declined', () => setResponse(inv, 'declined'), '', open && !inv.response)}{@render act('proforma', 'Convert to proforma', () => convert(inv, 'proforma'), '', open)}{@render act('convert', 'Convert to invoice', () => convert(inv, 'invoice'), 'accent', open)}{/if}
                  {#if docKind === 'proforma'}{@render act('convert', 'Convert to invoice', () => convert(inv, 'invoice'), 'accent', open)}{/if}
                  {#if docKind === 'purchase-order'}{@render act('convert', 'Convert to bill', () => convert(inv, 'bill'), 'accent', open)}{/if}
                  {#if docKind === 'invoice'}{@render act('slip', 'Packing slip', () => packingSlip(inv), '', live)}{@render act('credit', 'Credit note', () => convert(inv, 'credit-note'), '', live)}{/if}
                  {#if docKind === 'bill'}{@render act('credit', 'Vendor credit', () => convert(inv, 'vendor-credit'), '', live)}{/if}
                  {#if docKind === 'invoice' || docKind === 'bill'}{@render act(purchase ? 'out' : 'pay', purchase ? 'Pay bill' : 'Record payment', () => recordPayment(inv), 'accent', live && s.balance > 0)}{/if}
                </div>                </td></tr>
            {:else}<tr><td colspan="8" class="muted">Nothing matches.</td></tr>{/each}
          </tbody></table>
        {:else}<div class="empty"><p>No {DT.plural.toLowerCase()} yet.</p><button class="primary" onclick={() => newInvoice(docKind)}>Create a {DT.name.toLowerCase()}</button></div>{/if}

      {:else if view === 'customers'}
        {@const vend = contactKind === 'vendor'}
        <header class="bar"><h2>{vend ? 'Vendors' : 'Customers'}</h2><button class="primary" onclick={() => (editing = { kind: 'contact', rec: blankContact(books!, contactKind) })}>+ New {vend ? 'vendor' : 'customer'}</button></header>
        {#if books.contacts.some(c => c.kind === contactKind)}
          {@const r = vend ? payables(books, isoToday(), dp) : receivables(books, isoToday(), dp)}
          <div class="filters"><input type="search" placeholder="Search {vend ? 'vendors' : 'customers'}" aria-label="Search contacts" bind:value={custQuery} /></div>
          <table class="list"><thead><tr><th>Name</th><th>Email</th><th>Location</th><th class="r">{vend ? 'You owe' : 'Owes you'}</th></tr></thead><tbody>
            {#each books.contacts.filter(c => c.kind === contactKind && matches(custQuery, c.name, c.company, c.email, c.city)) as c}<tr onclick={() => (editing = { kind: 'contact', rec: structuredClone($state.snapshot(c)) as Contact })}><td>{c.name}{#if c.company}<span class="muted"> · {c.company}</span>{/if}</td><td>{c.email ?? ''}</td><td>{[c.city, c.region, c.country !== books.company.country ? getCountry(c.country).name : ''].filter(Boolean).join(', ')}</td><td class="r">{money(r.rows.find(x => x.contact.id === c.id)?.total ?? 0)}</td></tr>{/each}
          </tbody></table>
        {:else}<div class="empty"><p>No {vend ? 'vendors' : 'customers'} yet.</p><button class="primary" onclick={() => (editing = { kind: 'contact', rec: blankContact(books!, contactKind) })}>Add a {vend ? 'vendor' : 'customer'}</button></div>{/if}

      {:else if view === 'items'}
        <header class="bar"><h2>Items</h2><button class="primary" onclick={() => (editing = { kind: 'item', rec: blankItem(books!) })}>+ New item</button></header>
        {#if books.items.length}
          <table class="list"><thead><tr><th>Name</th><th>Type</th>{#if regime === 'in-gst'}<th>HSN/SAC</th>{/if}<th>Tax</th><th class="r">In stock</th><th class="r">Price</th></tr></thead><tbody>
            {#each books.items as it}<tr onclick={() => (editing = { kind: 'item', rec: structuredClone($state.snapshot(it)) as Item })}><td>{it.name}</td><td>{it.kind === 'service' ? 'Service' : 'Goods'}</td>{#if regime === 'in-gst'}<td>{it.hsn ?? ''}</td>{/if}<td>{books.taxRates.find(t => t.id === it.taxRateId)?.name ?? 'No tax'}</td><td class="r">{#if it.trackStock}{@const q = stockAt(books, it).qty}<span class:warn={it.reorderLevel != null && q <= it.reorderLevel}>{q} {it.unit}</span>{:else}—{/if}</td><td class="r">{money(it.rate)} / {it.unit}</td></tr>{/each}
          </tbody></table>
        {:else}<div class="empty"><p>Save the products and services you sell to fill invoices faster.</p><button class="primary" onclick={() => (editing = { kind: 'item', rec: blankItem(books!) })}>Add an item</button></div>{/if}

      {:else if view === 'payments'}
        <header class="bar"><h2>{payDir === 'out' ? 'Payments made' : 'Payments received'}</h2><button class="primary" onclick={() => recordPayment(undefined, payDir)}>+ {payDir === 'out' ? 'Pay a vendor' : 'Record payment'}</button></header>
        {#if books.payments.some(p => (p.direction ?? 'in') === payDir)}
          <table class="list"><thead><tr><th>No.</th><th>Date</th><th>{payDir === 'out' ? 'To' : 'From'}</th><th>Method</th><th>Applied to</th><th class="r">Amount</th></tr></thead><tbody>
            {#each [...books.payments].filter(p => (p.direction ?? 'in') === payDir).sort((a, b) => b.date.localeCompare(a.date)) as p}<tr onclick={() => (editing = { kind: 'payment', rec: structuredClone($state.snapshot(p)) as Payment })}><td>{p.number}</td><td>{day(p.date)}</td><td>{custName(p.contactId)}</td><td>{p.method ?? ''}</td><td>{p.allocations.map(a => books!.invoices.find(i => i.id === a.invoiceId)?.number).filter(Boolean).join(', ') || 'Credit'}</td><td class="r">{money(p.amount)}</td></tr>{/each}
          </tbody></table>
        {:else}<div class="empty"><p>No payments recorded.</p></div>{/if}

      {:else if view === 'reports'}
        <header class="bar"><h2>Reports</h2>
          <div class="period"><input type="date" aria-label="From" bind:value={period.from} /><span>to</span><input type="date" aria-label="To" bind:value={period.to} /><button onclick={exportAll}>Export all to Excel</button></div></header>
        <div class="tabs">
          {#each [['receivables', 'Receivables'], ['payables', 'Payables'], ['expenses', 'Expenses'], ['pl', 'Profit & Loss'], ['stock', 'Stock summary'], ['bs', 'Balance Sheet'], ['trial', 'Trial Balance'], ['daybook', 'Day Book'], ['assets', 'Fixed assets'], ...(regime === 'in-gst' ? [['tds', 'TDS / TCS']] : []), ['audit', 'Audit trail'], ['tax', regime === 'in-gst' ? 'GST returns' : regime === 'au-gst' ? 'BAS' : regime === 'us-sales' ? 'Sales tax' : 'Tax summary']] as [k, l]}
            <button class:on={report === k} onclick={() => (report = k as Report)}>{l}</button>{/each}
        </div>
        {#if rep?.kind === 'assets'}
          {@const reg = rep.r}
          <div class="actions"><button class="primary" onclick={newAsset}>+ Add asset</button><button onclick={runDepreciation}>Post depreciation to {day(lastYearEnd)}</button></div>
          <p class="muted small">Depreciation is worked out per financial year (pro-rata by days in the first and last year) and posted at each year end. Post an asset’s cost the usual way, with a bill or a journal to its asset account. Post depreciation before you close the year.</p>
          {#if assetForm}
            <div class="card adj"><h3 style="margin-top:0">{books.assets?.some(a => a.id === assetForm!.id) ? 'Edit asset' : 'New asset'}</h3><div class="grid3">
              <label>Name<input bind:value={assetForm.name} /></label>
              <label>Purchase date<input type="date" bind:value={assetForm.purchaseDate} /></label>
              <label>Cost<input type="number" inputmode="decimal" step="any" min="0" bind:value={assetForm.cost} /></label>
              <label>Method<select bind:value={assetForm.method}><option value="slm">Straight line</option><option value="wdv">Written-down value</option></select></label>
              <label>Rate per year (%)<input type="number" inputmode="decimal" step="any" min="0" max="100" bind:value={assetForm.ratePct} /></label>
              <label>Salvage value<input type="number" inputmode="decimal" step="any" min="0" bind:value={assetForm.salvage} /></label>
              <label>Asset account<select bind:value={assetForm.ledger} disabled={assetForm.newLedger}>{#each assetLedgers as l}<option value={l.id}>{l.name}</option>{/each}</select></label>
              <label class="check" style="align-self:end"><input type="checkbox" bind:checked={assetForm.newLedger} /> Create an account for this asset</label>
            </div><div class="actions"><button class="primary" onclick={saveAsset}>Save asset</button><button onclick={() => (assetForm = null)}>Cancel</button></div></div>
          {/if}
          {#if disposeForm}
            <div class="card adj"><h3 style="margin-top:0">Sell or scrap {books.assets?.find(a => a.id === disposeForm!.id)?.name}</h3><div class="grid3">
              <label>Date<input type="date" bind:value={disposeForm.date} /></label>
              <label>Amount received (0 if scrapped)<input type="number" inputmode="decimal" step="any" min="0" bind:value={disposeForm.proceeds} /></label>
              <label>Received into<select bind:value={disposeForm.ledger}>{#each cashLedgers as l}<option value={l.id}>{l.name}</option>{/each}</select></label>
            </div><div class="actions"><button class="primary" onclick={saveDisposal}>Record disposal</button><button onclick={() => (disposeForm = null)}>Cancel</button></div></div>
          {/if}
          <table class="list"><thead><tr><th>Asset</th><th>Bought</th><th class="r">Cost</th><th>Depreciation</th><th class="r">Depreciation to date</th><th class="r">Written-down value</th><th></th></tr></thead><tbody>
            {#each rep.r.rows as row}<tr><td>{row.asset.name}{#if row.asset.disposedOn}<span class="muted small"> · disposed {day(row.asset.disposedOn)}</span>{/if}</td><td>{day(row.asset.purchaseDate)}</td><td class="r">{money(row.asset.cost)}</td><td>{row.asset.method === 'slm' ? 'Straight line' : 'Written-down'} {row.asset.ratePct}%</td><td class="r">{money(row.accumulated)}</td><td class="r b">{money(row.wdv)}</td>
              <td class="acts"><button onclick={() => (assetForm = { ...structuredClone($state.snapshot(row.asset)) })}>Edit</button>{#if row.asset.disposedOn}<button onclick={() => undoDisposal(row.asset.id)}>Undo disposal</button>{:else}<button onclick={() => (disposeForm = { id: row.asset.id, date: isoToday(), proceeds: 0, ledger: cashLedgers[0]?.id ?? 'bank' })}>Sell or scrap</button>{/if}
                <button class="x" aria-label="Remove {row.asset.name}" onclick={async () => { if (books!.vouchers.some(v => v.id.startsWith(`dep-${row.asset.id}-`) || v.id === `disp-${row.asset.id}`)) return flash('This asset has depreciation or a disposal posted. Undo those first.'); if (await confirmAction(`Remove ${row.asset.name}?`, 'It is taken off the register. Its cost stays in the ledger.', 'Remove')) { books!.assets = books!.assets!.filter(a => a.id !== row.asset.id); commit(); } }}>×</button></td></tr>
            {:else}<tr><td colspan="7" class="muted">No assets yet. Add equipment, vehicles or furniture to track depreciation.</td></tr>{/each}
          </tbody><tfoot><tr><td colspan="2">Total</td><td class="r">{money(rep.r.cost)}</td><td></td><td class="r">{money(rep.r.accumulated)}</td><td class="r">{money(rep.r.wdv)}</td><td></td></tr></tfoot></table>
          {#each rep.r.rows.filter(r => r.schedule.length) as row}
            <details><summary>{row.asset.name}: year by year</summary>
              <table class="list"><thead><tr><th>Year</th><th>Period</th><th class="r">Opening value</th><th class="r">Depreciation</th><th class="r">Closing value</th></tr></thead><tbody>{#each row.schedule as r}<tr><td>{r.fy}</td><td>{day(r.from)} to {day(r.to)}</td><td class="r">{money(r.opening)}</td><td class="r">{money(r.depreciation)}</td><td class="r">{money(r.closing)}</td></tr>{/each}</tbody></table></details>
          {/each}
        {:else if rep?.kind === 'tds'}
          {@const r = rep.r}
          <p class="muted small">Tax deducted at source (TDS) and collected at source (TCS) in this period, laid out for the quarterly returns (26Q, 27EQ). Rates and sections are for guidance; confirm them for your case. This report summarises your books; file returns and get official certificates from the tax portal.</p>
          {#if r.missingPan}<p class="warn">{r.missingPan} {r.missingPan === 1 ? 'entry has' : 'entries have'} no PAN. Add the PAN or GSTIN to the customer or vendor.</p>{/if}
          <div class="twocol"><table class="list"><thead><tr><th>Summary</th><th class="r">Amount</th></tr></thead><tbody>
            <tr><td>TDS you deducted from vendors</td><td class="r">{money(r.totals.deducted)}</td></tr><tr><td>Still to deposit (TDS payable)</td><td class="r b">{money(r.payable.tds)}</td></tr>
            <tr><td>TDS customers deducted from you</td><td class="r">{money(r.totals.suffered)}</td></tr><tr><td>Credit with the tax office (TDS receivable)</td><td class="r b">{money(r.receivable.tds)}</td></tr>
            <tr><td>TCS you collected</td><td class="r">{money(r.totals.collected)}</td></tr><tr><td>Still to deposit (TCS payable)</td><td class="r b">{money(r.payable.tcs)}</td></tr>
            <tr><td>TCS vendors collected from you</td><td class="r">{money(r.totals.paid)}</td></tr></tbody></table><div></div></div>
          <h3>TDS you deducted</h3>
          <table class="list"><thead><tr><th>Date</th><th>Payment</th><th>Vendor</th><th>PAN</th><th>Section</th><th class="r">Paid (gross)</th><th class="r">TDS</th><th></th></tr></thead><tbody>
            {#each r.deducted as x}<tr><td>{day(x.date)}</td><td>{x.number}</td><td>{x.party}</td><td>{x.pan || '—'}</td><td>{x.section || '—'}</td><td class="r">{money(x.gross)}</td><td class="r">{money(x.tds)}</td><td><button onclick={() => tdsCertificate(books!.payments.find(p => p.id === x.id)!.contactId)}>Certificate</button></td></tr>{:else}<tr><td colspan="8" class="muted">No TDS deducted in this period.</td></tr>{/each}
          </tbody></table>
          {#if r.bySection.length}<table class="list"><thead><tr><th>Section</th><th class="r">Payments</th><th class="r">Paid (gross)</th><th class="r">TDS</th></tr></thead><tbody>{#each r.bySection as x}<tr><td>{x.section}</td><td class="r">{x.count}</td><td class="r">{money(x.gross)}</td><td class="r">{money(x.tds)}</td></tr>{/each}</tbody></table>{/if}
          <h3>TDS deducted from you</h3>
          <table class="list"><thead><tr><th>Date</th><th>Receipt</th><th>Customer</th><th>PAN</th><th>Section</th><th class="r">Gross</th><th class="r">TDS</th></tr></thead><tbody>
            {#each r.suffered as x}<tr><td>{day(x.date)}</td><td>{x.number}</td><td>{x.party}</td><td>{x.pan || '—'}</td><td>{x.section || '—'}</td><td class="r">{money(x.gross)}</td><td class="r">{money(x.tds)}</td></tr>{:else}<tr><td colspan="7" class="muted">None in this period.</td></tr>{/each}
          </tbody></table>
          <h3>TCS collected on sales</h3>
          <table class="list"><thead><tr><th>Date</th><th>Invoice</th><th>Buyer</th><th>PAN</th><th class="r">Rate</th><th class="r">Sale value</th><th class="r">TCS</th></tr></thead><tbody>
            {#each r.collected as x}<tr><td>{day(x.date)}</td><td>{x.number}</td><td>{x.party}</td><td>{x.pan || '—'}</td><td class="r">{x.rate}%</td><td class="r">{money(x.value)}</td><td class="r">{money(x.tcs)}</td></tr>{:else}<tr><td colspan="7" class="muted">None in this period. Add a TCS % when you create an invoice.</td></tr>{/each}
          </tbody></table>
          {#if r.paid.length}<h3>TCS vendors collected from you</h3><table class="list"><thead><tr><th>Date</th><th>Bill</th><th>Vendor</th><th>PAN</th><th class="r">Rate</th><th class="r">Value</th><th class="r">TCS</th></tr></thead><tbody>{#each r.paid as x}<tr><td>{day(x.date)}</td><td>{x.number}</td><td>{x.party}</td><td>{x.pan || '—'}</td><td class="r">{x.rate}%</td><td class="r">{money(x.value)}</td><td class="r">{money(x.tcs)}</td></tr>{/each}</tbody></table>{/if}
          <p class="muted small">To record a deposit to the government, make a Payment voucher that debits the “TDS payable” or “TCS payable” ledger and credits your bank.</p>
          <div class="actions"><button onclick={() => tdsCsv(r)}>Download CSV</button></div>
        {:else if rep?.kind === 'audit'}
          <p class="muted small">Every save is recorded on this device with the time and what changed: documents, payments, vouchers, ledgers, assets and settings. Entries are linked to each other, so a change to an old entry can be detected. It records changes made in this browser; it does not identify who made them.</p>
          <div class="actions"><input type="search" aria-label="Search the history" placeholder="Search changes…" bind:value={auditQuery} /><button onclick={verifyHistory}>Verify history</button><button onclick={auditCsv}>Download CSV</button></div>
          {#if auditCheck}<p class={auditCheck.ok ? 'muted' : 'warn'} role="status">{auditCheck.text}</p>{/if}
          <table class="list"><thead><tr><th>When</th><th>Action</th><th>Change</th></tr></thead><tbody>
            {#each auditRows.slice(0, 400) as c}<tr><td>{new Date(c.at).toLocaleString(loc)}</td><td>{c.action}</td><td>{#each c.details as d}{d}<br />{:else}<span class="muted">—</span>{/each}</td></tr>{:else}<tr><td colspan="3" class="muted">No changes recorded yet.</td></tr>{/each}
          </tbody></table>
          {#if auditRows.length > 400}<p class="muted small">Showing the latest 400 of {auditRows.length}. Download the CSV for all of them.</p>{/if}
        {:else if rep?.kind === 'payables'}
          <table class="list"><thead><tr><th>Vendor</th>{#each AGEING as a}<th class="r">{a.label}</th>{/each}<th class="r">Total</th></tr></thead><tbody>
            {#each rep.r.rows as row}<tr><td>{row.contact.name}</td>{#each row.buckets as v}<td class="r">{v ? money(v) : '—'}</td>{/each}<td class="r b">{money(row.total)}</td></tr>{:else}<tr><td colspan="7" class="muted">You owe no vendors.</td></tr>{/each}
          </tbody><tfoot><tr><td>Total</td>{#each rep.r.totals as v}<td class="r">{money(v)}</td>{/each}<td class="r">{money(rep.r.total)}</td></tr></tfoot></table>
        {:else if rep?.kind === 'expenses'}
          <div class="twocol">
            <table class="list"><thead><tr><th>Category</th><th class="r">Total</th></tr></thead><tbody>{#each rep.r.byCategory as [k, v]}<tr><td>{k}</td><td class="r">{money(v)}</td></tr>{:else}<tr><td colspan="2" class="muted">No expenses in this period.</td></tr>{/each}</tbody><tfoot><tr><td>Total</td><td class="r">{money(rep.r.total)}</td></tr></tfoot></table>
            <div></div>
          </div>
          <table class="list"><thead><tr><th>Date</th><th>No.</th><th>Vendor</th><th>Category</th><th>Description</th><th class="r">Net</th><th class="r">Tax</th><th class="r">Total</th></tr></thead><tbody>
            {#each rep.r.rows as x}<tr><td>{day(x.date)}</td><td>{x.number}</td><td>{x.vendor}</td><td>{x.category}</td><td>{x.desc}</td><td class="r">{money(x.net)}</td><td class="r">{money(x.tax)}</td><td class="r">{money(x.total)}</td></tr>{/each}
          </tbody></table>
          <div class="actions"><button onclick={expenseReportPdf}>Download PDF</button><button onclick={() => csvDownload('expense-report.csv', [['Date', 'No.', 'Vendor', 'Category', 'Description', 'Net', 'Tax', 'Total'], ...rep.r.rows.map(x => [x.date, x.number, x.vendor, x.category, x.desc, x.net, x.tax, x.total])])}>Download CSV</button><button onclick={() => xlsxDownload('expense-report.csv', [['Date', 'No.', 'Vendor', 'Category', 'Description', 'Net', 'Tax', 'Total'], ...rep.r.rows.map(x => [x.date, x.number, x.vendor, x.category, x.desc, x.net, x.tax, x.total])])}>Excel</button></div>
        {:else if rep?.kind === 'receivables'}
          <table class="list"><thead><tr><th>Customer</th>{#each AGEING as a}<th class="r">{a.label}</th>{/each}<th class="r">Total</th></tr></thead><tbody>
            {#each rep.r.rows as row}<tr><td>{row.contact.name}</td>{#each row.buckets as v}<td class="r">{v ? money(v) : '—'}</td>{/each}<td class="r b">{money(row.total)}</td></tr>{/each}
          </tbody><tfoot><tr><td>Total</td>{#each rep.r.totals as v}<td class="r">{money(v)}</td>{/each}<td class="r">{money(rep.r.total)}</td></tr></tfoot></table>
          <button onclick={() => csvDownload('receivables.csv', [['Customer', ...AGEING.map(a => a.label), 'Total'], ...rep.r.rows.map(r => [r.contact.name, ...r.buckets, r.total])])}>Download CSV</button><button onclick={() => xlsxDownload('receivables.csv', [['Customer', ...AGEING.map(a => a.label), 'Total'], ...rep.r.rows.map(r => [r.contact.name, ...r.buckets, r.total])])}>Excel</button>
        {:else if rep?.kind === 'trial'}
          <table class="list"><thead><tr><th>Ledger</th><th>Group</th><th class="r">Debit</th><th class="r">Credit</th></tr></thead><tbody>
            {#each rep.r.rows as row}<tr><td>{row.ledger.name}</td><td class="muted">{groupOf(row.ledger.group)?.name}</td><td class="r">{row.debit ? money(row.debit) : ''}</td><td class="r">{row.credit ? money(row.credit) : ''}</td></tr>{/each}
            {#if openingDifference(books)}{@const d = openingDifference(books)}<tr><td>Difference in opening balances</td><td class="muted">Set the other side in Ledgers</td><td class="r">{d < 0 ? money(-d) : ''}</td><td class="r">{d > 0 ? money(d) : ''}</td></tr>{/if}
          </tbody><tfoot><tr><td colspan="2">Total {rep.r.debit === rep.r.credit ? '(balanced)' : '(does not balance)'}</td><td class="r">{money(rep.r.debit)}</td><td class="r">{money(rep.r.credit)}</td></tr></tfoot></table>
          <button onclick={() => csvDownload('trial-balance.csv', [['Ledger', 'Group', 'Debit', 'Credit'], ...rep.r.rows.map(r => [r.ledger.name, groupOf(r.ledger.group)?.name ?? '', r.debit, r.credit])])}>Download CSV</button><button onclick={() => xlsxDownload('trial-balance.csv', [['Ledger', 'Group', 'Debit', 'Credit'], ...rep.r.rows.map(r => [r.ledger.name, groupOf(r.ledger.group)?.name ?? '', r.debit, r.credit])])}>Excel</button>
        {:else if rep?.kind === 'pl'}
          <div class="twocol">
            <table class="list"><thead><tr><th>Expenses</th><th class="r"></th></tr></thead><tbody>
              {#if rep.openStock}<tr><td>Opening stock</td><td class="r">{money(rep.openStock)}</td></tr>{/if}
              {#each rep.expense as x}<tr><td>{x.l.name}</td><td class="r">{money(x.v)}</td></tr>{:else}{#if !rep.openStock}<tr><td class="muted">No expenses in this period</td><td></td></tr>{/if}{/each}</tbody></table>
            <table class="list"><thead><tr><th>Income</th><th class="r"></th></tr></thead><tbody>
              {#each rep.income as x}<tr><td>{x.l.name}</td><td class="r">{money(x.v)}</td></tr>{/each}
              {#if rep.closeStock}<tr><td>Closing stock</td><td class="r">{money(rep.closeStock)}</td></tr>{/if}</tbody></table>
          </div>
          <p class="big-total">{rep.profit >= 0 ? 'Net profit' : 'Net loss'} <b>{money(Math.abs(rep.profit))}</b></p>
        {:else if rep?.kind === 'bs'}
          <div class="twocol">
            <table class="list"><thead><tr><th>Liabilities and equity</th><th></th></tr></thead><tbody>{#each rep.liab as x}<tr><td>{x.l.name}</td><td class="r">{money(x.v)}</td></tr>{/each}<tr><td>Profit & Loss account</td><td class="r">{money(rep.profit)}</td></tr>{#if rep.openingDiff}<tr><td>Difference in opening balances</td><td class="r">{money(rep.openingDiff)}</td></tr>{/if}</tbody><tfoot><tr><td>Total</td><td class="r">{money(rep.totalL)}</td></tr></tfoot></table>
            <table class="list"><thead><tr><th>Assets</th><th></th></tr></thead><tbody>{#each rep.assets as x}<tr><td>{x.l.name}</td><td class="r">{money(x.v)}</td></tr>{/each}{#if rep.stock}<tr><td>Closing stock</td><td class="r">{money(rep.stock)}</td></tr>{/if}</tbody><tfoot><tr><td>Total</td><td class="r">{money(rep.totalA)}</td></tr></tfoot></table>
          </div>
        {:else if rep?.kind === 'stock'}
          <table class="list"><thead><tr><th>Item</th><th class="r">Opening</th><th class="r">In</th><th class="r">Out</th><th class="r">Closing qty</th><th class="r">Avg cost</th><th class="r">Value</th></tr></thead><tbody>
            {#each rep.r.rows as x}<tr><td>{x.item.name}{#if x.low}<span class="pill overdue" style="margin-left:6px">Low</span>{/if}</td><td class="r">{x.openingQty}</td><td class="r">{x.inQty}</td><td class="r">{x.outQty}</td><td class="r b">{x.qty} {x.item.unit}</td><td class="r">{money(x.avgCost)}</td><td class="r">{money(x.value)}</td></tr>{:else}<tr><td colspan="7" class="muted">No stock items. Tick “Track stock” on a goods item.</td></tr>{/each}
          </tbody><tfoot><tr><td colspan="6">Closing stock value</td><td class="r">{money(rep.r.value)}</td></tr></tfoot></table>
          <button onclick={() => csvDownload('stock-summary.csv', [['Item', 'Opening qty', 'In', 'Out', 'Closing qty', 'Avg cost', 'Value'], ...rep.r.rows.map(x => [x.item.name, x.openingQty, x.inQty, x.outQty, x.qty, x.avgCost, x.value])])}>Download CSV</button><button onclick={() => xlsxDownload('stock-summary.csv', [['Item', 'Opening qty', 'In', 'Out', 'Closing qty', 'Avg cost', 'Value'], ...rep.r.rows.map(x => [x.item.name, x.openingQty, x.inQty, x.outQty, x.qty, x.avgCost, x.value])])}>Excel</button>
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
            <tr><td>4 Input tax credit (bills and expenses)</td><td></td><td class="r">{money(rep.r3.itc.igst)}</td><td class="r">{money(rep.r3.itc.cgst)}</td><td class="r">{money(rep.r3.itc.sgst)}</td></tr>
            <tr><td>Tax payable</td><td></td><td class="r b">{money(rep.r3.payable.igst)}</td><td class="r b">{money(rep.r3.payable.cgst)}</td><td class="r b">{money(rep.r3.payable.sgst)}</td></tr>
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
            <tr><td>G11 Non-capital purchases</td><td class="r">{money(rep.r.g11)}</td><td class="r">{rep.r.whole.g11}</td></tr>
            <tr><td>1B GST on purchases</td><td class="r">{money(rep.r.b1)}</td><td class="r">{rep.r.whole.b1}</td></tr>
          </tbody><tfoot><tr><td>GST payable</td><td class="r">{money(rep.r.net)}</td><td></td></tr></tfoot></table>
        {:else if rep?.kind === 'us'}
          <table class="list"><thead><tr><th>State</th><th class="r">Gross sales</th><th class="r">Exempt</th><th class="r">Taxable</th><th class="r">Tax collected</th></tr></thead><tbody>
            {#each rep.r.rows as x}<tr><td>{x.name} ({x.state})</td><td class="r">{money(x.gross)}</td><td class="r">{money(x.exempt)}</td><td class="r">{money(x.taxable)}</td><td class="r">{money(x.tax)}</td></tr>{:else}<tr><td colspan="5" class="muted">No sales in this period.</td></tr>{/each}
          </tbody><tfoot><tr><td>Total</td><td class="r">{money(rep.r.total.gross)}</td><td class="r">{money(rep.r.total.exempt)}</td><td class="r">{money(rep.r.total.taxable)}</td><td class="r">{money(rep.r.total.tax)}</td></tr></tfoot></table>
          <button onclick={() => csvDownload('sales-tax-by-state.csv', [['State', 'Gross', 'Exempt', 'Taxable', 'Tax'], ...rep.r.rows.map(x => [x.state, x.gross, x.exempt, x.taxable, x.tax])])}>Download CSV</button><button onclick={() => xlsxDownload('sales-tax-by-state.csv', [['State', 'Gross', 'Exempt', 'Taxable', 'Tax'], ...rep.r.rows.map(x => [x.state, x.gross, x.exempt, x.taxable, x.tax])])}>Excel</button>
        {:else if rep?.kind === 'vat'}
          <table class="list"><thead><tr><th>Sales</th><th class="r">Net</th><th class="r">Tax charged</th></tr></thead><tbody>{#each rep.r.sales as x}<tr><td>{x.name}</td><td class="r">{money(x.net)}</td><td class="r">{money(x.tax)}</td></tr>{:else}<tr><td colspan="3" class="muted">No sales in this period.</td></tr>{/each}</tbody></table>
          <table class="list"><thead><tr><th>Purchases</th><th class="r">Net</th><th class="r">Tax reclaimable</th></tr></thead><tbody>{#each rep.r.purchases as x}<tr><td>{x.name}</td><td class="r">{money(x.net)}</td><td class="r">{money(x.tax)}</td></tr>{:else}<tr><td colspan="3" class="muted">No purchases in this period.</td></tr>{/each}</tbody></table>
          <p class="big-total">{rep.r.net >= 0 ? 'Tax to pay' : 'Tax to reclaim'} <b>{money(Math.abs(rep.r.net))}</b></p>
        {/if}

      {:else if view === 'settings'}
        {@const co = books.company}{@const af = addressFormat(co.country)}
        <header class="bar"><h2>Company</h2></header>
        <div class="logo-row">
          {#if co.logo}<img src={co.logo} alt="Company logo" />{:else}<div class="logo-ph">Logo</div>{/if}
          <label class="btn">Upload logo<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onchange={pickLogo} hidden /></label>
          {#if co.logo}<button onclick={async () => { if (await confirmAction('Remove the logo?', 'It is taken off new PDFs. You can upload it again.', 'Remove')) { co.logo = undefined; commit(); } }}>Remove</button>{/if}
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
        <h3>Close the books</h3>
        <div class="grid2"><label>Lock entries up to (and including)<input type="date" bind:value={co.lockedUntil} onchange={() => { if (!co.lockedUntil) co.lockedUntil = undefined; commit(); flash(co.lockedUntil ? `Entries up to ${day(co.lockedUntil)} are locked.` : 'The books are unlocked.'); }} /></label>
          <p class="muted small" style="align-self:end">After filing a tax return or closing the year, lock that period so nothing in it can be added, changed or deleted by mistake.</p></div>
        <h3>Close the financial year</h3>
        {#if closePreview}
          <p>{closePreview.fy.label} (to {day(closePreview.to)}) has ended and is not closed yet.</p>
          {#each closePreview.issues as m}<p class="warn">{m}</p>{/each}
          <button class="primary" disabled={busy || !!pending || !!failed} onclick={closeBooksYear}>Close {closePreview.fy.label}</button>
        {:else}<p class="muted">No finished year is waiting to be closed.</p>{/if}
        {#if co.closedYears?.length}
          <table class="list"><thead><tr><th>Closed year (to)</th><th class="r">Profit carried forward</th><th></th></tr></thead><tbody>
            {#each [...co.closedYears].reverse() as y, i}<tr><td>{day(y.to)}</td><td class="r">{money(y.profit)}</td><td>{#if i === 0}<button onclick={reopenLastYear}>Reopen</button>{/if}</td></tr>{/each}
          </tbody></table>
        {/if}
        <p class="muted small">Closing moves the year’s profit or loss into retained earnings, so income and expense ledgers start the next year at zero and the balance sheet carries the result forward. Reports for the closed year still show its own figures. Post depreciation and send or delete drafts first.</p>
        <h3>How customers pay</h3>
        <p class="muted small">Printed on invoices and proforma invoices that still have a balance.{#if co.country === 'IN'} With a UPI ID and an invoice in rupees, a QR code fills in the amount and invoice number.{/if}</p>
        <div class="grid2">
          {#if co.country === 'IN'}<label>UPI ID<input autocomplete="off" placeholder="name@bank" value={co.pay?.upiId ?? ''} onchange={e => setPay('upiId', val(e))} /></label>{/if}
          <label>Account name<input autocomplete="off" value={co.pay?.accountName ?? ''} onchange={e => setPay('accountName', val(e))} /></label>
          <label>Bank<input autocomplete="off" value={co.pay?.bankName ?? ''} onchange={e => setPay('bankName', val(e))} /></label>
          <label>Account number<input autocomplete="off" inputmode="numeric" value={co.pay?.accountNo ?? ''} onchange={e => setPay('accountNo', val(e))} /></label>
          <label>{bankCodeInfo(co.country).label}<input autocomplete="off" value={co.pay?.bankCode ?? ''} onchange={e => setPay('bankCode', val(e))} /></label>
          <label>IBAN (international)<input autocomplete="off" value={co.pay?.iban ?? ''} onchange={e => setPay('iban', val(e))} /></label>
          <label>SWIFT / BIC<input autocomplete="off" value={co.pay?.swift ?? ''} onchange={e => setPay('swift', val(e))} /></label>
          <label>Extra note<input autocomplete="off" placeholder="e.g. Please quote the invoice number" value={co.pay?.note ?? ''} onchange={e => setPay('note', val(e))} /></label>
        </div>
        {#each payProblems(co.country, co.pay ?? {}) as m}<p class="warn">{m}</p>{/each}
        <h3>Invoice design</h3>
        <p class="muted small">Choose the design for new documents. Use the eye to preview it with your logo and details.</p>
        <div class="dlist">{#each TEMPLATES as t}
          <div class="drow" class:on={co.template === t.id}>
            <span class="dname"><b>{t.name}</b><span class="muted">{t.desc}</span></span>
            {@render act('eye', `Preview ${t.name}`, () => openPreview(null, t.id))}
            {#if co.template === t.id}<span class="tick">{@render icon('check', 15)}Default</span>{:else}<button class="use" onclick={() => { co.template = t.id; commit(); flash(`${t.name} is now the default design.`); }}>Use</button>{/if}
          </div>{/each}</div>
        <h3>Tax rates</h3>
        <table class="list"><thead><tr><th>Name</th><th class="r">Rate %</th>{#if regime === 'us-sales'}<th>State</th>{/if}<th></th></tr></thead><tbody>
          {#each co && books.taxRates as t, i}<tr><td><input aria-label="Tax name" bind:value={t.name} onchange={commit} /></td><td class="r"><input aria-label="Rate" type="number" inputmode="decimal" step="any" min="0" bind:value={t.rate} onchange={commit} /></td>{#if regime === 'us-sales'}<td>{t.jurisdiction ?? ''}</td>{/if}<td><button class="x" aria-label="Remove rate" onclick={async () => { if (books!.invoices.some(inv => inv.lines.some(l => l.taxRateId === t.id))) return flash('This rate is used on invoices.'); if (await confirmAction(`Remove ${t.name}?`, 'Items using it will have no tax until you choose another rate.', 'Remove')) { books!.taxRates.splice(i, 1); commit(); } }}>×</button></td></tr>{/each}
        </tbody></table>
        <button onclick={() => { books!.taxRates.push({ id: crypto.randomUUID(), name: `${co.taxName} `, rate: 0 }); commit(); }}>+ Add tax rate</button>
        <h3>Password protection</h3>
        {#if current?.salt}
          <p>Books, history and downloaded backups are encrypted. Company names and version dates remain visible.</p>
          <button disabled={busy || !!pending || !!failed} onclick={() => {password = ''; if (current) void switchCompany(current.id)}}>Lock company</button>
        {:else}
          <p>Set a password to encrypt this company and future backups. Existing downloaded files are unchanged.</p>
          <form onsubmit={e => {e.preventDefault(); void protect()}}>
            <div class="grid2"><label>New password<input required type="password" minlength="12" autocomplete="new-password" bind:value={password} /></label>
            <label>Repeat password<input required type="password" minlength="12" autocomplete="new-password" bind:value={repeat} /></label></div>
            <button disabled={busy || !!pending || !!failed}>Enable protection</button>
          </form>
        {/if}
        <h3>Automatic recovery</h3>
        <p>Up to five earlier saves are stored on this device. Clearing browser data removes them.</p>
        {#each current?.versions.slice(1) ?? [] as version,i}
          <button disabled={busy || !!pending || !!failed} onclick={() => recover(i+1)}>Recover {new Date(version.at).toLocaleString()} · {i+1}</button>
        {:else}<p>No previous versions yet.</p>{/each}
        <details><summary>Change history ({history.length})</summary>
          <div class="audit">{#each [...history].reverse() as change}
            <p><strong>{new Date(change.at).toLocaleString()} · {change.action}</strong>
            {#each change.details as detail}<br />{detail}{/each}</p>
          {/each}</div>
        </details>
        <h3>Backup</h3>
        <p class="muted">Your books are saved in this browser only. Download a backup regularly, and restore it on another device.</p>
        <div class="actions"><button onclick={backup}>Download backup</button><label class="btn">Restore backup<input type="file" accept="application/json,.json" onchange={restore} hidden /></label>
          <button class="danger" onclick={async () => { if (!(await confirmAction(`Delete ${books!.company.name}?`, 'All recovery versions, history, invoices, contacts, ledgers and settings are removed from this device. Download a backup first if you may need them. This cannot be undone.', 'Delete company'))) return; await eraseCurrent(); }}>Delete this company…</button></div>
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
  {#if encryptedFile}
    <div class="pv-back"></div>
    <form class="ask" onsubmit={e => {e.preventDefault(); void unlockBackup()}}>
      <label>Backup password<input type="password" autocomplete="current-password" required bind:value={password} /></label>
      <button type="button" onclick={() => {encryptedFile = undefined; password = ''}}>Cancel</button>
      <button disabled={busy}>Unlock backup</button>
    </form>
  {/if}
  {#if failed}
    <div class="save-error" role="alert">Changes not saved. {failed}
      {#if books}<button onclick={backup}>Download edits</button>{/if}
      <button onclick={() => location.reload()}>Reload saved data</button>
    </div>
  {/if}
  {#if ask}
    <div class="pv-back" role="presentation" onclick={() => answer(false)}></div>
    <div class="ask" role="alertdialog" aria-modal="true" aria-labelledby="ask-t" aria-describedby="ask-m">
      <h3 id="ask-t">{ask.title}</h3><p id="ask-m">{ask.message}</p>
      <div class="askb"><button onclick={() => answer(false)}>Cancel</button><button class={ask.danger ? 'dangerbtn' : 'primary'} use:focusOk onclick={() => answer(true)}>{ask.ok}</button></div>
    </div>
  {/if}
  {#if toast}<div class="toast" role="status">{toast}</div>{/if}
</div>

<style>
  .saving { position:fixed; inset:0; display:grid; place-items:center; z-index:99; background:color-mix(in srgb,var(--bg) 75%,transparent); }
  .acc .ask { max-height:calc(100dvh - 24px); overflow:auto; }
  .acc .toast { z-index:100; pointer-events:none; }
  .acc .setup { flex:none; }
  .audit { max-height: 40dvh; overflow:auto; overflow-wrap:anywhere; }
  .save-error { position:fixed; z-index:9999; inset:auto 8px 12px; padding:12px; background:var(--surface); color:var(--ink); border:2px solid var(--accent); }
  .acc summary { cursor:pointer; padding:12px 0; }
  @media(max-width:760px) { .acc input[type=password] {font-size:16px; min-width:0; width:100%} }

  .acc { --line: var(--border); display: flex; min-height: 0; flex: 1; overflow: auto; color: var(--ink); background: var(--bg); font-size: 13px; line-height: 1.5; position: relative; }
  .center { flex: 1; display: grid; place-items: center; }
  .spin { width: 28px; height: 28px; border-radius: 50%; border: 3px solid color-mix(in srgb, var(--accent) 25%, transparent); border-top-color: var(--accent); animation: sp .8s linear infinite; }
  @keyframes sp { to { transform: rotate(360deg); } }
  .muted { color: var(--muted); } .small { font-size: 12px; } .r { text-align: right; } .b { font-weight: 600; }
  .card { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; }
  .setup { margin: 40px auto; max-width: 460px; width: calc(100% - 32px); padding: 28px; display: grid; gap: 14px; align-self: flex-start; }
  .setup h1 { margin: 0; font-size: 20px; font-weight: 600; letter-spacing: -0.035em; } .setup p { margin: 0; }
  label { display: grid; gap: 5px; font-size: 12px; color: var(--ink-dim); }
  label.check { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--ink); }
  input, select, textarea { font: inherit; font-size: 13px; color: var(--ink); background: var(--bg); border: 1px solid var(--line); border-radius: var(--r-m, 8px); padding: 9px 10px; min-height: 40px; width: 100%; box-sizing: border-box; }
  input[type=checkbox] { width: 18px; min-height: 18px; }
  input:focus-visible, select:focus-visible, textarea:focus-visible, button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  button, .btn { font: inherit; font-size: 13px; font-weight: 600; color: var(--ink); background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-m, 8px); padding: 8px 14px; min-height: 38px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
  button:hover, .btn:hover { border-color: color-mix(in srgb, var(--accent) 45%, var(--line)); }
  button:disabled { opacity: .4; cursor: default; }
  .primary { background: var(--accent); color: var(--accent-ink, #fff); border-color: var(--accent); font-weight: 600; }
  .primary:hover { filter: brightness(1.06); border-color: var(--accent); }
  .big { min-height: 44px; font-size: 13px; }
  .danger { color: #d24b4b; }
  .link { background: none; border: 0; padding: 0; min-height: 0; color: var(--accent); font-weight: 600; }
  .x { width: 36px; padding: 0; font-size: 18px; }
  .quick { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 16px; }
  .rate { display: flex; gap: 6px; } .rate input { flex: 1; min-width: 0; } .rate button { flex: none; }
  pre.mail { white-space: pre-wrap; font: inherit; margin: 0; padding: 12px; background: var(--bg); border-radius: var(--r-m, 8px); }
  .kbtn { text-align: left; align-items: flex-start; flex-direction: column; justify-content: flex-start; min-height: 0; cursor: pointer; }
  .kbtn span { font-weight: 400; } .kpi input { min-height: 34px; padding: 4px 8px; } .kpi small { font-size: 12px; color: var(--muted); }
  .adj { padding: 14px; margin-bottom: 14px; } .list tr.done td { color: var(--muted); } .list td input[type=date] { width: 150px; }
  td.warn, span.warn { color: #d24b4b; font-weight: 600; }
  .compact .list td { padding-top: 5px; padding-bottom: 5px; } .compact .list th { padding-top: 7px; padding-bottom: 7px; } .compact .ib { width: 26px; height: 26px; min-height: 26px; }

  /* ── editor polish ── */
  .crumbs { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); margin: -4px 0 6px; } .crumbs .link { font-size: 12px; font-weight: 500; }
  .bar h2 { display: flex; align-items: center; gap: 10px; } .hpill { font-size: 11.5px; letter-spacing: 0; }
  .lines .line { align-items: start; } .lines .line > input, .lines .line > select { height: 40px; } .lines .line .amt, .lines .line .x { height: 40px; display: flex; align-items: center; justify-content: flex-end; }
  .line input[type=number], .totals input[type=number], .vl input[type=number], .alloc input[type=number] { text-align: right; font-variant-numeric: tabular-nums; }
  .foot2 { align-items: start; } dl.totals { align-self: start; column-gap: 0; } dl.totals dt { padding-right: 16px; }
  .totals dt.g, .totals dd.g { border-top: 1px solid var(--line); padding-top: 10px; margin-top: 2px; }
  .actions { align-items: center; } .actions .ib { width: 38px; height: 38px; min-height: 38px; }
  .ask { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 62; width: min(420px, calc(100vw - 32px)); background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 20px 20px 16px; box-shadow: 0 24px 60px rgba(0,0,0,.35); }
  .ask h3 { margin: 0 0 8px; font-size: 15px; } .ask p { margin: 0 0 18px; color: var(--ink-dim); line-height: 1.55; }
  .askb { display: flex; justify-content: flex-end; gap: 8px; } .dangerbtn { background: #d24b4b; border-color: #d24b4b; color: #fff; } .dangerbtn:hover { filter: brightness(1.06); border-color: #d24b4b; }
  .dlist { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .drow { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); }
  .drow.on { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
  .dname { flex: 1; min-width: 0; display: grid; gap: 2px; } .dname b { font-weight: 600; } .dname .muted { font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .drow .use { min-height: 30px; padding: 2px 12px; font-size: 12px; } .drow .tick { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 600; color: var(--accent); min-width: 64px; justify-content: flex-end; }
  @media (max-width: 860px) { .dlist { grid-template-columns: 1fr; } }
  /* Phones: lists with row actions become cards (number and status on top, details, then the actions);
     accounting reports keep their columns and scroll sideways inside their own box. */
  @media (max-width: 760px) {
    table.list:has(td.acts) thead { display: none; }
    table.list:has(td.acts), table.list:has(td.acts) tbody { display: block; border: 0; background: none; }
    table.list:has(td.acts) tr { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; padding: 12px 14px; margin-bottom: 8px; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; }
    table.list:has(td.acts) td { border: 0 !important; padding: 0 !important; white-space: normal; }
    table.list:has(td.acts) td:first-child { font-weight: 600; flex: 1 0 auto; }
    table.list:has(td.acts) td.r { margin-left: auto; font-weight: 600; }
    table.list:has(td.acts) td.acts { flex: 1 0 100%; width: auto; text-align: left; margin-top: 6px; padding-top: 8px !important; border-top: 1px solid var(--line) !important; }
    table.list:has(td.acts) td.acts .ibs { flex-wrap: wrap; justify-content: flex-start; } table.list:has(td.acts) .ib.ghost { display: none; }
    table.list:has(td.acts) td.acts .ib { width: 40px; height: 40px; }
    table.list:has(td.acts) td[data-label]::before { content: attr(data-label) ' '; color: var(--muted); font-weight: 400; font-size: 11.5px; }
    table.list:not(:has(td.acts)) { display: block; overflow-x: auto; }
    .filters { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; } .filters input { min-width: 180px; flex: 1 0 180px; } .filters button { flex: none; }
  }
  /* ── icon actions with tooltips ── */
  .ibs { display: inline-flex; gap: 2px; justify-content: flex-end; align-items: center; flex-wrap: nowrap; }
  .ib { position: relative; width: 30px; height: 30px; min-height: 30px; padding: 0; border-radius: 9px; color: var(--ink-dim, var(--muted)); flex: none; }
  .ib:hover { color: var(--ink); background: color-mix(in srgb, var(--accent) 10%, var(--surface)); border-color: color-mix(in srgb, var(--accent) 40%, var(--line)); }
  .ib.accent { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 45%, var(--line)); }
  .ib.danger { color: #d24b4b; } .ib.danger:hover { background: color-mix(in srgb, #d24b4b 12%, var(--surface)); border-color: color-mix(in srgb, #d24b4b 45%, var(--line)); }
  [data-tip]::after { content: attr(data-tip); position: absolute; bottom: calc(100% + 7px); left: 50%; transform: translate(-50%, 3px); white-space: nowrap; pointer-events: none; opacity: 0;
    background: var(--ink); color: var(--bg); font-size: 12px; font-weight: 500; line-height: 1; padding: 6px 8px; border-radius: var(--r-m, 6px); transition: opacity .12s, transform .12s; z-index: 60; box-shadow: 0 4px 14px rgba(0,0,0,.25); }
  [data-tip]:hover::after, [data-tip]:focus-visible::after { opacity: 1; transform: translate(-50%, 0); }
  .ibs [data-tip]:last-child::after { left: auto; right: 0; transform: translate(0, 3px); } .ibs [data-tip]:last-child:hover::after { transform: none; }
  .actsep { width: 1px; align-self: stretch; background: var(--line); margin: 4px 4px; }
  .list td.acts { width: 1%; white-space: nowrap; text-align: right; padding-top: 6px; padding-bottom: 6px; }
  .ib.ghost { display: inline-block; border: 0; background: none; visibility: hidden; }
  /* one line per row: numbers, dates, money and badges never wrap; names take the remaining width */
  .list td, .list th { white-space: nowrap; } .list td.wrap, .list td.muted { white-space: normal; }
  .pill { white-space: nowrap; }
  .list td, .list th { vertical-align: middle; }
  /* ── left panel ── */
  .anav { --navw: 248px; width: var(--navw); flex: none; position: sticky; top: 0; align-self: flex-start; height: 100%; display: flex; flex-direction: column; gap: 10px; padding: 14px 12px 10px; box-sizing: border-box;
    background: linear-gradient(180deg, color-mix(in srgb, var(--accent) 5%, var(--surface)), var(--surface) 40%); border-right: 1px solid var(--line); transition: width .18s ease; z-index: 5; }
  .anav.rail { --navw: 76px; padding: 14px 0 10px; align-items: center; }
  .rail .cosw, .rail .createw, .rail .navfoot { display: flex; flex-direction: column; align-items: center; }
  .rail .navlist { overflow-x: hidden; margin: 0; padding: 0 0 4px; align-items: center; scrollbar-width: none; }
  .rail .navlist::-webkit-scrollbar { display: none; }
  .rail .ngsep { width: 32px; margin: 8px auto; }
  .rail .navfoot { width: 52px; }
  .railtip { position: fixed; z-index: 80; transform: translateY(-50%); pointer-events: none; white-space: nowrap; background: var(--ink); color: var(--bg); font-size: 12px; font-weight: 500; padding: 6px 9px; border-radius: var(--r-m, 6px); box-shadow: 0 6px 18px rgba(0,0,0,.28); }
  .railtip::before { content: ''; position: absolute; left: -4px; top: 50%; width: 8px; height: 8px; background: inherit; transform: translateY(-50%) rotate(45deg); border-radius: 1px; }
  .anav .ic { flex: none; }
  .anav button { font: inherit; color: var(--ink); background: none; border: 0; border-radius: 9px; cursor: pointer; display: flex; align-items: center; gap: 10px; min-height: 0; padding: 0; }
  .anav button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  .cosw, .createw, .gsearch { position: relative; width: 100%; }
  .cocard { width: 100%; padding: 8px !important; border: 1px solid var(--line) !important; background: var(--bg) !important; text-align: left; box-shadow: 0 1px 0 rgba(0,0,0,.04); }
  .cocard:hover { border-color: color-mix(in srgb, var(--accent) 40%, var(--line)) !important; }
  .rail .cocard { padding: 4px !important; justify-content: center; border: 0 !important; background: none !important; box-shadow: none; }
  .avatar { width: 34px; height: 34px; flex: none; border-radius: 9px; display: grid; place-items: center; font-weight: 700; font-size: 13px; letter-spacing: .02em; color: var(--accent-ink, #fff); background: linear-gradient(135deg, var(--accent), color-mix(in srgb, var(--accent) 55%, #000)); overflow: hidden; }
  .avatar img { width: 100%; height: 100%; object-fit: contain; background: #fff; } .avatar.sm { width: 28px; height: 28px; font-size: 11.5px; border-radius: var(--r-m, 8px); }
  .coname { flex: 1; min-width: 0; display: grid; line-height: 1.25; } .coname b { font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .coname small { font-size: 11.5px; color: var(--muted); }
  .chev { color: var(--muted); display: inline-flex; transition: transform .15s; } .chev.shut { transform: rotate(-90deg); }
  .create { width: 100%; justify-content: center; padding: 9px 12px !important; background: var(--accent) !important; color: var(--accent-ink, #fff) !important; font-weight: 600; box-shadow: 0 4px 14px color-mix(in srgb, var(--accent) 30%, transparent); }
  .create:hover { filter: brightness(1.06); } .create .chev { color: inherit; margin-left: auto; } .create > span:not(.chev) { flex: 1; text-align: left; }
  .rail .create { width: 44px; height: 44px; padding: 0 !important; justify-content: center; margin: 0 auto; }
  .rail .cocard { width: 44px; height: 44px; margin: 0 auto; }
  .pop { position: absolute; left: 0; top: calc(100% + 6px); z-index: 40; width: max(100%, 236px); background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 6px; display: grid; gap: 1px; box-shadow: 0 16px 40px rgba(0,0,0,.28); }
  .rail .pop { left: calc(100% + 8px); top: 0; }
  .newmenu { width: 420px; grid-template-columns: 1fr 1fr; gap: 4px 8px; padding: 8px; }
  .newmenu .ncol.wide { grid-column: 1 / -1; border-top: 1px solid var(--line); padding-top: 4px; }
  .newmenu .ncol.wide .nitems { display: grid; grid-template-columns: 1fr 1fr; column-gap: 8px; }
  .newmenu .nitems { display: grid; gap: 1px; }
  .nic { width: 28px; height: 28px; flex: none; border-radius: var(--r-m, 8px); display: grid; place-items: center; background: color-mix(in srgb, var(--accent) 12%, transparent); color: var(--accent); }
  .pop button { justify-content: flex-start !important; padding: 6px 8px !important; font-size: 13px; text-align: left; white-space: nowrap; width: 100%; } .pop button:hover { background: color-mix(in srgb, var(--accent) 10%, transparent); }
  .pop button.on { background: color-mix(in srgb, var(--accent) 12%, transparent); } .pophead { font-size: 11px; text-transform: uppercase; letter-spacing: .07em; color: var(--muted); padding: 6px 9px 4px; font-weight: 600; }
  .popsep { height: 1px; background: var(--line); margin: 4px 2px; } .tickmark { color: var(--accent); font-weight: 700; margin-left: auto; }
  .gsearch .ic { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--muted); pointer-events: none; }
  .gsearch input { min-height: 36px; padding: 6px 10px 6px 32px; font-size: 13px; border-radius: 9px; background: var(--bg); }
  .ghits { position: absolute; left: 0; width: 340px; max-width: 80vw; top: calc(100% + 6px); z-index: 40; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 6px; max-height: 60vh; overflow-y: auto; box-shadow: 0 16px 40px rgba(0,0,0,.3); }
  .ghits button { width: 100%; display: grid !important; grid-template-columns: auto 1fr; gap: 0 8px !important; text-align: left; padding: 7px 8px !important; }
  .ghits button:hover { background: color-mix(in srgb, var(--accent) 10%, transparent); }
  .ghits .gk { grid-row: span 2; font-size: 11px; color: var(--accent); font-weight: 600; min-width: 74px; } .ghits b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .navlist { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 1px; margin: 0 -4px; padding: 0 4px; scrollbar-width: thin; width: 100%; }
  .ng { justify-content: space-between; padding: 12px 8px 5px !important; font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted) !important; font-weight: 600; }
  .ng:hover { color: var(--ink) !important; } .ngsep { height: 1px; background: var(--line); margin: 8px 6px; }
  .item { position: relative; width: 100%; padding: 7px 9px !important; font-size: 13px; color: color-mix(in srgb, var(--ink) 82%, transparent) !important; }
  .item .ic { color: var(--muted); transition: color .12s; } .item .lbl { flex: 1; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .item:hover { background: color-mix(in srgb, var(--accent) 8%, transparent) !important; color: var(--ink) !important; } .item:hover .ic { color: var(--accent); }
  .railbtn:hover .ic, .cocard:hover .chev, .ng:hover .chev { color: var(--accent); }
  .item.on { background: color-mix(in srgb, var(--accent) 15%, transparent) !important; color: var(--ink) !important; font-weight: 600; }
  .item.on .ic { color: var(--accent); } .item.on::before { content: ''; position: absolute; left: -4px; top: 7px; bottom: 7px; width: 3px; border-radius: var(--r-s, 3px); background: var(--accent); }
  .rail .item { justify-content: center; width: 44px; height: 40px; flex: none; padding: 0 !important; margin: 0 auto; }
  .rail .item.on::before { left: -12px; }
  .badge { font-size: 11px; font-weight: 600; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 99px; display: inline-grid; place-items: center; box-sizing: border-box; background: color-mix(in srgb, var(--muted) 20%, transparent); color: var(--ink); }
  .badge.red { background: #d24b4b; color: #fff; } .badge.amber { background: color-mix(in srgb, #e0a84e 30%, transparent); color: #b7791f; }
  .badge.dot { position: absolute; top: 6px; right: 6px; min-width: 8px; width: 8px; height: 8px; padding: 0; }
  .navfoot { border-top: 1px solid var(--line); padding-top: 8px; display: grid; gap: 4px; width: 100%; }
  .saved { display: flex; align-items: center; gap: 7px; font-size: 11.5px; color: var(--muted); padding: 2px 9px; } .saved .link { margin-left: auto; font-size: 11.5px; }
  .dotok { width: 7px; height: 7px; border-radius: 50%; background: #2fa36b; box-shadow: 0 0 0 3px color-mix(in srgb, #2fa36b 20%, transparent); }
  .railbtn { justify-content: flex-start !important; padding: 6px 9px !important; font-size: 12px; color: var(--muted) !important; } .railbtn:hover { color: var(--ink) !important; background: color-mix(in srgb, var(--accent) 8%, transparent) !important; }
  .rail .railbtn { justify-content: center !important; width: 44px; height: 34px; padding: 0 !important; margin: 0 auto; }
  .mtop, .scrim { display: none; }
  .main { flex: 1; min-width: 0; padding: 20px 26px 60px; overflow-x: auto; }
  .bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 16px; }
  .bar h2 { margin: 0; font-size: 20px; font-weight: 600; letter-spacing: -0.035em; line-height: 1.3; } h3 { margin: 24px 0 10px; font-size: 14px; font-weight: 600; letter-spacing: -0.01em; }
  .kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
  @media (max-width: 1100px) { .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .kpi span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .kpi { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; display: grid; gap: 4px; }
  .kpi span { color: var(--muted); font-size: 12px; } .kpi b { font-size: 20px; font-weight: 600; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; } .kpi.alert b { color: #d24b4b; }
  table.list { width: 100%; border-collapse: separate; border-spacing: 0; background: var(--surface); border: 1px solid var(--line); border-radius: 10px; font-variant-numeric: tabular-nums; margin-bottom: 10px; }
  .list th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); padding: 10px 10px; border-bottom: 1px solid var(--line); font-weight: 600; }
  .list th.r { text-align: right; } .list td { padding: 9px 10px; border-bottom: 1px solid var(--line); }
  .list tbody tr:last-child td { border-bottom: 0; } .list tbody tr[onclick], .list tbody tr:hover { cursor: default; }
  .list tbody tr:hover td { background: color-mix(in srgb, var(--accent) 5%, transparent); }
  .list tfoot td { font-weight: 600; border-top: 1px solid var(--line); border-bottom: 0; }
  .list td input { min-height: 34px; padding: 6px 8px; } .list .acts { text-align: right; white-space: nowrap; }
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
  .totals .g { font-size: 16px; font-weight: 600; color: var(--ink); border-top: 1px solid var(--line); padding-top: 10px; }
  .warn { margin: 0; color: #c98a1f; font-size: 13px; }
  .actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 20px; }
  .alloc { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--line); } .alloc input { width: 140px; }
  .tabs { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 16px; } .tabs button.on { background: color-mix(in srgb, var(--accent) 14%, transparent); color: var(--accent); border-color: var(--accent); font-weight: 600; }
  .period { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; } .period input { width: 160px; }
  .filters { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; } .filters input { max-width: 340px; }
  .filters button.on { background: color-mix(in srgb, var(--accent) 14%, transparent); color: var(--accent); border-color: var(--accent); font-weight: 600; }
  .bar .acts { display: flex; gap: 6px; flex-wrap: wrap; }
  .vlines { margin: 16px 0; display: grid; gap: 8px; } .vh, .vl { display: grid; grid-template-columns: minmax(220px, 1fr) 150px 150px 36px; gap: 8px; align-items: center; }
  .vh { font-size: 11.5px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); } .vl input { text-align: right; } .vl.tot { font-weight: 600; border-top: 1px solid var(--line); padding-top: 8px; } .vlines > button { justify-self: start; }
  .list tr.grp td { font-weight: 600; background: color-mix(in srgb, var(--accent) 4%, transparent); } .list td.indent { padding-left: 28px; }
  @media (max-width: 860px) { .vh { display: none; } .vl { grid-template-columns: 1fr 1fr 36px; } .vl select { grid-column: 1 / -1; } }
  .twocol { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; align-items: start; }
  .big-total { font-size: 14px; } .big-total b { font-size: 20px; font-weight: 600; letter-spacing: -0.03em; margin-left: 8px; }
  .logo-row { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; } .logo-row img { max-width: 160px; max-height: 64px; object-fit: contain; background: #fff; border-radius: var(--r-m, 8px); padding: 6px; border: 1px solid var(--line); }
  .logo-ph { width: 120px; height: 56px; border: 1px dashed var(--line); border-radius: var(--r-m, 8px); display: grid; place-items: center; color: var(--muted); }
  .designs { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 14px; }
  .design { display: grid; gap: 6px; align-content: start; }
  .thumb { padding: 0; aspect-ratio: 210 / 297; width: 100%; background: #fff; border-radius: var(--r-m, 8px); overflow: hidden; display: grid; place-items: center; box-shadow: 0 2px 10px rgba(0,0,0,.18); }
  .thumb img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform .15s; } .thumb:hover img { transform: scale(1.02); }
  .design.on .thumb { outline: 3px solid var(--accent); outline-offset: 2px; }
  .dmeta { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .dmeta .use { min-height: 30px; padding: 2px 12px; font-size: 12px; } .tick { font-size: 12px; font-weight: 600; color: var(--accent); }
  .pv-back { position: fixed; inset: 0; background: rgba(0,0,0,.55); z-index: 60; }
  .pv { position: fixed; inset: 3vh 3vw; z-index: 61; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 20px 60px rgba(0,0,0,.4); }
  .pv header { display: flex; align-items: center; gap: 12px; padding: 10px 12px 10px 18px; border-bottom: 1px solid var(--line); flex-wrap: wrap; } .pv .grow { flex: 1; }
  .pv-body { flex: 1; min-height: 0; display: grid; grid-template-columns: 1fr 150px; }
  .pv-page { overflow: auto; padding: 20px; display: flex; justify-content: center; align-items: flex-start; position: relative; background: color-mix(in srgb, var(--bg) 70%, #000); }
  .pv-page img { width: min(100%, 760px); height: auto; background: #fff; box-shadow: 0 6px 24px rgba(0,0,0,.3); border-radius: var(--r-s, 3px); transition: opacity .15s; } .pv-page img.dim { opacity: .45; }
  .pv-spin { position: absolute; top: 40%; left: 50%; margin-left: -14px; }
  .pv-list { overflow-y: auto; border-left: 1px solid var(--line); padding: 10px; display: grid; gap: 10px; align-content: start; }
  .pv-list button { flex-direction: column; padding: 6px; gap: 4px; font-size: 12px; } .pv-list img { width: 100%; border-radius: var(--r-s, 3px); background: #fff; }
  .pv-list button.on { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); color: var(--accent); font-weight: 600; }
  @media (max-width: 860px) { .pv { inset: 0; border-radius: 0; } .pv-body { grid-template-columns: 1fr; grid-template-rows: 1fr auto; } .pv-list { grid-auto-flow: column; grid-auto-columns: 92px; overflow-x: auto; border-left: 0; border-top: 1px solid var(--line); } .pv-page { padding: 10px; } }
  .toast { position: fixed; left: 50%; bottom: 60px; transform: translateX(-50%); background: var(--ink); color: var(--bg); padding: 10px 16px; border-radius: 10px; font-size: 13px; z-index: 50; max-width: calc(100% - 32px); }
  @media (max-width: 860px) {
    .acc { flex-direction: column; }
    .mtop { flex:none; display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-bottom: 1px solid var(--line); background: var(--surface); position: sticky; top: 0; z-index: 6; }
    .mtop b { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .mbtn { width: 44px; height: 44px; padding: 0; border-radius: 10px; }
    .scrim { display: block; position: fixed; inset: 0; background: rgba(0,0,0,.45); z-index: 49; }
    .anav, .anav.rail { --navw: min(300px, 86vw); position: fixed; left: 0; top: 0; bottom: 0; height: auto; z-index: 50; transform: translateX(-105%); transition: transform .2s ease; align-items: stretch; padding: 14px 12px; box-shadow: 0 0 40px rgba(0,0,0,.35); }
    .anav.open { transform: none; } .railbtn { display: none !important; }
    .anav .item { min-height: 44px; font-size: 14px; } .rail .item { width: 100%; justify-content: flex-start; padding: 7px 9px !important; }
    .main { padding: 16px; min-height:0; overflow-y:auto; } .grid3, .grid2, .foot2, .twocol { grid-template-columns: 1fr; }
    .lh { display: none; } .line { grid-template-columns: 1fr 1fr; background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 10px; } .line .desc { grid-column: 1 / -1; }
    input, select, textarea { font-size: 16px; min-height: 44px; } button, .btn { min-height: 44px; }
  }
</style>
