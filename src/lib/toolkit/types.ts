export type ToolAudience = 'consumer' | 'dev';

export type ToolCategory =
  | 'llm' | 'dataprep' | 'text' | 'data' | 'developer' | 'utilities' | 'units' | 'print' | 'making' | 'security'
  | 'business' | 'files' | 'design' | 'pdf' | 'images' | 'media' | 'downloader' | 'social' | 'hardware' | 'chemistry' | 'physics' | 'mathlab';

export interface ToolOption {
  key: string;
  label: string;
  /** 'color' = one colour (picker + typed value); 'colors' = a list of colours. */
  type: 'select' | 'number' | 'text' | 'checkbox' | 'color' | 'colors';
  default: string | number | boolean;
  choices?: { value: string; label: string }[];
  min?: number;
  max?: number;
  step?: number;
  /** Only show this option when another option has one of these values (used by merged tools). */
  showIf?: { key: string; is: string | string[]; /** a second condition that must also hold */ and?: { key: string; is: string | string[] } };
  /** Only shown while Professional mode is on; its default is used otherwise. */
  proOnly?: boolean;
}

export type ToolOpts = Record<string, string | number | boolean>;

/** Structured result for calculators: shown as a headline, summary tables, charts and a schedule. */
export interface CalcResult {
  headline?: { label: string; value: string };
  /** Summary tables; a row's first cell is its label. `strong` rows are shaded. */
  tables?: { title?: string; head?: string[]; rows: { cells: string[]; strong?: boolean }[] }[];
  donut?: { title?: string; slices: { label: string; value: number }[] };
  line?: { title?: string; xLabel?: string; money?: boolean; series: { name: string; points: [number, number][] }[] };
  schedule?: { title: string; tabs: { label: string; head: string[]; rows: string[][] }[] };
  notes?: string[];
  /** How the result was worked out (Professional mode): the formula and each step with the numbers used. */
  working?: { formula?: string; steps: string[] };
}

export interface ToolOutput {
  failed?: File[];
  calc?: CalcResult;
  text: string;
  /** Key/value summary rows shown above the output (counts, totals…). */
  stats?: [string, string][];
  /** Sanitised-by-author HTML preview (only produced by our own run fns). */
  html?: string;
  /** Files produced by the tool, offered as downloads. */
  files?: { name: string; blob: Blob }[];
  /** Generated audio for an inline player. */
  audio?: Blob;
}

export interface ToolDef {
  /** Lay the options out as a calculator form with a results panel beside it. */
  calcLayout?: boolean;
  /** Show a country picker; currency, number, date and time formats (and country rules) follow it. */
  countryAware?: boolean;
  /** Per-mode explanatory text shown under a calculator: a title and paragraphs. */
  aboutByMode?: Record<string, { title: string; text: string[] }>;
  id: string;
  name: string;
  description: string;
  category: ToolCategory;
  audience: ToolAudience;
  keywords?: string[];
  /** Key into ICONS (icons.ts); falls back to the category icon. */
  icon?: string;
  /** 'none' = options only; 'two' = two text boxes; 'files' = file picker (see runFiles). */
  input?: 'text' | 'none' | 'two' | 'files';
  inputLabel?: string;
  input2Label?: string;
  placeholder?: string;
  example?: string;
  /** Sample for the second box of two-input tools. */
  example2?: string;
  /** Accepted file types for input: 'files' (e.g. '.pdf'). */
  accept?: string;
  multiple?: boolean;
  /** Pick a whole folder instead of files (webkitdirectory). */
  directory?: boolean;
  /** Minimum number of files before Run is allowed (default 1). */
  minFiles?: number;
  /** Name of an interactive component in customViews.ts (timers, recorders…). */
  custom?: string;
  options?: ToolOption[];
  /** The tool draws its own heading (title + description). */
  ownHeader?: boolean;
  /** Use the full width of the page (large tables and canvases). */
  wide?: boolean;
  /** The main input is a colour: show a colour picker beside it. */
  colorInput?: boolean;
  /** Merged tools: per-mode overrides, keyed by the value of the `mode` option. */
  modes?: { value: string; label: string; group?: string }[];
  inputByMode?: Record<string, 'text' | 'none' | 'two' | 'files'>;
  inputLabelByMode?: Record<string, string>;
  input2LabelByMode?: Record<string, string>;
  placeholderByMode?: Record<string, string>;
  examples?: Record<string, string>;
  examples2?: Record<string, string>;
  liveByMode?: Record<string, boolean>;
  multipleByMode?: Record<string, boolean>;
  directoryByMode?: Record<string, boolean>;
  acceptByMode?: Record<string, string>;
  minFilesByMode?: Record<string, number>;
  filenameByMode?: Record<string, string>;
  /** Option keys that belong to each mode (before the `mode.` prefix), for tests and tooling. */
  modeOpts?: Record<string, string[]>;
  /** Re-run on every change instead of waiting for the Run button. */
  live?: boolean;
  /** Download filename for the output. */
  filename?: string;
  run: (input: string, opts: ToolOpts, input2?: string) => string | ToolOutput | Promise<string | ToolOutput>;
  runFiles?: (files: File[], opts: ToolOpts, signal?: AbortSignal) => ToolOutput | Promise<ToolOutput>;
}

export const CATEGORY_LABELS: Record<ToolCategory, string> = {
  llm: 'AI & LLM', dataprep: 'LLM Dataset Prep',
  text: 'Text', data: 'Data', developer: 'Developer', utilities: 'Utilities', units: 'Unit Converters', print: 'Print & Classroom', making: '3D & Making',
  security: 'Security', business: 'Business & Finance', files: 'Files', design: 'Design',
  pdf: 'PDF', images: 'Images', media: 'Media', downloader: 'Downloader', social: 'Social', hardware: 'Hardware & Electronics', chemistry: 'Chemistry Lab', physics: 'Physics Lab', mathlab: 'Math Lab',
};
