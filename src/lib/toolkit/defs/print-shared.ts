// Helpers shared by the print and classroom tool definitions: PDF output with preview, paper options.
import { sel, ToolError } from '../define';
import type { ToolOutput, ToolOption } from '../types';
import * as P from '../print-core';

export const paperOpts = (land = false): ToolOption[] => [sel('paper', 'Paper', Object.entries(P.PAPERS).map(([k, v]) => [k, v[2]] as [string, string]), 'a4'), sel('orient', 'Orientation', [['portrait', 'Portrait'], ['landscape', 'Landscape']], land ? 'landscape' : 'portrait')];
export const paperOnly = (): ToolOption[] => [sel('paper', 'Paper', Object.entries(P.PAPERS).map(([k, v]) => [k, v[2]] as [string, string]), 'a4')];
export const isLand = (o: Record<string, unknown>) => o.orient === 'landscape';
export const seedOf = (o: Record<string, unknown>) => (Number(o.seed) || Math.floor(Math.random() * 1e9));
export const str = (o: Record<string, unknown>, k: string, d = '') => String(o[k] ?? d);
export const nm = (o: Record<string, unknown>, k: string, d = 0) => (Number.isFinite(Number(o[k])) && o[k] !== '' ? Number(o[k]) : d);
export const list = (s: string) => s.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
export async function out(pages: P.Page[], name: string, note = ''): Promise<ToolOutput> {
  if (!pages.length) throw new ToolError('Nothing to print.');
  const { pagesToPdf } = await import('../print-pdf'), pdf = await pagesToPdf(pages, name);
  const preview = pages.slice(0, 3).map((p) => `<div style="max-width:520px;margin:0 auto 12px;box-shadow:0 1px 6px rgba(0,0,0,.25)">${P.pageToSvg(p, 520).replace(/width="520"/, 'width="100%" style="display:block;height:auto"')}</div>`).join('');
  return { text: `${name}.pdf — ${pages.length} page${pages.length > 1 ? 's' : ''}${note ? `\n${note}` : ''}`, html: preview, files: [{ name: `${name}.pdf`, blob: new Blob([pdf as BlobPart], { type: 'application/pdf' }) }, ...(pages.length === 1 ? [{ name: `${name}.svg`, blob: new Blob([P.pageToSvg(pages[0])], { type: 'image/svg+xml' }) }] : [])], stats: [['Pages', String(pages.length)], ['Page size', `${Math.round(pages[0].w)} × ${Math.round(pages[0].h)} mm`]] };
}
