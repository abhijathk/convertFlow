// Talks to the convertFlow helper (public/helper/convertflow-helper.py) running on this computer, if it is.
// The helper listens on 127.0.0.1 only; every call carries the pairing code the helper printed.
import type { DlOptions } from './toolkit/download-cmd';

export const HELPER_URL = 'http://127.0.0.1:47321';
const TOKEN_KEY = 'cf-helper-code';

/** kind 'app' = the downloader built into the convertFlow desktop app; otherwise the script helper. */
export interface HelperStatus { state: 'off' | 'needs-code' | 'bad-code' | 'ready'; ytdlp?: string | null; ffmpeg?: boolean; dir?: string; os?: string; version?: string; kind?: 'app' | 'script' }
export interface HelperJob { id: string; status: 'starting' | 'downloading' | 'processing' | 'done' | 'error' | 'cancelled'; percent: number; speed: number | null; eta: number | null; files: string[]; item: string; error: string; log: string[]; url: string }

export class HelperError extends Error {}
export const savedCode = () => { try { return localStorage.getItem(TOKEN_KEY) ?? ''; } catch { return ''; } };
export const saveCode = (c: string) => { try { if (c) localStorage.setItem(TOKEN_KEY, c); else localStorage.removeItem(TOKEN_KEY); } catch { /* storage unavailable */ } };
export const normaliseCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(.{4})(?=.)/g, '$1-').slice(0, 14);

async function call<T>(path: string, code: string, body?: unknown, timeout = 20000): Promise<T> {
  let res: Response;
  try {
    res = await fetch(HELPER_URL + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'X-CF-Token': code, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(timeout), cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
  } catch { throw new HelperError('Could not reach the helper. Is it running?'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new HelperError((data as { error?: string }).error ?? `The helper answered ${res.status}.`);
  return data as T;
}

export async function status(code: string): Promise<HelperStatus> {
  try {
    const d = await call<{ paired?: boolean; ytdlp?: string | null; ffmpeg?: boolean; dir?: string; os?: string; version?: string; kind?: string }>('/ping', code, undefined, 3000);
    const kind = d.kind === 'app' ? 'app' : 'script';
    if (!code) return { state: 'needs-code', version: d.version, kind };
    return d.paired ? { state: 'ready', ytdlp: d.ytdlp, ffmpeg: d.ffmpeg, dir: d.dir, os: d.os, version: d.version, kind } : { state: 'bad-code', version: d.version, kind };
  } catch { return { state: 'off' }; }
}
/** The clip's details as yt-dlp's JSON text (feed it to parseInfo). */
export async function info(code: string, url: string): Promise<string> {
  return JSON.stringify(await call<unknown>('/info', code, { url }, 100000));
}
export const start = (code: string, url: string, o: DlOptions) => call<HelperJob>('/download', code, { ...o, url });
export const job = (code: string, id: string) => call<HelperJob>(`/jobs/${id}`, code);
export const cancel = (code: string, id: string) => call<HelperJob>(`/jobs/${id}/cancel`, code, {});
export const reveal = (code: string, file?: string) => call<{ ok: boolean }>('/open', code, { file: file ?? '' });
export const update = (code: string) => call<{ message: string }>('/update', code, {}, 130000);
/** Asks the helper to connect: it shows an Allow / Deny dialog on this computer and answers with the code once allowed. */
export const pair = () => call<{ code: string }>('/pair', '', {}, 90000);
/** The script helper (1.2.0 and later) replaces itself with the newest version from convertflow.live and restarts. */
export const selfUpdate = (code: string) => call<{ message: string }>('/self-update', code, {}, 60000);
