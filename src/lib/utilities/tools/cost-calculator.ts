import type { UtilityToolModule, UtilityPayload, UtilityResult } from '../types';
import { approximateTokens } from '../../tokenize';

export interface ModelPricing {
  id: string;
  name: string;
  provider: string;
  inputPerM: number;
  outputPerM: number;
  cachedPerM: number;
  /** Anything that changes the price (long-context tier, off-peak discount, scheduled rise). */
  note?: string;
}

/** Date the list below was last checked against each provider's published price page. */
export const PRICING_VERIFIED = '2026-12-10';
export const PRICING_SOURCES: Record<string, string> = {
  OpenAI: 'https://developers.openai.com/api/docs/pricing',
  Anthropic: 'https://platform.claude.com/docs/en/about-claude/pricing',
  Google: 'https://aistudio.google.com/docs/pricing',
  xAI: 'https://docs.grok.com/docs/models',
  DeepSeek: 'https://api-docs.deepseek.com/quick_start/pricing',
  Mistral: 'https://docs.mistral.ai/inference/pricing',
  Moonshot: 'https://platform.kimi.ai/docs/pricing/chat-k3',
  Cohere: 'https://cohere.com/pricing',
  Alibaba: 'https://www.alibabacloud.com/help/en/model-studio/billing',
};

