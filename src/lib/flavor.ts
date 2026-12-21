import type { ToolCategory } from './toolkit/types';

/** Set at build time (PUBLIC_APP_CATEGORY=units) to build a single-section app such as UnitsFlow; undefined for the full site. */
export const FLAVOR = (import.meta.env.PUBLIC_APP_CATEGORY || undefined) as ToolCategory | undefined;

const NAMES: Partial<Record<ToolCategory, string>> = {
  units: 'UnitsFlow', chemistry: 'ChemistryFlow', physics: 'PhysicsFlow', mathlab: 'MathFlow', hardware: 'HardwareFlow',
  pdf: 'PdfFlow', media: 'MediaFlow', developer: 'DevFlow', text: 'TextFlow', utilities: 'UtilitiesFlow', design: 'DesignFlow',
  print: 'PrintFlow', business: 'BusinessFlow', files: 'FilesFlow', security: 'SecurityFlow', social: 'SocialFlow', llm: 'LlmFlow',
  making: 'MakingFlow', dataprep: 'DataprepFlow',
};
export const FLAVOR_NAME = (FLAVOR && NAMES[FLAVOR]) || 'ConvertFlow';

/** Set by scripts/build-flavor.mjs from the Tauri config. */
export const APP_VERSION: string = import.meta.env.PUBLIC_APP_VERSION || '1.0.0';

/** Each section app's own accent (links, focus ring) and result tint, light then dark; the rest of the UI kit is shared. */
export interface FlavorBrand { accent: [string, string]; tint: [string, string]; focus: [string, string]; cta: string; countLabel: string }
const BRANDS: Partial<Record<ToolCategory, FlavorBrand>> = {
  units: { accent: ['#2f7fc4', '#7cc0f2'], tint: ['#d9edf9', '#263f50'], focus: ['#55b3fa', '#55b3fa'], cta: 'Open converter', countLabel: 'Converters · units' },
  business: { accent: ['#1d7a58', '#7ddcb4'], tint: ['#ebf8f1', '#24443a'], focus: ['#1d7a58', '#7ddcb4'], cta: 'Open calculator', countLabel: 'Tools · calculators' },
};
export const BRAND: FlavorBrand = BRANDS[FLAVOR ?? 'units'] ?? BRANDS.units!;

/** Left out of a section app: tools that need the internet (the apps ship without it) or a screen the app shell does not have yet. */
const HIDDEN: Partial<Record<ToolCategory, { tools?: string[]; modes?: Record<string, string[]> }>> = {
  business: { tools: ['podcast-feed-and-invoice', 'document-generator'], modes: { 'money-tools': ['currency'] } },
};
export const HIDDEN_TOOLS: string[] = (FLAVOR && HIDDEN[FLAVOR]?.tools) || [];
export const HIDDEN_MODES: Record<string, string[]> = (FLAVOR && HIDDEN[FLAVOR]?.modes) || {};
