import type { ToolDef } from './types';
import { textTools } from './defs/text';
import { dataTools } from './defs/data';
import { devTools } from './defs/dev';
import { utilityTools } from './defs/utilities';
import { securityTools } from './defs/security';
import { fileTools } from './defs/files';
import { pdfTools } from './defs/pdf';
import { businessTools } from './defs/business';
import { designTools } from './defs/design';
import { socialTools } from './defs/social';
import { codeTools } from './defs/codes';
import { mediaTools } from './defs/media';
import { interactiveTools } from './defs/interactive';
import { imageTools } from './defs/images';
import { llmTools } from './defs/llm';
import { unitTools } from './defs/units';
import { printTools } from './defs/print';
import { makingTools } from './defs/making';
import { moreTools } from './defs/more';
import { proofingTools } from './defs/proofing';

/** Tool groups: one lazy chunk each (see loader.ts). Keep in sync with GROUP_LOADERS. */
export const GROUPS: Record<string, ToolDef[]> = {
  text: textTools, data: dataTools, dev: devTools, utilities: utilityTools, security: securityTools, files: fileTools, pdf: pdfTools,
  business: businessTools, design: designTools, social: socialTools, codes: codeTools, media: mediaTools,
  interactive: interactiveTools, images: imageTools, llm: llmTools, units: unitTools, print: printTools, making: makingTools, more: moreTools, proofing: proofingTools,
};
export const ALL_TOOLS: ToolDef[] = Object.values(GROUPS).flat();

export const CONSUMER_TOOLS = ALL_TOOLS.filter(t => t.audience === 'consumer');
export const DEV_TOOLS = ALL_TOOLS.filter(t => t.audience === 'dev');

export function getTool(id: string): ToolDef | undefined {
  return ALL_TOOLS.find(t => t.id === id);
}

export { defaultOpts, runTool, runFileTool } from './run';

/** Simple relevance search over name, description and keywords. */
export function searchTools(list: ToolDef[], q: string): ToolDef[] {
  const s = q.trim().toLowerCase();
  if (!s) return list;
  return list.filter(t =>
    t.name.toLowerCase().includes(s) ||
    t.description.toLowerCase().includes(s) ||
    (t.keywords ?? []).some(k => k.toLowerCase().includes(s)));
}
