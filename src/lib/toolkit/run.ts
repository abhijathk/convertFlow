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
/** What is wrong with a number box's value, as a short line under the box ('' when it is fine). The app shows no result
 *  until the value is inside the limits, so a result always matches what was typed; runTool still clamps, as a guard. */
export const outOfRange = (o: { key: string; type?: string; min?: number; max?: number }, v: unknown): string => {
  if (o.type !== 'number' || typeof v !== 'number' || !Number.isFinite(v)) return '';
  const f = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 6 });
  if (o.min !== undefined && v < o.min) return `The lowest is ${f(o.min)}.`;
  if (o.max !== undefined && v > o.max) return `The highest is ${f(o.max)}.`;
  if (isWhole(o) && !Number.isInteger(v)) return 'Whole numbers only.';
  return '';
};
/** The first box on the form whose value is past its limits, with a sentence for the result area. */
export function rangeProblem<T extends { key: string; label?: string; type?: string; min?: number; max?: number }>(fields: T[], opts: ToolOpts, label: (o: T) => string = o => o.label ?? o.key): string {
  for (const o of fields) {
    const v = opts[o.key]; if (!outOfRange(o, v)) continue;
    const f = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 6 }), n = v as number;
    if (o.min !== undefined && n < o.min) return `${label(o)} can be ${f(o.min)} at the lowest.`;
    if (o.max !== undefined && n > o.max) return `${label(o)} can be ${f(o.max)} at the highest.`;
    return `${label(o)} takes whole numbers only.`;
  }
  return '';
}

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
  const res = typeof r === 'string' ? { text: r } : r;
  // "How this was worked out" belongs to Professional mode; with it off the result is exactly what it always was
  if (!opts.__pro && res.calc?.working) { const { working: _w, ...calc } = res.calc; return { ...res, calc }; }
  return res;
}

