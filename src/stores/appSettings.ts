import { writable } from 'svelte/store';
import type { ThemeId } from '../lib/monaco-theme';
import { locale as localeStore, applyLocaleAttributes, isLocale, type Locale } from '../lib/i18n';

export interface AppSettings {
  syntaxTheme: ThemeId;
  editorWordWrap: boolean;
  editorFontSize: number;
  editorMinimap: boolean;
  convertSampleThreshold: number;
  defaultPresetId: string;
  telemetryEnabled: boolean;

  // Master toggle — when false, all advanced lock/multi-prompt UI hides and
  // the system behaves like it did before those features landed.
  advancedFeaturesEnabled: boolean;

  // Auto-lock timers (seconds). Only used when advancedFeaturesEnabled = true.
  presetAutoLockSeconds: number;
  prepAutoLockSeconds: number;

  // Skip the unlock confirmation modals (power-user mode).
  skipLockConfirmation: boolean;

  // Per-provider defaults. Keys are provider strings ("openai", "anthropic",
  // "mistral", etc.). Empty record means "no preference; use the global
  // defaults". Looked up when the user changes preset.
  defaultTemplateByProvider: Record<string, 'qa' | 'context-answer' | 'instruct'>;
  defaultChunkSizeByProvider: Record<string, number>;

  // Multi-prompt rotation mode default.
  defaultMultiPromptMode: 'round-robin' | 'random';

  // Chunk tab — toggle defaults.
  chunkEnableImagesDefault: boolean;
  chunkEnableOcrDefault: boolean;

  // Theme mode: 'auto' follows OS dark/light preference via the
  // (prefers-color-scheme: dark) media query. 'light' and 'dark' force the
  // global theme regardless of OS setting.
  themeMode: 'auto' | 'light' | 'dark';

  // Desktop-only settings (read by Tauri build only — no-op in browser).
  // Persisted here so the same Settings popover renders them in both
  // contexts; the desktop build can short-circuit unused ones to defaults.
  desktopStartMinimized: boolean;
  desktopMinimizeToTray: boolean;
  desktopRememberWindowSize: boolean;
  desktopAutoUpdate: boolean;
  desktopConfirmExit: boolean;

  // Support / ad slot — users can dismiss the in-app support card. When
  // false, the card is hidden across sessions.
  showSupportPanel: boolean;

  // Fine-tune API keys — stored in localStorage (masked in UI).
  openaiApiKey: string;
  anthropicApiKey: string;

  // Local LLM settings for Magpie synthesis (Feature #11).
  localLlmEndpoint: string;
  localLlmModel: string;

  // Accessibility (WCAG 2 / POUR) — applied as data attributes on <html>.
  // Perceivable: UI text scale + high-contrast token overrides.
  // Operable: force-reduced motion (in addition to the OS media query).
  a11yFontScale: 'sm' | 'md' | 'lg';
  a11yHighContrast: boolean;
  a11yReduceMotion: boolean;

  // Support/ad bar: compact single-line mode (keeps the sponsor visible as a
  // text link while reclaiming ~50px of vertical space).
  supportPanelCompact: boolean;

  // Internationalization. `locale` sets the UI-chrome language (default UK
  // English). `translateContent` is an explicit opt-in to translate the user's
  // imported/converted editor text via a local model — OFF by default; their
  // data is never touched unless they turn this on.
  locale: Locale;
  translateContent: boolean;
}

export const settingsDefaults: AppSettings = {
  syntaxTheme: 'dataprep-dark',
  editorWordWrap: true,
  editorFontSize: 14,
  editorMinimap: true,
  convertSampleThreshold: 500,
  defaultPresetId: 'openai-gpt-5',
  telemetryEnabled: true,
  advancedFeaturesEnabled: false,
  presetAutoLockSeconds: 30,
  prepAutoLockSeconds: 60,
  skipLockConfirmation: false,
  defaultTemplateByProvider: {},
  defaultChunkSizeByProvider: {},
  defaultMultiPromptMode: 'round-robin',
  chunkEnableImagesDefault: false,
  chunkEnableOcrDefault: false,
  themeMode: 'auto',
  desktopStartMinimized: false,
  desktopMinimizeToTray: false,
  desktopRememberWindowSize: true,
  desktopAutoUpdate: true,
  desktopConfirmExit: false,
  showSupportPanel: true,
  openaiApiKey: '',
  anthropicApiKey: '',
  localLlmEndpoint: 'http://localhost:11434',
  localLlmModel: 'llama3.1',
  a11yFontScale: 'md',
  a11yHighContrast: false,
  a11yReduceMotion: false,
  supportPanelCompact: false,
  locale: 'en-GB',
  translateContent: false,
};

// Keep <html> data attributes in sync so pure CSS can react to the
// accessibility settings (no JS needed at style time). Runs on every
// settings change; cheap string sets.
export function applyA11yAttributes(s: Pick<AppSettings, 'a11yFontScale' | 'a11yHighContrast' | 'a11yReduceMotion'>) {
  if (typeof document === 'undefined') return;
  const el = document.documentElement;
  el.setAttribute('data-a11y-font', s.a11yFontScale);
  if (s.a11yHighContrast) el.setAttribute('data-a11y-contrast', 'high');
  else el.removeAttribute('data-a11y-contrast');
  if (s.a11yReduceMotion) el.setAttribute('data-a11y-motion', 'reduce');
  else el.removeAttribute('data-a11y-motion');
}

function loadSettings(): AppSettings {
  if (typeof localStorage === 'undefined') return settingsDefaults;
  try {
    const raw = localStorage.getItem('dataprep:appSettings');
    if (raw) return { ...settingsDefaults, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return settingsDefaults;
}

export const appSettings = writable<AppSettings>(loadSettings());

appSettings.subscribe((s) => {
  applyA11yAttributes(s);
  // Drive the i18n locale store + <html lang/dir> from settings.
  const loc = isLocale(s.locale) ? s.locale : 'en-GB';
  localeStore.set(loc);
  applyLocaleAttributes(loc);
  if (typeof localStorage === 'undefined') return;
  try { localStorage.setItem('dataprep:appSettings', JSON.stringify(s)); } catch { /* ignore */ }
});

export function setSyntaxTheme(theme: ThemeId) {
  appSettings.update((s) => ({ ...s, syntaxTheme: theme }));
}

export function updateAppSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
  appSettings.update((s) => ({ ...s, [key]: value }));
}

export function clearAllStoredData() {
  if (typeof localStorage === 'undefined') return;
  const keys = Object.keys(localStorage).filter(k => k.startsWith('dataprep'));
  for (const k of keys) localStorage.removeItem(k);
}

export function clearHfHubToken() {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem('dataprep:hf-token');
}
