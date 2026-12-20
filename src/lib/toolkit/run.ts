import type { ToolDef, ToolOpts, ToolOutput } from './types';
import { setRegion } from './countries';

// Kept apart from registry.ts so the UI can run a tool without importing every tool definition.
export function defaultOpts(def: ToolDef): ToolOpts {
  const o: ToolOpts = {};
  for (const opt of def.options ?? []) o[opt.key] = opt.default;
  return o;
}

export async function runFileTool(def: ToolDef, files: File[], opts: ToolOpts, signal?: AbortSignal): Promise<ToolOutput> {
  if (!def.runFiles) throw new Error('This tool does not take files.');
  if (opts.country) setRegion(String(opts.country));
  return def.runFiles(files, opts,signal);
}

export async function runTool(def: ToolDef, input: string, opts: ToolOpts, input2?: string): Promise<ToolOutput> {
  if (opts.country) setRegion(String(opts.country));
  const r = await def.run(input, opts, input2);
  return typeof r === 'string' ? { text: r } : r;
}

