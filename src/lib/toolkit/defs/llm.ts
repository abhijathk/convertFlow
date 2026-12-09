import type { ToolDef, ToolCategory } from '../types';
import { TOOLS } from '../../utilities/registry';

// The dataset / LLM tools predate the toolkit and have their own interactive panels.
// This lists them in the Tools menu (under their own sections) and opens the existing panel.
const SECTION: Record<string, { category: ToolCategory; icon: string; keywords?: string[] }> = {
  'token-estimator': { category: 'llm', icon: 'count', keywords: ['tokens', 'gpt', 'claude', 'context window'] },
  'cost-calculator': { category: 'llm', icon: 'calc', keywords: ['price', 'api cost', 'openai', 'anthropic'] },
  'token-analyzer': { category: 'llm', icon: 'chart', keywords: ['tokens per row', 'context limit'] },
  'tokenizer-inspector': { category: 'llm', icon: 'hash', keywords: ['bpe', 'llama', 'mistral', 'gemma', 'tiktoken'] },
  'embedding-budget': { category: 'llm', icon: 'calc', keywords: ['embeddings cost'] },
  'embedding-similarity': { category: 'llm', icon: 'diff', keywords: ['cosine', 'semantic', 'near duplicate'] },
  'vram-estimator': { category: 'llm', icon: 'calc', keywords: ['gpu', 'memory', 'lora', 'qlora', 'fine-tune'] },
  'chat-template': { category: 'llm', icon: 'lorem', keywords: ['chatml', 'llama 3', 'mistral', 'prompt format'] },
  'api-request-builder': { category: 'llm', icon: 'code', keywords: ['openai', 'anthropic', 'curl', 'python', 'typescript'] },
  'batch-api': { category: 'llm', icon: 'braces', keywords: ['openai batch', 'jsonl'] },
  'template-expander': { category: 'llm', icon: 'lorem', keywords: ['prompt template', 'variables', 'placeholders'] },
  'json-validator': { category: 'dataprep', icon: 'braces', keywords: ['jsonl', 'validate', 'pretty print'] },
  'jsonl-repair': { category: 'dataprep', icon: 'shield', keywords: ['fix jsonl', 'malformed', 'bom'] },
  'schema-migrator': { category: 'dataprep', icon: 'swap', keywords: ['openai', 'anthropic', 'alpaca', 'sharegpt', 'convert'] },
  'conversation-formatter': { category: 'dataprep', icon: 'swap', keywords: ['transcript', 'chat', 'sharegpt', 'alpaca'] },
  'dataset-splitter': { category: 'dataprep', icon: 'sort', keywords: ['train', 'validation', 'test split'] },
  'dataset-diff': { category: 'dataprep', icon: 'diff', keywords: ['compare datasets'] },
  'duplicate-detector': { category: 'dataprep', icon: 'dedupe', keywords: ['dedupe', 'near duplicates'] },
  'contamination-check': { category: 'dataprep', icon: 'shield', keywords: ['benchmark', 'mmlu', 'gsm8k', 'leakage'] },
  'pii-redactor': { category: 'dataprep', icon: 'lock', keywords: ['pii', 'redact', 'emails', 'api keys', 'privacy'] },
  'schema-inferencer': { category: 'dataprep', icon: 'braces', keywords: ['json schema', 'infer'] },
  'context-packer': { category: 'dataprep', icon: 'table', keywords: ['packing', 'padding', 'sequence length'] },
  'eval-labeler': { category: 'dataprep', icon: 'dedupe', keywords: ['label', 'accept reject', 'curate'] },
};

export const llmTools: ToolDef[] = TOOLS.map(t => ({
  id: t.id, name: t.name, description: t.description, audience: 'consumer', input: 'none', custom: 'legacy', ownHeader: true, run: () => '',
  category: SECTION[t.id]?.category ?? 'dataprep', icon: SECTION[t.id]?.icon, keywords: SECTION[t.id]?.keywords,
}));
