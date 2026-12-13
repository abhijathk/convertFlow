// Client for ai.worker.ts: one shared worker, request/response by id, progress forwarded to the tool page.
import { ToolError } from './define';
import { emitProgress } from './progress';

let worker: Worker | null = null, seq = 0;
const pending = new Map<number, { res: (v: unknown) => void; rej: (e: Error) => void }>();
export function ai<T>(msg: Record<string, unknown>, transfer: Transferable[] = []): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (ev: MessageEvent<{ id: number; ok?: boolean; result?: unknown; error?: string; progress?: number; label?: string }>) => {
      const d = ev.data, p = pending.get(d.id); if (!p) return;
      if (d.progress !== undefined && d.ok === undefined) { emitProgress(d.progress / 100, d.label ?? 'Working'); return; }
      pending.delete(d.id); if (d.ok) p.res(d.result); else p.rej(new ToolError(`The AI model failed: ${String(d.error).slice(0, 200)}`));
    };
    worker.onerror = e => { for (const p of pending.values()) p.rej(new ToolError(`The AI worker stopped: ${e.message}`)); pending.clear(); worker = null; };
  }
  const id = ++seq; return new Promise<T>((res, rej) => { pending.set(id, { res: res as (v: unknown) => void, rej }); worker!.postMessage({ id, ...msg }, transfer); });
}
