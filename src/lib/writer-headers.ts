// Headers and footers per section (document tab). Section 1 owns the document's header; later sections stay linked to the
// previous one until "Link to previous" is switched off, which gives them their own text.
export interface HF { header?: string; footer?: string; headerLinked?: boolean; footerLinked?: boolean }
export type HFKind = 'header' | 'footer';
const linkKey = (k: HFKind) => (k === 'header' ? 'headerLinked' : 'footerLinked') as 'headerLinked' | 'footerLinked';
export const isLinked = (sheets: HF[], index: number, kind: HFKind): boolean => index > 0 && sheets[index]?.[linkKey(kind)] !== false;
/** The text a section shows, and which section it comes from (-1 means the document's own header or footer). */
export function effective(sheets: HF[], index: number, kind: HFKind, base: string): { text: string; owner: number } {
  let i = Math.min(index, sheets.length - 1);
  while (i > 0 && isLinked(sheets, i, kind)) i--;
  if (i <= 0) return { text: base, owner: -1 };
  return { text: sheets[i][kind] ?? '', owner: i };
}
/** Writes text where it belongs. Returns the new document-level text when the owner is the document itself. */
export function writeText(sheets: HF[], index: number, kind: HFKind, base: string, text: string): { base: string } {
  const { owner } = effective(sheets, index, kind, base);
  if (owner === -1) return { base: text };
  sheets[owner][kind] = text; return { base };
}
export function setLinked(sheets: HF[], index: number, kind: HFKind, linked: boolean, base: string): boolean {
  if (index <= 0 || !sheets[index]) return false;
  if (linked) { sheets[index][linkKey(kind)] = true; delete sheets[index][kind]; return true; }
  const current = effective(sheets, index, kind, base).text;
  sheets[index][linkKey(kind)] = false; sheets[index][kind] = current; return true;
}
export const MIN_OFFSET = 0.1, MAX_OFFSET = 2;
/** Distance of the header from the top (or footer from the bottom), in inches; undefined means the automatic position. */
export function cleanOffset(v: unknown): number | undefined { const n = Number(v); return v === '' || v == null || !Number.isFinite(n) || n <= 0 ? undefined : Math.min(MAX_OFFSET, Math.max(MIN_OFFSET, Math.round(n * 100) / 100)); }
export const offsetPx = (inches: number | undefined, automatic: number) => (inches ? inches * 96 : automatic);
export const twips = (inches: number | undefined) => (inches ? Math.round(inches * 1440) : undefined);
