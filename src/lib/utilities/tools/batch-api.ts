import type { UtilityToolModule, UtilityPayload, UtilityResult } from '../types';

// ── OpenAI Batch API wrapper ─────────────────────────────────────────────────
// Wraps chat/embedding JSONL into the request format the OpenAI Batch API
// expects: one {custom_id, method, url, body} object per line. Purely local
// transformation — nothing is uploaded.

export type BatchEndpoint = '/v1/chat/completions' | '/v1/embeddings' | '/v1/responses';

export interface BatchApiOptions {
  endpoint: BatchEndpoint;
  model: string;
  idPrefix: string;
  temperature: number;
  maxTokens: number;
}

export interface BatchApiResult {
  jsonl: string;
  count: number;
  skipped: number;
  endpoint: BatchEndpoint;
  model: string;
  sample: string;
}

function extractMessages(obj: Record<string, unknown>): unknown[] | null {
  if (Array.isArray(obj.messages)) return obj.messages;
  if (Array.isArray(obj.conversations)) {
    return (obj.conversations as Array<Record<string, unknown>>).map(m => ({
      role: m.from === 'gpt' ? 'assistant' : m.from === 'human' ? 'user' : String(m.from ?? 'user'),
      content: m.value,
    }));
  }
  // instruction/input → single user message
  if (typeof obj.instruction === 'string') {
    const content = [obj.instruction, obj.input].filter(v => typeof v === 'string' && v).join('\n\n');
    return [{ role: 'user', content }];
  }
  if (typeof obj.prompt === 'string') return [{ role: 'user', content: obj.prompt }];
  return null;
}

function extractEmbeddingInput(obj: Record<string, unknown>): string | null {
  if (typeof obj.text === 'string') return obj.text;
  if (typeof obj.content === 'string') return obj.content;
  if (typeof obj.input === 'string') return obj.input;
  // Chat example → join message contents.
  const msgs = extractMessages(obj);
  if (msgs) {
    return (msgs as Array<Record<string, unknown>>)
      .map(m => (typeof m.content === 'string' ? m.content : ''))
      .filter(Boolean)
      .join('\n');
  }
  return null;
}

const batchApi: UtilityToolModule = {
  id: 'batch-api',
  name: 'OpenAI Batch API Wrapper',
  category: 'llm',
  run(payload: UtilityPayload): UtilityResult {
    const text = payload.input.trim();
    if (!text) return { ok: false, error: 'Input is empty.' };

    const opts = (payload.options ?? {}) as Partial<BatchApiOptions>;
    const endpoint: BatchEndpoint = opts.endpoint ?? '/v1/chat/completions';
    const model = (opts.model ?? (endpoint === '/v1/embeddings' ? 'text-embedding-3-small' : 'gpt-4.1')).trim();
    const idPrefix = (opts.idPrefix ?? 'request').trim() || 'request';
    const temperature = Math.max(0, Math.min(opts.temperature ?? 0.7, 2));
    const maxTokens = Math.max(1, Math.min(opts.maxTokens ?? 1024, 200_000));

    if (!model) return { ok: false, error: 'Enter a model id.' };

    const lines = text.split('\n').filter(l => l.trim());
    const out: string[] = [];
    let skipped = 0;

    lines.forEach((line, i) => {
      let obj: Record<string, unknown>;
      try {
        const parsed = JSON.parse(line);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) { skipped++; return; }
        obj = parsed as Record<string, unknown>;
      } catch {
        skipped++;
        return;
      }

      const customId = `${idPrefix}-${i + 1}`;
      let body: Record<string, unknown> | null = null;

      if (endpoint === '/v1/embeddings') {
        const input = extractEmbeddingInput(obj);
        if (input == null || !input.trim()) { skipped++; return; }
        body = { model, input };
      } else {
        // chat/completions and responses both take messages + model.
        const messages = extractMessages(obj);
        if (!messages || messages.length === 0) { skipped++; return; }
        body = endpoint === '/v1/responses'
          ? { model, input: messages, max_output_tokens: maxTokens, temperature }
          : { model, messages, temperature, max_tokens: maxTokens };
      }

      out.push(JSON.stringify({ custom_id: customId, method: 'POST', url: endpoint, body }));
    });

    if (out.length === 0) {
      return { ok: false, error: `No usable records found (${skipped} skipped). Expected chat JSONL with a messages array.` };
    }

    const data: BatchApiResult = {
      jsonl: out.join('\n'),
      count: out.length,
      skipped,
      endpoint,
      model,
      sample: out[0],
    };
    return { ok: true, data };
  },
};

export default batchApi;
