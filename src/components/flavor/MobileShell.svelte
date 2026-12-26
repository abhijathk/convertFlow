<script lang="ts">
  import './phone-views.css';
  import PhoneCalc from './PhoneCalc.svelte';
  import HtmlOut from './HtmlOut.svelte';
  import Keypad from './Keypad.svelte';
  import { keyboardFor, type Keyboard } from '../../lib/toolkit/field-rules';
  import { TOOL_BRIEF, TOOL_NAME, modeBrief } from '../../lib/flavor-briefs';
  import { setPref, getPref } from '../../lib/app-prefs';
  import { nativeCopySecret } from '../../lib/android-native';
  import { readAppSettings, unitPair, numberFormat, inchFraction, applyAppDefaults, tidyValue, secretResult, secretInput, type AppSettings } from '../../lib/app-settings';
  // Section app shell. Markup, classes, spacing and colours follow ~/Downloads/preview.html (ConvertFlow mobile UI kit).
  import { onMount, tick, untrack } from 'svelte';
  import { TOOL_META, getMeta as metaOf, searchMeta } from '../../lib/toolkit/meta';
  import { loadToolDef } from '../../lib/toolkit/loader';
  import type { ToolDef, ToolOpts, ToolOption, ToolOutput } from '../../lib/toolkit/types';
  import { defaultOpts, runTool, runFileTool, outOfRange, emptyNumber, rangeProblem } from '../../lib/toolkit/run';
  import { FLAVOR, FLAVOR_NAME, APP_VERSION, BRAND, HIDDEN_TOOLS, HIDDEN_MODES, ONLINE_MODES } from '../../lib/flavor';
  import type { Component } from 'svelte';
  import { saveFile } from '../../lib/save-file';
  import { COUNTRY_CHOICES, getCountry, initRegion, setRegion, localise } from '../../lib/toolkit/countries';
  import { CATEGORY_LABELS } from '../../lib/toolkit/types';
  import { SECTIONS } from '../../lib/toolkit/sections';
  // Hero banners live in src/assets/flavor/<section>/hero.png and hero-dark.png (centred cover crop).
  const BANNERS = import.meta.glob('../../assets/flavor/*/hero*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
  const LOGOS = import.meta.glob('../../assets/flavor/*/logo.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
  const logo = LOGOS[`../../assets/flavor/${FLAVOR}/logo.png`];
  const banner = (dark: boolean) => BANNERS[`../../assets/flavor/${FLAVOR}/hero${dark ? '-dark' : ''}.png`];
  import { UNIT_PARTS } from '../../lib/toolkit/defs/units';
  import { makeCard } from './share-card';
  import { convert, fmtNum, unitLabel, toBase, type Quantity, type Unit } from '../../lib/toolkit/units-core';
  import { pro } from '../../lib/pro/state.svelte';
  import { PRO_DEFAULTS, proNumber, type ProSettings, type Sig } from '../../lib/pro/format';
  import { sourceFor, checkedText, APP_DATA, APP_EXTRAS } from '../../lib/pro/sources';

  // Icon paths are the kit's own.
  const P: Record<string, string> = {
    search: 'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
    // securityFlow
    key: 'M12 8.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0M10.8 11.6 20.5 21.3M17.5 18.3l2.2-2.2M15 15.8l2-2',
    token: 'M8 4C6 4 5 5 5 7v2l-2 3 2 3v2c0 2 1 3 3 3M16 4c2 0 3 1 3 3v2l2 3-2 3v2c0 2-1 3-3 3M12 9v6M9.4 10.5l5.2 3M14.6 10.5l-5.2 3',
    otp: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2M10.5 18.5h3M9 9.5h.01M12 9.5h.01M15 9.5h.01M9 13h.01M12 13h.01M15 13h.01',
    hash: 'M9.5 3.5 7.5 20.5M16.5 3.5l-2 17M4.5 9h16M3.5 15h16',
    filelock: 'M13 3H6v18h5M13 3l5 5v2.5M13 3v5h5M13 15.5h8V21h-8zM15 15.5v-2a2 2 0 0 1 4 0v2',
    terminal: 'M3 5h18v14H3zM7 10l3 2.2L7 14.4M12.5 15h4.5',
    cipher: 'M3 17.5 6.5 6.5l3.5 11M4.4 13.5h4.2M14 6.5h6.5l-6.5 11h6.5',
    shield: 'M12 3 19 6v5.2c0 4.8-3 8.4-7 9.8-4-1.4-7-5-7-9.8V6zM9 12.2l2.2 2.2 4-4.2',
    mail: 'M3 6h18v12H3zM3.5 6.5 12 13l8.5-6.5',
    arrow: 'M4 12h16m-6-6 6 6-6 6',
    back: 'M20 12H4m6-6-6 6 6 6',
    chev: 'm9 5 7 7-7 7',
    up: 'M6 18 18 6M7 6h11v11',
    ruler: 'M3 16 16 3l5 5L8 21Zm4-4 3 3m0-6 2 2m1-5 3 3',
    weight: 'M5 8h14l2 13H3ZM15 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    home: 'M3 10 12 3l9 7v10H15v-7H9v7H3Z',
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2',
    bookmark: 'M6 3h12v18l-6-4-6 4Z',
    star: 'm12 3 2.8 5.8 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.7l6.2-.9Z',
    swap: 'M7 20V4L3 8m4-4 4 4m6-4v16l-4-4m4 4 4-4',
    copy: 'M8 8h12v13H8zM4 16V3h12',
    share: 'M12 15V3m-4 4 4-4 4 4M5 10H3v11h18V10h-2',
    check: 'm4 12 5 5L20 6',
    flow: 'M4 8h15l-4-4M20 16H5l4 4M4 8v3m16 5v-3',
    gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z',
    shoe: 'M3 17v-4l4-1 3-4 3 3 5 2a3 3 0 0 1 3 3v1ZM10 13l-1 2',
    ring: 'M12 21a6 6 0 1 0 0-12 6 6 0 0 0 0 12ZM9 6l1.5-3h3L15 6l-3 3Z',
    file: 'M6 3h8l5 5v13H5V3h1Zm8 0v6h5M9 13h6m-6 4h4',
    sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5 M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
    moon: 'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z',
    close: 'M6 6l12 12M6 18 18 6',
    // One icon per tool, drawn to match the kit (24 grid, 1.75 outline, round caps); ruler and weight are the kit's own.
    shirt: 'M8 3 3 6l2.5 4L8 9v12h8V9l2.5 1L21 6l-5-3q-1 2-4 2T8 3Z',
    thermo: 'M10 14.5V5a2 2 0 1 1 4 0v9.5a4 4 0 1 1-4 0ZM12 9v8',
    gauge: 'M4 18a9 9 0 1 1 16 0M12 18l4-6M12 4v2M5.6 7.6l1.4 1.4M18.4 7.6 17 9',
    bolt: 'M13 3 5 14h6l-1 7 8-11h-6Z',
    database: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Zm0 0v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
    plug: 'M9 3v5m6-5v5M6 8h12v3a6 6 0 0 1-12 0V8ZM12 17v4',
    magnet: 'M5 4h5v8a2 2 0 0 0 4 0V4h5v8a7 7 0 0 1-14 0V4ZM5 8h5m4 0h5',
    drop: 'M12 3s6 6.5 6 11a6 6 0 1 1-12 0c0-4.5 6-11 6-11Z',
    sound: 'M4 9h4l5-4v14l-5-4H4ZM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
    chef: 'M7 14a4 4 0 0 1-.5-7.9A5 5 0 0 1 16 4a4 4 0 0 1 1 7.9V20H7v-6ZM7 16h10',
    house: 'M3 11 12 4l9 7M5 9.5V20h5v-5h4v5h5V9.5',
    car: 'M4 17h16v-4.5L18 7H6l-2 5.5V17ZM4 12.5h16M7 17v2.5m10-2.5v2.5M7.5 14.8h.01M16.5 14.8h.01',
    trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
    sprout: 'M12 21v-9M12 12c0-4-3-7-8-7 0 4 3 7 8 7Zm0 0c0-3 3-6 8-6 0 3-3 6-8 6Z',
    receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2ZM9.5 9h.01M14.5 14h.01M15 8.5l-6 6',
    card: 'M3 6h18v12H3ZM3 10h18M7 15h4',
    wallet: 'M4 7h15a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4V7Zm0 0 11-3v3M16.5 13.5h.01',
    bars: 'M4 20h16M7 20v-6M12 20V8M17 20v-9',
    megaphone: 'M3 10v4h3l7 4V6l-7 4ZM6 14l1 5h3l-1-4M17 9a4 4 0 0 1 0 6',
    briefcase: 'M3 8h18v11H3ZM9 8V5h6v3M3 13h18',
    rss: 'M5 19h.01M5 12a7 7 0 0 1 7 7M5 5a14 14 0 0 1 14 14',
    flask: 'M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7 15h10',
    atom: 'M12 12h.01M12 3c4 0 7 4 7 9s-3 9-7 9-7-4-7-9 3-9 7-9ZM4.2 7.5c2-3.5 7-3.5 11.3-1s6.6 7 4.6 10.5-7 3.5-11.3 1-6.6-7-4.6-10.5Z',
    table: 'M3 4h4v4H3zM17 4h4v4h-4zM3 10h18v10H3zM9 10v10m6-10v10M3 15h18',
    book: 'M4 4h11a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3V4Zm0 13a3 3 0 0 1 3-3h11',
    beaker: 'M5 3h14M6 3v15a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V3M6 12h12',
    tube: 'M9 3h6M10 3v14a2 2 0 0 0 4 0V3M10 11h4',
    hexagon: 'M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9Z',
    chip: 'M8 6h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2ZM10 10h4v4h-4ZM9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3',
    sine: 'M2 12h3c1.5-6 3.5-6 5 0s3.5 6 5 0 2.5-4 4-4M19 12h3',
    resistor: 'M2 12h4l1.5-4 3 8 3-8 3 8 1.5-4h4',
    battery: 'M4 7h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1ZM21 10v4M7 10v4M10 10v4',
    antenna: 'M12 10v11M9 21h6M8.5 6.5a5 5 0 0 0 0 7M15.5 6.5a5 5 0 0 1 0 7M5.6 3.6a9 9 0 0 0 0 12.8M18.4 3.6a9 9 0 0 1 0 12.8M12 10a.5.5 0 1 0 0-1 .5.5 0 0 0 0 1Z',
    monitor: 'M4 4h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM9 20h6M12 16v4',
    pins: 'M6 3h12v18H6ZM6 7H3M6 11H3M6 15H3M18 7h3M18 11h3M18 15h3M10 7h4',
    bus: 'M3 8h18M3 16h18M7 8v8M12 8v8M17 8v8',
    molecule: 'M8 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM21 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM14.5 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM8 8h8M7 10l4 5.8M17 10l-4 5.8',
    play: 'M8 5v14l11-7Z',
    timer: 'M10 2h4M12 14l3-3M20 14a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
    note: 'M5 3h10l4 4v14H5ZM9 9h6M9 13h6M9 17h4',
    spectrum: 'M3 20h18M4 20c2-14 3-14 5 0M9 20c2-9 3-9 5 0M14 20c2-12 3-12 5 0',
    bands: 'M7 3v18M17 3v18M5 7h4M15 10h4M5 14h4M15 16h4',
    download: 'M12 4v11m-5-5 5 5 5-5M5 20h14',
  };
  // every icon chip takes the app's own tint and accent; tools tell apart by their icons, not by a rotating rainbow
  const tint = (_i: number) => 'brand';

  type View =
    | { k: 'home' | 'tools' | 'saved' | 'history' | 'settings' }
    | { k: 'tool'; id: string }
    | { k: 'conv'; tool: string; qty: string }
    | { k: 'mode'; tool: string; mode: string };
  // y: how far the screen was scrolled when the person went one screen deeper, so Back returns to the same place
  type Step = View & { y?: number };
  type Tab = 'home' | 'tools' | 'saved' | 'history' | 'settings';
  const NAV: { id: Tab; label: string; icon: string }[] = [
    { id: 'home', label: 'Home', icon: 'home' }, { id: 'tools', label: 'Tools', icon: 'grid' },
    { id: 'saved', label: 'Saved', icon: 'bookmark' }, { id: 'history', label: 'History', icon: 'clock' }, { id: 'settings', label: 'Settings', icon: 'gear' },
  ];

  // A tool's name in the apps: the site's name, or a shorter one where the site's is too long for a phone (TOOL_NAME)
  const getMeta = (id: string) => { const m = metaOf(id); return m && TOOL_NAME[id] ? { ...m, name: TOOL_NAME[id] } : m; };
  const metas = TOOL_META.filter(t => (!FLAVOR || t.category === FLAVOR) && !HIDDEN_TOOLS.includes(t.id)).map(t => (TOOL_NAME[t.id] ? { ...t, name: TOOL_NAME[t.id] } : t));
  const partsOf = (id: string) => UNIT_PARTS[id];
  const qtyOf = (toolId: string, qid: string): Quantity | undefined => partsOf(toolId)?.flatMap(g => g[1]).find(q => q.id === qid);
  const toolOfQty = (qid: string) => metas.find(m => partsOf(m.id)?.some(g => g[1].some(q => q.id === qid)));
  // Tools that are not unit tables (clothing sizes) load their own definition and list their modes instead.
  let loaded = $state<Record<string, ToolDef>>({});
  const modeGroups = (id: string) => { const g = new Map<string, { value: string; label: string }[]>(); for (const m of loaded[id]?.modes ?? []) if (!HIDDEN_MODES[id]?.includes(m.value)) g.set(m.group ?? '', [...(g.get(m.group ?? '') ?? []), m]); return [...g]; };
  // Short line under a tool: its group names.
  const brief = (id: string) => TOOL_BRIEF[id] ?? (partsOf(id)?.map(g => g[0]).join(', ') || modeGroups(id).map(g => g[0]).filter(Boolean).join(', ') || (getMeta(id)?.description.split(/[.;(]/)[0].trim() ?? ''));
  const TOOL_ICON: Record<string, string> = {
    'size-converter': 'shirt', 'convert-length-area-volume': 'ruler', 'convert-mass-density': 'weight', 'convert-temperature-heat': 'thermo',
    'convert-time-speed-angle': 'gauge', 'convert-force-pressure-energy': 'bolt', 'convert-data-prefixes': 'database', 'convert-electricity': 'plug',
    'convert-magnetism-radiation': 'magnet', 'convert-flow-viscosity': 'drop', 'convert-light-sound': 'sound', 'convert-cooking': 'chef',
    'home-finance': 'house', 'auto-finance': 'car', 'finance-calculators': 'trend', 'retirement-calculators': 'sprout', 'tax-calculators': 'receipt',
    'debt-calculators': 'card', 'money-tools': 'wallet', 'business-calculators': 'bars', 'ad-metrics': 'megaphone', 'work-pay-calculators': 'briefcase',
    'document-generator': 'file', 'podcast-feed-and-invoice': 'rss',
    'periodic-table': 'table', 'formula-directory': 'book', 'stoichiometry-tools': 'flask', 'solutions-lab': 'beaker', 'acids-titration': 'tube',
    'physical-chemistry': 'thermo', 'atoms-ions-complexes': 'atom', 'analysis-spectroscopy': 'spectrum', 'organic-lab': 'hexagon', 'molecule-studio': 'molecule',
    'mechanism-animator': 'play', 'plot-studio': 'trend', 'lab-timer': 'timer', 'lab-notebook': 'note', 'chromatography-lab': 'bands',
    'digital-embedded': 'chip', 'circuit-design': 'sine', 'components-wiring': 'resistor', 'power-batteries': 'battery', 'rf-signals': 'antenna',
    'pc-hardware': 'monitor', 'hardware-reference': 'pins', 'bus-protocol-simulators': 'bus',
    'password-generator': 'key', 'password-strength': 'gauge', 'token-generator': 'token', 'totp-generator': 'otp', 'file-hash': 'hash',
    'file-encryption': 'filelock', 'key-pair-generator': 'terminal', 'classic-ciphers': 'cipher', 'security-analysis': 'shield', 'pgp-tools': 'mail',
  };
  const iconOf = (id: string) => TOOL_ICON[id] ?? 'ruler';
  // Interactive tool screens a section app can show. Listed one by one (not customViews.ts) so each app's bundle keeps only its own.
  const CUSTOM_VIEWS: Record<string, () => Promise<{ default: Component<any> }>> = {
    document: () => import('../toolkit/custom/DocumentView.svelte'),
    periodictable: () => import('../toolkit/custom/PeriodicTableView.svelte'),
    formuladirectory: () => import('../toolkit/custom/FormulaDirectory.svelte'),
    molstudio: () => import('../toolkit/custom/MoleculeStudioView.svelte'),
    mechanism: () => import('../toolkit/custom/MechanismView.svelte'),
    plotstudio: () => import('../toolkit/custom/PlotStudioView.svelte'),
    labtimer: () => import('../toolkit/custom/LabTimerView.svelte'),
    labnotebook: () => import('../toolkit/custom/LabNotebookView.svelte'),
  };
  const MODE_ICON: Record<string, string> = { shoes: 'shoe', womens: 'shirt', mens: 'shirt', rings: 'ring', paper: 'file' };
  const modeIcon = (tool: string, mode: string) => MODE_ICON[mode] ?? iconOf(tool);
  const count = (q: Quantity) => `${q.units.length} units`;

  // The screens open in the current bottom-nav tab; the first is always the tab itself.
  let trail = $state<Step[]>([{ k: 'home' }]);
  const view = $derived(trail[trail.length - 1]);
  const tab = $derived<Tab>(['home', 'tools', 'saved', 'history', 'settings'].includes(view.k) ? (view.k as Tab) : trail.find(v => ['home', 'tools', 'saved', 'history', 'settings'].includes(v.k))?.k as Tab ?? 'home');
  let q = $state('');
  let dark = $state(true);
  let toast = $state('');
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  let scroller: HTMLDivElement | undefined = $state();

  // Persisted lists (ids only, plus saved conversions).
  let favs = $state<string[]>([]), recent = $state<string[]>([]), saved = $state<{ text: string; qid: string; name: string; at: number }[]>([]);
  const KEY = 'cf:flavor-' + (FLAVOR ?? 'all');
  const load = (k: string, d: unknown) => { try { return JSON.parse(localStorage.getItem(`${KEY}:${k}`) || 'null') ?? d; } catch { return d; } };
  const store = (k: string, v: unknown) => { try { localStorage.setItem(`${KEY}:${k}`, JSON.stringify(v)); } catch { /* storage unavailable */ } };

  // Android bridge (see scripts/apply-android-native.mjs); every call is optional so the page also runs in a browser.
  type Bridge = { setDark?: (d: boolean) => void; insets?: () => string; share?: (t: string) => void; shareImage?: (b64: string, t: string) => void; haptic?: () => void };
  const bridge = () => (window as unknown as { AndroidBars?: Bridge }).AndroidBars;
  let haptics = $state(true), hasHaptics = $state(false);
  // ── keypad: number, hex and measurement boxes get the app's own keypad with only the keys they take ──
  let useKeypad = $state(true);
  let kp = $state<{ el: HTMLInputElement; kb: Keyboard; next: boolean } | null>(null);
  let resEl: HTMLDivElement | undefined = $state();
  let resBelow = $state(false);
  const entries = () => [...(scroller?.querySelectorAll<HTMLInputElement>('input.entry, input.amount') ?? [])].filter(e => e.offsetParent !== null && !e.disabled);
  const nextOf = (el: HTMLInputElement) => { const l = entries(); return l[l.indexOf(el) + 1]; };
  function showResult() { if (resEl) tick().then(() => resEl?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })); }
  function finish(el: HTMLInputElement, toNext: boolean) {
    const n = toNext ? nextOf(el) : undefined;
    if (n) { n.focus(); n.select?.(); return; }
    el.blur(); kp = null; showResult();
  }
  function padKey(k: string) {
    const c = kp; if (!c) return;
    const el = c.el, v = el.value, a = el.selectionStart ?? v.length, b = el.selectionEnd ?? v.length;
    if (k === 'next' || k === 'done') { finish(el, k === 'next'); return; }
    if (k === 'sys') { useKeypad = false; store('keypad', false); kp = null; el.inputMode = c.kb.mode; el.blur(); setTimeout(() => el.focus(), 30); return; }
    if (k === 'del') { if (a === b && a > 0) el.setRangeText('', a - 1, a, 'end'); else if (a !== b) el.setRangeText('', a, b, 'end'); }
    else if (k === 'sign') { const neg = /^\s*[-−]/.test(v); el.value = neg ? v.replace(/^\s*[-−]/, '') : '-' + v; const p = Math.max(0, a + (neg ? -1 : 1)); el.setSelectionRange(p, p); }
    else el.setRangeText(c.kb.caps === 'characters' ? k.toUpperCase() : k, a, b, 'end');
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  // every typed box: the right keyboard, Next or Done on the Enter key, and the keypad where it fits the box
  function field(node: HTMLInputElement, kb: Keyboard) {
    let cur = kb;
    const setup = () => {
      const pad = !!cur.pad && useKeypad;
      node.inputMode = pad ? 'none' : cur.mode;
      node.setAttribute('autocapitalize', cur.caps === 'off' ? 'none' : cur.caps);
      node.setAttribute('autocorrect', cur.caps === 'sentences' ? 'on' : 'off');
      node.spellcheck = cur.caps === 'sentences';
    };
    const focus = () => {
      setup();
      const next = !!nextOf(node);
      node.enterKeyHint = next ? 'next' : 'done';
      if (cur.pad && useKeypad) { kp = { el: node, kb: cur, next }; setTimeout(() => node.scrollIntoView?.({ block: 'center', behavior: 'smooth' }), 60); }
      else kp = null;
    };
    const blur = () => { setTimeout(() => { if (kp?.el === node && document.activeElement !== node) kp = null; }, 0); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); finish(node, true); } };
    setup();
    node.addEventListener('focus', focus); node.addEventListener('blur', blur); node.addEventListener('keydown', key);
    return {
      update(k: Keyboard) { cur = k; setup(); },
      destroy() { node.removeEventListener('focus', focus); node.removeEventListener('blur', blur); node.removeEventListener('keydown', key); if (kp?.el === node) kp = null; },
    };
  }
  function setKeypad(on: boolean) { useKeypad = on; store('keypad', on); }
  // Professional mode (Settings › Advanced): off by default; tool screens look as they always do until it is on
  function setPro<K extends keyof ProSettings>(k: K, v: ProSettings[K]) { pro[k] = v; store('pro', { ...pro }); if (k === 'on' && v) hideProHint(); }
  // Home's one-line Professional mode hint: gone for good once the mode is turned on or the hint is closed
  let proHint = $state(true);
  function hideProHint() { proHint = false; store('proHint', false); }
  // custom units (unitsFlow, Professional mode): "1 <name> = <factor> <unit>" in one converter
  type Custom = { name: string; factor: number; ref: string };
  let customUnits = $state<Record<string, Custom[]>>({});
  const withCustom = (q: Quantity | undefined): Quantity | undefined => {
    if (!q || !pro.on || !customUnits[q.id]?.length) return q;
    const extra: Unit[] = [];
    for (const c of customUnits[q.id]) { const r = q.units.find(u => u[0] === c.ref); if (r && typeof r[2] === 'number') extra.push([c.name, `${c.name} (yours)`, c.factor * toBase(r, 1)]); }
    return { ...q, units: [...q.units, ...extra] };
  };
  let cuName = $state(''), cuFactor = $state(''), cuRef = $state(''), cuErr = $state(''), batch = $state('');
  // the "other unit" picker starts on the converter's own unit, so it never shows blank
  $effect(() => { const q = conv; if (!q) return; const ok = q.units.filter(u => typeof u[2] === 'number').map(u => u[0]); if (!ok.includes(cuRef)) cuRef = ok.includes(q.def[0]) ? q.def[0] : ok[0] ?? ''; });
  function addCustom() {
    if (!conv) return; const name = cuName.trim(), f = Number(cuFactor.replace(/,/g, ''));
    if (!name) { cuErr = 'Give the unit a name.'; return; }
    if (conv.units.some(u => u[0].toLowerCase() === name.toLowerCase())) { cuErr = 'That name is already a unit here.'; return; }
    if (!(f > 0) || !Number.isFinite(f)) { cuErr = 'Enter how many of the other unit make one of yours, above zero.'; return; }
    const ref = cuRef || conv.units.find(u => typeof u[2] === 'number')?.[0] || '';
    customUnits = { ...customUnits, [conv.id]: [...(customUnits[conv.id] ?? []), { name, factor: f, ref }] }; store('customUnits', customUnits);
    cuName = ''; cuFactor = ''; cuErr = ''; notify(`Added ${name}`);
  }
  function removeCustom(qid: string, name: string) {
    customUnits = { ...customUnits, [qid]: (customUnits[qid] ?? []).filter(c => c.name !== name) }; store('customUnits', customUnits);
    if (from === name) from = conv?.def[0] ?? from; if (to === name) to = conv?.def[1] ?? to;
  }
  // a "see the result" button while the result is below the screen
  $effect(() => {
    const el = resEl, root = scroller; if (!el || !root || typeof IntersectionObserver === 'undefined') { resBelow = false; return; }
    const io = new IntersectionObserver(([e]) => { resBelow = !e.isIntersecting && e.boundingClientRect.top > (e.rootBounds?.bottom ?? innerHeight); }, { root, threshold: 0 });
    io.observe(el); return () => io.disconnect();
  });
  const buzz = () => { if (haptics) bridge()?.haptic?.(); };
  function applyInsets(v?: string) {
    const [t, b, l, r] = (v ?? bridge()?.insets?.() ?? '').split(',').map(Number);
    if ([t, b, l, r].some(n => !Number.isFinite(n))) return;
    const st = document.documentElement.style;
    st.setProperty('--sat', `${t}px`); st.setProperty('--sab', `${b}px`); st.setProperty('--sal', `${l}px`); st.setProperty('--sar', `${r}px`);
  }
  function shareText(t: string) {
    const b = bridge(); if (b?.share) { buzz(); b.share(t); return; }
    if (navigator.share) { navigator.share({ text: t }).catch(() => { /* cancelled */ }); return; }
    void copyText(t);
  }
  // Share card: draw the conversion as a picture, preview it, then hand it to Android's share sheet.
  let card = $state<{ url: string; blob: Blob; text: string } | null>(null);
  const unitName = (k: string) => { const u = conv?.units.find(x => x[0] === k); return u ? unitLabel(u) : k; };
  async function openCard() {
    if (!conv || result.text === undefined) return;
    buzz();
    try {
      const blob = await makeCard({ dark, title: conv.name, amount: amount.trim() === '' ? '0' : fmt(Number(readNum(amount))), fromUnit: unitName(from), result: result.text, toUnit: unitName(to), formula, app: FLAVOR_NAME, logo });
      card = { url: URL.createObjectURL(blob), blob, text: summary };
    } catch { shareText(summary); }
  }
  function closeCard() { if (card) URL.revokeObjectURL(card.url); card = null; }
  async function sendCard() {
    if (!card) return;
    const { blob, text } = card, b = bridge();
    if (b?.shareImage) {
      const data = await new Promise<string>(ok => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.readAsDataURL(blob); });
      b.shareImage(data, text); closeCard(); return;
    }
    const file = new File([blob], 'conversion.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) { navigator.share({ files: [file], text }).catch(() => { /* cancelled */ }); closeCard(); return; }
    const a = document.createElement('a'); a.href = card.url; a.download = 'conversion.png'; a.click(); closeCard();
  }
  function notify(t: string) { toast = t; clearTimeout(toastTimer); toastTimer = setTimeout(() => (toast = ''), 2200); }
  // securityFlow: copied secrets are wiped from the clipboard after a while (on return to the app if it was in the background)
  let clipAt = 0, clipTimer: ReturnType<typeof setTimeout> | undefined;
  const afterLabel = (n: number) => (n < 60 ? `${n} s` : `${n / 60} min`);
  async function clearClip() { if (!clipAt) return; clipAt = 0; clearTimeout(clipTimer); try { await navigator.clipboard.writeText(''); } catch { /* clipboard unavailable */ } }
  async function copyText(t: string) {
    try {
      // securityFlow on Android: Android copies it marked sensitive and clears it on time, even in the background
      const native = FLAVOR === 'security' && nativeCopySecret(t, app.clearClip ? app.clearAfter : 0);
      if (!native) await navigator.clipboard.writeText(t);
      buzz();
      if (FLAVOR === 'security') {
        if (app.clearClip) { clipAt = Date.now() + app.clearAfter * 1000; clearTimeout(clipTimer); clipTimer = setTimeout(clearClip, app.clearAfter * 1000); notify(`Copied. The clipboard clears in ${afterLabel(app.clearAfter)}.`); }
        else notify('Copied');
      } else notify('Copied · ' + t);
    } catch { notify('Copy is not available here'); }
  }

  function go(v: View) {
    // Every tool opens in the Tools tab, wherever it was opened from (Home, Saved, History), so its back arrow
    // always leads to All tools, and the bottom menu shows Tools while a tool is open.
    if (tab !== 'tools' && (v.k === 'tool' || v.k === 'conv' || v.k === 'mode')) {
      const id = v.k === 'tool' ? v.id : v.tool;
      switchTab('tools', true);
      trail = v.k === 'tool' || (v.k === 'mode' && isSingle(id)) ? [{ k: 'tools' }, v] : [{ k: 'tools' }, { k: 'tool', id }, v];
      return;
    }
    trail = [...trail.slice(0, -1), { ...view, y: scroller?.scrollTop ?? 0 }, v];
    scroller?.scrollTo({ top: 0 });
  }

  // Each bottom-nav tab keeps its own screens: a tool left open in Tools is still open, with its values,
  // after a visit to Home or Settings. Tapping the tab you are on goes back to its top screen.
  type Parked = { trail: Step[]; y: number; conv?: { amount: string; from: string; to: string }; mode?: { o: ToolOpts; i: string; i2: string; t: Record<string, string> } };
  const parked: Partial<Record<Tab, Parked>> = {};
  // Home offers the tool left open in Tools, so it is one tap away
  let resume = $state<{ tool: string; name: string; sub: string } | null>(null);
  function resumeOf(v: View): { tool: string; name: string; sub: string } | null {
    if (v.k === 'tool') { const m = getMeta(v.id); return m ? { tool: v.id, name: m.name, sub: brief(v.id) } : null; }
    if (v.k === 'conv') { const x = qtyOf(v.tool, v.qty); return x ? { tool: v.tool, name: x.name, sub: getMeta(v.tool)?.name ?? '' } : null; }
    if (v.k === 'mode') { const md = loaded[v.tool]?.modes?.find(x => x.value === v.mode); return { tool: v.tool, name: md?.label ?? getMeta(v.tool)?.name ?? '', sub: getMeta(v.tool)?.name ?? '' }; }
    return null;
  }
  function switchTab(t: Tab, fresh = false) {
    parked[tab] = {
      trail: [...trail], y: scroller?.scrollTop ?? 0,
      conv: view.k === 'conv' ? { amount, from, to } : undefined,
      mode: view.k === 'mode' ? { o: $state.snapshot(mOpts) as ToolOpts, i: mInput, i2: mInput2, t: { ...typed } } : undefined,
    };
    if (tab === 'tools') resume = trail.length > 1 ? resumeOf(view) : null;
    const p = fresh ? undefined : parked[t];
    if (fresh) delete parked[t];
    if (t === 'tools') resume = null;
    if (p?.conv) ({ amount, from, to } = p.conv);
    if (p?.mode) { mOpts = { ...p.mode.o }; mInput = p.mode.i; mInput2 = p.mode.i2; typed = { ...p.mode.t }; mOut = null; mErr = ''; }
    trail = p ? [...p.trail] : [{ k: t }];
    q = '';
    const y = p?.y ?? 0; tick().then(() => scroller?.scrollTo({ top: y }));
  }
  function pickTab(t: Tab) {
    if (t !== tab) { switchTab(t); return; }
    trail = [{ k: t }]; q = ''; scroller?.scrollTo({ top: 0 });
  }

  // Back (the app's arrow on tool screens, and Android's Back gesture or button, which walks the page's history) closes
  // what is on top: a sheet or dialog, then the open screen. The shell keeps one extra history entry while there is
  // something to go back from and does the going back itself, so Back always matches what is on screen.
  // A tab's top screen (Home, Tools, Saved, History, Settings) has no back arrow: people move between tabs with the
  // bottom menu. There is no extra entry there either, so Android's Back sends the app to the background as before.
  function stepBack(): boolean {
    if (card) { URL.revokeObjectURL(card.url); card = null; return true; }
    if (sheet) { sheet = null; return true; }
    if (confirmBox) { confirmBox = null; return true; }
    if (trail.length > 1) {
      const rest = trail.slice(0, -1), y = rest[rest.length - 1].y ?? 0;
      trail = rest; tick().then(() => scroller?.scrollTo({ top: y }));
      return true;
    }
    return false;
  }
  let guarded = false, skipPop = false;
  const canBack = () => !!(card || sheet || confirmBox || trail.length > 1);
  function syncHistory() {
    const need = canBack();
    try {
      if (need && !guarded) { window.history.pushState({ cfBack: 1 }, ''); guarded = true; }
      else if (!need && guarded) { guarded = false; skipPop = true; window.history.back(); }
    } catch { /* history unavailable */ }
  }
  const back = () => { stepBack(); };
  const onPop = () => {
    if (skipPop) { skipPop = false; return; }
    guarded = false;
    if (!stepBack()) syncHistory();
  };

  // Numbers as people type them: a decimal comma (3,5) or point, a minus sign (−), spaces or thousands separators
  // (1 234.5, 1,234.5, 1.234,5). The boxes are text boxes with the number keyboard, because a number box drops a
  // comma on phones set to languages that use one. Returns '' for an empty box and NaN for anything else.
  function readNum(t: string): number | '' {
    let s = t.trim().replace(/[\s\u00a0\u202f']/g, '').replace(/^−/, '-');
    if (s === '') return '';
    const c = s.lastIndexOf(','), d = s.lastIndexOf('.');
    if (c > -1 && d > -1) s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (c > -1) s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
    return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s) ? Number(s) : NaN;
  }
  // what is in each number box as typed, so "3," or "0.50" stays as the person wrote it while the value is used
  let typed = $state<Record<string, string>>({});
  const shown = (k: string) => typed[k] ?? (typeof mOpts[k] === 'number' && Number.isNaN(mOpts[k]) ? '' : String(mOpts[k] ?? ''));

  // Round-number steppers (the kit's − / + buttons) replace the browser's spinner.
  const tidy = (n: number) => String(Number(n.toFixed(10)));
  const stepped = (v: string, d: number) => { buzz(); return tidy((Number(v) || 0) + d); };
  const stepOpt = (o: ToolOption, d: number) => {
    buzz();
    let n = (Number(mOpts[o.key]) || 0) + d * (o.step ?? 1);
    if (o.min !== undefined) n = Math.max(o.min, n); if (o.max !== undefined) n = Math.min(o.max, n);
    return Number(tidy(n));
  };

  // Result precision (a setting): Auto keeps up to 10 significant digits.
  let precision = $state<'auto' | '4' | '6' | '8'>('auto');
  const fmt0 = (v: number) => {
    if (pro.on && (pro.sig !== 'auto' || pro.sci) && Number.isFinite(v)) return proNumber(v, pro);
    if (precision === 'auto' || !Number.isFinite(v) || v === 0) return fmtNum(v);
    const a = Math.abs(v); if (a >= 1e15 || a < 1e-6) return fmtNum(v);
    return Number(v.toPrecision(Number(precision))).toLocaleString('en-US', { maximumSignificantDigits: Number(precision), useGrouping: a >= 1e4 });
  };
  // written the way the person reads numbers (a unitsFlow setting)
  const fmt = (v: number) => numberFormat(fmt0(v), app.numberFormat);

  // ── converter ──
  let amount = $state('1'), from = $state(''), to = $state('');
  const conv = $derived(view.k === 'conv' ? withCustom(qtyOf(view.tool, view.qty)) : undefined);
  // a minus key only where a value can be below zero: temperatures and temperature changes (an oven is never below zero)
  const convKb = $derived<Keyboard>({ pad: 'decimal', mode: 'decimal', sign: conv?.id === 'temperature' || conv?.id === 'temperature-interval', caps: 'off', extra: [] });
  const result = $derived.by(() => {
    if (!conv) return { text: '0' };
    if (amount.trim() === '') return { text: '0' };
    const v = readNum(amount);
    if (v === '' || !Number.isFinite(v)) return { err: 'Enter a number' };
    try {
      const bad = conv.check?.(v, from); if (bad) return { err: bad };
      const r = convert(conv, v, from, to);
      return Number.isFinite(r) ? { text: fmt(r) } : { err: 'No equivalent in this unit' };
    } catch { return { err: 'Unknown unit' }; }
  });
  // 0.375 in also as 3/8 in (a unitsFlow setting)
  const frac = $derived.by(() => {
    if (!conv || !app.fractions || to !== 'in' || result.text === undefined) return null;
    try { return inchFraction(convert(conv, Number(readNum(amount)), from, to)); } catch { return null; }
  });
  const formula = $derived.by(() => { if (!conv) return ''; try { return `1 ${from} = ${fmt(convert(conv, 1, from, to))} ${to}`; } catch { return ''; } });
  // The same value in every unit of the quantity (the "All units" list under each converter).
  const allRows = $derived.by(() => {
    if (!conv) return [];
    const v = amount.trim() === '' ? 0 : Number(readNum(amount)), ok = Number.isFinite(v) && !conv.check?.(v, from);
    return conv.units.map(u => { let t = '—'; if (ok) { try { const r = convert(conv, v, from, u[0]); if (Number.isFinite(r)) t = fmt(r); } catch { /* unit stays blank */ } } return { key: u[0], label: unitLabel(u), text: t }; });
  });
  const summary = $derived(`${amount || 0} ${from} → ${(result.text ?? '—')} ${to}`);
  // batch conversion (Professional mode): one value per line, or separated by commas or spaces
  const batchRows = $derived.by(() => {
    if (!conv || !pro.on) return [];
    return batch.split(/[\n;]+|,(?=\s)|\s{2,}|\t/).map(x => x.trim()).filter(Boolean).slice(0, 200).map(x => {
      const v = readNum(x); if (v === '' || !Number.isFinite(v)) return { in: x, out: 'Not a number' };
      const bad = conv.check?.(v, from); if (bad) return { in: x, out: bad };
      try { const r = convert(conv, v, from, to); return { in: x, out: Number.isFinite(r) ? fmt(r) : '—' }; } catch { return { in: x, out: '—' }; }
    });
  });
  const convWorking = $derived.by(() => {
    if (!conv) return '';
    const f = conv.units.find(u => u[0] === from), t = conv.units.find(u => u[0] === to); if (!f || !t) return '';
    if (typeof f[2] === 'number' && typeof t[2] === 'number') return `value in ${to} = value in ${from} × ${fmt(f[2] / t[2])}`;
    return `${from} → ${to} uses an exact conversion formula, not a single factor (for example an offset scale such as temperature)`;
  });

  function openConv(toolId: string, qid: string) {
    const qty = qtyOf(toolId, qid); if (!qty) return;
    // the tool's About text lives in its definition, which converters otherwise never load
    if (!loaded[toolId]) loadToolDef(toolId).then(d => { loaded[toolId] = d; }).catch(() => { /* About is optional */ });
    [from, to] = unitPair(qty, app); amount = '1';
    recent = [qid, ...recent.filter(x => x !== qid)].slice(0, 12); store('recent', recent);
    if (view.k === 'conv') trail = [...trail.slice(0, -1), { k: 'conv', tool: toolId, qty: qid }]; else go({ k: 'conv', tool: toolId, qty: qid });
  }
  // A tool with one screen (no screens to pick from and no custom view) opens straight on that screen; Back leads to All tools.
  const isSingle = (id: string) => { const d = loaded[id]; return !!d && !d.modes?.length && !(d.custom && CUSTOM_VIEWS[d.custom]) && !partsOf(id); };
  function openTool(id: string) {
    if (isSingle(id)) { openMode(id, ''); return; }
    go({ k: 'tool', id });
    if (!loaded[id]) loadToolDef(id).then(d => { loaded[id] = d; if (isSingle(id) && view.k === 'tool' && view.id === id) { trail = trail.slice(0, -1); openMode(id, ''); } }).catch(() => {});
  }
  function swap() { buzz(); [from, to] = [to, from]; }
  // Picker: a scrollable in-app sheet instead of the browser's drop-down (units and size options).
  type Sheet = { title: string; items: { value: string; label: string; sub?: string }[]; current: string; set: (v: string) => void };
  let sheet = $state<Sheet | null>(null), pq = $state('');
  const pickList = $derived.by(() => { const s = pq.trim().toLowerCase(); return (sheet?.items ?? []).filter(i => !s || (i.label + ' ' + (i.sub ?? '')).toLowerCase().includes(s)); });
  function openSheet(c: Sheet) { sheet = c; pq = ''; }
  const openPicker = (w: 'from' | 'to') => conv && openSheet({ title: w === 'from' ? 'From' : 'To', items: conv.units.map(u => ({ value: u[0], label: u[1], sub: u[0] })), current: w === 'from' ? from : to, set: v => (w === 'from' ? (from = v) : (to = v)) });
  function pick(v: string) { sheet?.set(v); sheet = null; }
  const closePicker = () => { sheet = null; };
  const labelOf = (key: string) => { const u = conv?.units.find(x => x[0] === key); return u ? unitLabel(u) : key; };
  function saveConversion() {
    if (!conv || result.text === undefined) return;
    saved = [{ text: summary, qid: conv.id, name: conv.name, at: Date.now() }, ...saved].slice(0, 20); store('saved', saved);
    buzz(); notify('Conversion saved');
  }
  function toggleFav(qid: string) {
    favs = favs.includes(qid) ? favs.filter(x => x !== qid) : [qid, ...favs]; store('favs', favs);
    buzz(); notify(favs.includes(qid) ? 'Added to favourites' : 'Removed from favourites');
  }
  const when = (t: number) => { const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : new Date(t).toLocaleDateString(); };

  // ── size tools: one live form per mode ──
  let mOpts = $state<ToolOpts>({}), mOut = $state<ToolOutput | null>(null), mErr = $state('');
  // A tool still waiting for what it works on ("Paste a PGP key") says so as a plain prompt, not as an error
  let mPrompt = $state(false);
  const failed = (e: unknown, fallback: string) => { const m = e instanceof Error ? e.message : fallback; mOut = null; mErr = m; mPrompt = /^(Enter|Type|Paste|Choose|Pick|Select|Add) /.test(m); };
  // Calculators that read a list (cash flows, debts, expenses) take it in a text box, prefilled with the tool's example.
  let mInput = $state(''), mInput2 = $state('');
  // Tools that work on a file (hash, encrypt) read the file picked here; it never leaves the phone.
  let mFiles = $state<File[]>([]);
  const mDef = $derived(view.k === 'mode' ? loaded[view.tool] : undefined);
  const mFields = $derived.by((): ToolOption[] => {
    if (!mDef || view.k !== 'mode') return [];
    // A tool with screens prefixes each option with its screen; a single-screen tool's options have no prefix
    const pre = view.mode ? view.mode + '.' : '';
    const holds = (c?: { key: string; is: string | string[] }) => !c || ([] as string[]).concat(c.is).includes(String(mOpts[c.key]));
    return (mDef.options ?? []).filter(o => o.key.startsWith(pre) && (!o.proOnly || pro.on) && (o.showIf?.key === 'mode' || holds(o.showIf)) && holds(o.showIf?.and));
  });
  function openMode(toolId: string, mode: string) {
    const d = loaded[toolId]; if (!d) return;
    mOpts = { ...defaultOpts(d), mode, ...(d.countryAware ? { country } : {}) }; mOut = null; mErr = '';
    mInput = d.examples?.[mode] ?? d.example ?? ''; mInput2 = d.examples2?.[mode] ?? d.example2 ?? ''; typed = {}; mFiles = [];
    if (remember) { const v = load(`vals:${toolId}::${mode}`, null) as { o?: ToolOpts; i?: string; i2?: string } | null; if (v) { for (const [k, x] of Object.entries(v.o ?? {})) if (k in mOpts && k !== 'mode' && k !== 'country') mOpts[k] = x; if (typeof v.i === 'string') mInput = v.i; if (typeof v.i2 === 'string') mInput2 = v.i2; } }
    applyAppDefaults(toolId, mode, mOpts, app, d.options ?? []);
    const key = `${toolId}::${mode}`; recent = [key, ...recent.filter(x => x !== key)].slice(0, 12); store('recent', recent);
    go({ k: 'mode', tool: toolId, mode });
  }
  const mKind = $derived(mDef && view.k === 'mode' ? (mDef.inputByMode?.[view.mode] ?? mDef.input ?? 'text') : 'none');
  const inLabel = (n: 1 | 2) => { if (!mDef || view.k !== 'mode') return ''; return (n === 1 ? (mDef.inputLabelByMode?.[view.mode] ?? mDef.inputLabel) : (mDef.input2LabelByMode?.[view.mode] ?? mDef.input2Label)) ?? (n === 1 ? 'Input' : 'Second input'); };
  const fieldLabel = (o: ToolOption) => (mDef?.countryAware ? localise(o.label, getCountry(country)) : o.label);
  $effect(() => {
    const d = mDef, o = { ...mOpts }, i1 = mInput, i2 = mInput2, files = mFiles; if (!d) return;
    const v = view as { tool: string; mode: string };
    if (remember && !(FLAVOR === 'security' && app.forgetSecrets && secretInput(v.tool))) store(`vals:${v.tool}::${v.mode}`, { o, i: i1, i2 });
    if (!liveRates && ONLINE_MODES[v.tool]?.includes(v.mode)) { mOut = null; mPrompt = false; mErr = 'Live exchange rates are turned off. You can turn them on in Settings.'; return; }
    // an emptied number box asks for a value instead of drawing a result from a blank
    const blank = emptyNumber(mFields, o);
    if (blank) { mOut = null; mPrompt = false; mErr = `Enter a value for ${fieldLabel(blank)}.`; return; }
    // a value past a box's limits shows why instead of a result worked out from a different value
    const over = rangeProblem(mFields, o, fieldLabel);
    if (over) { mOut = null; mPrompt = false; mErr = over; return; }
    let live = true;
    if (pro.on) o.__pro = true;
    if (mKind === 'files') {
      if (!files.length) { mOut = null; mPrompt = false; mErr = ''; return; }
      // a short pause so typing a password or a hash does not rework a large file on every key
      const t = setTimeout(() => runFileTool(d, files, o).then(r => { if (live) { mOut = r; mErr = ''; mPrompt = false; } }).catch(e => { if (live) failed(e, 'Check the file'); }), 350);
      return () => { live = false; clearTimeout(t); };
    }
    runTool(d, mKind === 'text' || mKind === 'two' ? i1 : '', o, mKind === 'two' ? i2 : undefined).then(r => { if (live) { mOut = r; mErr = ''; mPrompt = false; } }).catch(e => { if (live) failed(e, 'Check the values'); });
    return () => { live = false; };
  });
  const choiceLabel = (o: ToolOption) => o.choices?.find(c => c.value === String(mOpts[o.key]))?.label ?? String(mOpts[o.key]);
  const openChoice = (o: ToolOption) => openSheet({ title: o.label, items: (o.choices ?? []).map(c => ({ value: c.value, label: c.label })), current: String(mOpts[o.key]), set: v => (mOpts[o.key] = v) });
  const aboutLine = (id: string, mode: string) => loaded[id]?.aboutByMode?.[mode]?.text?.[0] ?? '';

  // Search across every converter in the section.
  const results = $derived.by(() => {
    const s = q.trim().toLowerCase(); if (!s) return [];
    return metas.flatMap(m => (partsOf(m.id) ?? []).flatMap(([g, list]) => list.filter(x => (x.name + ' ' + g + ' ' + m.name + ' ' + x.units.map(u => u[0] + ' ' + u[1]).join(' ')).toLowerCase().includes(s)).map(x => ({ m, g, x }))))
      .concat(searchMeta(metas.filter(m => !partsOf(m.id)), q).map(m => ({ m, g: '', x: undefined as unknown as Quantity })));
  });
  type Entry = { id: string; m: (typeof metas)[number]; name: string; sub: string; icon: string; open: () => void };
  const entryOf = (id: string): Entry | null => {
    if (id.includes('::')) {
      const [t, md] = id.split('::'); const m = metas.find(x => x.id === t); const label = loaded[t]?.modes?.find(x => x.value === md)?.label;
      return m && label && !HIDDEN_MODES[t]?.includes(md) ? { id, m, name: label, sub: m.name, icon: modeIcon(t, md), open: () => openMode(t, md) } : null;
    }
    const m = toolOfQty(id); const x = m && qtyOf(m.id, id);
    return m && x ? { id, m, name: x.name, sub: `${m.name} · ${count(x)}`, icon: iconOf(m.id), open: () => openConv(m.id, id) } : null;
  };
  const recentRows = $derived(recent.map(entryOf).filter((r): r is Entry => !!r));
  const favRows = $derived(favs.map(entryOf).filter((r): r is Entry => !!r));

  // ── settings ──
  const QTYS = metas.flatMap(m => partsOf(m.id)?.flatMap(g => g[1]) ?? []);
  const converters = QTYS.length, unitTotal = QTYS.reduce((n, x) => n + x.units.length, 0);
  const calcTotal = $derived(metas.reduce((n, m) => n + (loaded[m.id]?.modes ?? []).filter(x => !HIDDEN_MODES[m.id]?.includes(x.value)).length, 0));
  // Country / region for money and tax tools (currency, tax names); follows the phone until changed in Settings.
  let country = $state('US');
  const usesCountry = $derived(metas.some(m => loaded[m.id]?.countryAware));
  function setCountry(code: string) { country = code; setRegion(code, true); if (mDef?.countryAware) mOpts = { ...mOpts, country: code }; }
  const openCountry = () => openSheet({ title: 'Country / region', items: COUNTRY_CHOICES.map(c => ({ value: c.value, label: c.label, sub: c.value })), current: country, set: setCountry });
  let confirmBox = $state<{ title: string; text: string; ok: () => void } | null>(null);
  const ask = (title: string, text: string, ok: () => void) => (confirmBox = { title, text, ok });
  // whenever what Back would close changes, add or drop the extra history entry (see stepBack)
  $effect(() => { canBack(); untrack(syncHistory); });
  const clearSaved = () => { saved = []; store('saved', saved); notify('Saved conversions cleared'); };
  const clearFavs = () => { favs = []; store('favs', favs); notify('Favourites cleared'); };
  const clearHistory = () => { recent = []; store('recent', recent); notify('History cleared'); };
  function openLink(url: string) { import('@tauri-apps/plugin-opener').then(m => m.openUrl(url)).catch(() => window.open(url, '_blank', 'noopener')); }
  // Text size: Medium is the default. Small is the original size; each step is a notch bigger.
  const SIZES: [string, string, number][] = [['small', 'Small', 1], ['medium', 'Medium', 1.15], ['large', 'Large', 1.3], ['xl', 'Extra large', 1.45]];
  let textSize = $state('medium');
  const scale = $derived(SIZES.find(x => x[0] === textSize)?.[2] ?? 1);
  function setHaptics(on: boolean) { haptics = on; store('haptics', on); if (on) bridge()?.haptic?.(); }
  function setTextSize(v: string) { textSize = v; store('text', v); }
  function setPrecision(p: 'auto' | '4' | '6' | '8') { precision = p; store('precision', p); }
  // Calculator apps: keep the values typed into each calculator; businessFlow: let people switch off live exchange rates;
  // chemistryFlow: the periodic table's temperature unit and the lab timer's sound.
  let remember = $state(load('remember', true) as boolean), liveRates = $state(load('liveRates', true) as boolean);
  let tempUnit = $state(getPref('tempUnit', 'K') as string), timerSound = $state(getPref('timerSound', true) as boolean);
  const hasOnline = metas.some(m => ONLINE_MODES[m.id]?.length);
  const hasTool = (id: string) => metas.some(m => m.id === id);
  function setRemember(on: boolean) { remember = on; store('remember', on); if (!on) for (const k of Object.keys(localStorage)) if (k.startsWith(`${KEY}:vals:`)) localStorage.removeItem(k); }
  function setLiveRates(on: boolean) { liveRates = on; store('liveRates', on); }
  // Each app's own Settings section
  let app = $state<AppSettings>(readAppSettings());
  function setApp<K extends keyof AppSettings>(k: K, v: AppSettings[K]) {
    app = { ...app, [k]: v }; setPref('app', $state.snapshot(app));
    if (k === 'forgetSecrets' && v) for (const key of Object.keys(localStorage)) { const m = key.match(/:vals:([^:]+)::/); if (key.startsWith(`${KEY}:vals:`) && m && secretInput(m[1])) localStorage.removeItem(key); }
  }
  function setTempUnit(u: string) { tempUnit = u; setPref('tempUnit', u); }
  function setTimerSound(on: boolean) { timerSound = on; setPref('timerSound', on); }
  // hardwareFlow: the bus simulator's USB receive starts at this baud rate and can hold the screen on
  let serialBaud = $state(getPref('serialBaud', 115200) as number), keepAwake = $state(getPref('keepAwake', true) as boolean);
  const BAUDS = [9600, 19200, 38400, 57600, 115200, 250000, 500000];
  function setSerialBaud(b: number) { serialBaud = b; setPref('serialBaud', b); }
  function setKeepAwake(on: boolean) { keepAwake = on; setPref('keepAwake', on); }

  // Day / night: follows the phone until the toggle is used, then remembers the choice.
  let theme = $state<'system' | 'dark' | 'light'>('system'), mq: MediaQueryList | undefined;
  function applyTheme() { dark = theme === 'system' ? !(mq?.matches ?? false) : theme === 'dark'; document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light'); document.documentElement.style.backgroundColor = dark ? '#20242c' : '#f1f4f2'; (window as unknown as { AndroidBars?: { setDark?: (d: boolean) => void } }).AndroidBars?.setDark?.(dark); }
  let switching = $state(false), switchTimer: ReturnType<typeof setTimeout> | undefined;
  const fade = () => { switching = true; clearTimeout(switchTimer); switchTimer = setTimeout(() => (switching = false), 500); };
  function setTheme(t: 'system' | 'dark' | 'light') { fade(); theme = t; store('theme', t); applyTheme(); }
  const onSystemTheme = () => { fade(); applyTheme(); };

  onMount(() => {
    const back = () => { if (document.visibilityState === 'visible' && clipAt && Date.now() >= clipAt) clearClip(); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  });
  onMount(() => {
    favs = load('favs', []); recent = load('recent', []); saved = load('saved', []);
    useKeypad = load('keypad', true) !== false; proHint = load('proHint', true) !== false;
    { const p = load('pro', {}) as Partial<ProSettings>; Object.assign(pro, PRO_DEFAULTS, { on: p.on === true, sci: p.sci === true, sources: p.sources !== false, batch: p.batch === true, sig: (['auto', '3', '4', '6', '8'] as Sig[]).includes(p.sig as Sig) ? p.sig : 'auto' }); }
    { const c = load('customUnits', {}); customUnits = c && typeof c === 'object' ? c as Record<string, Custom[]> : {}; }
    haptics = load('haptics', true) !== false; hasHaptics = typeof bridge()?.haptic === 'function';
    (window as unknown as { __setInsets?: (v: string) => void }).__setInsets = applyInsets; applyInsets();
    const ts = load('text', 'medium'); textSize = SIZES.some(x => x[0] === ts) ? ts : 'medium';
    const pr = load('precision', 'auto'); precision = pr === '4' || pr === '6' || pr === '8' ? pr : 'auto';
    const t = load('theme', 'system'); theme = t === 'dark' || t === 'light' ? t : 'system';
    country = initRegion();
    mq = window.matchMedia('(prefers-color-scheme: light)');
    applyTheme(); mq.addEventListener('change', onSystemTheme);
    for (const m of metas) if (!partsOf(m.id)) loadToolDef(m.id).then(d => { loaded[m.id] = d; }).catch(() => { /* listed again on next open */ });
    return () => mq?.removeEventListener('change', onSystemTheme);
  });
</script>

{#snippet ic(k: string)}<svg viewBox="0 0 24 24" aria-hidden="true"><path d={P[k]} /></svg>{/snippet}
{#snippet topEnd(toggle: boolean = true)}<div class="endcap">{#if toggle}{@render themeBtn()}{/if}</div>{/snippet}
{#snippet themeBtn()}<button class="circle" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onclick={() => setTheme(dark ? 'light' : 'dark')}>{@render ic(dark ? 'sun' : 'moon')}</button>{/snippet}
<!-- screens inside a tool: a plain list under its headings; repeating the tool's icon on every line only adds noise -->
{#snippet plainRow(title: string, sub: string, onclick: () => void)}
  <button class="list plain" {onclick}><div><strong>{title}</strong><small class="one">{sub}</small></div>{@render ic('chev')}</button>
{/snippet}
{#snippet row(i: number, icon: string, title: string, sub: string, onclick: () => void, end: string = 'chev')}
  <button class="list" {onclick}><div class="icon {tint(i)}">{@render ic(icon)}</div><div><strong>{title}</strong><small class="one">{sub}</small></div>{@render ic(end)}</button>
{/snippet}

<svelte:window onpopstate={onPop} />

<div class="shell" class:dark class:switching class:kpopen={!!kp} style:--ts={scale} style:--accent={BRAND.accent[dark ? 1 : 0]} style:--tint={BRAND.tint[dark ? 1 : 0]} style:--focus={BRAND.focus[dark ? 1 : 0]} style:--on-accent={dark ? '#1b1f26' : '#fff'}>
  <div class="scroll" bind:this={scroller}>
    <div class="content">
      {#if view.k === 'home'}
        <div class="between"><div class="hello"><h2 class="appname" aria-label={FLAVOR_NAME}>{FLAVOR_NAME.replace(/Flow$/, '')}<span class="flow">Flow</span></h2>{#if pro.on}<button class="protag" aria-label="Professional mode is on. Turn it off" onclick={() => setPro('on', false)}>Pro</button>{/if}</div>{@render topEnd()}</div>
        <label class="search">{@render ic('search')}<input type="search" placeholder="Search tools" aria-label="Search tools" bind:value={q} /></label>
        {#if q.trim()}
          <div class="card">
            {#each results as r, i (r.m.id + (r.x?.id ?? ''))}
              {#if i}<div class="divider"></div>{/if}
              {@render row(i, iconOf(r.m.id), r.x ? r.x.name : r.m.name, r.x ? `${r.g} · ${count(r.x)}` : brief(r.m.id), () => (r.x ? openConv(r.m.id, r.x.id) : openTool(r.m.id)))}
            {:else}<small>No matching tools</small>{/each}
          </div>
        {:else}
          {#if !pro.on && proHint}
            <div class="prohint" data-testid="pro-hint">
              <span><b>Professional mode</b><small>Sources and precision</small></span>
              <button class="toggle" aria-pressed="false" aria-label="Turn on Professional mode" onclick={() => setPro('on', true)}></button>
              <button class="phx" aria-label="Hide this tip" onclick={hideProHint}>{@render ic('close')}</button>
            </div>
          {/if}
          <div class="hero">
            <div class="bg lt" style:background-image={banner(false) ? `url(${banner(false)})` : undefined}></div>
            <div class="bg dk" style:background-image={banner(true) ? `url(${banner(true)})` : undefined}></div>
            <span class="badge">{FLAVOR ? CATEGORY_LABELS[FLAVOR] : 'Quick access'}</span>
            <h2>{FLAVOR ? SECTIONS[FLAVOR].tagline : 'Convert anything.'}</h2>
          </div>
          {#if resume}
            <div class="between sub"><h3>Pick up where you left off</h3></div>
            <div class="card resume">{@render row(0, iconOf(resume.tool), resume.name, resume.sub, () => switchTab('tools'), 'arrow')}</div>
          {/if}
          <div class="between sub"><h3>Popular tools</h3><button class="link" onclick={() => switchTab('tools', true)}>See all</button></div>
          <div class="toolgrid">
            {#each metas.slice(0, 6) as m, i (m.id)}
              <button class="tool" onclick={() => openTool(m.id)}>
                <div class="icon {tint(i)}">{@render ic(iconOf(m.id))}</div>
                <strong>{m.name}</strong><small>{brief(m.id)}</small>
              </button>
            {/each}
          </div>
          {#if recentRows.length}
            <div class="between sub"><h3>Recently used</h3><button class="link" onclick={() => switchTab('history', true)}>History</button></div>
            <div class="card">
              {#each recentRows.slice(0, 3) as r, i (r.id)}{#if i}<div class="divider"></div>{/if}{@render row(i + 2, r.icon, r.name, r.m.name, r.open)}{/each}
            </div>
          {/if}
        {/if}

      {:else if view.k === 'tools'}
        <div class="between"><h2>Tools</h2>{@render topEnd()}</div>
        <div class="card sp">
          {#each metas as m, i (m.id)}{#if i}<div class="divider"></div>{/if}{@render row(i, iconOf(m.id), m.name, brief(m.id), () => openTool(m.id))}{/each}
        </div>

      {:else if view.k === 'saved' || view.k === 'history'}
        <div class="between"><h2>{view.k === 'saved' ? 'Saved' : 'History'}</h2>{@render topEnd()}</div>
        {#each [view.k === 'saved' ? favRows : recentRows] as list}
          {#if list.length}
            <div class="card sp">{#each list as r, i (r.id)}{#if i}<div class="divider"></div>{/if}{@render row(i, r.icon, r.name, r.sub, r.open)}{/each}</div>
          {:else}
            <div class="card empty"><strong>{view.k === 'saved' ? 'Nothing saved yet' : 'Nothing here yet'}</strong>
              <small>{view.k === 'saved' ? 'Tap the star at the top of a tool to keep it here.' : 'Tools you open show up here, newest first.'}</small></div>
          {/if}
        {/each}

      {:else if view.k === 'settings'}
        <div class="between"><h2>Settings</h2>{@render topEnd(false)}</div>
        <div class="between sub"><h3>Appearance</h3></div>
        <div class="card">
          <strong>Theme</strong>
          <div class="seg" role="group" aria-label="Theme">
            {#each [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']] as [v, l] (v)}<button class:active={theme === v} aria-pressed={theme === v} onclick={() => setTheme(v as 'system' | 'light' | 'dark')}>{l}</button>{/each}
          </div>
          <div class="divider"></div>
          <strong>Text size</strong><small>Applies across the app</small>
          <div class="seg sizes" role="group" aria-label="Text size">
            {#each SIZES as [v, l] (v)}<button class:active={textSize === v} aria-pressed={textSize === v} onclick={() => setTextSize(v)}>{l}</button>{/each}
          </div>
          <div class="divider"></div>
          <div class="between res"><div><strong>App keypad for numbers</strong><small>Shows only the keys each box takes. Turn off to use your phone's keyboard.</small></div>
            <button class="toggle" class:on={useKeypad} aria-pressed={useKeypad} aria-label="App keypad for numbers" onclick={() => setKeypad(!useKeypad)}></button></div>
          {#if hasHaptics}
            <div class="divider"></div>
            <div class="between res"><div><strong>Haptic feedback</strong><small>A light tap on swap, copy and save</small></div>
              <button class="toggle" class:on={haptics} aria-pressed={haptics} aria-label="Haptic feedback" onclick={() => setHaptics(!haptics)}></button></div>
          {/if}
        </div>
        {#if usesCountry}
          <div class="between sub"><h3>Region</h3></div>
          <div class="card form">
            <small>Country or region, for currency and tax rules</small>
            <button class="unit pill" aria-haspopup="dialog" onclick={openCountry}><span>{getCountry(country).name}</span>{@render ic('chev')}</button>
          </div>
        {/if}
        {#if !converters}
          <div class="between sub"><h3>Calculators</h3></div>
          <div class="card">
            <div class="between res"><div><strong>Remember my values</strong><small>Each calculator opens with the numbers you last used</small></div>
              <button class="toggle" class:on={remember} aria-pressed={remember} aria-label="Remember my values" onclick={() => setRemember(!remember)}></button></div>
          </div>
        {/if}
        {#if hasOnline}
          <div class="between sub"><h3>Live data</h3></div>
          <div class="card">
            <div class="between res"><div><strong>Live exchange rates</strong><small>The currency converter fetches today's rates from the European Central Bank (frankfurter.dev). Nothing else uses the internet.</small></div>
              <button class="toggle" class:on={liveRates} aria-pressed={liveRates} aria-label="Live exchange rates" onclick={() => setLiveRates(!liveRates)}></button></div>
          </div>
        {/if}
        {#if hasTool('podcast-feed-and-invoice') || FLAVOR === 'business'}
          <div class="between sub"><h3>Invoices</h3></div>
          <div class="card form" data-app-settings="invoices">
            {#if hasTool('podcast-feed-and-invoice')}
              <small>Business name</small>
              <input class="entry" type="text" autocomplete="organization" aria-label="Business name" placeholder="Your business name" value={app.bizName} onchange={(e) => setApp('bizName', e.currentTarget.value)} />
              <small style="margin-top:10px;display:block">Tax number (ABN, VAT or EIN)</small>
              <input class="entry" type="text" autocomplete="off" aria-label="Tax number" placeholder="Optional" value={app.taxNumber} onchange={(e) => setApp('taxNumber', e.currentTarget.value)} />
              <div class="divider"></div>
              <strong>Payment terms</strong><small>Filled in on each new invoice</small>
              <div class="seg" role="group" aria-label="Payment terms">
                {#each [[7, '7 days'], [14, '14 days'], [30, '30 days']] as [v, l] (v)}<button class:active={String(app.terms) === String(v)} aria-pressed={String(app.terms) === String(v)} onclick={() => setApp('terms', v as never)}>{l}</button>{/each}
              </div>
              <div class="divider"></div>
            {/if}
            <strong>Show money to</strong><small>In calculator results</small>
            <div class="seg" role="group" aria-label="Show money to">
                {#each [['cents', 'Cents'], ['whole', 'Whole dollars']] as [v, l] (v)}<button class:active={String(app.money) === String(v)} aria-pressed={String(app.money) === String(v)} onclick={() => setApp('money', v as never)}>{l}</button>{/each}
              </div>
          </div>
        {/if}
        {#if hasTool('periodic-table') || hasTool('lab-timer')}
          <div class="between sub"><h3>Lab</h3></div>
          <div class="card">
            {#if hasTool('periodic-table')}
              <strong>Temperature unit</strong><small>For the periodic table's states and melting and boiling points</small>
              <div class="seg" role="group" aria-label="Temperature unit">
                {#each [['K', 'Kelvin'], ['°C', '°C'], ['°F', '°F']] as [v, l] (v)}<button class:active={tempUnit === v} aria-pressed={tempUnit === v} onclick={() => setTempUnit(v)}>{l}</button>{/each}
              </div>
            {/if}
            {#if hasTool('lab-timer')}
              {#if hasTool('periodic-table')}<div class="divider"></div>{/if}
              <div class="between res"><div><strong>Lab timer sound</strong><small>A tone when each timer finishes</small></div>
                <button class="toggle" class:on={timerSound} aria-pressed={timerSound} aria-label="Lab timer sound" onclick={() => setTimerSound(!timerSound)}></button></div>
            {/if}
            {#if hasTool('gas-laws')}
              <div class="divider"></div>
              <strong>Pressure unit</strong><small>For the gas law calculators</small>
              <div class="seg" role="group" aria-label="Pressure unit">
                {#each [['atm', 'atm'], ['kPa', 'kPa'], ['bar', 'bar'], ['mmHg', 'mmHg']] as [v, l] (v)}<button class:active={String(app.pressureUnit) === String(v)} aria-pressed={String(app.pressureUnit) === String(v)} onclick={() => setApp('pressureUnit', v as never)}>{l}</button>{/each}
              </div>
            {/if}
            {#if FLAVOR === 'chemistry'}
              <div class="divider"></div>
              <strong>Molar mass decimals</strong><small>Decimal places in g/mol results. Professional mode shows the full value.</small>
              <div class="seg" role="group" aria-label="Molar mass decimals">
                {#each [[2, '2'], [3, '3'], [4, '4']] as [v, l] (v)}<button class:active={String(app.molarDecimals) === String(v)} aria-pressed={String(app.molarDecimals) === String(v)} onclick={() => setApp('molarDecimals', v as never)}>{l}</button>{/each}
              </div>
              <div class="divider"></div>
              <div class="between res"><div><strong>Hazard labels</strong><small>GHS hazard labels on element and compound pages, in Professional mode</small></div>
              <button class="toggle" class:on={app.hazards} aria-pressed={app.hazards} aria-label="Hazard labels" onclick={() => setApp('hazards', !app.hazards)}></button></div>
            {/if}
          </div>
        {/if}
        {#if FLAVOR === 'hardware'}
          <div class="between sub"><h3>Electronics</h3></div>
          <div class="card" data-app-settings="electronics">
            <strong>Resistor series</strong><small>For the resistor and divider finders</small>
            <div class="seg" role="group" aria-label="Resistor series">
                {#each [['E12', 'E12'], ['E24', 'E24'], ['E96', 'E96']] as [v, l] (v)}<button class:active={String(app.series) === String(v)} aria-pressed={String(app.series) === String(v)} onclick={() => setApp('series', v as never)}>{l}</button>{/each}
              </div>
            <div class="divider"></div>
            <strong>Hex style</strong><small>How hex values are written in results</small>
            <div class="seg" role="group" aria-label="Hex style">
                {#each [['0x', '0x1F'], ['h', '1Fh'], ['plain', '1F']] as [v, l] (v)}<button class:active={String(app.hexStyle) === String(v)} aria-pressed={String(app.hexStyle) === String(v)} onclick={() => setApp('hexStyle', v as never)}>{l}</button>{/each}
              </div>
            <div class="divider"></div>
            <strong>Wire size</strong><small>How the wire gauge calculator starts</small>
            <div class="seg" role="group" aria-label="Wire size">
                {#each [['awg', 'AWG'], ['mm2', 'mm²']] as [v, l] (v)}<button class:active={String(app.wire) === String(v)} aria-pressed={String(app.wire) === String(v)} onclick={() => setApp('wire', v as never)}>{l}</button>{/each}
              </div>
          </div>
        {/if}
        {#if hasTool('bus-protocol-simulators')}
          <div class="between sub"><h3>USB serial</h3></div>
          <div class="card form">
            <small>Starting baud rate for the bus simulator's USB receive</small>
            <button class="unit pill" aria-haspopup="dialog" onclick={() => openSheet({ title: 'Starting baud rate', items: BAUDS.map(b => ({ value: String(b), label: b.toLocaleString('en-US') + ' baud' })), current: String(serialBaud), set: v => setSerialBaud(Number(v)) })}><span>{serialBaud.toLocaleString('en-US')} baud</span>{@render ic('chev')}</button>
            <div class="divider"></div>
            <div class="between res"><div><strong>Keep the screen on</strong><small>While an adapter is streaming, so the trace keeps updating</small></div>
              <button class="toggle" class:on={keepAwake} aria-pressed={keepAwake} aria-label="Keep the screen on" onclick={() => setKeepAwake(!keepAwake)}></button></div>
          </div>
        {/if}
        {#if converters}
          <div class="between sub"><h3>Units</h3></div>
          <div class="card" data-app-settings="units">
            <strong>Measurement system</strong><small>Which units each converter opens with</small>
            <div class="seg" role="group" aria-label="Measurement system">
                {#each [['metric', 'Metric'], ['imperial', 'Imperial']] as [v, l] (v)}<button class:active={String(app.system) === String(v)} aria-pressed={String(app.system) === String(v)} onclick={() => setApp('system', v as never)}>{l}</button>{/each}
              </div>
            {#if app.system === 'imperial'}
              <small style="margin-top:14px;display:block">Gallons, pints and fluid ounces</small>
              <div class="seg" role="group" aria-label="Imperial measures">
                {#each [['us', 'US'], ['uk', 'UK']] as [v, l] (v)}<button class:active={String(app.imperial) === String(v)} aria-pressed={String(app.imperial) === String(v)} onclick={() => setApp('imperial', v as never)}>{l}</button>{/each}
              </div>
              <small style="margin-top:6px;display:block">UK also uses stone for body weight.</small>
            {/if}
            <div class="divider"></div>
            <strong>Number format</strong><small>How results are written</small>
            <div class="seg" role="group" aria-label="Number format">
                {#each [['en', '1,234.5'], ['eu', '1.234,5'], ['space', '1 234,5']] as [v, l] (v)}<button class:active={String(app.numberFormat) === String(v)} aria-pressed={String(app.numberFormat) === String(v)} onclick={() => setApp('numberFormat', v as never)}>{l}</button>{/each}
              </div>
            <div class="divider"></div>
            <div class="between res"><div><strong>Fractions for inches</strong><small>Shows 3/8 in beside 0.375 in</small></div>
              <button class="toggle" class:on={app.fractions} aria-pressed={app.fractions} aria-label="Fractions for inches" onclick={() => setApp('fractions', !app.fractions)}></button></div>
          </div>
        {/if}
        {#if FLAVOR === 'security'}
          <div class="between sub"><h3>Security</h3></div>
          <div class="card" data-app-settings="security">
            <div class="between res"><div><strong>Clear copied text</strong><small>Wipes the clipboard after you copy a password, key or code</small></div>
              <button class="toggle" class:on={app.clearClip} aria-pressed={app.clearClip} aria-label="Clear copied text" onclick={() => setApp('clearClip', !app.clearClip)}></button></div>
            {#if app.clearClip}
              <div class="seg" role="group" aria-label="Clear after">
                {#each [[15, '15 s'], [30, '30 s'], [60, '1 min'], [120, '2 min']] as [v, l] (v)}<button class:active={String(app.clearAfter) === String(v)} aria-pressed={String(app.clearAfter) === String(v)} onclick={() => setApp('clearAfter', v as never)}>{l}</button>{/each}
              </div>
            {/if}
            <div class="divider"></div>
            <div class="between res"><div><strong>Hide secrets</strong><small>Passwords and keys show as dots until you tap them</small></div>
              <button class="toggle" class:on={app.hideSecrets} aria-pressed={app.hideSecrets} aria-label="Hide secrets" onclick={() => setApp('hideSecrets', !app.hideSecrets)}></button></div>
            <div class="divider"></div>
            <div class="between res"><div><strong>Never remember secrets</strong><small>Passwords, keys and passphrases are left out of Remember my values</small></div>
              <button class="toggle" class:on={app.forgetSecrets} aria-pressed={app.forgetSecrets} aria-label="Never remember secrets" onclick={() => setApp('forgetSecrets', !app.forgetSecrets)}></button></div>
          </div>
          <div class="between sub"><h3>Password defaults</h3></div>
          <div class="card" data-app-settings="passwords">
            <strong>Length</strong>
            <div class="seg" role="group" aria-label="Password length">
                {#each [[12, '12'], [16, '16'], [20, '20'], [24, '24'], [32, '32']] as [v, l] (v)}<button class:active={String(app.pwLength) === String(v)} aria-pressed={String(app.pwLength) === String(v)} onclick={() => setApp('pwLength', v as never)}>{l}</button>{/each}
              </div>
            <div class="divider"></div>
            <strong>Characters</strong>
            <div class="seg" role="group" aria-label="Characters">
              {#each [['pwLower', 'a–z'], ['pwUpper', 'A–Z'], ['pwDigits', '0–9'], ['pwSymbols', '#$&']] as [k, l] (k)}{@const key = k as 'pwLower' | 'pwUpper' | 'pwDigits' | 'pwSymbols'}<button class:active={app[key]} aria-pressed={app[key]} onclick={() => { const on = !app[key]; if (on || ['pwLower', 'pwUpper', 'pwDigits', 'pwSymbols'].filter(x => app[x as typeof key]).length > 1) setApp(key, on); }}>{l}</button>{/each}
            </div>
            <div class="divider"></div>
            <div class="between res"><div><strong>Allow look-alikes</strong><small>Characters like l, I, 1, O and 0</small></div>
              <button class="toggle" class:on={app.pwLookalikes} aria-pressed={app.pwLookalikes} aria-label="Allow look-alikes" onclick={() => setApp('pwLookalikes', !app.pwLookalikes)}></button></div>
          </div>
        {/if}
        {#if converters && !pro.on}
        <div class="between sub"><h3>Results</h3></div>
        <div class="card">
          <strong>Precision</strong><small>Significant digits in a conversion. Auto shows up to 10 and drops trailing zeros.</small>
          <div class="seg" role="group" aria-label="Precision">
            {#each [['auto', 'Auto'], ['4', '4'], ['6', '6'], ['8', '8']] as [v, l] (v)}<button class:active={precision === v} aria-pressed={precision === v} onclick={() => setPrecision(v as 'auto' | '4' | '6' | '8')}>{l}</button>{/each}
          </div>
        </div>
        {/if}
        <div class="between sub"><h3>Your data</h3></div>
        <div class="card">
          {#each [['Saved conversions', saved.length, clearSaved], ['Favourites', favs.length, clearFavs], ['History', recent.length, clearHistory]].slice(converters ? 0 : 1) as [label, n, fn], i (label)}
            {#if i}<div class="divider"></div>{/if}
            <div class="between res"><div><strong>{label}</strong><small>{n} {n === 1 ? 'item' : 'items'}</small></div>
              <button class="link" disabled={!n} onclick={() => ask(`Clear ${String(label).toLowerCase()}?`, 'This removes them from this phone and cannot be undone.', fn as () => void)}>Clear</button></div>
          {/each}
        </div>
        <div class="between sub"><h3>Advanced</h3></div>
        <div class="card adv" data-pro="settings">
          <div class="between res"><div><strong>Professional mode</strong><small>Adds sources, working and precision to tool screens</small></div>
            <button class="toggle" class:on={pro.on} aria-pressed={pro.on} aria-label="Professional mode" onclick={() => setPro('on', !pro.on)}></button></div>
          {#if pro.on}
            <div class="divider"></div>
            <strong>Significant figures</strong><small>For results; Auto keeps the app's usual rounding</small>
            <div class="seg" role="group" aria-label="Significant figures">
              {#each ['auto', '3', '4', '6', '8'] as v (v)}<button class:active={pro.sig === v} aria-pressed={pro.sig === v} onclick={() => setPro('sig', v as Sig)}>{v === 'auto' ? 'Auto' : v}</button>{/each}
            </div>
            <div class="divider"></div>
            <div class="between res"><div><strong>Scientific notation</strong><small>Very large and very small results as 1.23 × 10⁻⁴</small></div>
              <button class="toggle" class:on={pro.sci} aria-pressed={pro.sci} aria-label="Scientific notation" onclick={() => setPro('sci', !pro.sci)}></button></div>
            <div class="divider"></div>
            <div class="between res"><div><strong>Show sources</strong><small>Where each result's numbers come from, with the date they were checked</small></div>
              <button class="toggle" class:on={pro.sources} aria-pressed={pro.sources} aria-label="Show sources" onclick={() => setPro('sources', !pro.sources)}></button></div>
            {#if converters}
              <div class="divider"></div>
              <div class="between res"><div><strong>Batch conversion</strong><small>A box under each converter to convert a list of values at once</small></div>
                <button class="toggle" class:on={pro.batch} aria-pressed={pro.batch} aria-label="Batch conversion" onclick={() => setPro('batch', !pro.batch)}></button></div>
            {/if}
            {#if FLAVOR && APP_EXTRAS[FLAVOR]?.length}
              <div class="divider"></div>
              <div class="extras"><strong>Also in {FLAVOR_NAME}</strong>
                <ul>{#each APP_EXTRAS[FLAVOR] ?? [] as x (x)}<li>{x}</li>{/each}</ul></div>
            {/if}
            {#if FLAVOR && APP_DATA[FLAVOR]?.length}
              <div class="divider"></div>
              <strong>Reference data</strong><small>Last checked {checkedText()}</small>
              <ul class="datalist">{#each APP_DATA[FLAVOR] ?? [] as x (x)}<li>{x}</li>{/each}</ul>
            {/if}
          {/if}
        </div>
        <div class="between sub"><h3>About</h3></div>
        <div class="card">
          {#each [[FLAVOR_NAME, 'App'], [APP_VERSION, 'Version'], [converters ? `${converters} · ${unitTotal.toLocaleString('en-US')}` : `${metas.length} · ${calcTotal}`, BRAND.countLabel], ['convertFlow', 'Made by']] as [v, l], i (l)}
            {#if i}<div class="divider"></div>{/if}
            <div class="between res"><small>{l}</small><strong>{v}</strong></div>
          {/each}
        </div>
        <div class="card">
          <small>{FLAVOR_NAME} is part of convertFlow. {converters ? 'Conversions run' : 'Everything runs'} on your device and nothing is uploaded.</small>
          {#each [['convertFlow website', 'https://convertflow.live'], ['Privacy policy', 'https://convertflow.live/privacy'], ['Support', 'https://convertflow.live/support']] as [l, u] (l)}
            <div class="divider"></div>
            <button class="list" onclick={() => openLink(u)}><div><strong>{l}</strong></div>{@render ic('chev')}</button>
          {/each}
        </div>
        <div class="formula">© 2026 convertFlow</div>

      {:else if view.k === 'tool'}
        {@const m = getMeta(view.id)}
        <div class="between bar"><button class="circle" aria-label="Back" onclick={back}>{@render ic('back')}</button><h3>{m?.name}</h3><span class="circle ghost"></span></div>
        {#if partsOf(view.id)}
          {#each partsOf(view.id) ?? [] as [group, list], gi (group)}
            <div class="between sub"><h3>{group}</h3></div>
            <div class="card">
              {#each list as x, i (x.id)}{#if i}<div class="divider"></div>{/if}{@render plainRow(x.name, count(x), () => openConv((view as { id: string }).id, x.id))}{/each}
            </div>
          {/each}
        {:else if loaded[view.id]?.custom && CUSTOM_VIEWS[loaded[view.id].custom!] && !loaded[view.id].modes?.length}
          {@const d = loaded[view.id]}
          <div class="card sp custom" data-custom={d.custom}>
            {#await CUSTOM_VIEWS[d.custom!]()}<div class="loadrow" aria-busy="true"><span class="cf-spinner" aria-hidden="true"></span><small>Opening {d.name}…</small></div>{:then mod}<mod.default def={d} />{:catch}<div class="formula err" role="alert">This tool could not load.</div>{/await}
          </div>
        {:else}
          {#each modeGroups(view.id) as [group, list], gi (group)}
            {#if group}<div class="between sub"><h3>{group}</h3></div>{/if}
            <div class="card" class:sp={!group}>
              {#each list as md, i (md.value)}{#if i}<div class="divider"></div>{/if}{@render plainRow(md.label, modeBrief((view as { id: string }).id, md.value) ?? aboutLine((view as { id: string }).id, md.value), () => openMode((view as { id: string }).id, md.value))}{/each}
            </div>
          {:else}<div class="loadrow" aria-busy="true"><span class="cf-spinner" aria-hidden="true"></span><small>Loading calculators…</small></div>{/each}
        {/if}

      {:else if view.k === 'conv' && conv}
        {@const cab = loaded[(view as { tool: string }).tool]?.aboutByMode?.[conv.id]}
        {@const tid = view.tool}
        <div class="between bar">
          <button class="circle" aria-label="Back" onclick={back}>{@render ic('back')}</button><h3>{getMeta(tid)?.name}</h3>
          <button class="circle" class:fav={favs.includes(conv.id)} aria-pressed={favs.includes(conv.id)} aria-label="Favourite" onclick={() => toggleFav(conv.id)}>{@render ic('star')}</button>
        </div>
        <div class="chips">
          {#each (partsOf(tid) ?? []).flatMap(g => g[1]) as x (x.id)}<button class="chip" class:active={x.id === conv.id} onclick={() => openConv(tid, x.id)}>{x.name}</button>{/each}
        </div>
        <div class="card convert" style="margin:0">
          <div class="between"><small>From</small><button class="link" onclick={() => (amount = '')}>Clear</button></div>
          <div class="amtrow">
            <input class="amount" type="text" inputmode="decimal" autocomplete="off" aria-label="Amount" use:field={convKb} value={amount} oninput={(e) => (amount = e.currentTarget.value)} />
            <div class="stepper"><button class="circle" aria-label="Decrease" onclick={() => (amount = stepped(amount, -1))}>−</button><button class="circle" aria-label="Increase" onclick={() => (amount = stepped(amount, 1))}>+</button></div>
          </div>
          <button class="unit" aria-label="From unit" aria-haspopup="dialog" onclick={() => openPicker('from')}><span>{labelOf(from)}</span>{@render ic('chev')}</button>
        </div>
        <button class="swap" aria-label="Swap units" onclick={swap}>{@render ic('swap')}</button>
        <div class="result convert">
          <div class="between"><small>To</small></div>
          <div class="amount copy" role="button" tabindex="0" aria-label="Copy result" onclick={() => result.text && copyText(result.text)} onkeydown={(e) => e.key === 'Enter' && result.text && copyText(result.text)}>{(result.text ?? '—')}</div>
          <button class="unit" aria-label="To unit" aria-haspopup="dialog" onclick={() => openPicker('to')}><span>{labelOf(to)}</span>{@render ic('chev')}</button>
        </div>
        {#if result.err !== undefined}<div class="formula err" role="alert">{result.err}</div>{:else}<div class="formula">{formula}</div>{#if frac}<div class="formula" data-fraction>About {frac} in, to the nearest 1/16 inch</div>{/if}{/if}
        {#if pro.on}
          {#if pro.sources}<p class="srcline">{sourceFor(tid, conv.id)} · checked {checkedText()}</p>{/if}
          <div class="card working" data-pro="working">
            <div class="whead"><strong>How this was worked out</strong>
              <button class="cpy" aria-label="Copy the result and how it was worked out" onclick={() => copyText(`${summary}\n${convWorking}${pro.sources ? `\nSource: ${sourceFor(tid, conv.id)} (checked ${checkedText()})` : ''}`)}>{@render ic('copy')}</button></div>
            <code>{convWorking}</code>
            {#if result.text}<small>{amount || 0} {from} = <b>{result.text}</b> {to}</small>{/if}
          </div>
          {#if pro.batch}
          <div class="between sub"><h3>Batch conversion</h3>{#if batch}<button class="link" onclick={() => (batch = '')}>Clear</button>{/if}</div>
          <div class="card batch" data-pro="batch">
            <small>Paste values in {from}, one to a line, to convert them all to {to}</small>
            <textarea rows="4" aria-label="Values to convert" placeholder={'1\n2.5\n10'} bind:value={batch}></textarea>
            {#if batchRows.length}
              <div class="between thead"><small>{from}</small><small>{to}</small></div>
              {#each batchRows as r, i (i)}<div class="divider"></div><div class="between res"><small>{r.in}</small><strong>{r.out}</strong></div>{/each}
              <button class="btn" onclick={() => copyText(batchRows.map(r => `${r.in} ${from}\t${r.out} ${to}`).join('\n'))}>{@render ic('copy')} Copy all</button>
            {/if}
          </div>
          {/if}
          <div class="between sub"><h3>Your units</h3></div>
          <div class="card form custom" data-pro="custom">
            {#each customUnits[conv.id] ?? [] as c (c.name)}
              <div class="between res"><div><strong>{c.name}</strong><small>1 {c.name} = {fmt(c.factor)} {c.ref}</small></div><button class="link" onclick={() => removeCustom(conv.id, c.name)}>Remove</button></div><div class="divider"></div>
            {/each}
            <small>Add a unit of your own to this converter</small>
            <input class="entry" type="text" autocomplete="off" aria-label="Unit name" placeholder="Name, such as stride" bind:value={cuName} />
            <div class="cu"><span>1 = </span><input class="entry" type="text" inputmode="decimal" autocomplete="off" aria-label="How many of the other unit" placeholder="0.75" bind:value={cuFactor} />
              <select class="entry" aria-label="Other unit" bind:value={cuRef}>{#each conv.units.filter(u => typeof u[2] === 'number' && !(customUnits[conv.id] ?? []).some(c => c.name === u[0])) as u (u[0])}<option value={u[0]}>{u[0]}</option>{/each}</select></div>
            {#if cuErr}<small class="err" role="alert">{cuErr}</small>{/if}
            <button class="btn" onclick={addCustom}>Add unit</button>
          </div>
        {/if}
        <div class="actionrow">
          <button class="btn" onclick={saveConversion}>{@render ic('bookmark')} Save conversion</button>
          <button class="circle" aria-label="Share as a card" onclick={openCard}>{@render ic('share')}</button>
        </div>
        <div class="between sub"><h3>Recent conversions</h3><button class="link" onclick={() => { saved = []; store('saved', saved); }}>Clear</button></div>
        <div class="card">
          {#each saved as s, i (s.at)}{#if i}<div class="divider"></div>{/if}
            <div class="list"><div class="icon {tint(i)}">{@render ic('ruler')}</div><div><strong>{s.text}</strong><small>{s.name} · {when(s.at)}</small></div>{@render ic('clock')}</div>
          {:else}<small>No conversions yet</small>{/each}
        </div>

        <div class="between sub"><h3>All units</h3></div>
        <div class="card all">
          <div class="between thead"><small>Unit</small><small>Value</small></div>
          <div class="divider"></div>
          {#each allRows as r, i (r.key)}
            {#if i}<div class="divider"></div>{/if}
            <button class="between res unitrow" class:hl={r.key === to} aria-label={`Convert to ${r.label}`} onclick={() => (to = r.key)}><small>{r.label}</small><strong>{r.text}</strong></button>
          {/each}
        </div>
        {#if cab}
          <div class="between sub"><h3>About</h3></div>
          <div class="card about"><strong>{cab.title}</strong>{#each cab.text as p}<p>{p}</p>{/each}</div>
        {/if}

      {:else if view.k === 'mode' && mDef}
        {@const md = mDef.modes?.find(x => x.value === (view as { mode: string }).mode)}
        {@const fk = `${(view as { tool: string }).tool}::${(view as { mode: string }).mode}`}
        <div class="between bar"><button class="circle" aria-label="Back" onclick={back}>{@render ic('back')}</button><h3>{md?.label ?? TOOL_NAME[mDef.id] ?? mDef.name}</h3>
          {#if converters}<span class="circle ghost"></span>{:else}<button class="circle" class:fav={favs.includes(fk)} aria-pressed={favs.includes(fk)} aria-label="Favourite" onclick={() => toggleFav(fk)}>{@render ic('star')}</button>{/if}</div>
        {#if (view as { tool: string }).tool === 'bus-protocol-simulators' && (view as { mode: string }).mode.startsWith('lab-')}
          <!-- the web app's bus simulator: edit frames, replay them, or receive from a USB serial adapter -->
          <div class="card sp custom" data-custom="buslab">
            {#await import('../toolkit/BusLab.svelte')}<div class="loadrow" aria-busy="true"><span class="cf-spinner" aria-hidden="true"></span><small>Opening the simulator…</small></div>{:then lab}<lab.default initial={(view as { mode: string }).mode.slice(4)} />{:catch}<div class="formula err" role="alert">The simulator could not load.</div>{/await}
          </div>
        {:else}
        {#if mKind === 'files'}
          {@const many = mDef.multipleByMode?.[(view as { mode: string }).mode] ?? mDef.multiple ?? false}
          <div class="card form filepick" data-files>
            <small>{many ? 'Files' : 'File'}</small>
            <label class="btn pickbtn">{@render ic('file')}<span>{mFiles.length ? (many ? 'Choose other files' : 'Choose another file') : (many ? 'Choose files' : 'Choose a file')}</span>
              <input type="file" class="vh" accept={mDef.acceptByMode?.[(view as { mode: string }).mode] ?? mDef.accept ?? undefined} multiple={many} onchange={(e) => { mFiles = [...(e.currentTarget.files ?? [])]; }} /></label>
            {#each mFiles as f (f.name + f.size)}<div class="between fileline"><span>{f.name}</span><small>{f.size < 1024 ? `${f.size} B` : f.size < 1048576 ? `${(f.size / 1024).toFixed(1)} KB` : `${(f.size / 1048576).toFixed(1)} MB`}</small></div>{/each}
            {#if !mFiles.length}<small class="hint">The file stays on your phone. Nothing is uploaded.</small>{/if}
          </div>
        {/if}
        {#if mKind === 'text' || mKind === 'two'}
          <div class="card form">
            <small>{inLabel(1)}</small>
            <textarea class="entry area" rows="5" aria-label={inLabel(1)} placeholder={mDef.placeholderByMode?.[(view as { mode: string }).mode] ?? mDef.placeholder ?? ''} bind:value={mInput}></textarea>
            {#if mKind === 'two'}<div class="divider"></div><small>{inLabel(2)}</small><textarea class="entry area" rows="5" aria-label={inLabel(2)} bind:value={mInput2}></textarea>{/if}
          </div>
        {/if}
        {#if mFields.length}<div class="card form">
          {#each mFields as o, i (o.key)}
            {#if i}<div class="divider"></div>{/if}
            {#if o.type !== 'checkbox'}<small>{fieldLabel(o)}</small>{/if}
            {#if o.type === 'select'}
              <button class="unit pill" aria-haspopup="dialog" onclick={() => openChoice(o)}><span>{choiceLabel(o)}</span>{@render ic('chev')}</button>
            {:else if o.type === 'checkbox'}
              <div class="between"><span>{fieldLabel(o)}</span><button class="toggle" class:on={!!mOpts[o.key]} aria-pressed={!!mOpts[o.key]} aria-label={o.label} onclick={() => (mOpts[o.key] = !mOpts[o.key])}></button></div>
            {:else}
              <div class="amtrow">
                <input class="entry" type="text" autocomplete="off" aria-label={o.label} use:field={keyboardFor(o)} value={o.type === 'number' ? shown(o.key) : (mOpts[o.key] as string)}
                  oninput={(e) => { const t = e.currentTarget.value; if (o.type === 'number') { typed[o.key] = t; mOpts[o.key] = readNum(t); } else mOpts[o.key] = t; }} />
                {#if o.type === 'number'}<div class="stepper"><button class="circle" aria-label="Decrease" onclick={() => { mOpts[o.key] = stepOpt(o, -1); delete typed[o.key]; }}>−</button><button class="circle" aria-label="Increase" onclick={() => { mOpts[o.key] = stepOpt(o, 1); delete typed[o.key]; }}>+</button></div>{/if}
              </div>
              {#if outOfRange(o, mOpts[o.key])}<small class="range" role="alert">{outOfRange(o, mOpts[o.key])}</small>{/if}
            {/if}
          {/each}
        </div>{/if}
        {#if ONLINE_MODES[(view as { tool: string }).tool]?.includes((view as { mode: string }).mode)}<div class="formula">Uses live data, so it needs an internet connection.</div>{/if}
        {#if mErr && mPrompt}<div class="formula prompt" role="status">{mErr}</div>
        {:else if mErr}<div class="formula err" role="alert">{mErr}</div>
        {:else if mOut}
          <!-- marks where the result starts, for the "see the result" button -->
          <div class="resmark" bind:this={resEl}></div>
          {#if mOut.html}<HtmlOut html={mOut.html} />{/if}
          <PhoneCalc out={mOut} about={mDef.aboutByMode?.[(view as { mode: string }).mode]} name={md?.label ?? TOOL_NAME[mDef.id] ?? mDef.name} calcLayout={!!mDef.calcLayout} copy={copyText}
            tidy={(v: string, label?: string) => tidyValue(v, FLAVOR, app, pro.on, label)} secret={FLAVOR === 'security' && app.hideSecrets && secretResult((view as { tool: string }).tool, (view as { mode: string }).mode)}
            pro={pro.on ? pro : undefined} proInfo={pro.on ? { source: sourceFor((view as { tool: string }).tool, (view as { mode: string }).mode, mDef.countryAware ? getCountry(country).code : undefined), inputs: mFields.filter(o => o.type !== 'checkbox' || mOpts[o.key]).map(o => [fieldLabel(o), o.type === 'select' ? choiceLabel(o) : o.type === 'checkbox' ? 'Yes' : String(mOpts[o.key] ?? '')] as [string, string]).concat(mKind === 'text' && mInput.trim() ? [[inLabel(1), mInput.trim().slice(0, 120) + (mInput.trim().length > 120 ? '…' : '')]] : []), scenarios: FLAVOR === 'business' && !!mOut.calc, advice: FLAVOR === 'business' } : undefined} />
          {#each mOut.files ?? [] as f (f.name)}<button class="btn" style="margin-bottom:10px" onclick={() => { buzz(); void saveFile(f.name, f.blob); }}>{@render ic('download')} Save or share {f.name}</button>{/each}
          {#if resBelow && !kp}
            {@const head = mOut.calc?.headline ? `${mOut.calc.headline.label}: ${mOut.calc.headline.value}` : mOut.stats?.[0] ? `${mOut.stats[0][0]}: ${mOut.stats[0][1]}` : 'See the result'}
            <button class="jump" onclick={showResult}><span>{head}</span>{@render ic('chev')}</button>
          {/if}
        {/if}
        {/if}
      {/if}
    </div>
  </div>

  {#if kp}<Keypad kb={kp.kb} hasNext={kp.next} onkey={padKey} />{/if}
  <div class="nav">
    {#each NAV as n (n.id)}
      <button class:active={tab === n.id} aria-label={n.label} aria-current={tab === n.id ? 'page' : undefined} onclick={() => pickTab(n.id)}>{@render ic(n.icon)}{#if tab === n.id}{n.label}{/if}</button>
    {/each}
  </div>
  {#if card}
    <div class="overlay" role="presentation" onclick={closeCard}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label="Share conversion" tabindex="-1" onclick={(e) => e.stopPropagation()}>
        <div class="between"><h3>Share</h3><button class="circle" aria-label="Close" onclick={closeCard}>{@render ic('close')}</button></div>
        <img class="cardimg" src={card.url} alt="Conversion card: {card.text}" />
        <div class="stack">
          <button class="btn" onclick={sendCard}>{@render ic('share')} Share card</button>
          <button class="btn outline" onclick={() => { const t = card?.text ?? ''; closeCard(); shareText(t); }}>Share as text</button>
        </div>
      </div>
    </div>
  {/if}
  {#if confirmBox}
    <div class="overlay center" role="presentation" onclick={() => (confirmBox = null)}>
      <div class="modal" role="alertdialog" aria-modal="true" aria-label={confirmBox.title} tabindex="-1" onclick={(e) => e.stopPropagation()}>
        <h3>{confirmBox.title}</h3><p>{confirmBox.text}</p>
        <div class="stack"><button class="btn danger" onclick={() => { confirmBox?.ok(); confirmBox = null; }}>Clear</button><button class="btn outline" onclick={() => (confirmBox = null)}>Cancel</button></div>
      </div>
    </div>
  {/if}
  {#if sheet}
    <div class="overlay" role="presentation" onclick={closePicker}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={sheet.title} tabindex="-1" onclick={(e) => e.stopPropagation()}>
        <div class="between"><h3>{sheet.title}</h3><button class="circle" aria-label="Close" onclick={closePicker}>{@render ic('close')}</button></div>
        {#if sheet.items.length > 8}<label class="search sheetsearch">{@render ic('search')}<input type="search" placeholder="Search" aria-label="Search" bind:value={pq} /></label>{/if}
        <div class="pick">
          {#each pickList as u, i (u.value)}
            {#if i}<div class="divider"></div>{/if}
            <button class="list" onclick={() => pick(u.value)} aria-current={sheet.current === u.value ? 'true' : undefined}>
              <div><strong>{u.label}</strong>{#if u.sub}<small>{u.sub}</small>{/if}</div>
              {#if sheet.current === u.value}{@render ic('check')}{/if}
            </button>
          {:else}<small>No matches</small>{/each}
        </div>
      </div>
    </div>
  {/if}
  {#if toast}<div class="toast" role="status">{toast}</div>{/if}
</div>

<style>
  /* Tokens, type and component rules copied from preview.html. */
  .shell {
    --bg: #f1f4f2; --card: #fff; --ink: #292d37; --muted: #68717c; --line: #e6eae9; --primary: #292d37; --on: #fff;
    --blue: #d9edf9; --cream: #f8f1e2; --purple: #e9e5f4; --mint: #dceee7; --red: #ffe4df; --shadow: 0 4px 15px #20363305;
    /* names the existing tool screens read */
    --surface: var(--card); --border: var(--line); --ink-dim: var(--ink); --accent: #2f7fc4;
    display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--bg); color: var(--ink);
    font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: calc(14px * var(--ts, 1));
    padding-top: max(env(safe-area-inset-top, 0px), var(--sat, 0px));
    padding-left: max(env(safe-area-inset-left, 0px), var(--sal, 0px)); padding-right: max(env(safe-area-inset-right, 0px), var(--sar, 0px));
  }
  .shell.dark {
    --bg: #20242c; --card: #2b303a; --ink: #f4f5f7; --muted: #b1bac8; --line: #3c424e; --primary: #b3d4dd; --on: #20242c;
    --blue: #263f50; --cream: #493e30; --purple: #403950; --mint: #253f39; --red: #503336; --shadow: none; --accent: #7cc0f2;
  }
  * { box-sizing: border-box; }
  .shell.switching, .shell.switching * { transition: background-color .35s ease, color .35s ease, border-color .35s ease, fill .35s ease, stroke .35s ease, box-shadow .35s ease; }
  svg { width: 21px; height: 21px; fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; flex-shrink: 0; vertical-align: middle; }
  button, input, select { font: inherit; color: inherit; }
  button { cursor: pointer; border: 0; background: none; padding: 0; transition: .2s; }
  button:active { transform: scale(.96); }
  button:focus-visible, input:focus-visible, select:focus-visible { outline: 3px solid var(--focus, #55b3fa); outline-offset: 3px; }
  h2, h3, p { margin: 0; }
  strong { display: block; }
  .card > small { display: block; margin: 2px 0 0; }
  h2 { font-size: calc(24px * var(--ts, 1)); letter-spacing: -.9px; font-weight: 650; }
  h3 { font-size: calc(17px * var(--ts, 1)); letter-spacing: -.45px; font-weight: 650; }
  small { color: var(--muted); font-size: calc(12px * var(--ts, 1)); line-height: 1.5; }
  small.range { display: block; margin-top: 6px; color: var(--err, #d0473f); font-weight: 600; }
  .scroll { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; -webkit-overflow-scrolling: touch; }
  .content { padding: 10px 18px 20px; }
  .between { display: flex; align-items: center; justify-content: space-between; }
  .bar h3 { flex: 1; text-align: left; padding: 0 6px 0 10px; line-height: 1.2; font-size: calc(16px * var(--ts, 1)); }
  .sub { margin: 22px 0 13px; }
  .link { font-size: calc(12px * var(--ts, 1)); font-weight: 550; color: var(--muted); }
  .circle { display: grid; place-items: center; border-radius: 50%; width: 42px; height: 42px; background: var(--card); flex-shrink: 0; }
  .endcap { display: flex; align-items: center; gap: 10px; }
  /* the app's name opens the page, small, with Flow in the app's colour and the rest in the text colour */
  .hello { min-width: 0; display: flex; align-items: center; gap: 8px; }
  .protag { font-size: calc(11px * var(--ts, 1)); font-weight: 700; letter-spacing: .04em; padding: 3px 8px; border-radius: 999px; color: var(--key-accent, var(--accent)); background: color-mix(in srgb, var(--key-accent, var(--accent)) 14%, transparent); min-height: 24px; }
  .prohint { display: flex; align-items: center; gap: 10px; background: var(--card); border-radius: 18px; padding: 8px 8px 8px 16px; margin: -7px 0 12px; box-shadow: var(--shadow); }
  .prohint span { flex: 1; min-width: 0; display: grid; gap: 1px; line-height: 1.25; }
  .prohint b { color: var(--ink); font-weight: 600; font-size: calc(14px * var(--ts, 1)); }
  .prohint small { color: var(--muted); font-size: calc(12px * var(--ts, 1)); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .phx { width: 36px; height: 36px; display: grid; place-items: center; border-radius: 50%; color: var(--muted); flex-shrink: 0; }
  .phx :global(svg) { width: 16px; height: 16px; } .hello h2 { font-size: calc(20px * var(--ts, 1)); letter-spacing: -.4px; font-weight: 650; color: var(--ink); } .hello h2 .flow { color: var(--key-accent, var(--accent)); }
  .circle.ghost { background: none; }
  .circle.fav svg { fill: #edb95c; stroke: #edb95c; }
  .icon { display: grid; place-items: center; border-radius: 15px; width: 44px; height: 44px; background: var(--card); flex-shrink: 0; color: #292d37; }
  .icon svg { width: 23px; height: 23px; }
  .dark .icon { color: var(--ink); }
  .list.plain { min-height: 52px; } .list.plain > div { padding-left: 2px; }
  .empty strong { display: block; margin-bottom: 4px; } .empty small { color: var(--muted); line-height: 1.5; }
  .icon.brand { background: var(--tint); color: var(--key-accent, var(--accent)); }
  .blue { background: var(--blue); } .cream { background: var(--cream); } .purple { background: var(--purple); } .mint { background: var(--mint); } .red { background: var(--red); }
  .search { display: flex; align-items: center; gap: 10px; background: var(--card); padding: 4px 16px; border-radius: 24px; color: var(--muted); margin: 19px 0; }
  .search input { min-height: 44px; border: 0; background: transparent; outline: none; min-width: 0; width: 100%; -webkit-appearance: none; appearance: none; color: var(--ink); }
  .search input::placeholder { color: var(--muted); }
  .hero { background: none; padding: 19px; border-radius: 25px; position: relative; overflow: hidden; min-height: 180px; display: flex; flex-direction: column; justify-content: center; align-items: flex-start; gap: 8px; }
  .hero h2 { font-size: calc(18px * var(--ts, 1)); max-width: 52%; line-height: 1.15; position: relative; }
  .hero .badge { position: relative; font-size: calc(12px * var(--ts, 1)); font-weight: 600; color: var(--ink); padding: 5px 11px; border-radius: 20px; background: color-mix(in srgb, var(--card) 72%, transparent); }
  /* the counts stay in the left half, clear of the picture: each count keeps its words together and wraps as a whole */
  .hero .btn { position: relative; }
  .resume { padding: 12px 16px; }
  .hero .bg { position: absolute; inset: 0; background: center / cover no-repeat; transition: opacity .4s ease; }
  /* no fill behind the graphic: the banner sits on the page's own colour in light and dark */
  .hero .bg.lt { background-color: transparent; } .hero .bg.dk { background-color: transparent; opacity: 0; }
  .dark .hero .bg.lt { opacity: 0; } .dark .hero .bg.dk { opacity: 1; }
  .filepick .pickbtn { position: relative; margin-top: 10px; background: var(--bg); color: var(--ink); }
  .filepick .vh { position: absolute; width: 1px; height: 1px; opacity: 0; overflow: hidden; }
  .filepick .fileline { margin-top: 10px; gap: 10px; } .filepick .fileline span { min-width: 0; overflow-wrap: anywhere; font-weight: 550; }
  .filepick .hint { display: block; margin-top: 10px; }
  .btn { background: var(--primary); color: var(--on); border-radius: 25px; display: flex; justify-content: center; align-items: center; gap: 9px; font-weight: 600; padding: 15px 18px; min-height: 49px; width: 100%; }
  .btn svg { width: 18px; height: 18px; }
  .btn.mini { font-size: calc(12px * var(--ts, 1)); min-height: 44px; width: auto; padding: 10px 15px; margin-top: 5px; border-radius: 24px; position: relative; }
  .toolgrid { display: grid; grid-template-columns: 1fr 1fr; grid-auto-rows: 1fr; gap: 10px; }
  .tool { border-radius: 22px; text-align: left; padding: 14px; background: var(--card); position: relative; min-height: 117px; box-shadow: var(--shadow); min-width: 0; display: flex; flex-direction: column; align-items: flex-start; justify-content: flex-start; }
  .tool strong { display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; font-size: calc(14px * var(--ts, 1)); letter-spacing: -.3px; line-height: 1.25; margin: 12px 0 4px; overflow-wrap: anywhere; }
  .tool small { font-size: calc(11px * var(--ts, 1)); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
  .tool .arr { position: absolute; right: 13px; top: 15px; color: var(--muted); }
  /* Popular tools: a band of the app's tint across the top of each card, with the tool's icon in the accent */
  .tool .icon { width: calc(100% + 28px); height: 54px; margin: -14px -14px 0; border-radius: 22px 22px 0 0; }
  .tool .icon svg { width: 26px; height: 26px; }
  .arr svg { width: 16px; height: 16px; }
  .card { background: var(--card); padding: 16px; border-radius: 23px; box-shadow: var(--shadow); margin-bottom: 12px; }
  .card.sp { margin-top: 19px; }
  .list { display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; }
  .list strong { display: block; font-size: calc(13px * var(--ts, 1)); margin-bottom: 3px; }
  .list > div:not(.icon) { flex: 1; min-width: 0; }
  .list small { font-size: calc(11px * var(--ts, 1)); }
  .list small.one { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .divider { height: 1px; background: var(--line); margin: 14px 0; }
  .chips { display: flex; align-items: center; gap: 7px; overflow: auto; scrollbar-width: none; margin: 20px 0 15px; }
  .chips::-webkit-scrollbar { display: none; }
  .chip { white-space: nowrap; background: var(--card); padding: 11px 15px; border-radius: 30px; font-size: calc(12px * var(--ts, 1)); font-weight: 550; color: var(--muted); flex-shrink: 0; }
  .chip.active { background: var(--primary); color: var(--on); }
  .convert { padding: 19px; border-radius: 25px; }
  .convert .amount { font-size: calc(37px * var(--ts, 1)); letter-spacing: -1.5px; font-weight: 600; margin: 12px 0 15px; line-height: 1.3; }
  .card.convert input.amount { border: 0; background: transparent; outline: none; min-width: 0; width: 100%; display: block; padding: 0; }
  .convert .unit { background: var(--bg); border-radius: 18px; min-height: 50px; padding: 13px; display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; text-align: left; font-size: calc(14px * var(--ts, 1)); font-weight: 550; }
  .unit span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .unit svg { width: 16px; height: 16px; color: var(--muted); transform: rotate(90deg); }
  .amtrow { display: flex; align-items: center; gap: 12px; }
  .amtrow .amount, .amtrow .entry { flex: 1; min-width: 0; }
  .stepper { display: flex; gap: 8px; flex-shrink: 0; }
  .stepper .circle { width: 44px; height: 44px; background: var(--bg); font-size: calc(20px * var(--ts, 1)); line-height: 1; font-weight: 500; }
  input[type='number'] { -moz-appearance: textfield; appearance: textfield; }
  input[type='number']::-webkit-inner-spin-button, input[type='number']::-webkit-outer-spin-button { -webkit-appearance: none; appearance: none; margin: 0; display: none; }
  .unitrow { width: 100%; text-align: left; border-radius: 12px; padding: 6px 8px; margin: -6px -8px; width: calc(100% + 16px); }
  .unitrow.hl { background: var(--tint, var(--blue)); }
  .unitrow small { color: var(--ink); }
  .all .divider { margin: 8px 0; }
  .thead small { letter-spacing: 0; font-size: 12px; font-weight: 650; }
  .bar + .card { margin-top: 19px; }
  .form .unit { background: var(--bg); border-radius: 18px; min-height: 50px; padding: 13px; display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; text-align: left; font-size: calc(14px * var(--ts, 1)); font-weight: 550; }
  .form small { display: block; margin: 0 0 8px; }
  .about strong { margin-bottom: 8px; } .about p { color: var(--muted); font-size: calc(13px * var(--ts, 1)); line-height: 1.6; margin: 0 0 10px; } .about p:last-child { margin: 0; }
  .loadrow { display: flex; align-items: center; justify-content: center; gap: 12px; min-height: 120px; }
  .pre { white-space: pre-wrap; overflow-wrap: anywhere; font-weight: 500; }
  .htmlout { overflow-x: auto; color: #292d37; background: #fff; }
  /* A generated document (like an invoice) on a phone: the card gives the margin, and its table gets a smaller type so it fits */
  .htmlout > :global(div) { padding: 0 !important; }
  .htmlout :global(table) { font-size: 13px; }
  .htmlout :global(td), .htmlout :global(th) { padding: 6px 4px !important; }
  .htmlout :global(h1) { font-size: 20px; }
  .custom { overflow-x: auto; }
  .form .area { resize: vertical; min-height: 110px; line-height: 1.5; font-family: inherit; }
  .form .entry { border: 1.5px solid transparent; background: var(--bg); border-radius: 18px; padding: 13px 15px; min-height: 50px; font-size: calc(15px * var(--ts, 1)) !important; width: 100%; font-size: calc(14px * var(--ts, 1)); font-weight: 550; outline: none; color: var(--ink); -webkit-appearance: none; appearance: none; }
  .form .unit.pill { margin-bottom: 0; }
  .form .divider { margin: 16px 0; }
  .res { gap: 16px; padding: 2px 0; } .res small { flex: 1; } .res > div strong { text-align: left; } .amount.copy { cursor: pointer; } .res strong { text-align: right; font-size: calc(14px * var(--ts, 1)); }
  .seg { display: flex; align-items: center; padding: 4px; border-radius: 30px; background: var(--bg); gap: 3px; margin-top: 12px; }
  .seg.sizes button { padding: 10px 4px; }
  .seg button { flex: 1; padding: 10px 12px; border-radius: 24px; color: var(--muted); font-weight: 550; font-size: calc(13px * var(--ts, 1)); }
  .seg.sizes button { padding: 10px 4px; font-size: calc(12px * var(--ts, 1)); white-space: nowrap; }
  .seg button.active { background: var(--primary); color: var(--on); }
  .link:disabled { opacity: .4; cursor: default; }
  .overlay.center { align-items: center; justify-content: center; padding: 20px; }
  .modal { background: var(--card); border-radius: 28px; padding: 24px; width: min(360px, 100%); color: var(--ink); }
  .modal p { margin: 12px 0 20px; line-height: 1.6; color: var(--muted); }
  .stack { display: grid; gap: 13px; }
  .btn.danger { background: #b93632; color: white; }
  .btn.outline { background: none; border: 1px solid var(--muted); color: var(--ink); }
  .toggle { background: #c2c9cb; width: 46px; height: 27px; border-radius: 20px; padding: 3px; flex-shrink: 0; position: relative; }
  .toggle::after { content: ""; position: absolute; inset: -10px -8px; } /* a bigger area to tap than the switch itself */
  .toggle::before { content: ""; display: block; background: white; width: 19px; height: 19px; border-radius: 50%; transition: .2s; box-shadow: 0 1px 4px #0002; }
  .toggle.on { background: #388b79; } .toggle.on::before { transform: translateX(18px); }
  .swap { width: 45px; height: 45px; border: 4px solid var(--bg); margin: -23px 20px -23px auto; border-radius: 50%; position: relative; z-index: 2; display: grid; place-items: center; background: var(--primary); color: var(--on); }
  .result { background: var(--tint, var(--blue)); padding: 23px 19px; border-radius: 25px; }
  .result .unit { background: #ffffff42; }
  .result .amount { overflow-wrap: anywhere; }
  .formula { font-size: calc(12px * var(--ts, 1)); text-align: center; margin: 17px 0; color: var(--muted); }
  .formula.err { color: #c34640; }
  .formula.prompt { font-size: calc(14px * var(--ts, 1)); text-align: left; background: var(--card); border-radius: 18px; padding: 14px 16px; margin: 0 0 12px; }
  .actionrow { display: flex; gap: 9px; }
  .actionrow .circle { width: 50px; height: 50px; border-radius: 17px; }
  .nav { display: flex; align-items: center; background: var(--card); margin: 0 14px calc(10px + max(env(safe-area-inset-bottom, 0px), var(--sab, 0px))); padding: 8px; justify-content: space-around; border-radius: 26px; box-shadow: var(--shadow); }
  .nav button { color: var(--muted); padding: 11px; border-radius: 18px; display: flex; align-items: center; gap: 6px; font-size: calc(11px * var(--ts, 1)); font-weight: 600; }
  .nav button.active { background: var(--primary); color: var(--on); }
  .nav svg { width: 20px; height: 20px; }
  .overlay { position: fixed; inset: 0; background: #18212b55; z-index: 10; display: flex; align-items: flex-end; }
  .sheet { background: var(--bg); width: 100%; max-height: 82%; border-radius: 28px 28px 0 0; padding: 18px 18px calc(18px + max(env(safe-area-inset-bottom, 0px), var(--sab, 0px))); display: flex; flex-direction: column; color: var(--ink); }
  .cardimg { display: block; width: auto; max-width: 100%; max-height: 58vh; margin: 14px auto 16px; border-radius: 22px; box-shadow: var(--shadow); border: 1px solid var(--line); object-fit: contain; }
  .sheet .sheetsearch { margin: 14px 0; }
  .pick { overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; background: var(--card); border-radius: 23px; padding: 6px 16px; min-height: 0; }
  .pick .list { padding: 12px 0; min-height: 48px; }
  .pick .list svg { color: var(--primary); }
  .pick .divider { margin: 0; }
  .toast { position: fixed; bottom: 96px; left: 50%; transform: translateX(-50%); background: var(--primary); color: var(--on); border-radius: 20px; padding: 14px 24px; z-index: 20; box-shadow: 0 6px 35px #0002; max-width: 90%; text-align: center; }

  /* ── forms: a clear focus ring, the keypad, and the jump to the result ── */
  .shell.dark { color-scheme: dark; }
  /* Professional mode */
  .adv .extras { background: var(--tint); border-radius: 16px; padding: 12px 14px; }
  .adv ul { margin: 6px 0 0; padding-left: 18px; color: var(--muted); font-size: calc(13px * var(--ts, 1)); line-height: 1.55; }
  .srcline { margin: 4px 6px 12px; color: var(--muted); font-size: calc(11.5px * var(--ts, 1)); }
  .working .whead { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 8px; }
  .cpy { flex: none; width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; color: var(--key-accent, var(--accent)); background: var(--tint); }
  .cpy :global(svg) { width: 16px; height: 16px; }
  .working code { display: block; background: var(--bg); border-radius: 12px; padding: 10px 12px; font-size: calc(13px * var(--ts, 1)); margin-bottom: 8px; overflow-wrap: anywhere; }
  .batch textarea { width: 100%; box-sizing: border-box; margin: 8px 0 10px; min-height: 96px; border-radius: 18px; padding: 12px 14px; border: 1.5px solid var(--line, rgba(127,127,127,.25)); background: var(--bg); color: var(--ink); font: inherit; resize: vertical; }
  .batch .btn { margin-top: 10px; }
  .custom .cu { display: grid; grid-template-columns: auto minmax(0, 1fr) minmax(0, 1fr); align-items: center; gap: 8px; margin: 8px 0; }
  .custom .cu span { color: var(--muted); } .custom .err { color: var(--key-del, #c62828); }
  .custom > .entry { margin-top: 8px; }
  /* keypad keys: in light mode the accent is deepened a little so key text stays easy to read on every app's colours */
  .shell { --key-accent: color-mix(in srgb, var(--accent) 80%, #000); --key-del: #c62828; } .shell.dark { --key-accent: var(--accent); --key-del: #ff7a7a; }
  /* the − and + buttons next to boxes take the app's accent */
  .stepper .circle { color: var(--key-accent); font-weight: 600; }
  .form .entry:focus, .card.convert input.amount:focus { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 7%, var(--bg)); }
  .form .entry::placeholder { color: var(--muted); opacity: .7; }
  .shell.kpopen .content { padding-bottom: 330px; }
  .resmark { height: 0; scroll-margin-top: 12px; }
  .shell.kpopen .nav { visibility: hidden; }
  .jump { position: fixed; left: 50%; transform: translateX(-50%); bottom: calc(86px + max(env(safe-area-inset-bottom, 0px), var(--sab, 0px))); z-index: 12;
    display: flex; align-items: center; gap: 6px; max-width: calc(100% - 48px); background: var(--primary); color: var(--on); border-radius: 24px; padding: 11px 14px 11px 18px;
    font-weight: 600; font-size: calc(13px * var(--ts, 1)); box-shadow: 0 6px 24px #0003; }
  .jump span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .jump :global(svg) { width: 18px; height: 18px; transform: rotate(90deg); flex: none; stroke: currentColor; fill: none; stroke-width: 2; }

  /* ── interactive tool screens (invoice, Plot Studio, Molecule Studio, timers, notebook): the app's own look for
     their boxes, drop-downs, date pickers, file pickers and buttons, instead of the browser's ── */
  .custom :global(input), .custom :global(select), .custom :global(textarea) {
    background-color: var(--bg); color: var(--ink); border: 1.5px solid transparent; border-radius: 16px; min-height: 48px; padding: 11px 14px;
    font-size: calc(15px * var(--ts, 1)); box-sizing: border-box; max-width: 100%; min-width: 0; outline: none; -webkit-appearance: none; appearance: none; }
  .custom :global(input[type=checkbox]), .custom :global(input[type=radio]) { -webkit-appearance: auto; appearance: auto; min-height: 0; padding: 0; border: 0; accent-color: var(--accent); width: 20px; height: 20px; }
  .custom :global(input[type=range]) { -webkit-appearance: auto; appearance: auto; min-height: 0; padding: 0; background: none; accent-color: var(--accent); }
  .custom :global(input[type=color]) { -webkit-appearance: auto; appearance: auto; padding: 4px; width: 56px; }
  .custom :global(input[type=file]) { background: none; padding: 0; min-height: 0; border: 0; font-size: calc(13px * var(--ts, 1)); color: var(--muted); max-width: 100%; }
  .custom :global(input[type=file]::file-selector-button) { border: 0; border-radius: 20px; padding: 10px 16px; margin-right: 10px; background: var(--bg); color: var(--ink); font: inherit; font-weight: 600; }
  .custom :global(textarea) { min-height: 96px; line-height: 1.5; }
  .custom :global(input:focus), .custom :global(select:focus), .custom :global(textarea:focus) { border-color: var(--accent); }
  .custom :global(select) { padding-right: 40px; background-repeat: no-repeat; background-size: 6px 6px;
    background-image: linear-gradient(45deg, transparent 50%, var(--muted) 50%), linear-gradient(135deg, var(--muted) 50%, transparent 50%);
    background-position: calc(100% - 22px) 52%, calc(100% - 16px) 52%; text-overflow: ellipsis; }
  /* date and time boxes keep their calendar or clock button, which opens the phone's own picker */
  .custom :global(input[type=date]), .custom :global(input[type=time]), .custom :global(input[type=datetime-local]), .custom :global(input[type=month]) { -webkit-appearance: auto; appearance: auto; display: flex; align-items: center; }
  .custom :global(::-webkit-calendar-picker-indicator) { opacity: .75; cursor: pointer; padding: 4px; border-radius: 8px; }
  .shell.dark .custom :global(::-webkit-calendar-picker-indicator) { filter: invert(.85); }
  .custom[data-custom=document] :global(button), .custom[data-custom=plotstudio] :global(button), .custom[data-custom=molstudio] :global(button), .custom[data-custom=labtimer] :global(button), .custom[data-custom=labnotebook] :global(button) { border-radius: 16px; min-height: 44px; }
  .custom[data-custom=document] :global(button.x) { min-height: 0; }
</style>
