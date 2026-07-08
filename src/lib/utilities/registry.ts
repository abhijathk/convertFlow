import type { UtilityPayload, UtilityResult, UtilityToolModule } from './types';

export type { UtilityPayload, UtilityResult, UtilityToolModule };

export interface UtilityMeta {
  id: string;
  name: string;
  category: 'llm' | 'data' | 'text' | 'validation' | 'encoding' | 'utility';
  autoPrefillEligible: boolean;
  description: string;
}

export const TOOLS: UtilityMeta[] = [
  { id: 'token-estimator', name: 'Token Estimator', category: 'llm', autoPrefillEligible: true, description: 'Approximate + exact token counts for any text.' },
  { id: 'cost-calculator', name: 'Cost Calculator', category: 'llm', autoPrefillEligible: true, description: 'Estimate input, cached, and output cost by model.' },
  { id: 'json-validator', name: 'JSON / JSONL Validator', category: 'data', autoPrefillEligible: true, description: 'Validate, pretty-print, and minify JSON or JSONL.' },
  { id: 'text-transformer', name: 'Text Transformer', category: 'text', autoPrefillEligible: true, description: 'Trim, dedupe, normalize quotes, case conversion.' },
  { id: 'regex-tester', name: 'Regex Tester', category: 'validation', autoPrefillEligible: true, description: 'Test patterns, see matches, preview replacements.' },
  { id: 'encoding-tools', name: 'Base64 / URL Encode-Decode', category: 'encoding', autoPrefillEligible: true, description: 'Encode and decode Base64 and URL strings.' },
  { id: 'hash-tools', name: 'Hash Generator', category: 'utility', autoPrefillEligible: true, description: 'Generate SHA-256, SHA-1, or SHA-512 hashes.' },
  { id: 'timestamp-tools', name: 'Timestamp Converter', category: 'utility', autoPrefillEligible: false, description: 'Convert Unix, ISO 8601, and local timestamps.' },
  { id: 'dataset-splitter', name: 'Dataset Splitter', category: 'data', autoPrefillEligible: true, description: 'Split JSONL into train/val/test with seeded shuffle.' },
  { id: 'template-expander', name: 'Prompt Template Expander', category: 'text', autoPrefillEligible: true, description: 'Render {{placeholder}} templates with key=value variables.' },
  { id: 'duplicate-detector', name: 'Duplicate Detector', category: 'validation', autoPrefillEligible: true, description: 'Find exact, normalized, or semantic duplicate rows in JSONL.' },
  { id: 'token-analyzer', name: 'Token-per-row Analyzer', category: 'llm', autoPrefillEligible: true, description: 'Per-row token counts with context window limit warnings.' },
  { id: 'embedding-budget', name: 'Embedding Budget Estimator', category: 'llm', autoPrefillEligible: true, description: 'Estimate embedding cost across providers for your text.' },
  { id: 'conversation-formatter', name: 'Conversation Formatter', category: 'text', autoPrefillEligible: true, description: 'Convert transcripts to OpenAI, Anthropic, Alpaca, or ShareGPT JSONL.' },
  { id: 'pii-redactor', name: 'PII Detector', category: 'validation', autoPrefillEligible: true, description: 'Detect and redact emails, phones, SSNs, credit cards, API keys, and more.' },
  { id: 'schema-migrator', name: 'Schema Migrator', category: 'data', autoPrefillEligible: true, description: 'Convert JSONL between OpenAI, Anthropic, Alpaca, and ShareGPT schemas.' },
  { id: 'jsonl-repair', name: 'JSONL Repair', category: 'data', autoPrefillEligible: true, description: 'Recover malformed JSONL: fix BOM, line endings, trailing commas, single quotes, control chars, and truncated lines.' },
  { id: 'contamination-check', name: 'Contamination Check', category: 'validation', autoPrefillEligible: true, description: 'Detect overlap with common eval benchmarks (MMLU, GSM8K, HellaSwag, HumanEval, IFEval, ARC).' },
  { id: 'tokenizer-inspector', name: 'Tokenizer Inspector', category: 'llm', autoPrefillEligible: true, description: 'Compare token counts and visualise splits across cl100k, o200k, Llama-3, Mistral, and Gemma tokenizers.' },
  { id: 'vram-estimator', name: 'VRAM Estimator', category: 'llm', autoPrefillEligible: false, description: 'GPU memory needed to run or fine-tune a model — weights, KV cache, LoRA/QLoRA/full-FT.' },
  { id: 'dataset-diff', name: 'Dataset Diff', category: 'data', autoPrefillEligible: true, description: 'Compare two JSONL datasets: added, removed, and modified examples.' },
  { id: 'chat-template', name: 'Chat Template Previewer', category: 'llm', autoPrefillEligible: true, description: 'Render messages into the exact prompt string for ChatML, Llama 3, Mistral, Gemma, and Alpaca.' },
  { id: 'api-request-builder', name: 'API Request Builder', category: 'llm', autoPrefillEligible: false, description: 'Compose an OpenAI/Anthropic chat request → curl, Python, and TypeScript snippets with cost estimate.' },
  { id: 'embedding-similarity', name: 'Embedding Similarity', category: 'llm', autoPrefillEligible: true, description: 'Cosine-similarity matrix across texts (in-browser MiniLM) with near-duplicate detection.' },
  { id: 'schema-inferencer', name: 'JSON Schema Inferencer', category: 'data', autoPrefillEligible: true, description: 'Infer a JSON Schema from JSONL/JSON — types, required keys, enums, nested shapes.' },
  { id: 'context-packer', name: 'Context-Window Packer', category: 'data', autoPrefillEligible: true, description: 'Pack short examples into max-token sequences to cut padding waste in training.' },
  { id: 'batch-api', name: 'OpenAI Batch API Wrapper', category: 'llm', autoPrefillEligible: true, description: 'Wrap chat JSONL into OpenAI Batch API request lines (custom_id, method, url, body).' },
  { id: 'eval-labeler', name: 'Eval-Set Labeler', category: 'validation', autoPrefillEligible: true, description: 'Step through examples, accept/reject with notes, and export the curated subset.' },
];

const toolLoaders = import.meta.glob('./tools/*.ts') as Record<
  string,
  () => Promise<{ default: UtilityToolModule }>
>;

const toolModuleCache = new Map<string, UtilityToolModule>();

async function loadTool(id: string): Promise<UtilityToolModule> {
  if (!toolModuleCache.has(id)) {
    const loader = toolLoaders[`./tools/${id}.ts`];
    if (!loader) throw new Error(`Unknown utility tool: ${id}`);
    const mod = await loader();
    toolModuleCache.set(id, mod.default);
  }
  return toolModuleCache.get(id)!;
}

export async function runUtility(id: string, payload: UtilityPayload): Promise<UtilityResult> {
  try {
    const tool = await loadTool(id);
    return await tool.run(payload);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
