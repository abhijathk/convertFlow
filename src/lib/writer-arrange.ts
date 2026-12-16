// Layout tools for the Word Editor: arrange pictures and shapes (order, hide, align, position, rotate, flip, group),
// the document grid, vertical alignment and "fit to one page".
import { Extension, type Editor } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';

export const OBJECTS = ['image', 'textBox', 'signatureLine'];
export type Align3 = 'left' | 'center' | 'right';
export type Wrap = 'inline' | Align3;
export const GRIDS = ['None', 'Lines', 'Grid'] as const;
export const VALIGNS = ['Top', 'Center', 'Bottom', 'Justified'] as const;
export const clampZ = (v: unknown) => Math.max(-9, Math.min(9, Math.round(Number(v) || 0)));
const normalAngle = (a: number) => ((Math.round(a) % 360) + 360) % 360;
export const cleanGrid = (v: unknown): (typeof GRIDS)[number] => ((GRIDS as readonly string[]).includes(String(v)) ? (v as (typeof GRIDS)[number]) : 'None');
export const cleanVAlign = (v: unknown): (typeof VALIGNS)[number] => ((VALIGNS as readonly string[]).includes(String(v)) ? (v as (typeof VALIGNS)[number]) : 'Top');
export const cleanFontScale = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? Math.min(1, Math.max(0.5, Math.round(n * 100) / 100)) : 1; };

export const ArrangeAttrs = Extension.create({
  name: 'arrangeAttrs',
  addGlobalAttributes() {
    return [{
      types: ['image', 'textBox'],
      attributes: {
        z: { default: 0, parseHTML: (el: HTMLElement) => clampZ(el.dataset.z), renderHTML: (a: Record<string, unknown>) => (clampZ(a.z) ? { 'data-z': String(clampZ(a.z)), style: `position:relative;z-index:${clampZ(a.z)}` } : {}) },
        objHidden: { default: false, parseHTML: (el: HTMLElement) => el.dataset.objHidden === 'true', renderHTML: (a: Record<string, unknown>) => (a.objHidden ? { 'data-obj-hidden': 'true' } : {}) },
      },
    }];
  },
});
const STYLE_ID = 'writer-arrange-styles';
export function installArrangeStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const s = document.createElement('style'); s.id = STYLE_ID;
  s.textContent = `article[data-grid='Lines'] .tiptap{background-image:repeating-linear-gradient(to bottom,transparent 0,transparent calc(var(--grid-pitch,21.6px) - 1px),#b7c7d9 calc(var(--grid-pitch,21.6px) - 1px),#b7c7d9 var(--grid-pitch,21.6px));background-origin:content-box;background-clip:content-box}
article[data-grid='Grid'] .tiptap{background-image:repeating-linear-gradient(to bottom,transparent 0,transparent calc(var(--grid-pitch,21.6px) - 1px),#b7c7d9 calc(var(--grid-pitch,21.6px) - 1px),#b7c7d9 var(--grid-pitch,21.6px)),repeating-linear-gradient(to right,transparent 0,transparent calc(var(--grid-pitch,21.6px) - 1px),#b7c7d9 calc(var(--grid-pitch,21.6px) - 1px),#b7c7d9 var(--grid-pitch,21.6px));background-origin:content-box;background-clip:content-box}
article[data-valign='Center'] .tiptap,article[data-valign='Bottom'] .tiptap,article[data-valign='Justified'] .tiptap{display:flex;flex-direction:column;min-height:var(--paper-height,1123px);column-count:1}
article[data-valign='Center'] .tiptap{justify-content:center}article[data-valign='Bottom'] .tiptap{justify-content:flex-end}article[data-valign='Justified'] .tiptap{justify-content:space-between}
article .tiptap{font-size:calc(var(--body-size,16px) * var(--font-scale,1))}
article .tiptap [data-obj-hidden='true']{display:none}article[data-show-hidden='true'] .tiptap [data-obj-hidden='true']{display:inline-block;opacity:.35;outline:1px dashed #888}`;
  document.head.append(s);
}

