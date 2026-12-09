import type { UtilityToolModule, UtilityPayload, UtilityResult } from '../types';
import { approximateTokens } from '../../tokenize';
import { MODEL_PRICING } from './cost-calculator';

// ── API request builder ──────────────────────────────────────────────────────
// Turns a chat request described in a form into ready-to-run curl, Python SDK,
// and TypeScript SDK snippets for OpenAI or Anthropic, plus a token + cost
// estimate. All string assembly — nothing is ever sent anywhere. The API key
// is referenced as an environment variable, never embedded.

export type Provider = 'openai' | 'anthropic';

export interface ApiRequestOptions {
  provider: Provider;
  model: string;
  system: string;
  userMessage: string;
  temperature: number;
  maxTokens: number;
}

export interface ApiRequestResult {
  provider: Provider;
  model: string;
  curl: string;
  python: string;
  typescript: string;
  estimate: {
    inputTokens: number;
    maxOutputTokens: number;
    inputCost: number | null;
    maxOutputCost: number | null;
    totalMaxCost: number | null;
    priced: boolean;
  };
}

function jsonStr(s: string): string {
  return JSON.stringify(s);
}

// Python triple-quoted / TS backtick strings: escape the host quote only.
function pyBlock(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"""/g, '\\"\\"\\"');
}
function tsBlock(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
}

function buildOpenAI(o: ApiRequestOptions): { curl: string; python: string; typescript: string } {
  const messages: { role: string; content: string }[] = [];
  if (o.system.trim()) messages.push({ role: 'system', content: o.system });
  messages.push({ role: 'user', content: o.userMessage });

  const bodyObj = {
    model: o.model,
    messages,
    temperature: o.temperature,
    max_tokens: o.maxTokens,
  };
  const bodyJson = JSON.stringify(bodyObj, null, 2);

  const curl = `curl https://api.openai.com/v1/chat/completions \\
  -H "Authorization: Bearer $OPENAI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '${bodyJson.replace(/'/g, `'\\''`)}'`;

  const sysLine = o.system.trim() ? `        {"role": "system", "content": """${pyBlock(o.system)}"""},\n` : '';
  const python = `from openai import OpenAI

client = OpenAI()  # reads OPENAI_API_KEY from the environment

resp = client.chat.completions.create(
    model=${jsonStr(o.model)},
    messages=[
${sysLine}        {"role": "user", "content": """${pyBlock(o.userMessage)}"""},
    ],
    temperature=${o.temperature},
    max_tokens=${o.maxTokens},
)
print(resp.choices[0].message.content)`;

  const sysTs = o.system.trim() ? `    { role: "system", content: \`${tsBlock(o.system)}\` },\n` : '';
  const typescript = `import OpenAI from "openai";

const client = new OpenAI(); // reads OPENAI_API_KEY from the environment

const resp = await client.chat.completions.create({
  model: ${jsonStr(o.model)},
  messages: [
${sysTs}    { role: "user", content: \`${tsBlock(o.userMessage)}\` },
  ],
  temperature: ${o.temperature},
  max_tokens: ${o.maxTokens},
});
console.log(resp.choices[0].message.content);`;

  return { curl, python, typescript };
}

function buildAnthropic(o: ApiRequestOptions): { curl: string; python: string; typescript: string } {
  const bodyObj: Record<string, unknown> = {
    model: o.model,
    max_tokens: o.maxTokens,
    temperature: o.temperature,
    messages: [{ role: 'user', content: o.userMessage }],
  };
  if (o.system.trim()) bodyObj.system = o.system;
  const bodyJson = JSON.stringify(bodyObj, null, 2);

  const curl = `curl https://api.anthropic.com/v1/messages \\
  -H "x-api-key: $ANTHROPIC_API_KEY" \\
  -H "anthropic-version: 2023-06-01" \\
  -H "Content-Type: application/json" \\
  -d '${bodyJson.replace(/'/g, `'\\''`)}'`;

  const sysPy = o.system.trim() ? `    system="""${pyBlock(o.system)}""",\n` : '';
  const python = `import anthropic

client = anthropic.Anthropic()  # reads ANTHROPIC_API_KEY from the environment

resp = client.messages.create(
    model=${jsonStr(o.model)},
    max_tokens=${o.maxTokens},
    temperature=${o.temperature},
${sysPy}    messages=[
        {"role": "user", "content": """${pyBlock(o.userMessage)}"""},
    ],
)
print(resp.content[0].text)`;

  const sysTs = o.system.trim() ? `  system: \`${tsBlock(o.system)}\`,\n` : '';
  const typescript = `import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic(); // reads ANTHROPIC_API_KEY from the environment

const resp = await client.messages.create({
  model: ${jsonStr(o.model)},
  max_tokens: ${o.maxTokens},
  temperature: ${o.temperature},
${sysTs}  messages: [
    { role: "user", content: \`${tsBlock(o.userMessage)}\` },
  ],
});
console.log(resp.content[0].type === "text" ? resp.content[0].text : "");`;

  return { curl, python, typescript };
}

const apiRequestBuilder: UtilityToolModule = {
  id: 'api-request-builder',
  name: 'API Request Builder',
  category: 'llm',
  run(payload: UtilityPayload): UtilityResult {
    const opts = (payload.options ?? {}) as Partial<ApiRequestOptions>;
    const provider: Provider = opts.provider === 'anthropic' ? 'anthropic' : 'openai';
    const model = (opts.model ?? (provider === 'anthropic' ? 'claude-sonnet-5-5' : 'gpt-6.2-sol')).trim();
    const system = opts.system ?? '';
    // The user message can also come from the shared primary input for convenience.
    const userMessage = (opts.userMessage ?? payload.input ?? '').toString();
    const temperature = Math.max(0, Math.min(opts.temperature ?? 0.7, 2));
    const maxTokens = Math.max(1, Math.min(opts.maxTokens ?? 1024, 200_000));

    if (!userMessage.trim()) return { ok: false, error: 'Enter a user message.' };
    if (!model) return { ok: false, error: 'Enter a model id.' };

    const o: ApiRequestOptions = { provider, model, system, userMessage, temperature, maxTokens };
    const snippets = provider === 'anthropic' ? buildAnthropic(o) : buildOpenAI(o);

    const inputTokens = approximateTokens((system ? system + '\n' : '') + userMessage);
    const pricing = MODEL_PRICING.find(m => m.id === model);
    const priced = !!pricing;
    const inputCost = pricing ? (inputTokens / 1_000_000) * pricing.inputPerM : null;
    const maxOutputCost = pricing ? (maxTokens / 1_000_000) * pricing.outputPerM : null;
    const totalMaxCost = inputCost != null && maxOutputCost != null ? inputCost + maxOutputCost : null;

    const data: ApiRequestResult = {
      provider,
      model,
      ...snippets,
      estimate: { inputTokens, maxOutputTokens: maxTokens, inputCost, maxOutputCost, totalMaxCost, priced },
    };
    return { ok: true, data };
  },
};

export default apiRequestBuilder;
