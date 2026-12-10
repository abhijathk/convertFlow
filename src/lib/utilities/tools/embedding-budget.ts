import type { UtilityToolModule, UtilityPayload, UtilityResult } from '../types';
import { approximateTokens } from '../../tokenize';
import embeddersJson from '../../../data/embedders.json';

export interface EmbedderCostRow {
  id: string;
  name: string;
  provider: string;
  pricePerMTokens: number;
  cost: number;
}

export interface EmbeddingBudgetResult {
  totalChars: number;
  totalTokens: number;
  tokenMethod?: string;
  numChunks: number;
  selectedEmbedderId: string;
  selectedCost: number;
  comparison: EmbedderCostRow[];
}

const embeddingBudget: UtilityToolModule = {
  id: 'embedding-budget',
  name: 'Embedding Budget Estimator',
  category: 'llm',
  async run(payload: UtilityPayload): Promise<UtilityResult> {
    const text = payload.input;
    if (!text.trim()) return { ok: false, error: 'Input is empty.' };

    const opts = payload.options ?? {};
    const chunkSize = Math.max(1, Number(opts['chunkSize']) || 512);
    const selectedEmbedderId = (opts['embedderId'] as string) ?? 'openai-text-embedding-3-small';

    const totalChars = text.length;
    // OpenAI embedding models use cl100k_base, so their count is exact; other providers' tokenizers differ somewhat.
    let totalTokens = approximateTokens(text), tokenMethod = 'rough estimate (characters ÷ 4)';
    try { const { countTokens } = await import('../../multi-tokenizer'); totalTokens = await countTokens(text, 'cl100k_base'); tokenMethod = 'exact for OpenAI embeddings (cl100k_base); an estimate for other providers'; } catch { /* fall back */ }
    const numChunks = Math.ceil(totalTokens / chunkSize);

    const comparison: EmbedderCostRow[] = embeddersJson.map(e => ({
      id: e.id,
      name: e.name,
      provider: e.provider,
      pricePerMTokens: e.pricePerMTokens,
      cost: (totalTokens / 1_000_000) * e.pricePerMTokens,
    }));

    const selectedRow = comparison.find(r => r.id === selectedEmbedderId);
    const selectedCost = selectedRow?.cost ?? 0;

    const data: EmbeddingBudgetResult = {
      totalChars,
      totalTokens,
      numChunks,
      selectedEmbedderId,
      selectedCost,
      comparison,
      tokenMethod,
    };
    return { ok: true, data };
  },
};

export default embeddingBudget;
