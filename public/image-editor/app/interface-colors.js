// PhotoCraft draws egui controls in a canvas. Its vertex format is two
// position floats, two UV floats and a premultiplied sRGBA colour.
// Recolour matching UI vertices on upload, never the image textures
// or the original WebAssembly memory.
const palette = new Map();
let scratch = new Uint8Array(0);

function updatePalette() {
  const root = document.documentElement;
  const style = getComputedStyle(root);
  const hex = style.getPropertyValue('--accent').trim();
  palette.clear();
  if (!/^#[a-f\d]{6}$/i.test(hex)) return;
  const accent = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const mix = (gray, weight) => accent.map(channel => Math.round(gray + (channel - gray) * weight));
  function packed([r, g, b], alpha) {
    const premultiply = channel => Math.round(channel * alpha / 255);
    return ((premultiply(r) << 24) | (premultiply(g) << 16) | (premultiply(b) << 8) | alpha) >>> 0;
  }
  function replace(source, destination, translucent = false) {
    const rgb = [source >> 16, (source >> 8) & 255, source & 255];
    // Selected tools, layer rows, focus outlines and text highlights all
    // use different opacities of the same accent. Keep each original alpha.
    for (let alpha = translucent ? 16 : 255; alpha <= 255; alpha++) {
      palette.set(packed(rgb, alpha), packed(destination, alpha));
    }
  }
  if (root.dataset.theme === 'light') {
    replace(0x8c5408, accent, true);
    replace(0x6e4106, mix(0, .84), true);
    replace(0xcdc9bc, mix(218, .1));
    replace(0x989588, mix(153, .12));
    replace(0xefede4, mix(249, .06));
    replace(0xf6f5ef, mix(255, .02));
    replace(0xe2dfd5, mix(235, .06));
    replace(0xe8e5db, mix(240, .08));
    replace(0x1a1d21, [16, 19, 23]);
    replace(0x57606a, [69, 78, 88]);
  } else {
    replace(0xe0a84e, accent, true);
    replace(0xc8923a, mix(0, .93), true);
    replace(0x1f232b, mix(31, .05));
    replace(0x2f3644, mix(44, .08));
    replace(0x292d35, mix(39, .06));
    replace(0x5e6675, mix(95, .09));
    replace(0x818690, mix(132, .08));
    replace(0xc4bfb3, mix(193, .06));
    replace(0xe6e1d7, mix(229, .035));
    replace(0xa39d8f, mix(157, .06));
    replace(0x0b0d11, mix(10, .025));
    replace(0xe8b866, mix(255, .82), true);
    replace(0x0e1116, mix(12, .04));
    replace(0x161a21, mix(22, .04));
    replace(0x242933, mix(34, .07));
    replace(0x1d222b, mix(28, .06));
  }
}
updatePalette();
new MutationObserver(updatePalette).observe(document.documentElement, {
  attributeFilter: ['data-theme', 'style'],
});

export function interfaceVertices(bytes) {
  if (!palette.size || !(bytes instanceof Uint8Array) || !bytes.length || bytes.length % 20) return bytes;
  if (scratch.length < bytes.length) scratch = new Uint8Array(bytes.length);
  const result = scratch.subarray(0, bytes.length);
  result.set(bytes);
  const view = new DataView(result.buffer, 0, result.length);
  for (let i = 16; i < bytes.length; i += 20) {
    const next = palette.get(view.getUint32(i));
    if (next !== undefined) view.setUint32(i, next);
  }
  return result;
}

// WebGL's copy buffers lack labels. Only accept a complete egui batch with
// a known panel fill, screen-space coordinates, normalised UVs and text.
export function webGLInterfaceVertices(target, bytes) {
  if (target !== 0x8f37 || !(bytes instanceof Uint8Array) || bytes.length < 400 || bytes.length % 20) return bytes;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const fill = view.getUint32(16);
  if (fill !== 0x0e1116ff && fill !== 0xf6f5efff && fill !== 0x161a21ff && fill !== 0xffffffff) return bytes;
  let hasText = false;
  for (let i = 0; i < bytes.length; i += 20) {
    const u = view.getFloat32(i + 8, true), v = view.getFloat32(i + 12, true);
    if (!(u >= 0 && u <= 1 && v >= 0 && v <= 1)) return bytes;
    if (!(Math.abs(view.getFloat32(i, true)) < 65536 && Math.abs(view.getFloat32(i + 4, true)) < 65536)) return bytes;
    const color = view.getUint32(i + 16);
    if (color === 0xe6e1d7ff || color === 0x1a1d21ff) hasText = true;
  }
  return hasText ? interfaceVertices(bytes) : bytes;
}
