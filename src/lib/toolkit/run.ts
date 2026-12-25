import type { ToolDef, ToolOpts, ToolOutput } from './types';
import { setRegion } from './countries';
import { fieldProblem, isWhole } from './field-rules';
import { ToolError } from './define';

// Kept apart from registry.ts so the UI can run a tool without importing every tool definition.
export function defaultOpts(def: ToolDef): ToolOpts {
  const o: ToolOpts = {};
  for (const opt of def.options ?? []) o[opt.key] = opt.default;
  return o;
}

export async function runFileTool(def: ToolDef, files: File[], opts: ToolOpts, signal?: AbortSignal): Promise<ToolOutput> {
  if (!def.runFiles) throw new Error('This tool does not take files.');
  if (opts.country) setRegion(String(opts.country));
  return def.runFiles(files, opts,signal);
}

// A number typed past an option's limits (a 1,000,000-year term) would make some calculators loop for minutes or run
// out of memory; the calculation uses the nearest allowed value and the form says so (outOfRange).
export function clampOpts(def: ToolDef, opts: ToolOpts): ToolOpts {
  let out: ToolOpts | undefined;
  for (const o of def.options ?? []) {
    if (o.type !== 'number') continue;
    const v = opts[o.key];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const w = isWhole(o) ? Math.round(v) : v;
    const c = o.min !== undefined && w < o.min ? o.min : o.max !== undefined && w > o.max ? o.max : w;
    if (c !== v) (out ??= { ...opts })[o.key] = c;
  }
  return out ?? opts;
}
export const outOfRange = (o: { key: string; type?: string; min?: number; max?: number }, v: unknown): string => {
  if (o.type !== 'number' || typeof v !== 'number' || !Number.isFinite(v)) return '';
  const f = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 6 });
  if (isWhole(o) && !Number.isInteger(v)) { const r = Math.round(v); if ((o.min === undefined || r >= o.min) && (o.max === undefined || r <= o.max)) return `Whole numbers only, so ${f(r)} is used.`; }
  if (o.min !== undefined && v < o.min) return `The lowest is ${f(o.min)}, so ${f(o.min)} is used.`;
  if (o.max !== undefined && v > o.max) return `The highest is ${f(o.max)}, so ${f(o.max)} is used.`;
  return '';
};

/** The first required number box on the form that is empty or not a number, if any. Boxes that start empty are
 *  optional (Ohm's law takes any two of V, I, R and P; a divider's load), so they are left out. */
export const emptyNumber = <T extends { key: string; type?: string; default?: unknown }>(fields: T[], opts: ToolOpts): T | undefined =>
  fields.find(o => o.type === 'number' && typeof o.default === 'number' && (opts[o.key] === '' || opts[o.key] === undefined || opts[o.key] === null || (typeof opts[o.key] === 'number' && !Number.isFinite(opts[o.key] as number))));

export async function runTool(def: ToolDef, input: string, opts: ToolOpts, input2?: string): Promise<ToolOutput> {
  opts = clampOpts(def, opts);
  const bad = fieldProblem(def, opts);
  if (bad) throw new ToolError(bad);
  if (opts.country) setRegion(String(opts.country));
  const r = await def.run(input, opts, input2);
  return typeof r === 'string' ? { text: r } : r;
}

