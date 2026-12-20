import { intent } from '../toolkit/discovery';
// Deep links from the home page into the app: elements carry data-tab="convert|chunk|editor|tools" and optionally data-tool="<tool id>".
const TAB_KEY = 'dataprep-active-tab', TOOL_KEY = 'dataprep:toolkit-selected';
export function openApp(tab = 'convert', tool?: string | null) {
  try { sessionStorage.setItem('cf-explicit-tab',tab); } catch {}
  try { localStorage.setItem(TAB_KEY, tab); if (tab === 'tools') tool ? localStorage.setItem(TOOL_KEY, tool) : localStorage.removeItem(TOOL_KEY); } catch { /* private mode: open the default tab */ }
  location.href = '/app/';
}
export function wireLinks(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('[data-tab]').forEach(el => el.addEventListener('click', e => { e.preventDefault(); openApp(el.dataset.tab, el.dataset.tool); }));
}
/** Remove the loading overlay once its animation has played (immediately when motion is reduced). */
export function finishBoot(ms: number) {
  const boot = document.querySelector<HTMLElement>('.boot'); if (!boot) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.a11yMotion === 'reduce' || document.documentElement.hasAttribute('data-booted');
  const done = () => { boot.classList.add('boot-out'); document.body.classList.add('ready'); setTimeout(() => boot.remove(), 600); };
  reduce ? done() : setTimeout(done, ms);
}
export interface Hit { id: string; n: string; s: string; a: string; d: string; k: string }
export function search(index: Hit[], q: string, limit = 8): Hit[] {
  const id = intent(q).id, direct = index.find(h=>h.id===id); if(direct) return [direct].slice(0,limit);
  const terms = q.toLowerCase().trim().split(/\s+/).filter(Boolean); if (!terms.length) return [];
  const score = (h: Hit) => { const n = h.n.toLowerCase(), all = `${n} ${h.k.toLowerCase()} ${h.s.toLowerCase()} ${h.d.toLowerCase()}`; if (!terms.every(t => all.includes(t))) return -1; return terms.reduce((a, t) => a + (n.startsWith(t) ? 6 : n.includes(t) ? 4 : h.k.toLowerCase().includes(t) ? 2 : 1), 0); };
  return index.map(h => [score(h), h] as const).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).slice(0, limit).map(([, h]) => h);
}
