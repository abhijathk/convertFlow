// Draw > Add Pen: saved pen presets (a base tool with its own colour and thickness).
export type PenBase = 'Pen' | 'Pencil' | 'Highlighter';
export interface Pen { name: string; base: PenBase; color: string; width: number }
export const PEN_BASES: PenBase[] = ['Pen', 'Pencil', 'Highlighter'];
export const MAX_PENS = 12;
const KEY = 'dataprep:writerPens';
export function cleanPen(v: unknown): Pen | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>, name = String(o.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 24), width = Math.round(Number(o.width) * 10) / 10;
  if (!name || !(PEN_BASES as string[]).includes(String(o.base)) || !/^#[0-9a-f]{6}$/i.test(String(o.color)) || !Number.isFinite(width) || width < 1 || width > 40) return null;
  return { name, base: o.base as PenBase, color: String(o.color).toLowerCase(), width };
}
export const cleanPens = (v: unknown): Pen[] => (Array.isArray(v) ? v.map(cleanPen).filter((p): p is Pen => !!p).filter((p, i, a) => a.findIndex((q) => q.name.toLowerCase() === p.name.toLowerCase()) === i).slice(0, MAX_PENS) : []);
export function addPen(list: Pen[], pen: unknown): Pen[] | string {
  const p = cleanPen(pen);
  if (!p) return 'Give the pen a name, a colour and a thickness from 1 to 40.';
  if (list.some((x) => x.name.toLowerCase() === p.name.toLowerCase())) return `There is already a pen called “${p.name}”.`;
  if (list.length >= MAX_PENS) return `You can keep up to ${MAX_PENS} custom pens. Remove one first.`;
  return [...list, p];
}
export const removePen = (list: Pen[], name: string) => list.filter((p) => p.name !== name);
export const loadPens = (): Pen[] => { try { return cleanPens(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { return []; } };
export const savePens = (list: Pen[]): boolean => { try { localStorage.setItem(KEY, JSON.stringify(cleanPens(list))); return true; } catch { return false; } };
