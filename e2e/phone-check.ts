// Phone readability check for the section apps, run inside the jsdom sweep.
// jsdom has no layout engine, so this works from the CSS itself: it finds the rules that apply to each
// element on a screen, evaluates them for a 360 px wide phone (media and container queries, clamp(), vw,
// var(), calc()) and flags three things a person notices on a phone:
//   - text smaller than MIN_TEXT px (SVG text is scaled by how wide its drawing is shown);
//   - content wider than the screen that needs sideways scrolling, unless it sits in a view that offers
//     zoom-to-fit (marked data-zoom) or is a data table in its own scroll box (listed as a note);
//   - buttons, links and fields shorter than MIN_TAP px.
// It estimates sizes from CSS, so a real phone or scripts/phone-check.mjs (real Chromium) has the last word.

export const PHONE = { width: 360, height: 780, content: 320 };
export const MIN_TEXT = Number(process.env.PHONE_MIN_TEXT) || 12;
export const MIN_TAP = Number(process.env.PHONE_MIN_TAP) || 40;

interface Decl { value: string; important: boolean }
interface Rule { sel: string; spec: number; order: number; decls: Map<string, Decl>; media: string[]; container: string[] }
export interface PhoneFindings { text: string[]; wide: string[]; tap: string[]; notes: string[] }

