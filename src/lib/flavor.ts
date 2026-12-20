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
