// Receipts and supporting files on bills, expenses and other documents. Files are stored inside the books (encrypted along
// with them when a password is set). Only PDFs and common images are accepted, the real file type is checked from the
// file's own bytes (not its name), and files are only ever downloaded or shown as images, never opened as pages.
import { newId, type Attachment } from './model';

export const ATTACH_MAX_BYTES = 3 * 1024 * 1024;
export const ATTACH_MAX_COUNT = 8;
export const ATTACH_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;
const EXT: Record<string, string> = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

/** The file type from its first bytes, or null when it is not one we accept. */
export function sniffMime(b: Uint8Array): string | null {
  const is = (...x: number[]) => x.every((v, i) => b[i] === v);
  if (is(0x25, 0x50, 0x44, 0x46, 0x2d)) return 'application/pdf';
  if (is(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (is(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (is(0x47, 0x49, 0x46, 0x38) && (b[4] === 0x37 || b[4] === 0x39) && b[5] === 0x61) return 'image/gif';
  if (is(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return null;
}
/** A file name that is safe to show and to download as: no folders, no control characters, a matching extension. */
export function safeName(name: string, mime: string): string {
  const ext = EXT[mime] ?? 'bin', base = name.split(/[\\/]/).pop()!.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '').replace(/^\.+/, '').replace(/\.[A-Za-z0-9]{1,5}$/, '').trim().slice(0, 80) || 'attachment';
  return `${base}.${ext}`;
}
/** Why a file cannot be added to a document that already has `count` attachments, or null. */
export function attachProblem(size: number, count: number): string | null {
  if (count >= ATTACH_MAX_COUNT) return `A document can have up to ${ATTACH_MAX_COUNT} attachments.`;
  if (!(size > 0)) return 'That file is empty.';
  if (size > ATTACH_MAX_BYTES) return `Files can be up to ${ATTACH_MAX_BYTES / 1048576} MB.`;
  return null;
}
const toBase64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 16384) s += String.fromCharCode(...b.subarray(i, i + 16384)); return btoa(s); };
const fromBase64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/** Read a chosen file into an attachment, or throw an error that can be shown to the person. */
export async function makeAttachment(file: File, count: number): Promise<Attachment> {
  const problem = attachProblem(file.size, count); if (problem) throw Error(problem);
  const bytes = new Uint8Array(await file.arrayBuffer()), mime = sniffMime(bytes);
  if (!mime) throw Error('Only PDF, PNG, JPEG, WebP and GIF files can be attached.');
  return { id: newId(), name: safeName(file.name, mime), mime, size: bytes.length, data: toBase64(bytes), addedAt: new Date().toISOString() };
}
export const attachmentBlob = (a: Attachment) => new Blob([fromBase64(a.data) as BlobPart], { type: a.mime });

/** Checks a list read from a backup file: right types, sane sizes, valid base64, and bytes that match the stated type. */
export function attachmentsValid(list: unknown): boolean {
  if (list === undefined) return true;
  if (!Array.isArray(list) || list.length > ATTACH_MAX_COUNT) return false;
  return list.every(a => {
    if (!a || typeof a.id !== 'string' || !a.id || typeof a.name !== 'string' || a.name.length > 120 || typeof a.mime !== 'string' || !(ATTACH_TYPES as readonly string[]).includes(a.mime)) return false;
    if (typeof a.data !== 'string' || !Number.isInteger(a.size) || a.size <= 0 || a.size > ATTACH_MAX_BYTES || a.data.length > Math.ceil(ATTACH_MAX_BYTES / 3) * 4 + 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(a.data)) return false;
    try { const bytes = fromBase64(a.data); return bytes.length === a.size && sniffMime(bytes) === a.mime; } catch { return false; }
  });
}
