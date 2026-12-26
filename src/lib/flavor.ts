import type { ToolCategory } from './toolkit/types';

/** Set at build time (PUBLIC_APP_CATEGORY=units) to build a single-section app such as unitsFlow; undefined for the full site. */
export const FLAVOR = (import.meta.env.PUBLIC_APP_CATEGORY || undefined) as ToolCategory | undefined;

// App names start with a small letter and keep Flow's capital F, like convertFlow.
const NAMES: Partial<Record<ToolCategory, string>> = {
  units: 'unitsFlow', chemistry: 'chemistryFlow', physics: 'physicsFlow', mathlab: 'mathFlow', hardware: 'hardwareFlow',
  pdf: 'pdfFlow', media: 'mediaFlow', developer: 'devFlow', text: 'textFlow', utilities: 'utilitiesFlow', design: 'designFlow',
  print: 'printFlow', business: 'businessFlow', files: 'filesFlow', security: 'securityFlow', social: 'socialFlow', llm: 'llmFlow',
  making: 'makingFlow', dataprep: 'dataprepFlow',
};
export const FLAVOR_NAME = (FLAVOR && NAMES[FLAVOR]) || 'convertFlow';

/** Set by scripts/build-flavor.mjs from the Tauri config. */
export const APP_VERSION: string = import.meta.env.PUBLIC_APP_VERSION || '1.0.0';

/** Each section app's own accent (links, focus ring) and result tint, light then dark; the rest of the UI kit is shared. */
export interface FlavorBrand { accent: [string, string]; tint: [string, string]; focus: [string, string]; cta: string; countLabel: string }
const BRANDS: Partial<Record<ToolCategory, FlavorBrand>> = {
  units: { accent: ['#2f7fc4', '#7cc0f2'], tint: ['#d9edf9', '#263f50'], focus: ['#55b3fa', '#55b3fa'], cta: 'Open converter', countLabel: 'Converters · units' },
  business: { accent: ['#1d7a58', '#7ddcb4'], tint: ['#ebf8f1', '#24443a'], focus: ['#1d7a58', '#7ddcb4'], cta: 'Open calculator', countLabel: 'Tools · calculators' },
  chemistry: { accent: ['#6a4bc4', '#c2b3ff'], tint: ['#f5f3fd', '#33294d'], focus: ['#6a4bc4', '#c2b3ff'], cta: 'Open a tool', countLabel: 'Tools · calculators' },
  security: { accent: ['#b4234f', '#ff94b2'], tint: ['#fdf0f3', '#4a2532'], focus: ['#b4234f', '#ff94b2'], cta: 'Open a tool', countLabel: 'Tools · generators' },
  hardware: { accent: ['#a65200', '#ffb877'], tint: ['#fdf3e8', '#4a3422'], focus: ['#a65200', '#ffb877'], cta: 'Open a tool', countLabel: 'Tools · calculators' },
};
export const BRAND: FlavorBrand = BRANDS[FLAVOR ?? 'units'] ?? BRANDS.units!;

/** Left out of a section app: tools that need the internet (the apps ship without it) or a screen the app shell does not have yet. */
const HIDDEN: Partial<Record<ToolCategory, { tools?: string[]; modes?: Record<string, string[]> }>> = {
};
export const HIDDEN_TOOLS: string[] = (FLAVOR && HIDDEN[FLAVOR]?.tools) || [];
export const HIDDEN_MODES: Record<string, string[]> = (FLAVOR && HIDDEN[FLAVOR]?.modes) || {};

/** Screens that fetch live data; the app tells people they need a connection. Apps with any of these keep Android's internet permission (scripts/apply-android-native.mjs). */
export const ONLINE_MODES: Record<string, string[]> = { 'money-tools': ['currency'] };
