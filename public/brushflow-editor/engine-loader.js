// Loads the brushFlow engine. The WebAssembly file is served in parts, because the host takes files of 25 MB at most.
import init, { WebStudio } from './engine/brushflow_web.js';

export async function loadEngine(say = () => {}) {
  const manifest = await (await fetch('./engine/manifest.json', { cache: 'no-cache' })).json();
  let done = 0; const total = manifest.parts.reduce((a, p) => a + p.size, 0);
  const parts = await Promise.all(manifest.parts.map(async (p) => {
    const r = await fetch('./engine/' + p.file); if (!r.ok) throw new Error('missing ' + p.file);
    const reader = r.body.getReader(); const chunks = [];
    for (;;) { const { value, done: end } = await reader.read(); if (end) break; chunks.push(value); done += value.length; say(`Opening the Image Editor… ${Math.min(99, Math.round((done / total) * 100))}%`); }
    return new Blob(chunks);
  }));
  const bytes = await new Blob(parts).arrayBuffer();
  await init({ module_or_path: bytes });
  return new WebStudio();
}
