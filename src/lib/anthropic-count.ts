// Exact Claude token counts from Anthropic's free token-counting endpoint, using the user's own API key.
// This is the only place the token tools send text off the device, and only when the user asks for it.
// Docs: https://platform.claude.com/docs/en/build-with-claude/token-counting

export const ANTHROPIC_COUNT_URL = 'https://api.anthropic.com/v1/messages/count_tokens';
export const ANTHROPIC_VERSION = '2026-10-21';
const KEY_STORE = 'dataprep:anthropic-api-key';

/** Claude models the token-counting endpoint accepts, by display name. */
export const CLAUDE_COUNT_MODELS: { id: string; name: string }[] = [
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5' },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5' },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' },
  { id: 'claude-fable-5-2', name: 'Claude Fable 5.2' },
  { id: 'claude-fable-5-1', name: 'Claude Fable 5.1' },
  { id: 'claude-fable-5', name: 'Claude Fable 5' },
  { id: 'claude-opus-5', name: 'Claude Opus 5' },
  { id: 'claude-sonnet-5', name: 'Claude Sonnet 5' },
  { id: 'claude-opus-4-8', name: 'Claude Opus 4.8' },
  { id: 'claude-opus-4-7', name: 'Claude Opus 4.7' },
  { id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6' },
  { id: 'claude-haiku-4-5-20251001', name: 'Claude Haiku 4.5' },
];

/** Map a Cost Calculator model id (claude-haiku-4-5 …) to the API model id. */
export function claudeApiModel(id: string): string | undefined {
  if (id === 'claude-haiku-4-5') return 'claude-haiku-4-5-20251001';
  return CLAUDE_COUNT_MODELS.some(m => m.id === id) ? id : undefined;
}

export function savedKey(): string { try { return localStorage.getItem(KEY_STORE) ?? ''; } catch { return ''; } }
export function rememberKey(key: string | null): void { try { key ? localStorage.setItem(KEY_STORE, key) : localStorage.removeItem(KEY_STORE); } catch { /* storage blocked */ } }

export class CountError extends Error {}

/**
 * Input tokens for `text` sent as a single user message to `model` (Anthropic counts it with that model's tokenizer).
 * The figure includes the few tokens of message framing that a real request also pays for.
 */
export async function countClaudeTokens(text: string, model: string, apiKey: string, fetchImpl: typeof fetch = fetch): Promise<number> {
  if (!apiKey.trim()) throw new CountError('Enter your Anthropic API key.');
  if (!text) return 0;
  let res: Response;
  try {
    res = await fetchImpl(ANTHROPIC_COUNT_URL, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey.trim(),
        'anthropic-version': ANTHROPIC_VERSION,
        'content-type': 'application/json',
        // Required for calls made directly from a browser.
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({ model, messages: [{ role: 'user', content: text }] }),
    });
  } catch {
    throw new CountError('Could not reach api.anthropic.com — check your connection.');
  }
  let body: { input_tokens?: number; error?: { message?: string } } = {};
  try { body = await res.json(); } catch { /* non-JSON error page */ }
  if (!res.ok) {
    const why = body.error?.message ?? `HTTP ${res.status}`;
    throw new CountError(res.status === 401 ? 'Anthropic rejected the API key (401).' : res.status === 429 ? 'Rate limited by Anthropic (429) — wait a moment and try again.' : `Anthropic API error: ${why}`);
  }
  if (typeof body.input_tokens !== 'number') throw new CountError('Unexpected response from the token-counting API.');
  return body.input_tokens;
}
