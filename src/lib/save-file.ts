// Saves a file the user made (an invoice, a feed). In a section app on Android the WebView ignores
// <a download>, so the file goes to Android's share sheet (Save to Files, Drive, email…) through the
// AndroidBars bridge; everywhere else the browser downloads it.
type Bridge = { shareFile?: (b64: string, name: string, mime: string) => void };

export async function saveFile(name: string, blob: Blob): Promise<void> {
  const bridge = (globalThis as unknown as { AndroidBars?: Bridge }).AndroidBars;
  if (bridge?.shareFile) {
    const b64 = await new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => bad(r.error); r.readAsDataURL(blob); });
    bridge.shareFile(b64, name, blob.type || 'application/octet-stream');
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
