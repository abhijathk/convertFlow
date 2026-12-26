import type { ToolDef, ToolOpts, ToolOption } from './types';
import { ToolError } from './define';

export interface Member { mode: string; label: string; def: ToolDef; group?: string }
type Base = Pick<ToolDef, 'id' | 'name' | 'description' | 'category' | 'audience'> & Partial<Pick<ToolDef, 'icon' | 'keywords' | 'accept' | 'calcLayout' | 'aboutByMode' | 'countryAware'>> & { modeLabel?: string; modeKey?: string };

/** The options of one mode, with the `mode.` prefix removed. */
export function subOpts(o: ToolOpts, mode: string): ToolOpts {
  const out: ToolOpts = {}, p = mode + '.';
  for (const k of Object.keys(o)) if (k.startsWith(p)) out[k.slice(p.length)] = o[k];
  // Professional mode reaches every calculator inside a combined tool
  if (o.__pro) out.__pro = o.__pro;
  return out;
}

/**
 * Merge several single-purpose tools into one with a "mode" selector.
 * Each mode keeps its own options (shown only while that mode is selected).
 */
export function combine(base: Base, members: Member[]): ToolDef {
  const key = base.modeKey ?? 'mode';
  const modeOpt: ToolOption = { key, label: base.modeLabel ?? 'Operation', type: 'select', default: members[0].mode, choices: members.map(m => ({ value: m.mode, label: m.label })) };
  const options: ToolOption[] = [modeOpt];
  const modeOpts: Record<string, string[]> = {};
  for (const m of members) {
    modeOpts[m.mode] = (m.def.options ?? []).map(o => o.key);
    const own = new Set(modeOpts[m.mode]);
    for (const o of m.def.options ?? []) {
      // keep the option's own condition (on one of this mode's options, or on a shared option such as the country)
      const cond = o.showIf ? { key: own.has(o.showIf.key) ? `${m.mode}.${o.showIf.key}` : o.showIf.key, is: o.showIf.is } : undefined;
      options.push({ ...o, key: `${m.mode}.${o.key}`, showIf: { key, is: m.mode, ...(cond ? { and: cond } : {}) } });
    }
  }
  const by = <T,>(pick: (d: ToolDef) => T | undefined) => { const r: Record<string, T> = {}; for (const m of members) { const v = pick(m.def); if (v !== undefined) r[m.mode] = v; } return r; };
  const inputs = by(d => d.input ?? 'text');
  const kinds = new Set(Object.values(inputs));
  const find = (o: ToolOpts) => members.find(m => m.mode === String(o[key])) ?? members[0];
  return {
    id: base.id, name: base.name, description: base.description, category: base.category, audience: base.audience, icon: base.icon, keywords: base.keywords, calcLayout: base.calcLayout, countryAware: base.countryAware, aboutByMode: base.aboutByMode,
    input: kinds.size === 1 ? [...kinds][0] : 'text', inputByMode: kinds.size === 1 ? undefined : inputs,
    accept: base.accept ?? ([...new Set(members.map(m => m.def.accept).filter(Boolean))].join(',') || undefined),
    multiple: members.some(m => m.def.multiple) || undefined, directory: members.some(m => m.def.directory) || undefined,
    minFiles: members.every(m => (m.def.minFiles ?? 1) > 1) ? Math.min(...members.map(m => m.def.minFiles ?? 1)) : undefined,
    options, modes: members.map(m => ({ value: m.mode, label: m.label, ...(m.group ? { group: m.group } : {}) })), modeOpts,
    inputLabelByMode: by(d => d.inputLabel), input2LabelByMode: by(d => d.input2Label), placeholderByMode: by(d => d.placeholder),
    examples: by(d => d.example), examples2: by(d => d.example2), liveByMode: by(d => !!d.live), multipleByMode: by(d => !!d.multiple), directoryByMode: by(d => !!d.directory), acceptByMode: by(d => d.accept), minFilesByMode: by(d => d.minFiles ?? 1), filenameByMode: by(d => d.filename),
    example: members[0].def.example, example2: members[0].def.example2, live: members.every(m => m.def.live),
    run: (s, o, s2) => { const m = find(o); return m.def.run(s, subOpts(o, m.mode), s2); },
    runFiles: (files, o) => { const m = find(o); if (!m.def.runFiles) throw new ToolError('This operation does not take files.'); if (files.length < (m.def.minFiles ?? 1)) throw new ToolError(`This operation needs at least ${m.def.minFiles} files.`); return m.def.runFiles(m.def.multiple || m.def.directory ? files : files.slice(0, 1), subOpts(o, m.mode)); },
  };
}
export const member = (mode: string, label: string, def: ToolDef, group?: string): Member => ({ mode, label, def, group });

/**
 * Split an already-combined tool into one member per mode so several combined tools can be merged into a bigger one.
 * Each mode becomes `<tool id>--<mode>` and keeps its own options, examples and "about" text.
 */
export function flattenTool(t: ToolDef, group?: string): { members: Member[]; about: Record<string, { title: string; text: string[] }> } {
  const members: Member[] = [], about: Record<string, { title: string; text: string[] }> = {};
  for (const md of t.modes ?? []) {
    const v = md.value, own = t.modeOpts?.[v] ?? [], pre = v + '.', strip = (k: string) => (k.startsWith(pre) ? k.slice(pre.length) : k);
    const options: ToolOption[] = own.map(k => t.options!.find(o => o.key === pre + k)!).filter(Boolean).map(o => {
      const cond = o.showIf?.and; return { ...o, key: strip(o.key), showIf: cond ? { key: strip(cond.key), is: cond.is } : undefined };
    });
    const leaf: ToolDef = { id: `${t.id}--${v}`, name: md.label, description: t.description, category: t.category, audience: t.audience, input: t.inputByMode?.[v] ?? t.input, inputLabel: t.inputLabelByMode?.[v], input2Label: t.input2LabelByMode?.[v], placeholder: t.placeholderByMode?.[v], example: t.examples?.[v], example2: t.examples2?.[v], live: t.liveByMode?.[v], options,
      run: (s, o, s2) => t.run(s, { mode: v, ...Object.fromEntries(Object.entries(o).map(([k, x]) => [pre + k, x])) }, s2) };
    members.push({ mode: leaf.id, label: md.label, def: leaf, group });
    if (t.aboutByMode?.[v]) about[leaf.id] = t.aboutByMode[v];
  }
  return { members, about };
}
/** Merge several combined tools into one, grouping their modes under the given headings. */
export function mergeTools(base: Base, parts: { group: string; tool: ToolDef; modes?: string[] }[]): ToolDef {
  const members: Member[] = [], about: Record<string, { title: string; text: string[] }> = {}, keywords = new Set<string>(base.keywords ?? []);
  for (const p of parts) { const f = flattenTool(p.tool, p.group), keep = (id: string) => !p.modes || p.modes.some(m => id === `${p.tool.id}--${m}`); members.push(...f.members.filter(m => keep(m.mode))); for (const [k, v] of Object.entries(f.about)) if (keep(k)) about[k] = v; p.tool.keywords?.forEach(k => keywords.add(k)); }
  return combine({ ...base, keywords: [...keywords], calcLayout: true, aboutByMode: about, modeLabel: 'Calculator' }, members);
}
