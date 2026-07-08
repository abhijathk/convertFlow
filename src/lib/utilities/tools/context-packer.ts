import type { UtilityToolModule, UtilityPayload, UtilityResult } from '../types';
import { approximateTokens } from '../../tokenize';

// ── Context-window packer ────────────────────────────────────────────────────
// Greedily packs short examples into sequences up to a max-token budget so
// pretraining / SFT batches waste fewer padding tokens. Each input line is
// reduced to a text unit (chat contents joined, or a text/content field, or the
// raw line), then packed first-fit-decreasing or in original order.

export interface ContextPackerOptions {
  maxTokens: number;
  separator: string;          // inserted between packed units (e.g. "\n\n" or an EOS marker)
  order: 'preserve' | 'longest-first';
  dropOversize: boolean;      // drop units that alone exceed the budget (else keep as their own bin)
}

export interface PackedBin {
  text: string;
  tokens: number;
  unitCount: number;
  sourceLines: number[];      // 1-based input line numbers packed here
}

export interface ContextPackerResult {
  bins: PackedBin[];
  packedJsonl: string;
  stats: {
    inputUnits: number;
    outputBins: number;
    droppedOversize: number;
    avgFillPct: number;
    inputTokens: number;
    packedTokens: number;      // excludes separators
    compressionRatio: number;  // inputUnits / outputBins
  };
}

function extractText(line: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    return line.trim();
  }
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.messages)) {
      return (obj.messages as Array<Record<string, unknown>>)
        .map(m => (typeof m.content === 'string' ? m.content : ''))
        .filter(Boolean)
        .join('\n');
    }
    if (typeof obj.text === 'string') return obj.text;
    if (typeof obj.content === 'string') return obj.content;
    if (typeof obj.instruction === 'string') {
      return [obj.instruction, obj.input, obj.output].filter(v => typeof v === 'string').join('\n');
    }
  }
  return line.trim();
}

const contextPacker: UtilityToolModule = {
  id: 'context-packer',
  name: 'Context-Window Packer',
  category: 'data',
  run(payload: UtilityPayload): UtilityResult {
    const text = payload.input.trim();
    if (!text) return { ok: false, error: 'Input is empty.' };

    const opts = (payload.options ?? {}) as Partial<ContextPackerOptions>;
    const maxTokens = Math.max(16, Math.min(opts.maxTokens ?? 2048, 1_000_000));
    const separator = opts.separator ?? '\n\n';
    const order = opts.order ?? 'longest-first';
    const dropOversize = opts.dropOversize ?? false;

    const sepTokens = approximateTokens(separator);

    const rawLines = text.split('\n').filter(l => l.trim());
    let units = rawLines.map((line, i) => {
      const t = extractText(line);
      return { line: i + 1, text: t, tokens: approximateTokens(t) };
    }).filter(u => u.text.trim().length > 0);

    const inputUnits = units.length;
    const inputTokens = units.reduce((s, u) => s + u.tokens, 0);

    let droppedOversize = 0;
    if (dropOversize) {
      const before = units.length;
      units = units.filter(u => u.tokens <= maxTokens);
      droppedOversize = before - units.length;
    }

    if (order === 'longest-first') {
      units = [...units].sort((a, b) => b.tokens - a.tokens);
    }

    // First-fit: place each unit in the first bin it fits (accounting for the
    // separator that will join it to the bin's existing content).
    const bins: { texts: string[]; tokens: number; lines: number[] }[] = [];
    for (const u of units) {
      let placed = false;
      for (const bin of bins) {
        const cost = u.tokens + (bin.texts.length > 0 ? sepTokens : 0);
        if (bin.tokens + cost <= maxTokens) {
          bin.texts.push(u.text);
          bin.tokens += cost;
          bin.lines.push(u.line);
          placed = true;
          break;
        }
      }
      if (!placed) {
        // New bin (a lone oversize unit lands here when dropOversize is false).
        bins.push({ texts: [u.text], tokens: u.tokens, lines: [u.line] });
      }
    }

    const packedBins: PackedBin[] = bins.map(b => {
      const joined = b.texts.join(separator);
      return {
        text: joined,
        tokens: b.tokens,
        unitCount: b.texts.length,
        sourceLines: [...b.lines].sort((x, y) => x - y),
      };
    });

    const packedJsonl = packedBins.map(b => JSON.stringify({ text: b.text })).join('\n');
    const packedTokens = packedBins.reduce((s, b) => {
      // subtract separator tokens to report content tokens only
      return s + (b.tokens - Math.max(0, b.unitCount - 1) * sepTokens);
    }, 0);
    const avgFillPct = packedBins.length > 0
      ? (packedBins.reduce((s, b) => s + b.tokens, 0) / (packedBins.length * maxTokens)) * 100
      : 0;

    const data: ContextPackerResult = {
      bins: packedBins.slice(0, 1000),
      packedJsonl,
      stats: {
        inputUnits,
        outputBins: packedBins.length,
        droppedOversize,
        avgFillPct,
        inputTokens,
        packedTokens,
        compressionRatio: packedBins.length > 0 ? inputUnits / packedBins.length : 0,
      },
    };
    return { ok: true, data };
  },
};

export default contextPacker;
