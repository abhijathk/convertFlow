// Every app setting, as data. The floating settings window draws itself from this list, so a setting cannot be
// added to the app without a place in the window: the tests check that each key of the real defaults is covered.
import type { AppSettings } from '../stores/appSettings';

export const ORDER=['appearance','language','accessibility','editor','syntax','convert','chunk','advanced','word','sheet','photo','notepad','accounts','tools','connections','workspace','privacy','desktop','about','support'] as const;
export type SectionKey=typeof ORDER[number];
export const SECTIONS=ORDER.map(key=>({key,desktopOnly:key==='desktop'}));
// Keep the original section keys for search, permissions and stored preferences.
const companions: Partial<Record<SectionKey, SectionKey>> = {
  appearance: 'language', editor: 'syntax', about: 'support',
};
export const SETTINGS_PAGES = SECTIONS.filter(s => !Object.values(companions).includes(s.key)).map(s => {
  const other = companions[s.key];
  return { ...s, sections: other ? [s.key, other] : [s.key] };
});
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
  /** Only shown while this switch is on (Professional mode's own options). */
  requires?: keyof AppSettings;
}

const toggle = (id: string, section: SectionKey, key: keyof AppSettings, label: string, extra: Partial<Def> = {}): Def => ({ id, section, control: 'toggle', key, label, ...extra });

