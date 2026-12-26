import { writable, get } from 'svelte/store';
import { appSettings, setSyntaxTheme } from './appSettings';

export type Tab = 'convert' | 'chunk' | 'editor' | 'tools' | 'photo' | 'word' | 'sheet' | 'notepad' | 'accounts';
export type Theme = 'dark' | 'light';

export interface PaletteAction {
  type: 'load-example' | 'exact-tokens' | 'copy-share' | 'switch-preset';
  payload?: string;
}

export interface ShellState {
  activeTab: Tab;
  theme: Theme;
  paletteOpen: boolean;
  emailCaptured: boolean;
  pendingAction: PaletteAction | null;
  pendingChunkSource: string | null;
  pendingConvertSource: string | null;
}

const THEME_KEY = 'dataprep-theme';
const TAB_KEY = 'dataprep-active-tab';

function loadActiveTab(): Tab {
  if (typeof localStorage === 'undefined') return 'convert';
  try {
    let direct:string|null=null;
    try{direct=sessionStorage.getItem('cf-explicit-tab');sessionStorage.removeItem('cf-explicit-tab')}catch{}
    // a link such as /app/?tab=video opens that tab (the helper's installer uses it)
    try{const q=new URLSearchParams(location.search).get('tab');if(q)direct=q}catch{}
    const startup=get(appSettings).startup;
    // "Home page": opening the app directly goes to the home page, once per browser session (links from the home page carry their own tab).
    if (startup === 'home' && !direct) { let seen = ''; try { seen = sessionStorage.getItem('cf-startup-home') ?? ''; sessionStorage.setItem('cf-startup-home', '1'); } catch { /* ignore */ } if (!seen && typeof location !== 'undefined' && !location.hash && !location.search && location.pathname.startsWith('/app')) { location.replace('/'); return 'convert'; } }
    const v=direct||(startup==='last'||startup==='home'?localStorage.getItem(TAB_KEY):startup);
    if (v === 'utilities') return 'tools'; // the Utilities tab was merged into Tools
    // the Downloader moved from its own tab into Tools; old links, shortcuts and saved tabs open it there
    // a tool retired on the website (the Invoice & Document Generator) opens the app that replaced it
    if (v === 'tools') { try { const sel = new URLSearchParams(location.search).get('tool') || localStorage.getItem('dataprep:toolkit-selected'); if (sel === 'document-generator') { localStorage.removeItem('dataprep:toolkit-selected'); if (!import.meta.env.PUBLIC_APP_CATEGORY) return 'accounts'; } } catch { /* storage unavailable */ } }
    if (v === 'video') { try { localStorage.setItem('dataprep:toolkit-selected', 'downloader'); } catch { /* storage unavailable */ } return 'tools'; }
    if (v === 'convert' || v === 'chunk' || v === 'editor' || v === 'tools' || v === 'photo' || v === 'word' || v === 'sheet' || v === 'notepad' || v === 'accounts') return v;
  } catch { /* ignore */ }
  return 'convert';
}

export const shellState = writable<ShellState>({
  activeTab: loadActiveTab(),
  theme: 'dark', // rehydrated on mount
  paletteOpen: false,
  emailCaptured: false,
  pendingAction: null,
  pendingChunkSource: null,
  pendingConvertSource: null,
});

// Persist active tab so refresh stays on the current page.
shellState.subscribe(s => {
  if (typeof localStorage === 'undefined') return;
  try { localStorage.setItem(TAB_KEY, s.activeTab); } catch { /* ignore */ }
});

// ── System theme detection ────────────────────────────────────────────────
// When appSettings.themeMode === 'auto', the global theme follows the OS
// preference via (prefers-color-scheme: dark). We listen once at module
// load and update <html data-theme> + shellState.theme whenever the OS
// flips and the user is on 'auto'.

function applyTheme(theme: Theme) {
  shellState.update(s => (s.theme === theme ? s : { ...s, theme }));
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme);
  }
  // Keep Monaco syntax theme in sync
  if (typeof window !== 'undefined') {
    const currentSyntax = get(appSettings).syntaxTheme;
    if (theme === 'light' && currentSyntax === 'dataprep-dark') {
      setSyntaxTheme('dataprep-light');
    } else if (theme === 'dark' && currentSyntax === 'dataprep-light') {
      setSyntaxTheme('dataprep-dark');
    }
  }
}

function readSystemTheme(): Theme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
  // In the Tauri webview, prefers-color-scheme is unreliable across platforms
  // (webkit2gtk on Linux always returns false; macOS WKWebView is inconsistent).
  // Default to dark (the app's design base) when running as a desktop app.
  if ('__TAURI_INTERNALS__' in window) return 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

if (typeof window !== 'undefined' && window.matchMedia) {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = (e: MediaQueryListEvent) => {
    if (get(appSettings).themeMode === 'auto') {
      applyTheme(e.matches ? 'dark' : 'light');
    }
  };
  if (mq.addEventListener) mq.addEventListener('change', onChange);
  else if (mq.addListener) mq.addListener(onChange);
}

