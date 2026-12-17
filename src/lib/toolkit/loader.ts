import type { ToolDef } from './types';
import { getMeta } from './meta';

/** One dynamic import per group so a tool page only downloads the code it needs. */
const GROUP_LOADERS: Record<string, () => Promise<ToolDef[]>> = {
  text: () => import('./defs/text').then(m => m.textTools),
  data: () => import('./defs/data').then(m => m.dataTools),
  dev: () => import('./defs/dev').then(m => m.devTools),
  utilities: () => import('./defs/utilities').then(m => m.utilityTools),
  security: () => import('./defs/security').then(m => m.securityTools),
  files: () => import('./defs/files').then(m => m.fileTools),
  pdf: () => import('./defs/pdf').then(m => m.pdfTools),
  business: () => import('./defs/business').then(m => m.businessTools),
  design: () => import('./defs/design').then(m => m.designTools),
  social: () => import('./defs/social').then(m => m.socialTools),
  codes: () => import('./defs/codes').then(m => m.codeTools),
  media: () => import('./defs/media').then(m => m.mediaTools),
  interactive: () => import('./defs/interactive').then(m => m.interactiveTools),
  images: () => import('./defs/images').then(m => m.imageTools),
  llm: () => import('./defs/llm').then(m => m.llmTools),
  units: () => import('./defs/units').then(m => m.unitTools),
  print: () => import('./defs/print').then(m => m.printTools),
  making: () => import('./defs/making').then(m => m.makingTools),
  more: () => import('./defs/more').then(m => m.moreTools),
  proofing: () => import('./defs/proofing').then(m => m.proofingTools),
};
const cache = new Map<string, Promise<ToolDef[]>>();

function group(g: string): Promise<ToolDef[]> {
  let p = cache.get(g);
  if (!p) { const l = GROUP_LOADERS[g]; if (!l) return Promise.reject(new Error('Unknown tool group ' + g)); p = l(); p.catch(() => cache.delete(g)); cache.set(g, p); }
  return p;
}
export async function loadToolDef(id: string): Promise<ToolDef> {
  const m = getMeta(id); if (!m) throw new Error('Unknown tool ' + id);
  const def = (await group(m.group)).find(t => t.id === id); if (!def) throw new Error('Tool missing from its group: ' + id);
  return def;
}
/** Warm the cache (hover / focus) so the page opens with no wait. */
export function prefetchTool(id: string): void { const m = getMeta(id); if (m) void group(m.group).catch(() => {}); }
export const GROUP_NAMES = Object.keys(GROUP_LOADERS);
