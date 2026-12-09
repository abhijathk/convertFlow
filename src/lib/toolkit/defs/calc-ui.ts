// Shared helpers for calculator-style tools (headline + summary table + optional charts/tables).
import { consumer as c, ToolError } from '../define';
import type { ToolCategory, ToolDef, ToolOpts, ToolOutput, CalcResult } from '../types';

export type O = ToolOpts;
export const N = (v: unknown) => Number(v);
export const need = (...vs: number[]) => { if (vs.some(v => !Number.isFinite(v))) throw new ToolError('Fill in every number.'); };
export const rows = (r: [string, string][]) => r.map(([k, v]) => `${k.padEnd(34)} ${v}`).join('\n');
export const out = (r: [string, string][], extra = '', more: Partial<CalcResult> = {}): ToolOutput => ({
  text: rows(r) + (extra ? `\n\n${extra}` : ''), stats: r.slice(0, 4),
  calc: { headline: r.length ? { label: r[0][0], value: r[0][1] } : undefined, tables: r.length > 1 ? [{ rows: r.slice(1).map(([k, v]) => ({ cells: [k, v], strong: /^total\b/i.test(k) })) }] : [], notes: extra ? extra.split(/\n\n+/).map(x => x.trim()).filter(Boolean) : [], ...more },
});
export const calcFor = (cat: ToolCategory) => (options: ToolDef['options'], run: (o: O) => ToolOutput | string | Promise<ToolOutput | string>): ToolDef => c(cat, { id: 'x', name: 'x', description: 'x', input: 'none', live: true, options, run: (_s, o) => run(o) });
export const textFor = (cat: ToolCategory) => (inputLabel: string, example: string, options: ToolDef['options'], run: (s: string, o: O) => ToolOutput | string | Promise<ToolOutput | string>): ToolDef => c(cat, { id: 'x', name: 'x', description: 'x', inputLabel, example, live: true, options, run: (s, o) => run(s, o) });
export const ln = (title: string, xLabel: string, series: { name: string; points: [number, number][] }[], money = false): Partial<CalcResult> => ({ line: { title, xLabel, money, series } });
export const sig = (v: number, d = 4): string => { if (!Number.isFinite(v)) return '—'; if (v === 0) return '0'; const a = Math.abs(v); if (a >= 1e6 || a < 1e-3) return v.toExponential(d - 1).replace(/e\+?(-?)(\d+)/, ' × 10^$1$2').replace(/\^(-?)(\d+)/, (_, s, n) => '^' + (s ? '−' : '') + n); return String(Number(v.toPrecision(d))); };
export const sup = (s: string) => s.replace(/\^(-?)(\d+)/g, (_, m, d) => (m ? '⁻' : '') + [...d].map((x: string) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+x]).join(''));
export const fmt = (v: number, d = 4) => sup(sig(v, d));
