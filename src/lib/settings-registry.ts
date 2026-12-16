// Every app setting, as data. The floating settings window draws itself from this list, so a setting cannot be
// added to the app without a place in the window: the tests check that each key of the real defaults is covered.
import type { AppSettings } from '../stores/appSettings';

export type SectionKey = 'appearance' | 'language' | 'syntax' | 'editor' | 'convert' | 'chunk' | 'desktop' | 'advanced' | 'accessibility' | 'workspace' | 'privacy' | 'about' | 'support';
export const SECTIONS: { key: SectionKey; desktopOnly?: boolean }[] = [
  { key: 'appearance' }, { key: 'language' }, { key: 'syntax' }, { key: 'editor' }, { key: 'convert' }, { key: 'chunk' },
  { key: 'desktop', desktopOnly: true }, { key: 'advanced' }, { key: 'accessibility' }, { key: 'workspace' }, { key: 'privacy' }, { key: 'about' }, { key: 'support' },
];
export type Control = 'toggle' | 'number' | 'select' | 'segmented' | 'text' | 'secret' | 'note' | 'custom' | 'action' | 'link' | 'info';
export type ActionId = 'exportWorkspace' | 'importWorkspace' | 'clearHfToken' | 'clearAll' | 'checkUpdates' | 'openSupport';
export interface Option {
  value: string;
  label: string;
  i18n?: string;
}
export interface Def {
  id: string;
  section: SectionKey;
  control: Control;
  /** The setting this row edits (when it edits exactly one). */
  key?: keyof AppSettings;
  /** Settings a custom row edits, for coverage and search. */
  covers?: (keyof AppSettings)[];
  /** Existing translation key, with the English text used when a language has no entry. */
  i18n?: string;
  label: string;
  hintI18n?: string;
  hint?: string;
  options?: Option[];
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  desktopOnly?: boolean;
  advancedOnly?: boolean;
  action?: ActionId;
  danger?: boolean;
  href?: string;
  /** Extra words that should find this setting in the search box. */
  keywords?: string;
}

const toggle = (id: string, section: SectionKey, key: keyof AppSettings, label: string, extra: Partial<Def> = {}): Def => ({ id, section, control: 'toggle', key, label, ...extra });

