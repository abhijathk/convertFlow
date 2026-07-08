// ── On-device content translation (opt-in) ───────────────────────────────────
// Translates the user's OWN text (imported / converted editor content) into the
// selected UI locale, entirely in the browser via transformers.js — nothing is
// uploaded. Gated behind appSettings.translateContent (off by default).
//
// Uses per-language OPUS-MT models (Helsinki-NLP, ~40–80 MB quantized) rather
// than one giant multilingual model: they download fast and translate quickly,
// so the action feels responsive. The model downloads lazily on first use and
// is cached in IndexedDB, exactly like the embedding model.
//
// Separate from the UI i18n layer (lib/i18n): that only touches interface
// chrome. This only runs when the user explicitly clicks Translate.

import type { Locale } from './i18n';

// Locale → OPUS-MT model (English source). Cantonese/Traditional has no clean
// en→Traditional OPUS model, so it shares the Simplified model (best available;
// the UI chrome still renders Traditional).
const MODEL_FOR: Partial<Record<Locale, string>> = {
  'es': 'Xenova/opus-mt-en-es',
  'fr': 'Xenova/opus-mt-en-fr',
  'zh-Hans': 'Xenova/opus-mt-en-zh',
  'zh-Hant': 'Xenova/opus-mt-en-zh',
  'ar': 'Xenova/opus-mt-en-ar',
  'hi': 'Xenova/opus-mt-en-hi',
};

type ProgressFn = (pct: number) => void;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const pipeCache = new Map<string, any>();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const loading = new Map<string, Promise<any>>();

async function getPipeline(modelId: string, onProgress?: ProgressFn) {
  if (pipeCache.has(modelId)) return pipeCache.get(modelId);
  if (loading.has(modelId)) return loading.get(modelId);
  const promise = (async () => {
    if (typeof window === 'undefined') throw new Error('Translation runs in the browser only.');
    const { pipeline, env } = await import('@huggingface/transformers');
    env.allowLocalModels = false;
    env.useBrowserCache = true;
    const pipe = await pipeline('translation', modelId, {
      // Full-precision weights: the default quantized OPUS-MT ONNX is broken in
      // onnxruntime-web ("Missing required scale … MatMulNBits"). fp32 loads the
      // unquantized graph, which runs reliably.
      dtype: 'fp32',
      progress_callback: (p: { status?: string; loaded?: number; total?: number }) => {
        if (onProgress && p.status === 'progress' && typeof p.loaded === 'number' && typeof p.total === 'number' && p.total > 0) {
          onProgress(Math.round((p.loaded / p.total) * 100));
        }
      },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);
    pipeCache.set(modelId, pipe);
    return pipe;
  })();
  loading.set(modelId, promise);
  try { return await promise; } finally { loading.delete(modelId); }
}

/** English targets are a no-op; other locales have an OPUS-MT model. */
export function isTranslatable(target: Locale): boolean {
  return !!MODEL_FOR[target];
}

/**
 * Translate `text` from English into `target` locale, line by line so JSONL
 * structure is preserved (each non-empty line translated independently).
 * Returns the input unchanged for English targets. Throws if the language has
 * no available model (caller should surface a message).
 */
export async function translateText(
  text: string,
  target: Locale,
  onProgress?: ProgressFn,
): Promise<string> {
  const modelId = MODEL_FOR[target];
  if (!modelId) return text; // English or unsupported → unchanged
  const translator = await getPipeline(modelId, onProgress);

  const lines = text.split('\n');
  const out: string[] = [];
  for (const line of lines) {
    if (!line.trim()) { out.push(line); continue; }
    const res = await translator(line);
    const translated = Array.isArray(res) ? res[0]?.translation_text : res?.translation_text;
    out.push(typeof translated === 'string' ? translated : line);
  }
  return out.join('\n');
}
