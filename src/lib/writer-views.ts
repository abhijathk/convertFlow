// View tools for the Word Editor: a second window pane (split / side by side, synced scrolling, arrange, switch),
// side-to-side page movement, multiple pages, read-mode width and layout, and full screen.
export const READ_WIDTHS = { Narrow: 560, Default: 794, Wide: 1040 } as const;
export type ReadWidth = keyof typeof READ_WIDTHS;
export const READ_LAYOUTS = ['Paper', 'Columns'] as const;
export const cleanReadWidth = (v: unknown): ReadWidth => ((Object.keys(READ_WIDTHS) as string[]).includes(String(v)) ? (v as ReadWidth) : 'Default');
export const cleanReadLayout = (v: unknown): (typeof READ_LAYOUTS)[number] => ((READ_LAYOUTS as readonly string[]).includes(String(v)) ? (v as (typeof READ_LAYOUTS)[number]) : 'Paper');
/** Zoom (percent) at which `pages` pages of `paperWidth` px, with `gap` px between them, fill `available` px. */
export function zoomForPages(available: number, paperWidth: number, pages: number, gap = 80): number {
  if (!(available > 0 && paperWidth > 0 && pages >= 1)) return 100;
  return Math.max(25, Math.min(250, Math.floor((available / (pages * paperWidth + (pages - 1) * gap)) * 100)));
}
/** Where the other pane should scroll to when this one is at `top`, with proportional scrolling. */
export function syncedTop(top: number, fromScrollable: number, toScrollable: number): number { return fromScrollable <= 0 ? 0 : Math.max(0, Math.min(toScrollable, Math.round((top / fromScrollable) * toScrollable))); }
const STYLE = 'writer-view-styles';
export function installViewStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE)) return;
  const s = document.createElement('style'); s.id = STYLE;
  s.textContent = `#panes{flex:1;display:flex;min-width:0;min-height:0}#panes[data-arrange='column']{flex-direction:column}
#panes>main{flex:1 1 0;min-width:0;min-height:0}#panes>#pane2{flex:1 1 0;min-width:0;min-height:0;display:flex;flex-direction:column;border-left:1px solid #0003;background:var(--cf-workspace,#1b1f24)}
#panes[data-arrange='column']>#pane2{border-left:0;border-top:1px solid #0003}#panes[data-swap='true']>#pane2{order:-1;border-left:0;border-right:1px solid #0003}#panes[data-swap='true']>main{order:1}
#pane2[hidden]{display:none}#pane2>header{display:flex;gap:8px;align-items:center;padding:6px 10px;font:600 12px var(--ui,sans-serif);border-bottom:1px solid #0003}#pane2>header b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#pane2 .pane-body{flex:1;overflow:auto;padding:16px}#pane2 .pane-paper{background:#fff;color:#222;margin:0 auto;width:min(100%,794px);min-height:300px;box-shadow:0 1px 8px #0004}#pane2 .pane-paper.tiptap{padding:10% 11%;min-height:0;column-count:1}
#work[data-flow='side'] main{overflow-x:auto;overflow-y:hidden}#work[data-flow='side'] article{width:max-content;max-width:none;margin:0 auto;background:transparent!important;box-shadow:none!important;border:0!important}#work[data-flow='side'] #paperLayer{display:none}
#work[data-flow='side'] article .tiptap{box-sizing:border-box;height:var(--paper-height,1123px);min-height:0;padding:var(--margin,1in) var(--right-margin,1in) var(--bottom-margin,1in) var(--left-margin,1in);column-width:calc(var(--paper-width,794px) - var(--left-margin,1in) - var(--right-margin,1in));column-gap:calc(var(--left-margin,1in) + var(--right-margin,1in) + 40px);column-count:auto;column-fill:auto;overflow:visible;background-image:linear-gradient(to right,var(--paper-color,#fff) 0,var(--paper-color,#fff) var(--paper-width,794px),transparent var(--paper-width,794px));background-size:calc(var(--paper-width,794px) + 40px) 100%;background-repeat:repeat-x}
article[data-hf='true'] .pageLabel{outline:1px dashed #2f8ef7;outline-offset:3px}
#work[data-reading='true'] article{width:min(100%,var(--read-width,794px))}
#work[data-reading='true'][data-read-layout='Columns'] article .tiptap{column-count:2;column-gap:48px}`;
  document.head.append(s);
}
export class Panes {
  readonly wrap: HTMLElement; readonly pane: HTMLElement; private body: HTMLElement; private titleEl: HTMLElement;
  private syncing = false; private syncOn = false; kind: 'none' | 'split' | 'other' = 'none'; draftId = '';
  constructor(private readonly work: HTMLElement, private readonly main: HTMLElement, onClose: () => void) {
    this.wrap = document.createElement('div'); this.wrap.id = 'panes'; main.before(this.wrap); this.wrap.append(main);
    this.pane = document.createElement('section'); this.pane.id = 'pane2'; this.pane.hidden = true; this.pane.setAttribute('aria-label', 'Second window');
    const head = document.createElement('header'); this.titleEl = document.createElement('b');
    const close = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Close', title: 'Close this window' }); close.onclick = () => { this.close(); onClose(); };
    head.append(this.titleEl, close);
    this.body = document.createElement('div'); this.body.className = 'pane-body';
    const paper = document.createElement('div'); paper.className = 'pane-paper tiptap'; paper.setAttribute('aria-readonly', 'true'); this.body.append(paper);
    this.pane.append(head, this.body); this.wrap.append(this.pane);
    this.body.addEventListener('scroll', () => this.follow(this.body, this.main));
    main.addEventListener('scroll', () => this.follow(this.main, this.body));
  }
  get isOpen() { return !this.pane.hidden; }
  private get paper() { return this.body.querySelector('.pane-paper')!; }
  show(html: string, title: string, kind: 'split' | 'other', draftId = '') { this.paper.innerHTML = html; this.titleEl.textContent = title; this.pane.hidden = false; this.kind = kind; this.draftId = draftId; }
  update(html: string) { if (this.isOpen && this.kind === 'split') { const top = this.body.scrollTop; this.paper.innerHTML = html; this.body.scrollTop = top; } }
  close() { this.pane.hidden = true; this.kind = 'none'; this.draftId = ''; this.paper.innerHTML = ''; }
  setArrange(dir: 'row' | 'column') { this.wrap.dataset.arrange = dir; }
  get arrange(): 'row' | 'column' { return this.wrap.dataset.arrange === 'column' ? 'column' : 'row'; }
  swap() { this.wrap.dataset.swap = this.wrap.dataset.swap === 'true' ? '' : 'true'; }
  setSync(on: boolean) { this.syncOn = on; }
  get sync() { return this.syncOn; }
  private follow(from: HTMLElement, to: HTMLElement) {
    if (!this.syncOn || !this.isOpen || this.syncing) return;
    this.syncing = true; to.scrollTop = syncedTop(from.scrollTop, from.scrollHeight - from.clientHeight, to.scrollHeight - to.clientHeight);
    requestAnimationFrame(() => (this.syncing = false));
  }
}
export const isFullscreen = () => typeof document !== 'undefined' && !!document.fullscreenElement;
export async function toggleFullscreen(): Promise<boolean> {
  try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); return !!document.fullscreenElement; } catch { return false; }
}

/** In side-to-side view the columns overflow to the right, so give the editor exactly enough width for every page. Returns the page count. */
export function fitSideWidth(tiptap: HTMLElement, paperWidth: number, gap = 40): number {
  const period = paperWidth + gap;
  tiptap.style.width = paperWidth + 'px';
  const pages = Math.max(1, Math.ceil((tiptap.scrollWidth + gap) / period - 0.001));
  tiptap.style.width = pages * period - gap + 'px';
  return pages;
}
export const clearSideWidth = (tiptap: HTMLElement | null) => { if (tiptap) tiptap.style.width = ''; };
