// Same-tab navigation only. No localStorage, URL payloads or remote files.
const key = 'dataprep:transient-file';
export const limit = 2 * 1024 * 1024;
export async function stageFile(file: File, target: string) {
  if (file.size > limit) throw Error('Files over 2 MB must be selected in the editor.');
  const data = new Uint8Array(await file.arrayBuffer());
  let raw = '';
  for (let i = 0; i < data.length; i += 8192) raw += String.fromCharCode(...data.subarray(i, i + 8192));
  sessionStorage.setItem(
    key,
    JSON.stringify({ target, until: Date.now() + 60000, name: file.name, type: file.type, data: btoa(raw) }),
  );
}
export function takeFile(target: string) {
  try {
    const item = sessionStorage.getItem(key);
    if (!item) return;
    const f = JSON.parse(item);
    if (f.until < Date.now()) {
      sessionStorage.removeItem(key);
      return;
    }
    if (f.target !== target) return;
    sessionStorage.removeItem(key);
    if (typeof f.data !== 'string' || f.data.length > Math.ceil(limit / 3) * 4) return;
    return new File([Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0))], f.name, { type: f.type });
  } catch {}
}
