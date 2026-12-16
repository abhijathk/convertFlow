// Compare and Combine: turns the differences between two documents into tracked changes (insertions and deletions).
import type { JSONContent } from '@tiptap/core';

export type Op = { op: 'same' | 'del' | 'ins'; a?: number; b?: number };
/** Longest-common-subsequence diff of two lists of strings. Very large inputs fall back to "everything replaced". */
export function diffLists(a: string[], b: string[]): Op[] {
  let lo = 0; while (lo < a.length && lo < b.length && a[lo] === b[lo]) lo++;
  let ha = a.length, hb = b.length; while (ha > lo && hb > lo && a[ha - 1] === b[hb - 1]) { ha--; hb--; }
  const out: Op[] = Array.from({ length: lo }, (_, i) => ({ op: 'same' as const, a: i, b: i }));
  const n = ha - lo, m = hb - lo;
  if (n * m > 4_000_000) { for (let i = lo; i < ha; i++) out.push({ op: 'del', a: i }); for (let j = lo; j < hb; j++) out.push({ op: 'ins', b: j }); }
  else {
    const t = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = a[lo + i] === b[lo + j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
    let i = 0, j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && a[lo + i] === b[lo + j]) { out.push({ op: 'same', a: lo + i, b: lo + j }); i++; j++; }
      else if (i < n && (j >= m || t[i + 1][j] >= t[i][j + 1])) out.push({ op: 'del', a: lo + i++ });
      else out.push({ op: 'ins', b: lo + j++ });
    }
  }
  for (let k = 0; k < a.length - ha; k++) out.push({ op: 'same', a: ha + k, b: hb + k });
  return out;
}
export const tokens = (s: string) => s.match(/\s+|[^\s]+/g) ?? [];
export function similarity(a: string, b: string): number {
  const x = new Set(tokens(a).filter((t) => t.trim())), y = new Set(tokens(b).filter((t) => t.trim()));
  if (!x.size && !y.size) return 1;
  let both = 0; x.forEach((t) => y.has(t) && both++);
  return both / (x.size + y.size - both);
}
export const plainText = (n: JSONContent): string => (n.type === 'text' ? n.text ?? '' : (n.content ?? []).map(plainText).join(n.type === 'paragraph' || n.type === 'heading' ? '' : '\n'));
export interface Stats { inserted: number; deleted: number; changed: number }
export interface Opts { author: string; date?: string; key?: () => string; keepRevisions?: boolean }
const rev = (kind: 'insert' | 'delete', o: Opts) => ({ type: 'revision', attrs: { kind, key: (o.key ?? (() => crypto.randomUUID()))(), date: o.date ?? new Date().toISOString(), author: o.author } });
/** Marks every piece of text inside a node as inserted or deleted. */
export function markAll(node: JSONContent, kind: 'insert' | 'delete', o: Opts): JSONContent {
  if (node.type === 'text') return { ...node, marks: [...(node.marks ?? []), rev(kind, o)] };
  return node.content ? { ...node, content: node.content.map((c) => markAll(c, kind, o)) } : node;
}
const hasRevision = (n: JSONContent): boolean => (n.marks ?? []).some((m) => m.type === 'revision') || (n.content ?? []).some(hasRevision);
function wordDiff(oldText: string, newText: string, o: Opts): { content: JSONContent[]; inserted: number; deleted: number } {
  const a = tokens(oldText), b = tokens(newText), ops = diffLists(a, b), content: JSONContent[] = []; let inserted = 0, deleted = 0;
  const push = (text: string, kind?: 'insert' | 'delete') => { if (!text) return; const last = content[content.length - 1], marks = kind ? [rev(kind, o)] : undefined; if (last && !kind && !last.marks) last.text += text; else content.push({ type: 'text', text, ...(marks ? { marks } : {}) }); };
  for (const op of ops) { if (op.op === 'same') push(a[op.a!]); else if (op.op === 'del') { push(a[op.a!], 'delete'); if (a[op.a!].trim()) deleted++; } else { push(b[op.b!], 'insert'); if (b[op.b!].trim()) inserted++; } }
  return { content, inserted, deleted };
}
const block = (n: JSONContent) => (n.type === 'paragraph' || n.type === 'heading') && !(n.content ?? []).some((c) => c.type !== 'text');
/**
 * Builds a document that shows how to get from `base` to `other` with tracked changes. Unchanged blocks are kept exactly as they were.
 * With `keepRevisions` (Combine), blocks that already carry tracked changes are left alone.
 */
export function compareDocs(base: JSONContent, other: JSONContent, o: Opts): { doc: JSONContent; stats: Stats } {
  const A = base.content ?? [], B = other.content ?? [], ops = diffLists(A.map((n) => JSON.stringify(n)), B.map((n) => JSON.stringify(n)));
  const out: JSONContent[] = [], stats: Stats = { inserted: 0, deleted: 0, changed: 0 };
  const count = (n: JSONContent, kind: 'inserted' | 'deleted') => { const w = plainText(n).split(/\s+/).filter(Boolean).length; stats[kind] += w; };
  for (let k = 0; k < ops.length; k++) {
    const op = ops[k];
    if (op.op === 'same') { out.push(A[op.a!]); continue; }
    // gather a run of deletions followed by insertions and pair similar paragraphs as edits
    const dels: number[] = [], inss: number[] = [];
    while (k < ops.length && ops[k].op !== 'same') { (ops[k].op === 'del' ? dels : inss).push(ops[k].op === 'del' ? ops[k].a! : ops[k].b!); k++; }
    k--;
    const usedI = new Set<number>();
    for (const di of dels) {
      const d = A[di]; let best = -1, score = 0;
      if (block(d)) inss.forEach((ii, idx) => { if (!usedI.has(idx) && block(B[ii]) && B[ii].type === d.type) { const s = similarity(plainText(d), plainText(B[ii])); if (s > score) { score = s; best = idx; } } });
      if (best >= 0 && score >= 0.4) {
        usedI.add(best);
        if (o.keepRevisions && hasRevision(d)) { out.push(d); continue; }
        const r = wordDiff(plainText(d), plainText(B[inss[best]]), o);
        out.push({ ...B[inss[best]], content: r.content }); stats.inserted += r.inserted; stats.deleted += r.deleted; stats.changed++;
      } else if (o.keepRevisions && hasRevision(d)) out.push(d);
      else { out.push(markAll(d, 'delete', o)); count(d, 'deleted'); }
    }
    inss.forEach((ii, idx) => { if (!usedI.has(idx)) { out.push(markAll(B[ii], 'insert', o)); count(B[ii], 'inserted'); } });
  }
  return { doc: { ...base, content: out.length ? out : [{ type: 'paragraph' }] }, stats };
}