// USD per 1M tokens, standard (non-batch) tier. Open-weight models (Llama, Gemma, …) are left out on
// purpose: their price depends entirely on who hosts them — use the VRAM Estimator to size your own.
export const MODEL_PRICING: ModelPricing[] = [
  { id: 'gpt-6.2-astra',        provider: 'OpenAI',    name: 'GPT-6.2 Astra',          inputPerM: 8.00,  outputPerM: 40.00, cachedPerM: 0.40 },
  { id: 'gpt-6.2-sol',          provider: 'OpenAI',    name: 'GPT-6.2 Sol',            inputPerM: 2.00,  outputPerM: 10.00, cachedPerM: 0.10 },
  { id: 'gpt-6.1-terra',        provider: 'OpenAI',    name: 'GPT-6.1 Terra',          inputPerM: 1.00,  outputPerM: 5.00,  cachedPerM: 0.05 },
  { id: 'gpt-6-luna',           provider: 'OpenAI',    name: 'GPT-6 Luna',             inputPerM: 0.10,  outputPerM: 0.50,  cachedPerM: 0.01 },
  { id: 'gpt-6-astra',          provider: 'OpenAI',    name: 'GPT-6 Astra',            inputPerM: 10.00, outputPerM: 50.00, cachedPerM: 1.00 },
  { id: 'gpt-5.6-sol',          provider: 'OpenAI',    name: 'GPT-5.6 Sol',            inputPerM: 5.00,  outputPerM: 30.00, cachedPerM: 0.50 },
  { id: 'gpt-5.6-terra',        provider: 'OpenAI',    name: 'GPT-5.6 Terra',          inputPerM: 2.00,  outputPerM: 12.00, cachedPerM: 0.20 },
  { id: 'gpt-5.6-luna',         provider: 'OpenAI',    name: 'GPT-5.6 Luna',           inputPerM: 0.20,  outputPerM: 1.20,  cachedPerM: 0.02 },
  { id: 'gpt-5.5',              provider: 'OpenAI',    name: 'GPT-5.5',                inputPerM: 5.00,  outputPerM: 30.00, cachedPerM: 0.50 },
  { id: 'gpt-5.4-mini',         provider: 'OpenAI',    name: 'GPT-5.4 mini',           inputPerM: 0.75,  outputPerM: 4.50,  cachedPerM: 0.075 },
  { id: 'gpt-5.4-nano',         provider: 'OpenAI',    name: 'GPT-5.4 nano',           inputPerM: 0.20,  outputPerM: 1.25,  cachedPerM: 0.02 },
  { id: 'gpt-5.2',              provider: 'OpenAI',    name: 'GPT-5.2',                inputPerM: 1.75,  outputPerM: 14.00, cachedPerM: 0.175 },
  { id: 'gpt-5.1',              provider: 'OpenAI',    name: 'GPT-5.1',                inputPerM: 1.25,  outputPerM: 10.00, cachedPerM: 0.125 },
  { id: 'gpt-5',                provider: 'OpenAI',    name: 'GPT-5',                  inputPerM: 1.25,  outputPerM: 10.00, cachedPerM: 0.125 },
  { id: 'gpt-5-mini',           provider: 'OpenAI',    name: 'GPT-5 mini',             inputPerM: 0.25,  outputPerM: 2.00,  cachedPerM: 0.025 },
  { id: 'gpt-5-nano',           provider: 'OpenAI',    name: 'GPT-5 nano',             inputPerM: 0.05,  outputPerM: 0.40,  cachedPerM: 0.005 },
  { id: 'o3-pro',               provider: 'OpenAI',    name: 'o3-pro',                 inputPerM: 20.00, outputPerM: 80.00, cachedPerM: 20.00, note: 'No cached-input discount.' },
  { id: 'o3',                   provider: 'OpenAI',    name: 'o3',                     inputPerM: 2.00,  outputPerM: 8.00,  cachedPerM: 0.50 },
  { id: 'gpt-4.1',              provider: 'OpenAI',    name: 'GPT-4.1',                inputPerM: 2.00,  outputPerM: 8.00,  cachedPerM: 0.50 },
  { id: 'gpt-4.1-mini',         provider: 'OpenAI',    name: 'GPT-4.1 mini',           inputPerM: 0.40,  outputPerM: 1.60,  cachedPerM: 0.10 },
  { id: 'gpt-4o',               provider: 'OpenAI',    name: 'GPT-4o',                 inputPerM: 2.50,  outputPerM: 10.00, cachedPerM: 1.25 },
  { id: 'gpt-4o-mini',          provider: 'OpenAI',    name: 'GPT-4o mini',            inputPerM: 0.15,  outputPerM: 0.60,  cachedPerM: 0.075 },

  { id: 'claude-fable-5-2',     provider: 'Anthropic', name: 'Claude Fable 5.2',       inputPerM: 8.00,  outputPerM: 40.00, cachedPerM: 0.20 },
  { id: 'claude-fable-5-1',     provider: 'Anthropic', name: 'Claude Fable 5.1',       inputPerM: 10.00, outputPerM: 50.00, cachedPerM: 0.25 },
  { id: 'claude-fable-5',       provider: 'Anthropic', name: 'Claude Fable 5',         inputPerM: 10.00, outputPerM: 50.00, cachedPerM: 1.00 },
  { id: 'claude-opus-5-5',      provider: 'Anthropic', name: 'Claude Opus 5.5',        inputPerM: 4.00,  outputPerM: 20.00, cachedPerM: 0.20 },
  { id: 'claude-opus-5',        provider: 'Anthropic', name: 'Claude Opus 5',          inputPerM: 5.00,  outputPerM: 25.00, cachedPerM: 0.50 },
  { id: 'claude-opus-4-8',      provider: 'Anthropic', name: 'Claude Opus 4.8',        inputPerM: 5.00,  outputPerM: 25.00, cachedPerM: 0.50 },
  { id: 'claude-sonnet-5-5',    provider: 'Anthropic', name: 'Claude Sonnet 5.5',      inputPerM: 2.00,  outputPerM: 10.00, cachedPerM: 0.10 },
  { id: 'claude-sonnet-5',      provider: 'Anthropic', name: 'Claude Sonnet 5',        inputPerM: 2.00,  outputPerM: 10.00, cachedPerM: 0.20 },
  { id: 'claude-sonnet-4-6',    provider: 'Anthropic', name: 'Claude Sonnet 4.6',      inputPerM: 3.00,  outputPerM: 15.00, cachedPerM: 0.30 },
  { id: 'claude-haiku-5-5',     provider: 'Anthropic', name: 'Claude Haiku 5.5',       inputPerM: 0.10,  outputPerM: 0.50,  cachedPerM: 0.01, note: 'Prompts over 100,000 tokens: $0.50 in / $2.50 out / $0.05 cached.' },
  { id: 'claude-haiku-4-5',     provider: 'Anthropic', name: 'Claude Haiku 4.5',       inputPerM: 1.00,  outputPerM: 5.00,  cachedPerM: 0.10 },

  { id: 'gemini-4-carbon',      provider: 'Google',    name: 'Gemini 4 Carbon',        inputPerM: 4.00,  outputPerM: 20.00, cachedPerM: 0.20 },
  { id: 'gemini-4-neon',        provider: 'Google',    name: 'Gemini 4 Neon',          inputPerM: 3.00,  outputPerM: 15.00, cachedPerM: 0.15 },
  { id: 'gemini-4-hydrogen',    provider: 'Google',    name: 'Gemini 4 Hydrogen',      inputPerM: 1.50,  outputPerM: 7.50,  cachedPerM: 0.075 },
  { id: 'gemini-3-8-flash',     provider: 'Google',    name: 'Gemini 3.8 Flash',       inputPerM: 0.75,  outputPerM: 3.75,  cachedPerM: 0.075, note: 'Rises to $1.50 in / $7.50 out on 1 Jan 2027 (announced by Google).' },
  { id: 'gemini-3-6-flash',     provider: 'Google',    name: 'Gemini 3.6 Flash',       inputPerM: 0.75,  outputPerM: 3.75,  cachedPerM: 0.075, note: 'Rises to $1.50 in / $7.50 out on 1 Jan 2027 (announced by Google).' },
  { id: 'gemini-3-5-flash-lite', provider: 'Google',   name: 'Gemini 3.5 Flash-Lite',  inputPerM: 0.30,  outputPerM: 2.50,  cachedPerM: 0.03 },
  { id: 'gemini-3-1-flash-lite', provider: 'Google',   name: 'Gemini 3.1 Flash-Lite',  inputPerM: 0.25,  outputPerM: 1.50,  cachedPerM: 0.025 },
  { id: 'gemini-3-1-pro',       provider: 'Google',    name: 'Gemini 3.1 Pro (preview)', inputPerM: 2.00, outputPerM: 12.00, cachedPerM: 0.20, note: 'Prompts over 200k tokens: $4 in / $18 out.' },
  { id: 'gemini-2-5-flash-lite', provider: 'Google',   name: 'Gemini 2.5 Flash-Lite',  inputPerM: 0.10,  outputPerM: 0.40,  cachedPerM: 0.01 },

  { id: 'grok-4.7',             provider: 'xAI',       name: 'Grok 4.7',               inputPerM: 2.00,  outputPerM: 6.00,  cachedPerM: 0.50, note: 'Prompts of 200k+ tokens: $4 in / $12 out / $1 cached.' },
  { id: 'grok-4.6',             provider: 'xAI',       name: 'Grok 4.6',               inputPerM: 2.00,  outputPerM: 6.00,  cachedPerM: 0.50, note: 'Prompts of 200k+ tokens: $4 in / $12 out / $1 cached.' },
  { id: 'grok-4.5',             provider: 'xAI',       name: 'Grok 4.5',               inputPerM: 2.00,  outputPerM: 6.00,  cachedPerM: 0.30, note: 'Prompts of 200k+ tokens: $4 in / $12 out / $0.60 cached.' },
  { id: 'grok-4.3',             provider: 'xAI',       name: 'Grok 4.3',               inputPerM: 1.25,  outputPerM: 2.50,  cachedPerM: 0.20, note: 'Prompts of 200k+ tokens: $2.50 in / $5 out / $0.40 cached.' },

  { id: 'deepseek-v4-pro',      provider: 'DeepSeek',  name: 'DeepSeek V4 Pro',        inputPerM: 1.32,  outputPerM: 3.96,  cachedPerM: 0.044, note: 'Peak-hour price. Off-peak (outside 01–04 and 06–10 UTC, Mon–Fri) is half.' },
  { id: 'deepseek-v4-flash',    provider: 'DeepSeek',  name: 'DeepSeek Flash',         inputPerM: 0.30,  outputPerM: 1.20,  cachedPerM: 0.006, note: 'Peak-hour price. Off-peak is half.' },

  { id: 'mistral-large-4',      provider: 'Mistral',   name: 'Mistral Large 4',        inputPerM: 0.70,  outputPerM: 2.10,  cachedPerM: 0.07 },
  { id: 'magistral-medium',     provider: 'Mistral',   name: 'Magistral Medium',       inputPerM: 2.00,  outputPerM: 5.00,  cachedPerM: 2.00, note: 'No cached-input discount listed.' },
  { id: 'magistral-small',      provider: 'Mistral',   name: 'Magistral Small',        inputPerM: 0.50,  outputPerM: 1.50,  cachedPerM: 0.50, note: 'No cached-input discount listed.' },
  { id: 'mistral-small-4',      provider: 'Mistral',   name: 'Mistral Small 4',        inputPerM: 0.15,  outputPerM: 0.60,  cachedPerM: 0.15, note: 'No cached-input discount listed.' },
  { id: 'ministral-3-14b',      provider: 'Mistral',   name: 'Ministral 3 14B',        inputPerM: 0.20,  outputPerM: 0.20,  cachedPerM: 0.20 },
  { id: 'ministral-3-8b',       provider: 'Mistral',   name: 'Ministral 3 8B',         inputPerM: 0.15,  outputPerM: 0.15,  cachedPerM: 0.15 },
  { id: 'ministral-3-3b',       provider: 'Mistral',   name: 'Ministral 3 3B',         inputPerM: 0.10,  outputPerM: 0.10,  cachedPerM: 0.10 },

  { id: 'kimi-k3.1-pro-highspeed', provider: 'Moonshot', name: 'Kimi K3.1 Pro (high-speed)', inputPerM: 4.00, outputPerM: 20.00, cachedPerM: 0.20 },
  { id: 'kimi-k3',              provider: 'Moonshot',  name: 'Kimi K3',                inputPerM: 3.00,  outputPerM: 15.00, cachedPerM: 0.30 },
  { id: 'kimi-k3.1-pro',        provider: 'Moonshot',  name: 'Kimi K3.1 Pro',          inputPerM: 2.00,  outputPerM: 10.00, cachedPerM: 0.20 },

  { id: 'qwen3.5-plus',         provider: 'Alibaba',   name: 'Qwen3.5 Plus',           inputPerM: 0.40,  outputPerM: 2.40,  cachedPerM: 0.04, note: 'Prompts above 256k tokens: $0.50 in / $3 out. Singapore (international) prices.' },
  { id: 'qwen4-max',            provider: 'Alibaba',   name: 'Qwen4 Max',              inputPerM: 1.50,  outputPerM: 4.50,  cachedPerM: 0.15 },
  { id: 'qwen3.5-flash',        provider: 'Alibaba',   name: 'Qwen3.5 Flash',          inputPerM: 0.10,  outputPerM: 0.40,  cachedPerM: 0.01 },
  { id: 'qwen3-coder-flash',    provider: 'Alibaba',   name: 'Qwen3 Coder Flash',      inputPerM: 0.30,  outputPerM: 1.50,  cachedPerM: 0.03, note: 'Up to 32k-token prompts. 32k–128k: $0.50 / $2.50; 128k–256k: $0.80 / $4; over 256k: $1.60 / $9.60.' },
  { id: 'qwen-flash',           provider: 'Alibaba',   name: 'Qwen Flash',             inputPerM: 0.05,  outputPerM: 0.40,  cachedPerM: 0.005, note: 'Prompts up to 256k tokens.' },

  { id: 'command-r-plus',       provider: 'Cohere',    name: 'Command R+ (08-2024)',   inputPerM: 2.50,  outputPerM: 10.00, cachedPerM: 2.50, note: 'Legacy model. Cohere’s current Command A models are priced by quote only.' },
  { id: 'command-r',            provider: 'Cohere',    name: 'Command R (03-2024)',    inputPerM: 0.50,  outputPerM: 1.50,  cachedPerM: 0.50, note: 'Legacy model. Cohere’s current Command A models are priced by quote only.' },
];

