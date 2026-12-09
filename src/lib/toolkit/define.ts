import type { ToolDef, ToolOption } from './types';

type Partial2 = Omit<ToolDef, 'audience' | 'category'>;

/** Concise constructors so definition files stay one tool per few lines. */
export const consumer = (category: ToolDef['category'], d: Partial2): ToolDef => ({ ...d, category, audience: 'consumer' });
export const dev = (category: ToolDef['category'], d: Partial2): ToolDef => ({ ...d, category, audience: 'dev' });

export const sel = (key: string, label: string, choices: [string, string][] | string[], def?: string): ToolOption => {
  const cs = choices.map(c => (Array.isArray(c) ? { value: c[0], label: c[1] } : { value: c, label: c }));
  return { key, label, type: 'select', default: def ?? cs[0].value, choices: cs };
};
export const num = (key: string, label: string, def: number, min?: number, max?: number, step?: number): ToolOption =>
  ({ key, label, type: 'number', default: def, min, max, step });
export const txt = (key: string, label: string, def = ''): ToolOption => ({ key, label, type: 'text', default: def });
export const col = (key: string, label: string, def = '#000000'): ToolOption => ({ key, label, type: 'color', default: def });
export const cols = (key: string, label: string, def = '#7c9cff, #ec4899'): ToolOption => ({ key, label, type: 'colors', default: def });
export const chk = (key: string, label: string, def = false): ToolOption => ({ key, label, type: 'checkbox', default: def });

export const n = (v: unknown): number => Number(v);
export const fmt = (v: number, d = 2): string =>
  Number.isFinite(v) ? v.toLocaleString('en-US', { maximumFractionDigits: d }) : '—';

/** Throws a user-readable error from a tool. */
export class ToolError extends Error {}

/** Read a File/Blob as bytes (works in browsers and in jsdom). */
export async function readBytes(f: Blob): Promise<Uint8Array> {
  if (typeof f.arrayBuffer === 'function') return new Uint8Array(await f.arrayBuffer());
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(new Uint8Array(r.result as ArrayBuffer)); r.onerror = () => rej(r.error); r.readAsArrayBuffer(f); });
}
