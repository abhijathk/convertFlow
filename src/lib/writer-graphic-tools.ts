// Chart Design and SmartArt Design: change the type or layout, edit titles, legends, labels, colours and stages of an
// existing chart or diagram picture, and redraw it. Rendering is injected so the logic can be tested without a canvas.
import type { Editor } from '@tiptap/core';
import { paint, type Graphic } from './writer-graphics';

export const CHARTS = ['Columns', 'Bars', 'Line', 'Pie'], DIAGRAMS = ['Process', 'Hierarchy', 'Cycle'];
export const PALETTES: Record<string, string> = { Blue: '#315d86', Green: '#2f7d4f', Orange: '#c9661a', Purple: '#6a4a9c', Red: '#b23a3a', Teal: '#1f7f82', Grey: '#5b6570' };
export const DIAGRAM_DEFAULT: Pick<Graphic, 'title' | 'data' | 'color' | 'legend' | 'labels'> = { title: 'Project stages', data: 'Plan\nDesign\nDevelop\nReview', color: '#315d86', legend: true, labels: true };
export const CHART_DEFAULT: Pick<Graphic, 'title' | 'data' | 'color' | 'legend' | 'labels'> = { title: 'Quarterly sales', data: 'North, 48\nSouth, 72\nWest, 63', color: '#315d86', legend: true, labels: true };
export type GraphicKind = 'chart' | 'diagram' | null;
export const kindOf = (g: Graphic | null | undefined): GraphicKind => (!g ? null : CHARTS.includes(g.kind) ? 'chart' : DIAGRAMS.includes(g.kind) ? 'diagram' : null);
export function currentGraphic(editor: Editor): { pos: number; graphic: Graphic } | null {
  const s = editor.state.selection as unknown as { node?: { type: { name: string }; attrs: Record<string, unknown> }; from: number };
  const g = s.node?.type.name === 'image' ? (s.node.attrs.graphic as Graphic | null) : null;
  return g && kindOf(g) ? { pos: s.from, graphic: g } : null;
}
export type Render = (g: Graphic) => { src: string } | { problem: string };
export const canvasRender: Render = (g) => { const c = document.createElement('canvas'), problem = paint(c, g); return problem ? { problem } : { src: c.toDataURL() }; };
export const addStage = (data: string, label = 'New stage') => (data.trim() ? data.replace(/\s+$/, '') + '\n' : '') + label;
/** Applies a change to the selected chart or diagram and redraws it. Returns an error message, or null when it worked. */
export function applyGraphic(editor: Editor, patch: Partial<Graphic>, render: Render = canvasRender): string | null {
  const cur = currentGraphic(editor);
  if (!cur) return 'Select a chart or diagram first.';
  const next: Graphic = { ...cur.graphic, ...patch };
  const r = render(next);
  if ('problem' in r) return r.problem;
  editor.chain().focus().updateAttributes('image', { graphic: next, src: r.src, alt: next.title || next.kind, original: null }).run();
  return null;
}
export const resetGraphic = (editor: Editor, render?: Render) => { const cur = currentGraphic(editor); return cur ? applyGraphic(editor, { ...(kindOf(cur.graphic) === 'chart' ? CHART_DEFAULT : DIAGRAM_DEFAULT) }, render) : 'Select a chart or diagram first.'; };
