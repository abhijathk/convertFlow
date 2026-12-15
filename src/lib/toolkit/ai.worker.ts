// Runs Transformers.js models off the main thread so the page stays responsive during long jobs.
// Messages: { id, task: 'asr' | 'bg' | 'upscale', model, ... } → { id, ok, result | error } plus { id, progress } updates.
export {}; // a module, so these names stay out of the global scope
// Worker globals typed locally: referencing the whole "webworker" lib would clash with the DOM types project-wide.
type Scope = { postMessage(m: unknown, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent) => void) | null; navigator: Navigator };
const ctx = self as unknown as Scope;
const post = (m: unknown, transfer?: Transferable[]) => ctx.postMessage(m, transfer);
type Msg = { id: number; task: 'asr' | 'bg' | 'upscale' | 'tts'; model: string; audio?: Float32Array; opts?: Record<string, unknown>; image?: Blob; text?: string };
let kokoro: Promise<{ generate: (t: string, o: object) => Promise<{ audio: Float32Array; sampling_rate: number }> }> | null = null;
const cache = new Map<string, Promise<unknown>>();

async function getPipeline(task: string, model: string, options: Record<string, unknown>, id: number) {
  const key = `${task}|${model}`;
  if (!cache.has(key)) {
    cache.set(key, (async () => {
      const { pipeline, env } = await import('@huggingface/transformers'); env.allowLocalModels = false; env.useBrowserCache = true;
      const progress_callback = (p: { status?: string; progress?: number; file?: string }) => { if (p.status === 'progress' && typeof p.progress === 'number') post({ id, progress: Math.round(p.progress), label: `Downloading ${p.file ?? 'model'}` }); };
      // Use the GPU when the browser offers WebGPU (often 10× faster); fall back to WebAssembly on the CPU.
      if ((ctx.navigator as Navigator & { gpu?: unknown }).gpu) { try { return await pipeline(task as never, model, { ...options, device: 'webgpu', progress_callback } as never); } catch { /* fall back */ } }
      return pipeline(task as never, model, { ...options, device: 'wasm', progress_callback } as never);
    })().catch(e => { cache.delete(key); throw e; }));
  }
  return cache.get(key)!;
}
async function blobOf(img: unknown): Promise<Blob> {
  const r = img as { toBlob?: (t?: string) => Promise<Blob>; toCanvas?: () => OffscreenCanvas };
  if (r.toBlob) return r.toBlob('image/png');
  return (r.toCanvas!() as OffscreenCanvas).convertToBlob({ type: 'image/png' });
}

ctx.onmessage = async (e: MessageEvent) => {
  const ev = e as MessageEvent<Msg>;
  const m = ev.data;
  try {
    if (m.task === 'tts') {
      kokoro ??= (async () => { const { KokoroTTS } = await import('kokoro-js'); return KokoroTTS.from_pretrained(m.model, { dtype: 'q8', device: 'wasm', progress_callback: (p: { status?: string; progress?: number; file?: string }) => { if (p.status === 'progress' && typeof p.progress === 'number') post({ id: m.id, progress: Math.round(p.progress), label: `Downloading ${p.file ?? 'voice model'}` }); } }) as never; })().catch(e => { kokoro = null; throw e; });
      const tts = await kokoro, parts = m.text!.match(/[^.!?\n]+[.!?]*\s*|\n+/g)?.map(x => x.trim()).filter(Boolean) ?? [m.text!], chunks: Float32Array[] = []; let sr = 24000;
      for (const [i, p] of parts.entries()) { post({ id: m.id, progress: Math.round(((i + 1) / parts.length) * 100), label: `Speaking sentence ${i + 1} of ${parts.length}` }); const a = await tts.generate(p, m.opts ?? {}); chunks.push(a.audio, new Float32Array(Math.round(a.sampling_rate * 0.25))); sr = a.sampling_rate; }
      const all = new Float32Array(chunks.reduce((s, c) => s + c.length, 0)); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
      post({ id: m.id, ok: true, result: { audio: all, sampling_rate: sr } }, [all.buffer]);
    } else if (m.task === 'asr') {
      const asr = (await getPipeline('automatic-speech-recognition', m.model, { dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' } }, m.id)) as (a: Float32Array, o: object) => Promise<unknown>;
      post({ id: m.id, progress: 100, label: 'Transcribing' });
      post({ id: m.id, ok: true, result: await asr(m.audio!, m.opts ?? {}) });
    } else {
      const { RawImage } = await import('@huggingface/transformers');
      const p = (await getPipeline(m.task === 'bg' ? 'background-removal' : 'image-to-image', m.model, { dtype: 'fp32' }, m.id)) as (i: unknown) => Promise<unknown>;
      post({ id: m.id, progress: 100, label: m.task === 'bg' ? 'Removing the background' : 'Upscaling' });
      const out = await p(await RawImage.fromBlob(m.image!)); const img = Array.isArray(out) ? out[0] : out;
      post({ id: m.id, ok: true, result: await blobOf(img) });
    }
  } catch (e) { post({ id: m.id, ok: false, error: (e as Error).message ?? String(e) }); }
};