export const DEFS: Def[] = [
  // ── Appearance ──
  { id: 'themeMode', section: 'appearance', control: 'segmented', key: 'themeMode', i18n: 'set.theme', label: 'Theme', keywords: 'dark light auto system colour color mode',
    options: [{ value: 'auto', label: 'auto' }, { value: 'light', label: 'light' }, { value: 'dark', label: 'dark' }] },
  toggle('showSupportPanel', 'appearance', 'showSupportPanel', 'Show support panel', { i18n: 'set.showSupport', keywords: 'ad sponsor card' }),
  toggle('supportPanelCompact', 'appearance', 'supportPanelCompact', 'Compact support bar', { keywords: 'ad sponsor single line' }),

  // ── Language ──
  { id: 'locale', section: 'language', control: 'select', key: 'locale', i18n: 'lang.ui', label: 'Interface language', keywords: 'locale english español français 中文 العربية हिन्दी' },
  { id: 'localeNote', section: 'language', control: 'note', i18n: 'lang.note', label: 'Only the interface changes language.' },
  toggle('translateContent', 'language', 'translateContent', 'Translate imported / converted content', { i18n: 'lang.translateContent', hintI18n: 'lang.translateContentHint', keywords: 'translation local model' }),

  // ── Syntax ──
  { id: 'syntaxTheme', section: 'syntax', control: 'custom', covers: ['syntaxTheme'], i18n: 'set.syntaxTheme', label: 'Syntax theme', keywords: 'colours colors highlighting monaco code' },

  // ── Data editor ──
  toggle('editorWordWrap', 'editor', 'editorWordWrap', 'Word wrap', { i18n: 'set.wordWrap', keywords: 'wrap lines' }),
  toggle('editorMinimap', 'editor', 'editorMinimap', 'Minimap', { i18n: 'set.minimap', keywords: 'overview scroll' }),
  { id: 'editorFontSize', section: 'editor', control: 'number', key: 'editorFontSize', i18n: 'set.fontSize', label: 'Font size', min: 10, max: 24, step: 1, keywords: 'text size' },

  // ── Convert ──
  { id: 'convertSampleThreshold', section: 'convert', control: 'number', key: 'convertSampleThreshold', i18n: 'set.sampleThreshold', label: 'Sample threshold (rows)', min: 50, max: 100000, step: 50, keywords: 'rows large files sampling' },
  { id: 'defaultPreset', section: 'convert', control: 'custom', covers: ['defaultPresetId'], i18n: 'set.defaultPreset', label: 'Default preset', keywords: 'provider model openai anthropic mistral' },
  { id: 'providerDefaults', section: 'convert', control: 'custom', covers: ['defaultTemplateByProvider', 'defaultChunkSizeByProvider'], label: 'Defaults for each provider', hint: 'Template and chunk size used when you pick a preset from that provider', keywords: 'template qa context answer instruct chunk size tokens per provider' },
  { id: 'openaiApiKey', section: 'convert', control: 'secret', key: 'openaiApiKey', i18n: 'set.openaiApiKey', label: 'OpenAI API key', hintI18n: 'set.fineTunePushHint', placeholder: 'sk-...', keywords: 'token secret fine-tune push' },
  { id: 'anthropicApiKey', section: 'convert', control: 'secret', key: 'anthropicApiKey', i18n: 'set.anthropicApiKey', label: 'Anthropic API key', hintI18n: 'set.fineTunePushHint', placeholder: 'sk-ant-...', keywords: 'token secret claude fine-tune push' },

  // ── Chunk ──
  toggle('chunkEnableImagesDefault', 'chunk', 'chunkEnableImagesDefault', 'Images by default', { i18n: 'set.imagesByDefault', keywords: 'pictures extract' }),
  toggle('chunkEnableOcrDefault', 'chunk', 'chunkEnableOcrDefault', 'OCR by default', { i18n: 'set.ocrByDefault', keywords: 'scanned text recognition' }),

  // ── Desktop app only ──
  toggle('desktopStartMinimized', 'desktop', 'desktopStartMinimized', 'Start minimized', { i18n: 'set.startMinimized', desktopOnly: true }),
  toggle('desktopMinimizeToTray', 'desktop', 'desktopMinimizeToTray', 'Minimize to system tray', { i18n: 'set.minimizeToTray', desktopOnly: true }),
  toggle('desktopRememberWindowSize', 'desktop', 'desktopRememberWindowSize', 'Remember window size', { i18n: 'set.rememberWindowSize', desktopOnly: true }),
  toggle('desktopAutoUpdate', 'desktop', 'desktopAutoUpdate', 'Auto-check for updates', { i18n: 'set.autoCheckUpdates', desktopOnly: true }),
  toggle('desktopConfirmExit', 'desktop', 'desktopConfirmExit', 'Confirm before exit', { i18n: 'set.confirmBeforeExit', desktopOnly: true }),

  // ── Advanced ──
  toggle('advancedFeaturesEnabled', 'advanced', 'advancedFeaturesEnabled', 'Advanced features', { i18n: 'set.advancedFeatures', hintI18n: 'set.advancedFeaturesHint', keywords: 'multi-prompt lock power user' }),
  toggle('skipLockConfirmation', 'advanced', 'skipLockConfirmation', 'Skip lock confirmations', { i18n: 'set.skipLockConfirm', advancedOnly: true }),
  { id: 'presetAutoLockSeconds', section: 'advanced', control: 'number', key: 'presetAutoLockSeconds', i18n: 'set.presetAutoLock', label: 'Preset auto-lock (seconds)', min: 0, max: 600, step: 5, advancedOnly: true },
  { id: 'prepAutoLockSeconds', section: 'advanced', control: 'number', key: 'prepAutoLockSeconds', i18n: 'set.prepAutoLock', label: 'Prep auto-lock (seconds)', min: 0, max: 600, step: 5, advancedOnly: true },
  { id: 'defaultMultiPromptMode', section: 'advanced', control: 'select', key: 'defaultMultiPromptMode', i18n: 'set.multiPromptMode', label: 'Multi-prompt default mode', advancedOnly: true,
    options: [{ value: 'round-robin', label: 'round-robin' }, { value: 'random', label: 'random' }] },
  { id: 'localLlmEndpoint', section: 'advanced', control: 'text', key: 'localLlmEndpoint', i18n: 'set.localLlmEndpoint', label: 'Local LLM endpoint', hint: 'Ollama / LM Studio', placeholder: 'http://localhost:11434', advancedOnly: true, keywords: 'ollama lm studio magpie' },
  { id: 'localLlmModel', section: 'advanced', control: 'text', key: 'localLlmModel', i18n: 'set.localLlmModel', label: 'Local LLM model', placeholder: 'llama3.1', advancedOnly: true, keywords: 'ollama magpie' },

  // ── Accessibility ──
  { id: 'a11yFontScale', section: 'accessibility', control: 'select', key: 'a11yFontScale', i18n: 'set.uiTextSize', label: 'UI text size', keywords: 'font larger smaller zoom',
    options: [{ value: 'sm', label: 'Small (13px)', i18n: 'set.fontScaleSmall' }, { value: 'md', label: 'Default (14px)', i18n: 'set.fontScaleDefault' }, { value: 'lg', label: 'Large (16px)', i18n: 'set.fontScaleLarge' }] },
  toggle('a11yHighContrast', 'accessibility', 'a11yHighContrast', 'High contrast', { i18n: 'set.highContrast', hintI18n: 'set.highContrastHint', keywords: 'low vision contrast' }),
  toggle('a11yReduceMotion', 'accessibility', 'a11yReduceMotion', 'Reduce motion', { i18n: 'set.reduceMotion', hintI18n: 'set.reduceMotionHint', keywords: 'animation transitions' }),

  // ── Workspace ──
  { id: 'workspaceNote', section: 'workspace', control: 'note', i18n: 'set.workspaceHint', label: 'Export your entire workspace to one JSON file, then import it on another device.' },
  { id: 'exportWorkspace', section: 'workspace', control: 'action', action: 'exportWorkspace', i18n: 'set.exportWs', label: 'Export workspace…', keywords: 'backup save json' },
  { id: 'importWorkspace', section: 'workspace', control: 'action', action: 'importWorkspace', i18n: 'set.importWs', label: 'Import workspace…', keywords: 'restore load json' },

  // ── Privacy ──
  toggle('telemetryEnabled', 'privacy', 'telemetryEnabled', 'Anonymous telemetry', { i18n: 'set.telemetry', keywords: 'analytics usage tracking' }),
  { id: 'clearHfToken', section: 'privacy', control: 'action', action: 'clearHfToken', i18n: 'set.clearHfToken', label: 'Clear HF Hub token', keywords: 'hugging face' },
  { id: 'clearAll', section: 'privacy', control: 'action', action: 'clearAll', i18n: 'set.clearAll', label: 'Clear all stored data…', danger: true, keywords: 'reset delete wipe erase' },

  // ── About ──
  { id: 'version', section: 'about', control: 'info', i18n: 'set.version', label: 'Version' },
  { id: 'checkUpdates', section: 'about', control: 'action', action: 'checkUpdates', i18n: 'set.checkUpdates', label: 'Check for updates', desktopOnly: true },
  { id: 'siteLink', section: 'about', control: 'link', label: 'convertflow.live', href: 'https://convertflow.live' },
  { id: 'docsLink', section: 'about', control: 'link', i18n: 'set.documentation', label: 'documentation', href: 'https://convertflow.live/help' },
  { id: 'aboutLink', section: 'about', control: 'link', i18n: 'set.aboutLink', label: 'about', href: 'https://convertflow.live/about' },

  // ── Support ──
  { id: 'sponsorLink', section: 'support', control: 'link', i18n: 'set.sponsorFeature', label: 'Sponsor a feature', href: 'mailto:support@quakkainfo.com?subject=Sponsor a feature' },
  { id: 'bugLink', section: 'support', control: 'link', i18n: 'set.reportBug', label: 'Report a bug', href: 'mailto:support@quakkainfo.com?subject=Bug report' },
  { id: 'supportPage', section: 'support', control: 'action', action: 'openSupport', i18n: 'set.visitSupportPage', label: 'Visit support page' },
];

