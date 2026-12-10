import type { UtilityToolModule, UtilityPayload, UtilityResult } from '../types';

// Verbatim-overlap check against the public evaluation sets of six benchmarks, using 13-word windows
// (the contamination test used for GPT-3). The fingerprints are built by scripts/build-contamination-index.py
// from GSM8K test, MMLU test, HellaSwag validation + test, HumanEval, ARC (Challenge + Easy) test and IFEval,
// and are fetched from /data/benchmarks-13gram.bin the first time the check runs.
//
// Index format: sorted 6-byte records — 5-byte big-endian key (FNV-1a-32 << 8 | low byte of a second
// FNV-1a-32) + 1-byte benchmark id. Keep normalise(), key() and WINDOW in sync with the build script.

export const BENCHMARKS = ['GSM8K', 'MMLU', 'HellaSwag', 'HumanEval', 'ARC', 'IFEval'] as const;
const WINDOW = 13, MIN_SHORT = 6;

export interface ContaminationHit {
  line: number;
  benchmark: string;
  /** The words from your row that match a benchmark item verbatim. */
  ngram: string;
  /** How many 13-word windows of the row matched this benchmark. */
  windows: number;
}

export interface ContaminationCheckResult {
  totalRows: number;
  contaminatedRows: ContaminationHit[];
  /** Rows with at least one verbatim match, per benchmark. */
  summary: Record<string, number>;
  /** Rows flagged by any benchmark. */
  flaggedRows: number;
  indexRecords: number;
}

export const normalise = (t: string): string[] => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean);
const enc = new TextEncoder();
function fnv(s: string, basis: number): number {
  let h = basis >>> 0;
  for (const b of enc.encode(s)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h >>> 0;
}
/** 40-bit key, exact in a JS number. */
export const key = (gram: string): number => fnv(gram, 0x811c9dc5) * 256 + (fnv(gram, (0x811c9dc5 ^ 0xdeadbeef) >>> 0) & 0xff);

let index: Uint8Array | null = null;
/** Supply the index directly (tests, or a pre-fetched copy). */
export function setIndex(bytes: Uint8Array): void { index = bytes; }
async function loadIndex(): Promise<Uint8Array> {
  if (index) return index;
  const res = await fetch('/data/benchmarks-13gram.bin');
  if (!res.ok) throw new Error('The benchmark index could not be loaded (it is fetched once, then cached).');
  index = new Uint8Array(await res.arrayBuffer());
  return index;
}
const keyAt = (ix: Uint8Array, r: number) => { const o = r * 6; return ix[o] * 2 ** 32 + ((ix[o + 1] << 24) >>> 0) + (ix[o + 2] << 16) + (ix[o + 3] << 8) + ix[o + 4]; };
/** Benchmark ids whose index holds this key. */
function lookup(ix: Uint8Array, k: number): number[] {
  let lo = 0, hi = ix.length / 6 - 1;
  while (lo <= hi) { const mid = (lo + hi) >> 1, v = keyAt(ix, mid); if (v < k) lo = mid + 1; else if (v > k) hi = mid - 1; else { let a = mid; while (a > 0 && keyAt(ix, a - 1) === k) a--; const out: number[] = []; for (let r = a; r * 6 < ix.length && keyAt(ix, r) === k; r++) out.push(ix[r * 6 + 5]); return out; } }
  return [];
}

/** Text fields of a dataset row; windows never span two fields. */
function fieldsOf(line: string): string[] {
  try {
    const obj = JSON.parse(line) as Record<string, unknown>, out: string[] = [];
    for (const k of ['text', 'content', 'instruction', 'input', 'output', 'question', 'answer', 'prompt', 'response', 'completion']) if (typeof obj[k] === 'string') out.push(obj[k] as string);
    for (const list of [obj.messages, obj.conversations]) if (Array.isArray(list)) for (const m of list as Record<string, unknown>[]) { const v = m.content ?? m.value; if (typeof v === 'string') out.push(v); }
    return out.length ? out : [line];
  } catch { return [line]; }
}

export async function checkRows(lines: string[], cap = 50): Promise<ContaminationCheckResult> {
  const ix = await loadIndex();
  const summary: Record<string, number> = Object.fromEntries(BENCHMARKS.map(b => [b, 0]));
  const hits: ContaminationHit[] = []; let flagged = 0;
  lines.forEach((line, i) => {
    const per = new Map<number, { windows: number; first: string }>();
    for (const field of fieldsOf(line)) {
      const w = normalise(field);
      const grams = w.length >= WINDOW ? Array.from({ length: w.length - WINDOW + 1 }, (_, s) => w.slice(s, s + WINDOW).join(' ')) : w.length >= MIN_SHORT ? [w.join(' ')] : [];
      for (const g of grams) for (const b of lookup(ix, key(g))) { const e = per.get(b); if (e) e.windows++; else per.set(b, { windows: 1, first: g }); }
    }
    if (per.size) flagged++;
    for (const [b, e] of per) { summary[BENCHMARKS[b]]++; if (hits.length < cap) hits.push({ line: i + 1, benchmark: BENCHMARKS[b], ngram: e.first, windows: e.windows }); }
  });
  return { totalRows: lines.length, contaminatedRows: hits, summary, flaggedRows: flagged, indexRecords: ix.length / 6 };
}

const contaminationCheck: UtilityToolModule = {
  id: 'contamination-check',
  name: 'Contamination Check',
  category: 'validation',
  async run(payload: UtilityPayload): Promise<UtilityResult> {
    const text = payload.input.trim();
    if (!text) return { ok: false, error: 'Input is empty.' };
    const lines = text.split('\n').filter(l => l.trim() !== '');
    try { return { ok: true, data: await checkRows(lines) }; } catch (e) { return { ok: false, error: (e as Error).message }; }
  },
};

export default contaminationCheck;