// ---------- CSS parsing ----------
function parseBlocks(css: string, media: string[], container: string[], out: Rule[], counter: { n: number }) {
  let i = 0;
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  while (i < css.length) {
    const open = css.indexOf('{', i);
    if (open < 0) break;
    const head = css.slice(i, open).trim();
    // find the matching close brace
    let depth = 1, j = open + 1;
    while (j < css.length && depth) { if (css[j] === '{') depth++; else if (css[j] === '}') depth--; j++; }
    const body = css.slice(open + 1, j - 1);
    i = j;
    const semi = head.lastIndexOf(';'); const h = semi >= 0 ? head.slice(semi + 1).trim() : head;
    if (h.startsWith('@media')) parseBlocks(body, [...media, h.slice(6).trim()], container, out, counter);
    else if (h.startsWith('@container')) parseBlocks(body, media, [...container, h.slice(10).trim().replace(/^[a-z-]+\s+(?=\()/i, '')], out, counter);
    else if (h.startsWith('@supports') || h.startsWith('@layer')) parseBlocks(body, media, container, out, counter);
    else if (h.startsWith('@')) continue; // keyframes, font-face, page, property
    else {
      const decls = new Map<string, Decl>();
      for (const part of splitTop(body, ';')) {
        const k = part.indexOf(':'); if (k < 0) continue;
        const prop = part.slice(0, k).trim().toLowerCase(); let value = part.slice(k + 1).trim();
        const important = /!important\s*$/.test(value); value = value.replace(/!important\s*$/, '').trim();
        if (prop) decls.set(prop, { value, important });
      }
      for (const sel of splitTop(h, ',')) {
        const s = sel.trim(); if (!s || /::|:(?:hover|active|focus|focus-visible|focus-within|visited|checked|disabled|placeholder-shown|-webkit|-moz)/.test(s)) continue;
        out.push({ sel: s, spec: specificity(s), order: counter.n++, decls, media, container });
      }
    }
  }
}
function splitTop(s: string, sep: string): string[] {
  const out: string[] = []; let depth = 0, cur = '', q = '';
  for (const ch of s) {
    if (q) { cur += ch; if (ch === q) q = ''; continue; }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === '(' || ch === '[') depth++; else if (ch === ')' || ch === ']') depth--;
    if (ch === sep && !depth) { out.push(cur); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
}
function specificity(sel: string): number {
  const s = sel.replace(/:(?:where)\([^)]*\)/g, '').replace(/:(?:is|not|has)\(([^)]*)\)/g, ' $1');
  const ids = (s.match(/#[\w-]+/g) || []).length;
  const cls = (s.match(/\.[\w-]+|\[[^\]]+\]|:[\w-]+/g) || []).length;
  const tags = (s.replace(/[.#][\w-]+|\[[^\]]+\]|:[\w-]+(\([^)]*\))?/g, ' ').match(/(^|[\s>+~])[a-z][\w-]*/gi) || []).length;
  return ids * 10000 + cls * 100 + tags;
}
function keyOf(sel: string): string {
  let plain = sel; for (let i = 0; i < 3; i++) plain = plain.replace(/:[\w-]+\((?:[^()]|\([^()]*\))*\)/g, '');
  const last = plain.split(/\s*[\s>+~]\s*/).filter(Boolean).pop() ?? '';
  const c = last.match(/\.([\w-]+)/); if (c) return '.' + c[1];
  const id = last.match(/#([\w-]+)/); if (id) return '#' + id[1];
  const t = last.match(/^([a-z][\w-]*)/i); if (t) return t[1].toLowerCase();
  return '*';
}

// ---------- conditions ----------
export function evalMedia(q: string): boolean {
  return q.split(',').some(part => {
    let p = part.trim().toLowerCase(); let neg = false;
    if (p.startsWith('not ')) { neg = true; p = p.slice(4); }
    p = p.replace(/^only\s+/, '');
    const ok = p.split(/\s+and\s+/).every(t => {
      t = t.trim();
      if (t === 'screen' || t === 'all') return true;
      if (t === 'print') return false;
      const m = t.match(/^\(\s*([\w-]+)\s*(?::\s*([^)]+))?\)$/); if (!m) return false;
      const [, f, v = ''] = m, n = parseFloat(v);
      switch (f) {
        case 'max-width': return PHONE.width <= n; case 'min-width': return PHONE.width >= n;
        case 'max-height': return PHONE.height <= n; case 'min-height': return PHONE.height >= n;
        case 'orientation': return v.trim() === 'portrait';
        case 'hover': return v.trim() === 'none'; case 'pointer': case 'any-pointer': return v.trim() === 'coarse';
        case 'prefers-color-scheme': return v.trim() === 'light';
        default: return false; // prefers-reduced-motion and the rest: off
      }
    });
    return neg ? !ok : ok;
  });
}
function evalContainer(q: string): boolean {
  const w = PHONE.content;
  return q.split(/\s+and\s+/).every(t => {
    const m = t.trim().match(/^\(\s*(max|min)-width\s*:\s*([\d.]+)px\s*\)$/) || t.trim().match(/^\(\s*width\s*(<=|>=|<|>)\s*([\d.]+)px\s*\)$/);
    if (!m) return false; const n = +m[2];
    return m[1] === 'max' || m[1] === '<=' ? w <= n : m[1] === '<' ? w < n : m[1] === '>' ? w > n : w >= n;
  });
}

// ---------- cascade ----------
export class PhoneStyles {
  private index = new Map<string, Rule[]>();
  private cache = new WeakMap<Element, Map<string, string | undefined>>();
  private fsMemo = new WeakMap<Element, number>();
  constructor(doc: Document) {
    const rules: Rule[] = []; const counter = { n: 0 };
    for (const st of doc.querySelectorAll('style')) parseBlocks(st.textContent ?? '', [], [], rules, counter);
    for (const r of rules) {
      if (r.media.length && !r.media.every(evalMedia)) continue;
      if (r.container.length && !r.container.every(evalContainer)) continue;
      const k = keyOf(r.sel); (this.index.get(k) ?? this.index.set(k, []).get(k)!).push(r);
    }
  }
  /** the winning declared value of a property on an element, before inheritance */
  declared(el: Element, prop: string): string | undefined {
    let m = this.cache.get(el); if (!m) this.cache.set(el, (m = new Map()));
    if (m.has(prop)) return m.get(prop);
    const keys = ['*', el.tagName.toLowerCase(), ...(el.id ? ['#' + el.id] : []), ...[...el.classList].map(c => '.' + c)];
    let best: { imp: boolean; spec: number; order: number; v: string } | undefined;
    const consider = (v: string, imp: boolean, spec: number, order: number) => {
      if (!best || (imp !== best.imp ? imp : spec !== best.spec ? spec > best.spec : order > best.order)) best = { imp, spec, order, v };
    };
    const props = prop === 'font-size' || prop === 'line-height' ? [prop, 'font'] : prop === 'padding-top' || prop === 'padding-bottom' ? ['padding', 'padding-block', prop] : prop.startsWith('padding-') ? ['padding', 'padding-inline', prop] : [prop];
    for (const k of keys) for (const r of this.index.get(k) ?? []) {
      let d: Decl | undefined; let pv: string | undefined;
      for (const p of props) { const x = r.decls.get(p); if (x) { const v = p === prop ? x.value : fromShorthand(p, prop, x.value); if (v !== undefined) { d = x; pv = v; } } }
      if (!d || pv === undefined) continue;
      let ok = false; try { ok = el.matches(r.sel); } catch { ok = false; }
      if (ok) consider(pv, d.important, r.spec, r.order);
    }
    const inline = (el as HTMLElement).style?.getPropertyValue?.(prop);
    if (inline) consider(inline, false, 1e9, 1e9);
    m.set(prop, best?.v);
    return best?.v;
  }
  /** a custom property, inherited */
  varOf(el: Element | null, name: string): string | undefined {
    for (let e = el; e; e = e.parentElement) { const v = this.declared(e, name); if (v !== undefined) return v; }
    return undefined;
  }
  fontSize(el: Element): number {
    const memo = this.fsMemo.get(el); if (memo !== undefined) return memo;
    const parent = el.parentElement; const pfs = parent ? this.fontSize(parent) : 16;
    let v = this.declared(el, 'font-size');
    if (!v && el.tagName === 'HTML') v = '16px';
    let px = pfs;
    if (v && v !== 'inherit') { const r = this.len(v, el, pfs, pfs); if (r !== null) px = r; else if (/^(small|smaller)$/.test(v)) px = pfs * 0.83; else if (v === 'larger') px = pfs * 1.2; }
    this.fsMemo.set(el, px); return px;
  }
  rootSize(el: Element): number { const h = el.ownerDocument.documentElement; return el === h ? 16 : this.fontSize(h); }
  /** resolve a length to px; percent is taken of `pct` */
  len(v: string, el: Element, em: number, pct: number): number | null {
    return evalLen(v, { em, rem: this.rootSize(el), pct, vw: PHONE.width / 100, vh: PHONE.height / 100, varOf: (n: string) => this.varOf(el, n) });
  }
  computed(el: Element, prop: string): string | undefined {
    const v = this.declared(el, prop); if (v === undefined) return v;
    return v.replace(/var\((--[\w-]+)(?:\s*,\s*([^)]*))?\)/g, (_m, n, f) => this.varOf(el, n) ?? f ?? '');
  }
}

function fromShorthand(sh: string, prop: string, value: string): string | undefined {
  if (sh === 'font') {
    const m = value.match(/(?:^|\s)((?:calc|clamp|min|max|var)\([^)]*\)+|[\d.]+(?:px|rem|em|%|pt|vw))(?:\s*\/\s*([^\s]+))?/);
    if (!m) return undefined;
    return prop === 'font-size' ? m[1] : m[2];
  }
  if (sh === 'padding-block' || sh === 'padding-inline') {
    const [a, b = a] = splitTop(value, ' ').map(x => x.trim()).filter(Boolean);
    return prop === 'padding-top' || prop === 'padding-left' ? a : b;
  }
  if (sh === 'padding') {
    const p = splitTop(value, ' ').map(s => s.trim()).filter(Boolean);
    const [t, r = t, b = t, l = r] = p;
    return ({ 'padding-top': t, 'padding-right': r, 'padding-bottom': b, 'padding-left': l } as Record<string, string>)[prop];
  }
  return undefined;
}

// ---------- tiny length evaluator ----------
interface Ctx { em: number; rem: number; pct: number; vw: number; vh: number; varOf: (n: string) => string | undefined }
export function evalLen(src: string, ctx: Ctx, depth = 0): number | null {
  if (depth > 8) return null;
  let s = src.trim();
  s = s.replace(/var\((--[\w-]+)\s*(?:,\s*((?:[^()]|\([^()]*\))*))?\)/g, (_m, n, f) => ctx.varOf(n) ?? f ?? 'NaN');
  if (/var\(/.test(s)) s = s.replace(/var\((--[\w-]+)\s*(?:,\s*([^)]*))?\)/g, (_m, n, f) => ctx.varOf(n) ?? f ?? 'NaN');
  if (s === '0') return 0;
  try { const v = new Parser(s, ctx).expr(); return Number.isFinite(v) ? v : null; } catch { return null; }
}
class Parser {
  i = 0;
  constructor(private s: string, private ctx: Ctx) {}
  ws() { while (this.s[this.i] === ' ') this.i++; }
  expr(): number { let v = this.term(); for (;;) { this.ws(); const c = this.s[this.i]; if (c === '+' || (c === '-' && this.s[this.i + 1] === ' ')) { this.i++; const r = this.term(); v = c === '+' ? v + r : v - r; } else return v; } }
  term(): number { let v = this.atom(); for (;;) { this.ws(); const c = this.s[this.i]; if (c === '*' || c === '/') { this.i++; const r = this.atom(); v = c === '*' ? v * r : v / r; } else return v; } }
  atom(): number {
    this.ws();
    const fn = this.s.slice(this.i).match(/^(calc|clamp|min|max)\(/);
    if (fn) { this.i += fn[0].length; const args: number[] = []; for (;;) { args.push(this.expr()); this.ws(); if (this.s[this.i] === ',') { this.i++; continue; } if (this.s[this.i] === ')') { this.i++; break; } throw new Error('bad'); }
      if (fn[1] === 'calc') return args[0]; if (fn[1] === 'min') return Math.min(...args); if (fn[1] === 'max') return Math.max(...args); return Math.min(Math.max(args[0], args[1]), args[2]); }
    if (this.s[this.i] === '(') { this.i++; const v = this.expr(); this.ws(); this.i++; return v; }
    const m = this.s.slice(this.i).match(/^(-?[\d.]+(?:e-?\d+)?)(px|rem|em|%|vw|vh|vmin|pt|dvh|svh)?/i);
    if (!m) throw new Error('bad');
    this.i += m[0].length; const n = +m[1];
    switch ((m[2] || '').toLowerCase()) {
      case 'px': return n; case 'rem': return n * this.ctx.rem; case 'em': return n * this.ctx.em; case '%': return (n / 100) * this.ctx.pct;
      case 'vw': return n * this.ctx.vw; case 'vh': case 'dvh': case 'svh': return n * this.ctx.vh; case 'vmin': return n * Math.min(this.ctx.vw, this.ctx.vh); case 'pt': return n * 4 / 3;
      default: return n;
    }
  }
}

// ---------- the check ----------
const INTERACTIVE = 'button, a[href], select, input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]), summary, [role=button], [role=tab], [role=gridcell]';

/** a short, stable name for an element: its classes or its nearest classed ancestor's, plus one example text */
export const examples = new Map<string, string>();
function sig(el: Element): string {
  const own = [...el.classList].filter(c => !c.startsWith('svelte-')).slice(0, 2).join('.');
  let s = el.tagName.toLowerCase() + (own ? '.' + own : '');
  if (!own) for (let a = el.parentElement, i = 0; a && i < 4; a = a.parentElement, i++) { const c = [...a.classList].filter(x => !x.startsWith('svelte-')).slice(0, 2).join('.'); if (c) { s = `.${c} ${s}`; break; } }
  return s;
}
function describe(el: Element): string {
  const s = sig(el);
  const t = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 36);
  if (t && !examples.has(s)) examples.set(s, t);
  return s;
}
function hidden(st: PhoneStyles, el: Element): boolean {
  for (let e: Element | null = el; e; e = e.parentElement) {
    if (e.hasAttribute('hidden') || e.tagName === 'TEMPLATE' || e.tagName === 'OPTION' || e.tagName === 'SCRIPT' || e.tagName === 'STYLE') return true;
    if (st.computed(e, 'display') === 'none' || st.computed(e, 'visibility') === 'hidden') return true;
    const cls = e.getAttribute('class') ?? '';
    if (/\b(sr-only|visually-hidden|vh)\b/.test(cls)) return true;
    if (st.computed(e, 'position') === 'absolute' && /^1px$/.test(st.computed(e, 'width') ?? '') ) return true;
  }
  return false;
}
/** width left for an element on a 360 px screen once its ancestors' side padding is taken off */
function avail(st: PhoneStyles, el: Element): number {
  let w = PHONE.width;
  for (let e = el.parentElement; e; e = e.parentElement) {
    const em = st.fontSize(e);
    for (const side of ['left', 'right']) { const v = st.computed(e, 'padding-' + side); const px = v ? st.len(v, e, em, PHONE.width) : 0; if (px) w -= px; }
  }
  return Math.max(200, w);
}
function zoomable(el: Element): boolean { return !!el.closest('[data-zoom]'); }
function inTableScroller(st: PhoneStyles, el: Element): boolean {
  for (let e: Element | null = el; e; e = e.parentElement) {
    const ox = st.computed(e, 'overflow-x') ?? st.computed(e, 'overflow');
    if (ox && /auto|scroll/.test(ox) && e.querySelector('table')) return true;
  }
  return false;
}
function gridMin(st: PhoneStyles, el: Element, v: string): number | null {
  const em = st.fontSize(el);
  let total = 0, count = 0;
  const expand = v.replace(/repeat\(\s*(\d+)\s*,\s*((?:[^()]|\([^()]*\))+)\)/g, (_m, n, t) => Array(+n).fill(t.trim()).join(' '));
  if (/auto-fill|auto-fit/.test(expand)) { const m = expand.match(/minmax\(\s*([^,]+),/); if (!m) return null; const x = st.len(m[1], el, em, PHONE.content); return x; }
  for (const t of splitTop(expand, ' ').map(s => s.trim()).filter(Boolean)) {
    let x: number | null = null;
    const mm = t.match(/^minmax\(\s*((?:[^,()]|\([^()]*\))+),/);
    if (mm) x = /fr|auto|min-content|%/.test(mm[1]) ? 0 : st.len(mm[1], el, em, PHONE.content);
    else if (/fr|auto|min-content|max-content|%/.test(t)) x = 0; else x = st.len(t, el, em, PHONE.content);
    if (x === null) return null; total += x; count++;
  }
  const gap = st.computed(el, 'column-gap') ?? st.computed(el, 'gap')?.split(' ').pop();
  const g = gap ? st.len(gap, el, em, PHONE.content) ?? 0 : 0;
  return total + g * Math.max(0, count - 1);
}
function tapHeight(st: PhoneStyles, el: Element): number | null {
  const fs = st.fontSize(el), em = fs;
  const h = st.computed(el, 'height'), mh = st.computed(el, 'min-height');
  const hp = h ? st.len(h, el, em, 0) : null, mhp = mh ? st.len(mh, el, em, 0) : null;
  const lh = st.computed(el, 'line-height');
  let line = fs * 1.2;
  if (lh && lh !== 'normal') { const n = /^[\d.]+$/.test(lh) ? +lh * fs : st.len(lh, el, em, fs); if (n) line = n; }
  const pad = (side: string) => { const v = st.computed(el, 'padding-' + side); return v ? st.len(v, el, em, 0) ?? 0 : (el.tagName === 'BUTTON' ? 1 : el.tagName === 'INPUT' || el.tagName === 'SELECT' ? 2 : 0); };
  const bw = /none|^0/.test(st.computed(el, 'border') ?? '') ? 0 : el.tagName === 'A' ? 0 : 2;
  // a grid cell sized by its column and aspect-ratio
  const ar = st.computed(el, 'aspect-ratio');
  const w = st.computed(el, 'width');
  if (ar && w) { const wp = st.len(w, el, em, 0); const [a, b = '1'] = ar.split('/').map(s => s.trim()); if (wp) return wp * (+b / +a); }
  const content = line + pad('top') + pad('bottom') + bw;
  if (hp !== null && h && !/auto/.test(h)) return Math.max(hp, mhp ?? 0);
  return Math.max(content, mhp ?? 0);
}

/** check what is on screen now; findings are deduplicated by the caller */
export function phoneCheck(root: HTMLElement): PhoneFindings {
  const st = new PhoneStyles(root.ownerDocument);
  const out: PhoneFindings = { text: [], wide: [], tap: [], notes: [] };
  const seenTable = new Set<Element>();
  for (const el of root.querySelectorAll('*')) {
    if (el.closest('svg') && el.tagName.toLowerCase() !== 'text' && el.tagName.toLowerCase() !== 'svg') continue;
    if (hidden(st, el)) continue;
    const tag = el.tagName.toLowerCase();
    // text size
    if (tag === 'text') {
      const svg = el.closest('svg')!; const vb = svg.getAttribute('viewBox')?.split(/[\s,]+/).map(Number);
      const fsAttr = el.getAttribute('font-size') ?? el.closest('[font-size]')?.getAttribute('font-size');
      const fs = fsAttr ? parseFloat(fsAttr) : 16;
      let shown = avail(st, svg); const cssW = st.computed(svg, 'width'); if (cssW && /^[\d.]+px$/.test(cssW)) shown = parseFloat(cssW); const cw = st.computed(svg, 'max-width'); const cwp = cw && cw !== 'none' ? st.len(cw, svg, 16, avail(st, svg)) : null; if (cwp) shown = Math.min(shown, cwp);
      const wa = svg.getAttribute('width'); if (wa && !st.computed(svg, 'width')) shown = Math.min(shown, parseFloat(wa));
      const scale = vb && vb[2] ? shown / vb[2] : 1; const px = fs * scale;
      if (px < MIN_TEXT && (el.textContent ?? '').trim()) out.text.push(`${describe(el)} drawn at ${px.toFixed(1)} px`);
      continue;
    }
    if (tag === 'svg') {
      const wa = svg_width(el, st); if (wa && wa > avail(st, el) + 1 && !zoomable(el)) out.wide.push(`${describe(el)} is ${Math.round(wa)} px wide`);
      continue;
    }
    const ownText = [...el.childNodes].some(n => n.nodeType === 3 && (n.textContent ?? '').trim());
    if (ownText || ((tag === 'input' || tag === 'select' || tag === 'textarea') && el.getAttribute('type') !== 'checkbox')) {
      const fs = st.fontSize(el);
      if (fs < MIN_TEXT - 0.05 && !(zoomable(el) && el.closest('[data-zoom-scaled]'))) out.text.push(`${describe(el)} at ${fs.toFixed(1)} px`);
    }
    // width
    const em = st.fontSize(el);
    for (const p of ['min-width', 'width', 'flex-basis']) {
      const v = st.computed(el, p); if (!v || /%|auto|fit|max-content|min-content|fr/.test(v)) continue; // a share of the parent never outgrows it on its own
      const px = st.len(v, el, em, PHONE.content);
      if (px !== null && px > avail(st, el) + 1) {
        if (zoomable(el)) continue;
        if (inTableScroller(st, el)) { const t = el.closest('table') ?? el; if (!seenTable.has(t)) { seenTable.add(t); out.notes.push(`${describe(t)} scrolls sideways (${p} ${Math.round(px)} px)`); } continue; }
        out.wide.push(`${describe(el)} needs ${Math.round(px)} px (${p})`);
      }
    }
    const gtc = st.computed(el, 'grid-template-columns');
    if (gtc && (st.computed(el, 'display') ?? '').includes('grid')) {
      const px = gridMin(st, el, gtc);
      if (px !== null && px > avail(st, el) + 1 && !zoomable(el)) {
        if (inTableScroller(st, el)) out.notes.push(`${describe(el)} grid scrolls sideways (${Math.round(px)} px)`);
        else out.wide.push(`${describe(el)} grid needs ${Math.round(px)} px`);
      }
    }
    // tap targets
    if (el.matches(INTERACTIVE) && !(el as HTMLButtonElement).disabled) {
      const h = tapHeight(st, el);
      if (h !== null && h < MIN_TAP - 0.5) out.tap.push(`${describe(el)} about ${Math.round(h)} px tall`);
    }
  }
  for (const box of root.querySelectorAll('input[type=checkbox], input[type=radio]')) {
    if (hidden(st, box)) continue;
    const label = box.closest('label');
    const h = label ? tapHeight(st, label) : 13;
    if (h !== null && h < MIN_TAP - 0.5) out.tap.push(`${box.getAttribute('type')} in ${label ? describe(label) : 'no label'} about ${Math.round(h)} px tall`);
  }
  return out;
}
function svg_width(el: Element, st: PhoneStyles): number | null {
  if (st.computed(el, 'width') || st.computed(el, 'max-width')) { const v = st.computed(el, 'width'); if (v && /px$/.test(v)) { const mw = st.computed(el, 'max-width'); if (mw && /%/.test(mw)) return null; return parseFloat(v); } return null; }
  const wa = el.getAttribute('width'); return wa && /^\d+(\.\d+)?(px)?$/.test(wa) ? parseFloat(wa) : null;
}