export const defsFor = (section: SectionKey) => DEFS.filter((d) => d.section === section);
/** The settings a row edits. */
export const keysOf = (d: Def): (keyof AppSettings)[] => (d.key ? [d.key] : (d.covers ?? []));
export const coveredKeys = (): Set<keyof AppSettings> => new Set(DEFS.flatMap(keysOf));

/** Whether a row is shown right now: desktop-only rows need the desktop app, advanced rows need the master switch. */
export function isVisible(d: Def, s: Pick<AppSettings, 'advancedFeaturesEnabled'>, desktop: boolean): boolean {
  if ((d.desktopOnly || SECTIONS.find((x) => x.key === d.section)?.desktopOnly) && !desktop) return false;
  if (d.advancedOnly && !s.advancedFeaturesEnabled) return false;
  return true;
}
/** Case-insensitive match on the words the user sees (label, hint) and the extra keywords; every word must match. */
export function matches(d: Def, query: string, text: { label: string; hint: string }): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = (text.label + ' ' + text.hint + ' ' + (d.keywords ?? '') + ' ' + d.section).toLowerCase();
  return words.every((w) => hay.includes(w));
}
/** Settings whose value differs from the default, for the per-row reset button. */
export function isChanged(d: Def, current: AppSettings, defaults: AppSettings): boolean {
  return keysOf(d).some((k) => JSON.stringify(current[k]) !== JSON.stringify(defaults[k]));
}
export const isResettable = (d: Def) => d.control !== 'secret' && d.control !== 'action' && keysOf(d).length > 0;
