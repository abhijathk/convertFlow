// WOFF2 encode/decode with the wawoff2 Emscripten builds. The package only exports its module under Node, so in the
// browser we evaluate the self-contained binding (wasm inlined) ourselves and wait for its runtime to start.
type Em = { compress?(b: Uint8Array): Uint8Array | false; decompress?(b: Uint8Array): Uint8Array | false; calledRun?: boolean; onRuntimeInitialized?: () => void };
const mods: Partial<Record<'c' | 'd', Promise<Em>>> = {};
function load(kind: 'c' | 'd'): Promise<Em> {
  return (mods[kind] ??= (async () => {
    const src = (kind === 'c' ? await import('wawoff2/build/compress_binding.js?raw') : await import('wawoff2/build/decompress_binding.js?raw')).default;
    // shadow Node globals so the build takes its browser path everywhere
    const M = new Function('process', 'module', 'require', `${src}\nreturn Module;`)(undefined, undefined, undefined) as Em;
    await new Promise<void>(res => { if (M.calledRun) res(); else { const prev = M.onRuntimeInitialized; M.onRuntimeInitialized = () => { prev?.(); res(); }; } });
    return M;
  })().catch(e => { delete mods[kind]; throw e; }));
}
export async function woff2Compress(sfnt: Uint8Array): Promise<Uint8Array> { const r = (await load('c')).compress!(sfnt); if (r === false) throw new Error('This font could not be converted to WOFF2.'); return new Uint8Array(r); }
export async function woff2Decompress(w: Uint8Array): Promise<Uint8Array> { const r = (await load('d')).decompress!(w); if (r === false) throw new Error('This WOFF2 file could not be decoded.'); return new Uint8Array(r); }
