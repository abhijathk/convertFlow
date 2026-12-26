import { intent } from './discovery';
import { CATEGORY_LABELS, type ToolAudience, type ToolCategory } from './types';
import { TOOL_META as ALL_META } from './meta.generated';
import { FLAVOR } from '../flavor';

/** Everything the menus need — no tool code. */
export interface ToolMeta { id: string; name: string; description: string; category: ToolCategory; audience: ToolAudience; icon?: string; keywords?: string[]; group: string }

/** Tools replaced on the website by a full app, and the app that replaces them. Section apps (FLAVOR builds) keep them. */
export const RETIRED_ON_WEB: Record<string, string> = { 'document-generator': 'accounts' };
export const TOOL_META = FLAVOR ? ALL_META : ALL_META.filter(t => !RETIRED_ON_WEB[t.id]);
export const CONSUMER_META = TOOL_META.filter(t => t.audience === 'consumer');
export const DEV_META = TOOL_META.filter(t => t.audience === 'dev');
const byId = new Map(TOOL_META.map(t => [t.id, t]));
export const getMeta = (id: string | null | undefined): ToolMeta | undefined => (id ? byId.get(id) : undefined);

export function searchMeta<T extends ToolMeta>(list: T[], q: string): T[] {
  const s = q.trim().toLowerCase(); if (!s) return list;
  const category = (Object.keys(CATEGORY_LABELS) as ToolCategory[]).find(key => CATEGORY_LABELS[key].toLowerCase() === s.replace(/^maths lab$/, 'math lab'));
  if (category && CATEGORY_LABELS[category].endsWith(' Lab')) return list.filter(t => t.category === category);
  const id = intent(q).id; if(id && list.some(t=>t.id===id)) return list.filter(t=>t.id===id);
  const words = s.split(/\s+/);
  return list.filter(t => { const hay = (t.name + ' ' + t.description + ' ' + (t.keywords ?? []).join(' ')).toLowerCase(); return words.every(w => hay.includes(w)); });
}