// ── Objects ──
export interface Obj { pos: number; type: string; label: string; hidden: boolean; z: number }
export function listObjects(editor: Editor): Obj[] {
  const out: Obj[] = [];
  editor.state.doc.descendants((n, pos) => {
    if (!OBJECTS.includes(n.type.name)) return;
    const kind = n.type.name === 'image' ? (n.attrs.shape ? 'Shape' : n.attrs.graphic ? 'Chart or diagram' : n.attrs.ink ? 'Drawing' : 'Picture') : n.type.name === 'textBox' ? 'Text box' : 'Signature line';
    out.push({ pos, type: kind, label: String(n.attrs.alt || n.attrs.title || n.textContent.slice(0, 30) || kind), hidden: !!n.attrs.objHidden, z: clampZ(n.attrs.z) });
  });
  return out;
}
const current = (editor: Editor): { pos: number; node: ReturnType<Editor['state']['doc']['nodeAt']> } | null => { const s = editor.state.selection; return s instanceof NodeSelection && OBJECTS.includes(s.node.type.name) ? { pos: s.from, node: s.node } : null; };
function patch(editor: Editor, pos: number, attrs: Record<string, unknown>): boolean {
  const node = pos >= 0 && pos < editor.state.doc.content.size ? editor.state.doc.nodeAt(pos) : null;
  if (!node || !OBJECTS.includes(node.type.name)) return false;
  const tr = editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...attrs });
  editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos))); return true;
}
export function shiftZ(editor: Editor, delta: number, pos?: number): boolean { const c = pos === undefined ? current(editor) : { pos, node: editor.state.doc.nodeAt(pos) }; if (!c?.node) return false; return patch(editor, c.pos, { z: clampZ(clampZ(c.node.attrs.z) + delta) }); }
export const bringToFront = (editor: Editor) => { const c = current(editor); return !!c && patch(editor, c.pos, { z: Math.min(9, Math.max(0, ...listObjects(editor).map((o) => o.z)) + 1) }); };
export const sendToBack = (editor: Editor) => { const c = current(editor); return !!c && patch(editor, c.pos, { z: Math.max(-9, Math.min(0, ...listObjects(editor).map((o) => o.z)) - 1) }); };
export function setHidden(editor: Editor, pos: number, hidden: boolean) { return patch(editor, pos, { objHidden: hidden }); }
export function selectAt(editor: Editor, pos: number) { editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos)).scrollIntoView()); editor.view.focus(); }
/** Position and alignment both use the picture's text wrapping. */
export function positionObject(editor: Editor, wrap: Wrap): boolean { const c = current(editor); return !!c && c.node!.type.name === 'image' && patch(editor, c.pos, { wrap }); }
export const alignObject = (editor: Editor, a: Align3) => positionObject(editor, a);
export function rotateObject(editor: Editor, delta: number): boolean { const c = current(editor); return !!c && c.node!.type.name === 'image' && patch(editor, c.pos, { rotation: normalAngle(Number(c.node!.attrs.rotation || 0) + delta) }); }
export function flipObject(editor: Editor, axis: 'h' | 'v'): boolean { const c = current(editor); if (!c || c.node!.type.name !== 'image') return false; const k = axis === 'h' ? 'flipH' : 'flipV'; return patch(editor, c.pos, { [k]: !c.node!.attrs[k] }); }

// ── Group pictures ──
const load = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('A picture could not be read.')); i.src = src; });
/** Pictures inside the current selection, as [position, node]. */
export function selectedPictures(editor: Editor): { pos: number; src: string }[] {
  const { from, to } = editor.state.selection, out: { pos: number; src: string }[] = [];
  editor.state.doc.nodesBetween(from, to, (n, pos) => { if (n.type.name === 'image' && n.attrs.src) out.push({ pos, src: String(n.attrs.src) }); });
  return out;
}
/** Merges the selected pictures into one picture, side by side (or stacked), so they move and resize together. */
export async function groupPictures(editor: Editor, direction: 'row' | 'column' = 'row', gap = 8): Promise<number> {
  const pics = selectedPictures(editor);
  if (pics.length < 2) return 0;
  const imgs = await Promise.all(pics.map((p) => load(p.src)));
  const unit = direction === 'row' ? Math.min(...imgs.map((i) => i.naturalHeight)) : Math.min(...imgs.map((i) => i.naturalWidth));
  const sized = imgs.map((i) => (direction === 'row' ? { w: Math.round((i.naturalWidth * unit) / i.naturalHeight), h: unit } : { w: unit, h: Math.round((i.naturalHeight * unit) / i.naturalWidth) }));
  const W = direction === 'row' ? sized.reduce((a, s) => a + s.w, 0) + gap * (sized.length - 1) : unit, H = direction === 'row' ? unit : sized.reduce((a, s) => a + s.h, 0) + gap * (sized.length - 1);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!; let at = 0;
  imgs.forEach((i, k) => { if (direction === 'row') { x.drawImage(i, at, 0, sized[k].w, sized[k].h); at += sized[k].w + gap; } else { x.drawImage(i, 0, at, sized[k].w, sized[k].h); at += sized[k].h + gap; } });
  const src = c.toDataURL('image/png'), first = pics[0].pos, last = pics[pics.length - 1].pos, lastNode = editor.state.doc.nodeAt(last)!;
  editor.chain().focus().insertContentAt({ from: first, to: last + lastNode.nodeSize }, { type: 'image', attrs: { src, alt: `Group of ${pics.length} pictures` } }).run();
  return pics.length;
}

// ── Fit one page ──
export interface FitStep { label: string; patch: Record<string, unknown> }
/** Each step builds on the one before: tighter spacing, then smaller margins, then smaller text. */
export const FIT_STEPS: FitStep[] = [
  { label: 'compact spacing', patch: { spacing: 'Compact' } },
  { label: 'no paragraph spacing', patch: { spacing: 'No spacing' } },
  { label: '0.75 in margins', patch: { margin: 0.75, leftMargin: 0.75, rightMargin: 0.75, bottomMargin: 0.75 } },
  { label: '0.5 in margins', patch: { margin: 0.5, leftMargin: 0.5, rightMargin: 0.5, bottomMargin: 0.5 } },
  ...[0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6].map((n) => ({ label: `text at ${Math.round(n * 100)}%`, patch: { fontScale: n } })),
];
export async function fitToOnePage(count: () => Promise<number>, apply: (patch: Record<string, unknown>) => void): Promise<{ fitted: boolean; used: string[] }> {
  if ((await count()) <= 1) return { fitted: true, used: [] };
  const used: string[] = [];
  for (const s of FIT_STEPS) { apply(s.patch); used.push(s.label); if ((await count()) <= 1) return { fitted: true, used }; }
  return { fitted: false, used };
}
