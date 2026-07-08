import type { UtilityToolModule, UtilityPayload, UtilityResult } from '../types';
import { approximateTokens } from '../../tokenize';

export interface ModelPricing {
  id: string;
  name: string;
  provider: string;
  inputPerM: number;
  outputPerM: number;
  cachedPerM: number;
}

export const MODEL_PRICING: ModelPricing[] = [
  { id: 'gpt-5.5',              provider: 'OpenAI',    name: 'GPT-5.5',                inputPerM: 5.00,  outputPerM: 30.00, cachedPerM: 0.50 },
  { id: 'gpt-5.1',              provider: 'OpenAI',    name: 'GPT-5.1',                inputPerM: 1.25,  outputPerM: 10.00, cachedPerM: 0.125 },
  { id: 'gpt-5',                provider: 'OpenAI',    name: 'GPT-5',                  inputPerM: 1.25,  outputPerM: 10.00, cachedPerM: 0.125 },
  { id: 'gpt-5-mini',           provider: 'OpenAI',    name: 'GPT-5 mini',             inputPerM: 0.25,  outputPerM: 2.00,  cachedPerM: 0.025 },
  { id: 'gpt-5-nano',           provider: 'OpenAI',    name: 'GPT-5 nano',             inputPerM: 0.05,  outputPerM: 0.40,  cachedPerM: 0.005 },
  { id: 'gpt-4.1',              provider: 'OpenAI',    name: 'GPT-4.1',                inputPerM: 2.00,  outputPerM: 8.00,  cachedPerM: 0.50 },
  { id: 'gpt-4.1-mini',         provider: 'OpenAI',    name: 'GPT-4.1 mini',           inputPerM: 0.40,  outputPerM: 1.60,  cachedPerM: 0.10 },
  { id: 'gpt-4.1-nano',         provider: 'OpenAI',    name: 'GPT-4.1 nano',           inputPerM: 0.10,  outputPerM: 0.40,  cachedPerM: 0.025 },
  { id: 'gpt-4o',               provider: 'OpenAI',    name: 'GPT-4o',                 inputPerM: 2.50,  outputPerM: 10.00, cachedPerM: 1.25 },
  { id: 'gpt-4o-mini',          provider: 'OpenAI',    name: 'GPT-4o mini',            inputPerM: 0.15,  outputPerM: 0.60,  cachedPerM: 0.075 },
  { id: 'o3',                   provider: 'OpenAI',    name: 'o3',                     inputPerM: 2.00,  outputPerM: 8.00,  cachedPerM: 0.50 },
  { id: 'o3-mini',              provider: 'OpenAI',    name: 'o3-mini',                inputPerM: 1.10,  outputPerM: 4.40,  cachedPerM: 0.55 },

  { id: 'claude-fable-5',       provider: 'Anthropic', name: 'Claude Fable 5',         inputPerM: 10.00, outputPerM: 50.00, cachedPerM: 1.00 },
  { id: 'claude-opus-4-8',      provider: 'Anthropic', name: 'Claude Opus 4.8',        inputPerM: 5.00,  outputPerM: 25.00, cachedPerM: 0.50 },
  { id: 'claude-opus-4-7',      provider: 'Anthropic', name: 'Claude Opus 4.7',        inputPerM: 5.00,  outputPerM: 25.00, cachedPerM: 0.50 },
  { id: 'claude-sonnet-5',      provider: 'Anthropic', name: 'Claude Sonnet 5',        inputPerM: 3.00,  outputPerM: 15.00, cachedPerM: 0.30 },
  { id: 'claude-sonnet-4-6',    provider: 'Anthropic', name: 'Claude Sonnet 4.6',      inputPerM: 3.00,  outputPerM: 15.00, cachedPerM: 0.30 },
  { id: 'claude-haiku-4-5',     provider: 'Anthropic', name: 'Claude Haiku 4.5',       inputPerM: 1.00,  outputPerM: 5.00,  cachedPerM: 0.10 },

  { id: 'gemini-3-1-pro',       provider: 'Google',    name: 'Gemini 3.1 Pro',         inputPerM: 2.00,  outputPerM: 12.00, cachedPerM: 0.50 },
  { id: 'gemini-3-5-flash',     provider: 'Google',    name: 'Gemini 3.5 Flash',       inputPerM: 0.30,  outputPerM: 2.50,  cachedPerM: 0.075 },
  { id: 'gemini-2-5-pro',       provider: 'Google',    name: 'Gemini 2.5 Pro',         inputPerM: 1.25,  outputPerM: 10.00, cachedPerM: 0.3125 },
  { id: 'gemini-2-5-flash',     provider: 'Google',    name: 'Gemini 2.5 Flash',       inputPerM: 0.30,  outputPerM: 2.50,  cachedPerM: 0.075 },

  { id: 'mistral-large-3',      provider: 'Mistral',   name: 'Mistral Large 3',        inputPerM: 0.50,  outputPerM: 1.50,  cachedPerM: 0.50 },
  { id: 'mistral-medium-3',     provider: 'Mistral',   name: 'Mistral Medium 3',       inputPerM: 0.40,  outputPerM: 2.00,  cachedPerM: 0.40 },
  { id: 'mistral-small',        provider: 'Mistral',   name: 'Mistral Small',          inputPerM: 0.20,  outputPerM: 0.60,  cachedPerM: 0.20 },
  { id: 'mistral-nemo',         provider: 'Mistral',   name: 'Mistral Nemo',           inputPerM: 0.15,  outputPerM: 0.15,  cachedPerM: 0.15 },
  { id: 'codestral',            provider: 'Mistral',   name: 'Codestral',              inputPerM: 0.20,  outputPerM: 0.60,  cachedPerM: 0.20 },

  { id: 'grok-4.3',             provider: 'xAI',       name: 'Grok 4.3',               inputPerM: 1.25,  outputPerM: 2.50,  cachedPerM: 0.3125 },
  { id: 'grok-4',               provider: 'xAI',       name: 'Grok 4',                 inputPerM: 3.00,  outputPerM: 15.00, cachedPerM: 0.75 },
  { id: 'grok-4.1-fast',        provider: 'xAI',       name: 'Grok 4.1 Fast',          inputPerM: 0.20,  outputPerM: 0.50,  cachedPerM: 0.05 },

  { id: 'deepseek-v4-pro',      provider: 'DeepSeek',  name: 'DeepSeek V4 Pro',        inputPerM: 0.55,  outputPerM: 2.19,  cachedPerM: 0.14 },
  { id: 'deepseek-v4-flash',    provider: 'DeepSeek',  name: 'DeepSeek V4 Flash',      inputPerM: 0.27,  outputPerM: 1.10,  cachedPerM: 0.07 },
  { id: 'deepseek-v3',          provider: 'DeepSeek',  name: 'DeepSeek V3',            inputPerM: 0.27,  outputPerM: 1.10,  cachedPerM: 0.07 },

  { id: 'kimi-k2.7-code',       provider: 'Moonshot',  name: 'Kimi K2.7-Code',         inputPerM: 0.95,  outputPerM: 4.00,  cachedPerM: 0.16 },
  { id: 'kimi-k2.6',            provider: 'Moonshot',  name: 'Kimi K2.6',              inputPerM: 0.60,  outputPerM: 2.50,  cachedPerM: 0.16 },

  { id: 'command-r-plus',       provider: 'Cohere',    name: 'Command R+',             inputPerM: 2.50,  outputPerM: 10.00, cachedPerM: 2.50 },
  { id: 'command-r',            provider: 'Cohere',    name: 'Command R',              inputPerM: 0.15,  outputPerM: 0.60,  cachedPerM: 0.15 },

  { id: 'llama-3-3-70b',        provider: 'Meta',      name: 'Llama 3.3 70B',          inputPerM: 0.88,  outputPerM: 0.88,  cachedPerM: 0.88 },
  { id: 'llama-3-1-405b',       provider: 'Meta',      name: 'Llama 3.1 405B',         inputPerM: 3.50,  outputPerM: 3.50,  cachedPerM: 3.50 },
  { id: 'llama-3-1-70b',        provider: 'Meta',      name: 'Llama 3.1 70B',          inputPerM: 0.88,  outputPerM: 0.88,  cachedPerM: 0.88 },
  { id: 'llama-3-1-8b',         provider: 'Meta',      name: 'Llama 3.1 8B',           inputPerM: 0.18,  outputPerM: 0.18,  cachedPerM: 0.18 },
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
}

const costCalculator: UtilityToolModule = {
  id: 'cost-calculator',
  name: 'Cost Calculator',
  category: 'llm',
  run(payload: UtilityPayload): UtilityResult {
    const inputText = payload.input;
    const outputText = (payload.options?.outputText as string) ?? '';
    const cachePct = Math.max(0, Math.min(100, Number(payload.options?.cachePct ?? 0)));
    const modelId = (payload.options?.model as string) ?? MODEL_PRICING[0].id;

    const model = MODEL_PRICING.find(m => m.id === modelId) ?? MODEL_PRICING[0];
    const inputTokens = approximateTokens(inputText);
    const outputTokens = approximateTokens(outputText);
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
    };

    return { ok: true, data };
  },
};

export default costCalculator;
