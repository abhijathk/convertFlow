// More editing tools for the Word Editor: column break, move paragraph, toggle Unicode, spike, select similar / objects /
// table column, character scale, enclosed characters, phonetic guide, Asian typography and field handling.
import { Extension, Mark, Node, type Editor, type JSONContent } from '@tiptap/core';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import type { Node as PMNode } from '@tiptap/pm/model';

// ── Pure helpers ──
/** Alt+X: turns the hex digits before the cursor into that character, or a selected character into its hex code. */
export function toggleUnicode(before: string, selected: string): { remove: number; insert: string } | null {
  if (selected) { const cp = selected.codePointAt(0)!; return [...selected].length === 1 ? { remove: selected.length, insert: cp.toString(16).toUpperCase().padStart(4, '0') } : null; }
  const m = /(?:U\+)?([0-9a-fA-F]{2,6})$/.exec(before);
  if (!m) return null;
  let digits = m[1];
  while (digits.length >= 2 && (parseInt(digits, 16) > 0x10ffff || (parseInt(digits, 16) >= 0xd800 && parseInt(digits, 16) <= 0xdfff))) digits = digits.slice(1);
  const cp = parseInt(digits, 16);
  if (digits.length < 2 || cp < 0x20) return null;
  const prefix = /^U\+/i.test(m[0]) ? 2 : 0;
  return { remove: digits.length + (digits.length === m[1].length ? prefix : 0), insert: String.fromCodePoint(cp) };
}
/** The Spike: collect cut pieces, then paste them all at once. */
export class Spike {
  private items: string[] = [];
  constructor(private readonly store?: Pick<Storage, 'getItem' | 'setItem'>, private readonly key = 'dataprep:writerSpike') { try { const v = JSON.parse(store?.getItem(key) ?? '[]'); if (Array.isArray(v)) this.items = v.filter((x) => typeof x === 'string'); } catch { /* start empty */ } }
  get count() { return this.items.length; }
  add(text: string) { if (text.trim()) { this.items.push(text); this.save(); } }
  take(): string[] { const out = this.items; this.items = []; this.save(); return out; }
  peek(): string[] { return [...this.items]; }
  private save() { try { this.store?.setItem(this.key, JSON.stringify(this.items)); } catch { /* storage unavailable */ } }
}
export const SHAPES = ['circle', 'square', 'triangle', 'diamond', 'rounded'] as const;
export type EncloseShape = (typeof SHAPES)[number];
const svgBox = (path: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'><path d='${path}' fill='none' stroke='currentColor' stroke-width='4' vector-effect='non-scaling-stroke'/></svg>`).replace(/currentColor/g, '%23333')}")`;
export function encloseStyle(shape: unknown): string {
  switch (shape) {
    case 'circle': return 'border:1px solid currentColor;border-radius:50%;padding:0 .3em';
    case 'square': return 'border:1px solid currentColor;padding:0 .25em';
    case 'rounded': return 'border:1px solid currentColor;border-radius:.4em;padding:0 .3em';
    case 'triangle': return `background:${svgBox('M50 4 L96 96 L4 96 Z')} center/100% 100% no-repeat;padding:.25em .5em 0;display:inline-block`;
    case 'diamond': return `background:${svgBox('M50 4 L96 50 L50 96 L4 50 Z')} center/100% 100% no-repeat;padding:0 .55em;display:inline-block`;
    default: return '';
  }
}
export const clampScale = (v: unknown) => Math.min(200, Math.max(33, Math.round(Number(v) || 100)));
export const asianStyle = (a: unknown) => { const o = (a ?? {}) as { strict?: boolean; hang?: boolean; latinBreak?: boolean }; return [o.strict ? 'line-break:strict' : '', o.hang ? 'hanging-punctuation:allow-end' : '', o.latinBreak ? 'word-break:break-all' : ''].filter(Boolean).join(';'); };

// ── Extension: marks, nodes, attributes and shortcuts ──
export const ColumnBreak = Node.create({
  name: 'columnBreak', group: 'block', atom: true,
  parseHTML() { return [{ tag: 'div[data-column-break]' }]; },
  renderHTML() { return ['div', { 'data-column-break': '', style: 'break-after:column;height:0;border-top:1px dashed #9aa6b2;margin:2px 0' }]; },
});
export const CharScale = Mark.create({
  name: 'charScale',
  addAttributes() { return { pct: { default: 100, parseHTML: (el: HTMLElement) => clampScale(el.dataset.scale), renderHTML: () => ({}) } }; },
  parseHTML() { return [{ tag: 'span[data-scale]' }]; },
  renderHTML({ mark }) { const p = clampScale(mark.attrs.pct); return ['span', { 'data-scale': String(p), style: `display:inline-block;transform:scaleX(${p / 100});transform-origin:0 50%;margin-right:${((p - 100) / 100) * 0.55}em` }, 0]; },
});
export const Enclose = Mark.create({
  name: 'enclose',
  addAttributes() { return { shape: { default: 'circle', parseHTML: (el: HTMLElement) => ((SHAPES as readonly string[]).includes(el.dataset.enclose ?? '') ? el.dataset.enclose : 'circle'), renderHTML: () => ({}) } }; },
  parseHTML() { return [{ tag: 'span[data-enclose]' }]; },
  renderHTML({ mark }) { return ['span', { 'data-enclose': String(mark.attrs.shape), style: encloseStyle(mark.attrs.shape) }, 0]; },
});
export const Phonetic = Mark.create({
  name: 'phonetic',
  addAttributes() { return { text: { default: '', parseHTML: (el: HTMLElement) => (el.dataset.ph ?? '').slice(0, 40), renderHTML: () => ({}) } }; },
  parseHTML() { return [{ tag: 'span[data-ph]' }]; },
  renderHTML({ mark }) { return ['span', { 'data-ph': String(mark.attrs.text).slice(0, 40) }, 0]; },
});
const STYLE_ID = 'writer-more-styles';
export function installMoreStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const s = document.createElement('style'); s.id = STYLE_ID;
  s.textContent = `[data-ph]{position:relative;display:inline-block;margin-top:.9em}[data-ph]::before{content:attr(data-ph);position:absolute;left:0;right:0;top:-1.05em;text-align:center;font-size:.5em;line-height:1;white-space:nowrap}
article[data-codes='true'] .writer-formula>*{display:none}article[data-codes='true'] .writer-formula::before{content:'{ EQ ' attr(title) ' }';font:12px ui-monospace,monospace;background:#eef2f7;color:#334;padding:0 4px;border-radius:3px}
article[data-codes='true'] .writer-field>*{display:none}article[data-codes='true'] .writer-field::before{content:'{ ' attr(data-code) ' }';font:12px ui-monospace,monospace;background:#eef2f7;color:#334;padding:0 4px;border-radius:3px}
.writer-formula[data-locked='true'],.writer-field[data-locked='true']{outline:1px dotted #b8860b;outline-offset:1px}
article [data-found-similar]{background:#ffe9a8}`;
  document.head.append(s);
}
export const spike = new Spike(typeof localStorage === 'undefined' ? undefined : localStorage);
const FIELD_TYPES = ['formField', 'formula'];
const OBJECT_TYPES = ['image', 'textBox', 'signatureLine'];
export const MoreEditing = Extension.create({
  name: 'moreEditing',
  addGlobalAttributes() {
    return [
      { types: ['paragraph', 'heading'], attributes: { asian: { default: null, parseHTML: (el: HTMLElement) => { try { return el.dataset.asian ? JSON.parse(el.dataset.asian) : null; } catch { return null; } }, renderHTML: (a: Record<string, unknown>) => { const css = asianStyle(a.asian); return css ? { 'data-asian': JSON.stringify(a.asian), style: css } : {}; } } } },
      { types: FIELD_TYPES, attributes: { locked: { default: false, parseHTML: (el: HTMLElement) => el.dataset.locked === 'true', renderHTML: (a: Record<string, unknown>) => (a.locked ? { 'data-locked': 'true' } : {}) } } },
    ];
  },
  addKeyboardShortcuts() {
    return {
      'Mod-Shift-Enter': () => this.editor.chain().focus().insertContent({ type: 'columnBreak' }).run(),
      'Alt-Shift-ArrowUp': () => moveBlock(this.editor, -1),
      'Alt-Shift-ArrowDown': () => moveBlock(this.editor, 1),
      'Alt-x': () => toggleUnicodeAt(this.editor),
      'Mod-F3': () => spikeCut(this.editor),
      'Mod-Shift-F3': () => spikeInsert(this.editor),
    };
  },
});