// One-time migration: the old boot path persisted an explicit theme under
// THEME_KEY and force-applied it without syncing the syntax palette (dark UI
// could end up with the light syntax colors — a WCAG contrast failure).
// Adopt the legacy value as an explicit themeMode, then retire the key.
if (typeof localStorage !== 'undefined') {
  const legacy = localStorage.getItem(THEME_KEY);
  if ((legacy === 'light' || legacy === 'dark') && get(appSettings).themeMode === 'auto') {
    appSettings.update(s => ({ ...s, themeMode: legacy }));
  }
  if (legacy !== null) localStorage.removeItem(THEME_KEY);
}

// Apply the right theme on every appSettings.themeMode change.
appSettings.subscribe(s => {
  if (s.themeMode === 'auto') applyTheme(readSystemTheme());
  else applyTheme(s.themeMode);
});

// Text handed over from the home page's drop zone ({ tab: 'convert' | 'chunk', text }), read once per page load.
if (typeof sessionStorage !== 'undefined') {
  try {
    const raw = sessionStorage.getItem('dataprep:handoff-tab');
    if (raw) {
      sessionStorage.removeItem('dataprep:handoff-tab');
      const h = JSON.parse(raw) as { tab?: string; text?: string };
      if (typeof h.text === 'string' && h.tab === 'convert') shellState.update(s => ({ ...s, pendingConvertSource: h.text!, activeTab: 'convert' }));
      if (typeof h.text === 'string' && h.tab === 'chunk') shellState.update(s => ({ ...s, pendingChunkSource: h.text!, activeTab: 'chunk' }));
    }
  } catch { /* ignore malformed hand-off */ }
}

export function sendToChunk(content: string) {
  shellState.update(s => ({ ...s, pendingChunkSource: content, activeTab: 'chunk' }));
}

export function sendToConvert(content: string) {
  shellState.update(s => ({ ...s, pendingConvertSource: content, activeTab: 'convert' }));
}

export function consumePendingChunkSource(): string | null {
  let source: string | null = null;
  shellState.update(s => {
    source = s.pendingChunkSource;
    return { ...s, pendingChunkSource: null };
  });
  return source;
}

export function consumePendingConvertSource(): string | null {
  let source: string | null = null;
  shellState.update(s => {
    source = s.pendingConvertSource;
    return { ...s, pendingConvertSource: null };
  });
  return source;
}

// The Writer frame is same-origin. It can defer a menu action until a local save completes.
function requestNavigation(proceed: () => void) {
  if (typeof document !== 'undefined' && get(shellState).activeTab === 'word') {
    const frame = document.querySelector<HTMLIFrameElement>('#panel-word iframe');
    const request = new CustomEvent('cf-before-switch', {cancelable: true, detail: {proceed}});
    if (frame?.contentWindow?.dispatchEvent(request) === false) return;
  }
  proceed();
}

export function navigateHome(event?: MouseEvent) {
  if (event && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)) return;
  event?.preventDefault();
  requestNavigation(() => location.assign('/'));
}

export function setTab(tab: Tab, onSwitch?: () => void) {
  if (get(shellState).activeTab === tab) { onSwitch?.(); return; }
  requestNavigation(() => {
    shellState.update(s => ({ ...s, activeTab: tab }));
    onSwitch?.();
  });
}

export function toggleTheme() {
  // Toggle now flips the user's preference — moves between light/dark.
  // If they were on 'auto', switch to the OPPOSITE of the currently
  // applied OS theme so the click feels responsive.
  const settings = get(appSettings);
  const current = settings.themeMode === 'auto' ? readSystemTheme() : settings.themeMode;
  const next: Theme = current === 'dark' ? 'light' : 'dark';
  appSettings.update(s => ({ ...s, themeMode: next }));
  // applyTheme is called by the appSettings subscriber, so no direct call here.
  // themeMode persists via appSettings; the legacy THEME_KEY is retired.
}

// Re-apply the user's preference after rehydration in TopBar etc.
export function setThemeMode(mode: 'auto' | 'light' | 'dark') {
  appSettings.update(s => ({ ...s, themeMode: mode }));
}

import { writable as _writable } from 'svelte/store';
export const paletteQuery = _writable('');

// Ephemeral UI toggles for Convert tab — controlled from TabStrip, consumed by ConvertTab.
export const convertStatsOpen = _writable(false);
export const convertViewerOpen = _writable(false);
export const convertHfDialogOpen = _writable(false);

// Ephemeral UI toggle for Chunk tab stats panel.
export const chunkStatsOpen = _writable(false);

// Fine-tune push dialog — 'none' | 'openai' | 'anthropic'
export const pushFinetuneProvider = _writable<'none' | 'openai' | 'anthropic'>('none');

// Magpie generate dialog open state.
export const magpieDialogOpen = _writable(false);

export function openPalette() {
  shellState.update(s => ({ ...s, paletteOpen: true }));
}

export function closePalette() {
  shellState.update(s => ({ ...s, paletteOpen: false }));
  paletteQuery.set('');
}

export function dispatchPaletteAction(action: PaletteAction) {
  shellState.update(s => ({ ...s, paletteOpen: false, pendingAction: action }));
}

export function clearPaletteAction() {
  shellState.update(s => ({ ...s, pendingAction: null }));
}