const choose=(section:SectionKey,key:keyof AppSettings,label:string,values:string[],hint=''):Def=>({
  id:key,key,label,section,hint,control:'select',options:values.map(item=>{const [value,name]=item.split('|');return {value,label:name||value}})
});
const flag=(section:SectionKey,key:keyof AppSettings,label:string,hint='')=>toggle(key,section,key,label,{hint});
const number=(section:SectionKey,key:keyof AppSettings,label:string,min:number,max:number):Def=>({id:key,key,label,section,control:'number',min,max,step:1});
export const DEFS: Def[] = [
  { id: 'themeMode', section: 'appearance', control: 'segmented', key: 'themeMode', i18n: 'set.theme', label: 'Display Mode', keywords: 'theme dark light auto system colour color mode',
    options: [{ value: 'auto', label: 'auto' }, { value: 'light', label: 'light' }, { value: 'dark', label: 'dark' }] },
  choose('appearance','startup','Open on startup',['last|Resume last app','home|Home page','convert|Data','word|Word Editor','sheet|Sheet Editor','photo|Image Editor','notepad|Notepad','accounts|Accounts','tools|Tools'],'Direct links take priority.'),
  choose('appearance','font','Font',['plex|IBM Plex Mono (default)','inter|Inter','plexsans|IBM Plex Sans','atkinson|Atkinson Hyperlegible','lexend|Lexend','jetbrains|JetBrains Mono'],'Atkinson Hyperlegible and Lexend are designed to be easy to read.'),
  choose('appearance','density','Interface density',['normal|Default','compact|Compact','roomy|Comfortable']),
  choose('appearance','accent','Accent colour',['sky|Sky (default)', 'amber|Amber', 'aqua|Aqua', 'blue|Blue', 'blush|Blush', 'butter|Butter', 'clay|Clay', 'green|Green', 'lavender|Lavender', 'lichen|Lichen', 'mint|Mint', 'peach|Peach', 'sage|Sage', 'sand|Sand', 'taupe|Taupe', 'violet|Violet']),
  flag('tools','showRecent','Remember recent tools','Show recent tools on the homepage.'),
  choose('tools','toolUnits','Default units',['auto|Use tool defaults','metric|Metric','imperial|Imperial'],'For tools with a measurement system selector.'),
  flag('tools','proMode','Professional mode','Adds sources, working and precision to tool results, as in the Flow apps.'),
  {id:'proSig',key:'proSig',section:'tools',control:'segmented',label:'Significant figures',hint:"For results; Auto keeps the tool's usual rounding",requires:'proMode',keywords:'professional precision',options:[{value:'auto',label:'Auto'},{value:'3',label:'3'},{value:'4',label:'4'},{value:'6',label:'6'},{value:'8',label:'8'}]},
  toggle('proSci','tools','proSci','Scientific notation',{hint:'Very large and very small results as 1.23 × 10⁻⁴',requires:'proMode',keywords:'professional'}),
  toggle('proSources','tools','proSources','Show sources',{hint:"Where each result's numbers come from, with the date they were checked",requires:'proMode',keywords:'professional'}),
  {id:'region',key:'region',section:'tools',control:'select',label:'Country and regional formats',keywords:'region locale currency'},
  {id:'pins',section:'tools',control:'custom',label:'Favourite tools',keywords:'pins bookmarks favorites'},
  number('notepad','noteTab','Tab width',1,16),number('notepad','noteFont','Text size (px)',10,32),
  flag('notepad','noteSpaces','Insert spaces for tabs'),flag('notepad','noteIndent','Automatic indentation'),flag('notepad','noteWrap','Wrap long lines'),
  choose('notepad','noteEol','New file line endings',['Native','LF','CRLF']),
  choose('notepad','noteEncoding','New file encoding',['UTF-8','UTF-8 BOM','UTF-16 LE','UTF-16 BE']),
  flag('notepad','noteRestore','Save and reopen tabs','Turning this off leaves the last saved session on this device.'),
  choose('accounts','acctStart','Open Accounts on',['dashboard|Dashboard','invoice|Invoices','last|Last page used']),
  choose('accounts','acctDesign','Invoice design for new companies',['minimal|Minimal','classic|Classic','band|Bold band','corporate|Corporate','elegant|Elegant','sidebar|Sidebar','compact|Compact','grid|Tax invoice grid','amountdue|Amount due','mono|Monochrome print'],'Each company can change its own design in Company settings.'),
  number('accounts','acctTerms','Payment terms for new companies (days)',0,365),
  flag('accounts','acctRecurring','Create recurring documents when Accounts opens','Turn off to make them only when you choose.'),
  flag('accounts','acctWarnings','Warn when cash or stock goes below zero'),
  flag('accounts','acctRail','Start with the menu collapsed','Icons only; hover an icon to see its name.'),
  flag('accounts','acctCompact','Compact tables','Fits more rows on screen.'),
  flag('word','writerStart','Start on the File page'),flag('word','writerAutosave','Autosave drafts'),
  choose('word','writerDelay','Save after typing stops',['0.5 seconds','1 second','3 seconds','5 seconds','10 seconds']),
  choose('word','writerPaper','New document paper',['A4','Letter','Legal','A3','A5']),
  choose('word','writerFont','Default document font',['Default','Arial','Georgia','Times New Roman','Verdana','Courier New'],'Applies to text without an explicit font.'),
  flag('word','writerSpelling','Check spelling'),flag('word','writerRuler','Show ruler'),
  flag('sheet','sheetAutosave','Autosave spreadsheet'),flag('sheet','sheetGrid','Show gridlines'),
  choose('sheet','sheetCurrency','Currency symbol',['$','€','£','₹','¥','₩','₽','R$','A$','C$']),
  number('sheet','sheetPlaces','Default decimal places',0,10),
  choose('sheet','sheetFormat','Default number format',['gen|General','fix2|Decimal','cur|Currency','pct|Percentage','thou|Thousands','sci|Scientific']),
  choose('sheet','sheetCalculation','Formula calculation',['automatic|Automatic','manual|Manual · use Calculate now']),
  flag('photo','photoNew','New Image Editor (preview)','Opens the new Image Editor with the brushFlow design. The current editor stays the default until the new one is finished.'),
  choose('photo','photoFormat','Quick export format',['png|PNG','jpg|JPEG','webp|WebP','gif|GIF','exr|EXR']),
  number('photo','photoQuality','JPEG and WebP quality',1,100),
  choose('photo','photoCanvas','Canvas surround',['default|Default','black|Black','darkGray|Dark grey','mediumGray|Medium grey','lightGray|Light grey']),
  flag('photo','photoDots','Canvas dots'),number('photo','photoHistory','History states',1,1000),
  flag('connections','rememberProviderKeys','Remember provider keys on this device','Off keeps OpenAI and Anthropic keys in memory. On stores them unencrypted in browser storage. Keys are excluded from backups.'),
  {id:'shortcuts',section:'accessibility',control:'custom',label:'Keyboard shortcuts',keywords:'keyboard command palette hotkeys focus'},
  {id:'diagnostics',section:'about',control:'custom',label:'Download diagnostics',keywords:'report version browser'},

  // ── Appearance ──
  toggle('showSupportPanel', 'appearance', 'showSupportPanel', 'Show the sponsor bar', { hint: 'The “Free, no signup, no tracking” bar with a sponsor link at the bottom of the app.', keywords: 'ad sponsor card support panel retro-box footer banner' }),
  toggle('supportPanelCompact', 'appearance', 'supportPanelCompact', 'Sponsor bar on one line', { keywords: 'ad sponsor single line compact support bar' }),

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
  { id: 'openaiApiKey', section: 'connections', control: 'secret', key: 'openaiApiKey', i18n: 'set.openaiApiKey', label: 'OpenAI API key', hintI18n: 'set.fineTunePushHint', placeholder: 'sk-...', keywords: 'token secret fine-tune push' },
  { id: 'anthropicApiKey', section: 'connections', control: 'secret', key: 'anthropicApiKey', i18n: 'set.anthropicApiKey', label: 'Anthropic API key', hintI18n: 'set.fineTunePushHint', placeholder: 'sk-ant-...', keywords: 'token secret claude fine-tune push' },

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
  { id: 'localLlmEndpoint', section: 'connections', control: 'text', key: 'localLlmEndpoint', i18n: 'set.localLlmEndpoint', label: 'Local LLM endpoint', hint: 'Ollama / LM Studio', placeholder: 'http://localhost:11434', keywords: 'ollama lm studio magpie' },
  { id: 'localLlmModel', section: 'connections', control: 'text', key: 'localLlmModel', i18n: 'set.localLlmModel', label: 'Local LLM model', placeholder: 'llama3.1', keywords: 'ollama magpie' },

  // ── Accessibility ──
  { id: 'a11yFontScale', section: 'accessibility', control: 'select', key: 'a11yFontScale', i18n: 'set.uiTextSize', label: 'UI text size', keywords: 'font larger smaller zoom',
    options: [{ value: 'sm', label: 'Small', i18n: 'set.fontScaleSmall' }, { value: 'md', label: 'Medium (default)', i18n: 'set.fontScaleDefault' }, { value: 'lg', label: 'Large', i18n: 'set.fontScaleLarge' }, { value: 'xl', label: 'Extra Large', i18n: 'set.fontScaleExtraLarge' }] },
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
  if(['desktopMinimizeToTray','desktopAutoUpdate'].includes(d.id))return false;
  if (d.advancedOnly && !s.advancedFeaturesEnabled) return false;
  if (d.requires && (s as Record<string, unknown>)[d.requires] === false) return false;
  return true;
}
/** Case-insensitive match on the words the user sees (label, hint) and the extra keywords; every word must match. */
export function matches(d: Def, query: string, text: { label: string; hint: string }): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  if(/\bword editor\b/i.test(query)&&d.section!=='word')return false;
  const hay = (d.label+' '+(d.hint??'')+' '+(d.options??[]).map(o=>o.label).join(' ')+' '+text.label + ' ' + text.hint + ' ' + (d.keywords ?? '') + ' ' + d.section).toLowerCase();
  return words.every((w) => hay.includes(w));
}
/** Settings whose value differs from the default, for the per-row reset button. */
export function isChanged(d: Def, current: AppSettings, defaults: AppSettings): boolean {
  return keysOf(d).some((k) => JSON.stringify(current[k]) !== JSON.stringify(defaults[k]));
}
export const isResettable = (d: Def) => d.key!=='rememberProviderKeys' && d.control !== 'secret' && d.control !== 'action' && keysOf(d).length > 0;