// ── Editor commands ──
/** Swaps the current paragraph (or list item) with the one above or below. */
export function moveBlock(editor: Editor, dir: -1 | 1): boolean {
  const { state } = editor, { $from } = state.selection;
  let d = $from.depth;
  while (d > 0 && !['listItem', 'taskItem'].includes($from.node(d).type.name) && !$from.node(d).isTextblock) d--;
  if (d < 1) return false;
  // inside a list item the item moves, not its inner paragraph
  for (let k = d; k > 0; k--) if (['listItem', 'taskItem'].includes($from.node(k).type.name)) { d = k; break; }
  const parent = $from.node(d - 1), index = $from.index(d - 1), target = index + dir;
  if (target < 0 || target >= parent.childCount) return false;
  const start = $from.start(d - 1), offsets: number[] = []; let pos = start;
  parent.forEach((n) => { offsets.push(pos); pos += n.nodeSize; });
  const a = Math.min(index, target), b = Math.max(index, target), from = offsets[a], to = offsets[b] + parent.child(b).nodeSize, first = parent.child(a), second = parent.child(b);
  const tr = state.tr.replaceWith(from, to, [second, first]);
  const movedStart = dir < 0 ? from : from + second.nodeSize, inner = $from.pos - offsets[index];
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(tr.doc.content.size, movedStart + inner)))).scrollIntoView();
  editor.view.dispatch(tr);
  return true;
}
export function toggleUnicodeAt(editor: Editor): boolean {
  const { state } = editor, { from, to, empty, $from } = state.selection;
  const before = empty ? state.doc.textBetween(Math.max($from.start(), from - 12), from, '\0', '\0') : '', sel = empty ? '' : state.doc.textBetween(from, to, '', '');
  const r = toggleUnicode(before, sel);
  if (!r) return false;
  const start = empty ? from - r.remove : from;
  editor.chain().focus().insertContentAt({ from: start, to: empty ? from : to }, r.insert).run();
  return true;
}
export function spikeCut(editor: Editor): boolean {
  const { from, to, empty } = editor.state.selection;
  if (empty) return false;
  spike.add(editor.state.doc.textBetween(from, to, '\n', '\n'));
  editor.chain().focus().deleteSelection().run();
  return true;
}
export function spikeInsert(editor: Editor): boolean {
  const items = spike.take();
  if (!items.length) return false;
  const content: JSONContent[] = items.flatMap((t) => t.split('\n').map((line) => ({ type: 'paragraph', content: line ? [{ type: 'text', text: line }] : undefined })));
  editor.chain().focus().insertContent(content).run();
  return true;
}
const sigAt = (n: PMNode) => JSON.stringify([...n.marks].map((m) => [m.type.name, m.attrs]).sort());
/** Moves to the next passage with the same character formatting as the current one. Returns how many such passages exist. */
export function selectSimilar(editor: Editor, dir: 1 | -1 = 1): { total: number; moved: boolean } {
  const { state } = editor, { from, to, $from } = state.selection;
  const base = state.doc.resolve(Math.max($from.start(), from === to ? from : from + 1)).marks(), want = JSON.stringify(base.map((m) => [m.type.name, m.attrs]).sort()), ranges: [number, number][] = [];
  state.doc.descendants((n, pos) => { if (n.isText && sigAt(n) === want) { const last = ranges[ranges.length - 1]; if (last && last[1] === pos) last[1] = pos + n.nodeSize; else ranges.push([pos, pos + n.nodeSize]); } });
  if (ranges.length === 0) return { total: 0, moved: false };
  const i = dir > 0 ? ranges.findIndex((r) => r[0] >= to && !(r[0] === from && r[1] === to)) : [...ranges].reverse().findIndex((r) => r[1] <= from);
  const pick = dir > 0 ? (i < 0 ? ranges[0] : ranges[i]) : (i < 0 ? ranges[ranges.length - 1] : ranges[ranges.length - 1 - i]);
  editor.chain().focus().setTextSelection({ from: pick[0], to: pick[1] }).scrollIntoView().run();
  return { total: ranges.length, moved: true };
}
export function objectPositions(editor: Editor): number[] { const out: number[] = []; editor.state.doc.descendants((n, pos) => { if (OBJECT_TYPES.includes(n.type.name)) out.push(pos); }); return out; }
export function selectObject(editor: Editor, dir: 1 | -1 = 1): number {
  const ps = objectPositions(editor); if (!ps.length) return 0;
  const sel = editor.state.selection, here = sel instanceof NodeSelection ? sel.from : sel.from;
  const next = dir > 0 ? ps.find((p) => p > here) ?? ps[0] : [...ps].reverse().find((p) => p < here) ?? ps[ps.length - 1];
  editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, next)).scrollIntoView()); editor.view.focus();
  return ps.length;
}
export function fieldPositions(editor: Editor): number[] { const out: number[] = []; editor.state.doc.descendants((n, pos) => { if (FIELD_TYPES.includes(n.type.name)) out.push(pos); }); return out; }
export function goToField(editor: Editor, dir: 1 | -1): number {
  const ps = fieldPositions(editor); if (!ps.length) return 0;
  const here = editor.state.selection.from;
  const next = dir > 0 ? ps.find((p) => p >= here && !(editor.state.selection instanceof NodeSelection && p === here)) ?? ps[0] : [...ps].reverse().find((p) => p < here) ?? ps[ps.length - 1];
  editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, next)).scrollIntoView()); editor.view.focus();
  return ps.length;
}
const fieldAtSelection = (editor: Editor) => { const s = editor.state.selection; return s instanceof NodeSelection && FIELD_TYPES.includes(s.node.type.name) ? s : null; };
export const fieldText = (n: PMNode) => (n.type.name === 'formula' ? String(n.attrs.source) : n.attrs.kind === 'Checkbox' ? (n.attrs.value === 'yes' ? '☑' : '☐') : String(n.attrs.value || ''));
export function unlinkField(editor: Editor): boolean {
  const s = fieldAtSelection(editor); if (!s) return false;
  if (s.node.attrs.locked) return false;
  const t = fieldText(s.node);
  editor.chain().focus().insertContentAt({ from: s.from, to: s.to }, t || ' ').run();
  return true;
}
export function lockField(editor: Editor, locked: boolean): number {
  let n = 0; const { state } = editor, tr = state.tr, s = fieldAtSelection(editor);
  const apply = (pos: number, node: PMNode) => { if (!!node.attrs.locked !== locked) { tr.setNodeMarkup(pos, undefined, { ...node.attrs, locked }); n++; } };
  if (s) apply(s.from, s.node); else state.doc.descendants((node, pos) => { if (FIELD_TYPES.includes(node.type.name)) apply(pos, node); });
  if (n) { if (s) tr.setSelection(NodeSelection.create(tr.doc, s.from)); editor.view.dispatch(tr); }
  return n;
}
export function editFieldCode(editor: Editor, value: string, at?: number): boolean {
  const pos = at ?? fieldAtSelection(editor)?.from;
  const node = pos === undefined || pos < 0 || pos >= editor.state.doc.content.size ? null : editor.state.doc.nodeAt(pos);
  if (!node || !FIELD_TYPES.includes(node.type.name) || node.attrs.locked) return false;
  const attr = node.type.name === 'formula' ? 'source' : 'label', v = value.trim().slice(0, 500);
  if (!v) return false;
  const tr = editor.state.tr.setNodeMarkup(pos!, undefined, { ...node.attrs, [attr]: v });
  editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos!))); return true;
}
export const fieldCodeOf = (editor: Editor): { label: string; value: string; pos: number } | null => { const s = fieldAtSelection(editor); return s ? { label: s.node.type.name === 'formula' ? 'Equation code (LaTeX)' : 'Field label', value: String(s.node.type.name === 'formula' ? s.node.attrs.source : s.node.attrs.label), pos: s.from } : null; };
