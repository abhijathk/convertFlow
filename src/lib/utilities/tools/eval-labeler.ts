// ── Eval-set labeler helpers ─────────────────────────────────────────────────
// Pure logic behind the interactive labeler view: parse JSONL into reviewable
// examples, summarize accept/reject decisions, and build export subsets.
// Kept dependency-free so it is unit testable without a DOM.

export type Label = 'accept' | 'reject' | undefined;

export interface EvalExample {
  index: number;      // 0-based position
  raw: string;        // original line
  valid: boolean;     // parsed as a JSON object
  preview: string;    // short human-readable preview
}

export interface LabelSummary {
  total: number;
  accepted: number;
  rejected: number;
  unlabeled: number;
  progressPct: number;
}

function firstUserContent(obj: Record<string, unknown>): string | null {
  if (Array.isArray(obj.messages)) {
    const u = (obj.messages as Array<Record<string, unknown>>).find(m => m.role === 'user');
    if (u && typeof u.content === 'string') return u.content;
    const any = (obj.messages as Array<Record<string, unknown>>).find(m => typeof m.content === 'string');
    if (any && typeof any.content === 'string') return any.content;
  }
  if (typeof obj.instruction === 'string') return obj.instruction;
  if (typeof obj.prompt === 'string') return obj.prompt;
  if (typeof obj.text === 'string') return obj.text;
  return null;
}

export function parseExamples(text: string): EvalExample[] {
  const out: EvalExample[] = [];
  const lines = text.split('\n');
  let idx = 0;
  for (const line of lines) {
    if (!line.trim()) continue;
    let valid = false;
    let preview = line.trim();
    try {
      const parsed = JSON.parse(line);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        valid = true;
        const uc = firstUserContent(parsed as Record<string, unknown>);
        if (uc) preview = uc;
      }
    } catch {
      valid = false;
    }
    preview = preview.replace(/\s+/g, ' ').trim();
    if (preview.length > 200) preview = preview.slice(0, 200) + '…';
    out.push({ index: idx, raw: line, valid, preview });
    idx++;
  }
  return out;
}

export function summarize(labels: Record<number, Label>, total: number): LabelSummary {
  let accepted = 0, rejected = 0;
  for (let i = 0; i < total; i++) {
    if (labels[i] === 'accept') accepted++;
    else if (labels[i] === 'reject') rejected++;
  }
  const labeled = accepted + rejected;
  return {
    total,
    accepted,
    rejected,
    unlabeled: total - labeled,
    progressPct: total > 0 ? (labeled / total) * 100 : 0,
  };
}

export function buildExport(
  examples: EvalExample[],
  labels: Record<number, Label>,
  which: 'accept' | 'reject',
): string {
  return examples
    .filter(e => labels[e.index] === which)
    .map(e => e.raw)
    .join('\n');
}

// Notes can be attached to accepted/rejected examples; this builds a review
// report as JSONL: {line, label, note, preview}.
export function buildReport(
  examples: EvalExample[],
  labels: Record<number, Label>,
  notes: Record<number, string>,
): string {
  return examples
    .filter(e => labels[e.index] !== undefined || (notes[e.index] ?? '').trim())
    .map(e => JSON.stringify({
      line: e.index + 1,
      label: labels[e.index] ?? 'unlabeled',
      note: notes[e.index] ?? '',
      preview: e.preview,
    }))
    .join('\n');
}