export interface CostResult {
  model: string;
  provider: string;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  inputCost: number;
  outputCost: number;
  cachedCost: number;
  totalCost: number;
  /** How the token counts were obtained (exact tokenizer or a labelled estimate). */
  tokenMethod?: string;
}

const costCalculator: UtilityToolModule = {
  id: 'cost-calculator',
  name: 'Cost Calculator',
  category: 'llm',
  async run(payload: UtilityPayload): Promise<UtilityResult> {
    const inputText = payload.input;
    const outputText = (payload.options?.outputText as string) ?? '';
    const cachePct = Math.max(0, Math.min(100, Number(payload.options?.cachePct ?? 0)));
    const modelId = (payload.options?.model as string) ?? MODEL_PRICING[0].id;

    const model = MODEL_PRICING.find(m => m.id === modelId) ?? MODEL_PRICING[0];
    const exact = payload.options?.exactTokens as { input: number; output: number } | undefined;
    const counted = exact ? { input: exact.input, output: exact.output, method: 'exact (Anthropic token-counting API)' } : await countTokens(model, inputText, outputText);
    const inputTokens = counted.input, outputTokens = counted.output;
    const cachedTokens = Math.round(inputTokens * (cachePct / 100));
    const billableInputTokens = inputTokens - cachedTokens;

    const inputCost = (billableInputTokens / 1_000_000) * model.inputPerM;
    const outputCost = (outputTokens / 1_000_000) * model.outputPerM;
    const cachedCost = (cachedTokens / 1_000_000) * model.cachedPerM;
    const totalCost = inputCost + outputCost + cachedCost;

    const data: CostResult = {
      model: model.name,
      provider: model.provider,
      inputTokens,
      outputTokens,
      cachedTokens,
      inputCost,
      outputCost,
      cachedCost,
      totalCost,
      tokenMethod: counted.method,
    };

    return { ok: true, data };
  },
};

