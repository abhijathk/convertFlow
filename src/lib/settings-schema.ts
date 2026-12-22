import type {ThemeId} from './monaco-theme';
import type {Locale} from './i18n';
import {extras} from './settings-extra';
type ExtraSettings=typeof extras;
export interface AppSettings extends ExtraSettings {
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

  // Fine-tune API keys — session-only unless explicitly remembered.
  openaiApiKey: string;
  anthropicApiKey: string;

  // Local LLM settings for Magpie synthesis (Feature #11).
  localLlmEndpoint: string;
  localLlmModel: string;

  // Accessibility (WCAG 2 / POUR) — applied as data attributes on <html>.
  // Perceivable: UI text scale + high-contrast token overrides.
  // Operable: force-reduced motion (in addition to the OS media query).
  a11yFontScale: 'sm' | 'md' | 'lg' | 'xl';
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
  ...extras,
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