/** Claude 4.7 and later (and Fable / Mythos) use Anthropic's newer tokenizer, ~30% more tokens for the same text. */
export function claudeNewTokenizer(name: string): boolean {
  if (/fable|mythos/i.test(name)) return true;
  const m = name.match(/(?:opus|sonnet|haiku)\s+(\d+(?:\.\d+)?)/i); if (!m) return true;
  const [maj, min = 0] = m[1].split('.').map(Number); return maj > 4 || (maj === 4 && min >= 7);
}
/** Token counts for a model: exact for OpenAI (o200k_base), labelled estimates elsewhere; falls back to characters ÷ 4. */
export async function countTokens(model: ModelPricing, input: string, output: string): Promise<{ input: number; output: number; method: string }> {
  try {
    const { countTokens: exact } = await import('../../multi-tokenizer');
    const count = async (t: string, enc: 'o200k_base' | 'cl100k_base') => (t ? exact(t, enc) : 0);
    if (model.provider === 'OpenAI') return { input: await count(input, 'o200k_base'), output: await count(output, 'o200k_base'), method: 'exact (o200k_base)' };
    if (model.provider === 'Anthropic') { const k = claudeNewTokenizer(model.name) ? 1.3 : 1; return { input: Math.round((await count(input, 'cl100k_base')) * k), output: Math.round((await count(output, 'cl100k_base')) * k), method: k > 1 ? 'estimate (cl100k_base × 1.3 for Claude’s newer tokenizer)' : 'estimate (cl100k_base)' }; }
    return { input: await count(input, 'o200k_base'), output: await count(output, 'o200k_base'), method: 'estimate (o200k_base; this provider’s own tokenizer may differ)' };
  } catch {
    return { input: approximateTokens(input), output: approximateTokens(output), method: 'rough estimate (characters ÷ 4)' };
  }
}

export default costCalculator;
