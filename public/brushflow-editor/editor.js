// The brushFlow editor for the website: the S01Paint workspace over the brushFlow engine (public PhotoCraft 0.24.6).
// The engine does all picture work through `WebStudio`; this file draws the screens and turns input into commands.
import { GROUPS } from './tools.js';
import { loadEngine } from './engine-loader.js';

const $ = (id) => document.getElementById(id);
const theme = () => document.documentElement.dataset.theme;
const SIDE = 256; // output pixels per rendered page

// ── State ────────────────────────────────────────────────────────────────────
let S; // the engine
let info = null; // last inspect()
let userView = false;
const view = { z: 1, rot: 0, ox: 0, oy: 0, w: 0, h: 0, dpr: 1 };
const pick = { group: 0, tool: Object.fromEntries(GROUPS.map((g, i) => [i, 0])) };
const settings = { textSize: 72, size: 24, opacity: 90, smoothing: 40, flow: 100, tolerance: 32, brush: 'Hard Round Pressure Size' };
const colours = ['#ffc53d', '#f0643f', '#2f8f94', '#5b62b8'];
let colourOn = 0;
let tab = 'layers';
let penUsed = false;
let symmetry = false;
const tool = () => GROUPS[pick.group].tools[pick.tool[pick.group]];
const fg = () => colours[colourOn];

// ── Small helpers ────────────────────────────────────────────────────────────
function toast(msg, ms = 2200) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.append(t);
  setTimeout(() => t.remove(), ms);
}
function run(id, params = {}, quiet = false) {
  try { const r = S.command(id, JSON.stringify(params)); afterChange(); return r ? JSON.parse(r) : null; }
  catch (e) { if (!quiet) toast(plain(e)); return undefined; }
}
const plain = (e) => { const m = String(e?.message ?? e).replace(/^Error: /, ''); if (/not a pixel layer/i.test(m)) return 'Pick a painted layer first. This one is an adjustment, text or shape layer.'; if (/no picture is open/i.test(m)) return 'Open or start a picture first'; return m.charAt(0).toUpperCase() + m.slice(1, 160); };
const icon = (name, state) => `./icons/${name}-${state === 'active' ? 'active' : theme() === 'light' ? 'light' : 'dark'}.svg`;
const el = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v); } if (html) e.innerHTML = html; return e; };
const svg = (paths, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24">${paths}</svg>`;
const ICON = {
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>',
  down: '<path d="m6 9 6 6 6-6"/>', up: '<path d="m18 15-6-6-6 6"/>', left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>', adj: '<path d="M13 21h8"/><path d="m15 5 4 4"/><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
  text: '<path d="M12 4v16"/><path d="M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2"/><path d="M9 20h6"/>', shape: '<rect width="16" height="16" x="4" y="4" rx="3"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
};

// ── Engine start ─────────────────────────────────────────────────────────────
async function start() {
  try { S = await loadEngine((m) => ($('loadmsg').textContent = m)); }
  catch (e) { $('loadmsg').textContent = 'The Image Editor could not start: ' + plain(e); return; }
  window.__bf = { S, view, get info() { return info; } };
  const back = await recover();
  if (!back) { S.command('file.new', JSON.stringify({ width: 2000, height: 1400, background: 'white' })); S.command('layer.new.layer', JSON.stringify({ name: 'Layer 1' })); }
  try { const list = JSON.parse(S.command('brush.presets.list', '{}')); presets = list.presets ?? []; } catch { presets = []; }
  buildTools(); buildBar(); resize(); afterChange(true); setTab('layers'); fit();
  $('loading').remove();
  if (back) toast('Your last picture is back');
}

// ── Viewport and rendering ───────────────────────────────────────────────────
const canvas = $('canvas'); const ctx = canvas.getContext('2d', { desynchronized: true });
const stage = $('stage');
const tiles = new Map(); // `${f}:${px}:${py}` → { c: canvas, dirty }
const selTiles = new Map(); let selZ = 0;
let docW = 1, docH = 1; let hasSel = false; let frameAsked = false;
let overlay = null; // a box, line or lasso the current drag shows

function factor() { let f = 1; while (f < 64 && view.z * f * 2 <= 1.0001) f *= 2; return f; }
function toScreen(x, y) { const c = Math.cos(view.rot), s = Math.sin(view.rot); return [view.ox + (x * c - y * s) * view.z, view.oy + (x * s + y * c) * view.z]; }
function toDoc(sx, sy) { const c = Math.cos(view.rot), s = Math.sin(view.rot); const x = (sx - view.ox) / view.z, y = (sy - view.oy) / view.z; return [x * c + y * s, -x * s + y * c]; }
function resize() {
  const r = stage.getBoundingClientRect(); view.dpr = devicePixelRatio || 1; if (view.w) { view.ox += (r.width - view.w) / 2; view.oy += (r.height - view.h) / 2; } view.w = r.width; view.h = r.height;
  if (!userView && docW > 1) { canvas.width = Math.round(r.width * view.dpr); canvas.height = Math.round(r.height * view.dpr); fit(); return; }
  canvas.width = Math.round(r.width * view.dpr); canvas.height = Math.round(r.height * view.dpr); draw();
}
function fit(byUser) {
  if (byUser) userView = false;
  const m = 40; view.rot = 0; view.z = Math.min((view.w - m * 2) / docW, (view.h - m * 2) / docH, 4);
  view.ox = (view.w - docW * view.z) / 2; view.oy = (view.h - docH * view.z) / 2; draw();
}
function zoomAt(sx, sy, k) {
  userView = true;
  const [dx, dy] = toDoc(sx, sy); view.z = Math.min(64, Math.max(0.02, view.z * k));
  const [nx, ny] = toScreen(dx, dy); view.ox += sx - nx; view.oy += sy - ny; draw();
}
function invalidate(d) {
  if (!d || d[0] === 0) return;
  if (d[0] === 2) { tiles.forEach((t) => (t.dirty = true)); selTiles.clear(); }
  else for (const [k, t] of tiles) { const [f, px, py] = k.split(':').map(Number); const span = SIDE * f; const x0 = px * span, y0 = py * span; if (x0 < d[3] && x0 + span > d[1] && y0 < d[4] && y0 + span > d[2]) t.dirty = true; }
  draw();
}
function draw() { if (!frameAsked) { frameAsked = true; requestAnimationFrame(frame); } }
function unpremultiply(px) { for (let i = 0; i < px.length; i += 4) { const a = px[i + 3]; if (a && a < 255) { const k = 255 / a; px[i] = px[i] * k; px[i + 1] = px[i + 1] * k; px[i + 2] = px[i + 2] * k; } } return px; }
function renderTile(key, f, px, py) {
  let t = tiles.get(key); if (!t) { const c = document.createElement('canvas'); c.width = c.height = SIDE; t = { c, dirty: true }; tiles.set(key, t); }
  const bytes = S.render_page(f, px, py, SIDE);
  t.c.getContext('2d').putImageData(new ImageData(unpremultiply(new Uint8ClampedArray(bytes.buffer, bytes.byteOffset, bytes.length)), SIDE, SIDE), 0, 0);
  t.dirty = false; return t;
}
function selTile(key, f, px, py) {
  let t = selTiles.get(key); if (t !== undefined) return t;
  const out = S.selection_page(f, px, py, SIDE); if (!out.length) { selTiles.set(key, null); return null; }
  const c = document.createElement('canvas'); c.width = c.height = SIDE; const g = c.getContext('2d'); const im = g.createImageData(SIDE, SIDE);
  const w = Math.max(2, Math.ceil(1.6 / (view.z * f))); for (let i = 0; i < out.length; i++) if (out[i]) { const x0 = i % SIDE, y0 = (i / SIDE) | 0; const on = (((x0 + y0) / (4 * w)) | 0) & 1; for (let dy = 0; dy < w; dy++) for (let dx = 0; dx < w; dx++) { const x = x0 + dx, y = y0 + dy; if (x >= SIDE || y >= SIDE) continue; const o = (y * SIDE + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = on ? 255 : 0; im.data[o + 3] = 255; } }
  g.putImageData(im, 0, 0); selTiles.set(key, c); return c;
}
function frame() {
  frameAsked = false; if (!S) return;
  const g = ctx; const d = view.dpr; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height);
  const c = Math.cos(view.rot) * view.z * d, s = Math.sin(view.rot) * view.z * d;
  g.setTransform(c, s, -s, c, view.ox * d, view.oy * d);
  g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 24 * d; g.shadowOffsetY = 6 * d; g.fillStyle = '#fff'; g.fillRect(0, 0, docW, docH); g.shadowColor = 'transparent';
  checker(g);
  const f = factor(); const span = SIDE * f;
  const corners = [[0, 0], [view.w, 0], [0, view.h], [view.w, view.h]].map(([x, y]) => toDoc(x, y));
  const xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs) / span)), x1 = Math.min(Math.ceil(docW / span) - 1, Math.floor(Math.max(...xs) / span));
  const y0 = Math.max(0, Math.floor(Math.min(...ys) / span)), y1 = Math.min(Math.ceil(docH / span) - 1, Math.floor(Math.max(...ys) / span));
  g.imageSmoothingEnabled = view.z * f < 2; g.imageSmoothingQuality = 'high';
  if (hasSel && Math.abs(Math.log(view.z / (selZ || view.z))) > 0.25) selTiles.clear();
  selZ = view.z;
  const t0 = performance.now(); let more = false;
  for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
    const key = `${f}:${px}:${py}`; let t = tiles.get(key);
    if (!t || t.dirty) { if (performance.now() - t0 < 14 || !t) t = renderTile(key, f, px, py); else more = true; }
    const w = Math.min(span, docW - px * span), h = Math.min(span, docH - py * span);
    const seam = 1 / view.z; g.drawImage(t.c, 0, 0, w / f, h / f, px * span, py * span, w + (w === span ? seam : 0), h + (h === span ? seam : 0));
  if (hasSel) { const sc = selTile(key, f, px, py); if (sc) { g.imageSmoothingEnabled = false; g.drawImage(sc, 0, 0, w / f, h / f, px * span, py * span, w, h); g.imageSmoothingEnabled = view.z * f < 2; } }
  }
  if (tiles.size > 900) for (const k of tiles.keys()) { if (!k.startsWith(f + ':')) tiles.delete(k); }
  if (overlay) drawOverlay(g);
  if (symmetry) { g.strokeStyle = 'rgba(255,197,61,.9)'; g.lineWidth = 2 / view.z; g.setLineDash([8 / view.z, 6 / view.z]); g.beginPath(); g.moveTo(docW / 2, 0); g.lineTo(docW / 2, docH); g.stroke(); g.setLineDash([]); }
  if (more) draw();
}
let checkerPat = null;
function checker(g) {
  if (!checkerPat) { const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 16, 16); x.fillStyle = '#e4e4e4'; x.fillRect(0, 0, 8, 8); x.fillRect(8, 8, 8, 8); checkerPat = g.createPattern(c, 'repeat'); }
  g.save(); g.scale(1 / view.z, 1 / view.z); g.fillStyle = checkerPat; g.fillRect(0, 0, docW * view.z, docH * view.z); g.restore();
}
function drawOverlay(g) {
  g.lineWidth = 1.5 / view.z; g.strokeStyle = '#fff'; g.setLineDash([6 / view.z, 4 / view.z]);
  g.beginPath();
  if (overlay.type === 'box') { const [a, b] = overlay.pts; if (overlay.ellipse) g.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) / 2, Math.abs(b[1] - a[1]) / 2, 0, 0, Math.PI * 2); else g.rect(a[0], a[1], b[0] - a[0], b[1] - a[1]); }
  else { overlay.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (overlay.type === 'lasso') g.closePath(); }
  g.stroke(); g.strokeStyle = '#000'; g.lineDashOffset = 5 / view.z; g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
  if (overlay.crop) { const [a, b] = overlay.pts; g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.rect(0, 0, docW, docH); g.rect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); g.fill('evenodd'); }
}
new ResizeObserver(() => resize()).observe(stage);

// ── After every change: read the picture, refresh what shows it ─────────────
let thumbTimer = 0;
function afterChange(full = false) {
  if (!S) return;
  info = JSON.parse(S.inspect() || 'null');
  if (!info) return;
  if (info.width !== docW || info.height !== docH) { docW = info.width; docH = info.height; tiles.clear(); if (!full) fit(true); }
  if (hasSel !== !!info.hasSelection || info.hasSelection) selTiles.clear();
  hasSel = !!info.hasSelection;
  invalidate(S.take_damage());
  $('docname').textContent = info.name || 'Untitled';
  $('docinfo').textContent = `${info.width} × ${info.height} · ${info.layers.length} layer${info.layers.length === 1 ? '' : 's'}`;
  $('undoBtn').disabled = !info.canUndo; $('redoBtn').disabled = !info.canRedo;
  clearTimeout(thumbTimer); thumbTimer = setTimeout(() => { if (tab === 'layers' || tab === 'adjust') renderTab(); }, full ? 0 : 120);
  autosaveSoon();
}

// ── Tool bar and hold windows (S04Hold, E1A to E1M) ─────────────────────────
function buildTools() {
  const nav = $('tools'); nav.innerHTML = '';
  GROUPS.forEach((g, i) => {
    const t = g.tools[pick.tool[i]]; const on = i === pick.group;
    const b = el('button', { 'aria-label': g.name, 'aria-current': String(on), title: t.name });
    b.innerHTML = `<img alt="" src="${icon(g.icon, on ? 'active' : '')}"><span>${g.name}</span>${g.tools.length > 1 ? '<span class="mark"></span>' : ''}`;
    let timer = 0, opened = false;
    b.addEventListener('pointerdown', (e) => { if (e.button === 2) return; opened = false; timer = setTimeout(() => { opened = true; openHold(i, b, true); }, 380); b.setPointerCapture(e.pointerId); });
    b.addEventListener('pointermove', (e) => { if (opened) holdHover(e.clientX, e.clientY); });
    b.addEventListener('pointerup', (e) => { clearTimeout(timer); if (e.button === 2) return; if (opened) { holdLift(e.clientX, e.clientY); } else { chooseGroup(i); } });
    b.addEventListener('pointercancel', () => clearTimeout(timer));
    b.addEventListener('contextmenu', (e) => { e.preventDefault(); clearTimeout(timer); openHold(i, b, false); });
    nav.append(b);
  });
}
function chooseGroup(i) {
  const t = GROUPS[i].tools[pick.tool[i]];
  if (t.kind === 'action') return runAction(t);
  pick.group = i; closeFloat(); buildTools(); buildBar(); stageCursor();
}
let hold = null;
function openHold(gi, btn, sliding) {
  closeFloat(); const g = GROUPS[gi]; const box = el('div', { class: 'hold', role: 'menu', 'aria-label': g.name });
  g.tools.forEach((t, ti) => {
    const on = gi === pick.group && ti === pick.tool[gi];
    const b = el('button', { role: 'menuitem', 'aria-label': t.name, 'aria-current': String(on), title: t.name, class: t.kind === 'none' ? 'soon' : '' }, `<img alt="" src="${icon(t.icon, on ? 'active' : '')}">`);
    b.dataset.ti = ti; b.addEventListener('click', () => pickTool(gi, ti)); b.addEventListener('mouseenter', () => showTip(b, t.name)); b.addEventListener('mouseleave', hideTip);
    box.append(b);
  });
  const work = $('work').getBoundingClientRect(), r = btn.getBoundingClientRect();
  box.style.left = (r.right - work.left + 12) + 'px'; box.style.top = Math.max(0, Math.min(r.top - work.top - 8, work.height - 80 - Math.ceil(g.tools.length / 4) * 60)) + 'px';
  $('work').append(box); hold = { gi, box, sliding };
  setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
}
function outside(e) { if (hold && !hold.box.contains(e.target)) closeFloat(); }
function holdHover(x, y) { if (!hold) return; let hit = null; hold.box.querySelectorAll('button').forEach((b) => { const r = b.getBoundingClientRect(); const inside = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; b.classList.toggle('hover', inside); if (inside) hit = b; }); if (hit) showTip(hit, GROUPS[hold.gi].tools[hit.dataset.ti].name, true); else hideTip(); }
function holdLift(x, y) { if (!hold) return; const b = [...hold.box.querySelectorAll('button')].find((b) => { const r = b.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }); if (b) pickTool(hold.gi, +b.dataset.ti); else hideTip(); }
function pickTool(gi, ti) {
  const t = GROUPS[gi].tools[ti]; closeFloat();
  if (t.kind === 'none') { toast(`${t.name} comes in a later step`); return; }
  if (t.kind === 'action') { runAction(t); return; }
  pick.group = gi; pick.tool[gi] = ti; buildTools(); buildBar(); stageCursor();
}
let tip = null;
function showTip(b, text, above) { hideTip(); const work = $('work').getBoundingClientRect(), r = b.getBoundingClientRect(); tip = el('div', { class: 'tip' }); tip.textContent = text; $('work').append(tip); tip.style.left = (r.left - work.left + r.width / 2 - tip.offsetWidth / 2) + 'px'; tip.style.top = (r.top - work.top - (above ? 60 : 46)) + 'px'; }
function hideTip() { tip?.remove(); tip = null; }
function closeFloat() { hold?.box.remove(); hold = null; hideTip(); document.querySelectorAll('.sheet,.search').forEach((s) => s.remove()); document.removeEventListener('pointerdown', outside, true); document.removeEventListener('pointerdown', outsideSheet, true); }
function runAction(t) {
  if (t.run === 'swap') { colours.splice(0, 2, colours[1], colours[0]); buildBar(); if (tab === 'colour') renderTab(); return; }
  if (t.run === 'focus') return setFocus(true);
  run(t.cmd);
}

// ── Bottom bar (changes with the tool) ──────────────────────────────────────
function slider(label, value, min, max, fmt, onInput, onDone, curve = 1) {
  const wrap = el('div', { class: 'slider' });
  wrap.innerHTML = `<div class="lab"><span>${label}</span><strong></strong></div><div role="slider" tabindex="0" aria-label="${label}" aria-valuemin="${min}" aria-valuemax="${max}"><div class="track"><i></i><b></b></div></div>`;
  const s = wrap.querySelector('[role=slider]'), out = wrap.querySelector('strong'), fill = wrap.querySelector('i'), knob = wrap.querySelector('b');
  const set = (v, done) => { v = Math.round(Math.min(max, Math.max(min, v))); const p = Math.pow((v - min) / (max - min), 1 / curve) * 100; fill.style.width = p + '%'; knob.style.left = p + '%'; out.textContent = fmt(v); s.setAttribute('aria-valuenow', v); s.setAttribute('aria-valuetext', fmt(v)); onInput?.(v); if (done) onDone?.(v); value = v; };
  const from = (e) => { const r = s.getBoundingClientRect(); const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); return min + Math.pow(f, curve) * (max - min); };
  s.addEventListener('pointerdown', (e) => { s.setPointerCapture(e.pointerId); set(from(e)); });
  s.addEventListener('pointermove', (e) => { if (s.hasPointerCapture(e.pointerId)) set(from(e)); });
  s.addEventListener('pointerup', (e) => set(from(e), true));
  s.addEventListener('keydown', (e) => { const k = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (k) { e.preventDefault(); set(value + k * Math.max(1, (max - min) / 100), true); } });
  set(value); return wrap;
}
let barApply = null; // { label, ok, cancel } while a tool waits for Apply
function buildBar() {
  const body = $('barBody'); body.innerHTML = ''; const t = tool();
  if (barApply) {
    body.append(el('div', { class: 'slider', style: 'font-weight:600' }, barApply.label));
    body.append(el('button', { class: 'barbtn', onclick: () => { const c = barApply.cancel; barApply = null; c(); buildBar(); } }, 'Cancel'));
    body.append(el('button', { class: 'barbtn yes', onclick: () => { const o = barApply.ok; barApply = null; o(); buildBar(); } }, 'Apply'));
    topApply(); return;
  }
  topApply();
  if (t.kind === 'stroke') {
    body.append(slider('Size', settings.size, 1, 500, (v) => v + ' px', (v) => { settings.size = v; edges(); }, null, 3));
    body.append(slider('Opacity', settings.opacity, 1, 100, (v) => v + '%', (v) => { settings.opacity = v; edges(); }));
    body.append(slider('Smoothing', settings.smoothing, 0, 100, (v) => v + '%', (v) => (settings.smoothing = v)));
  } else if (t.kind === 'click' && /bucket|magicWand|magicEraser/.test(t.cmd)) {
    body.append(slider('Tolerance', settings.tolerance, 0, 255, (v) => String(v), (v) => (settings.tolerance = v)));
    body.append(slider('Opacity', settings.opacity, 1, 100, (v) => v + '%', (v) => (settings.opacity = v)));
  } else if (t.kind === 'type') {
    body.append(slider('Text size', settings.textSize, 6, 400, (v) => v + ' pt', (v) => (settings.textSize = v), null, 2));
    body.append(el('div', { class: 'slider', style: 'color:var(--text2);font-size:14px' }, hint(t)));
  } else if (t.kind === 'symmetry') {
    body.append(el('div', { class: 'slider', style: 'font-weight:600' }, 'Mirror every stroke across the middle'));
    body.append(el('button', { class: 'barbtn' + (symmetry ? ' yes' : ''), onclick: () => { symmetry = !symmetry; if (symmetry) run('paint.setSymmetry', { mode: 'vertical', center: [docW / 2, docH / 2] }); else run('paint.symmetryDisable'); buildBar(); draw(); } }, symmetry ? 'Symmetry on' : 'Turn on symmetry'));
  } else {
    body.append(el('div', { class: 'slider', style: 'color:var(--text2);font-size:14px' }, hint(t)));
  }
  if (t.kind !== 'symmetry') colours.forEach((c, i) => {
    const b = el('button', { class: 'swatch' + (i === colourOn ? ' on' : ''), 'aria-label': 'Colour ' + c, 'aria-pressed': String(i === colourOn) }, `<span style="background:${c}"></span>`);
    b.addEventListener('click', () => { if (i === colourOn) { const inp = el('input', { type: 'color', value: c }); inp.addEventListener('input', () => { colours[i] = inp.value; buildBar(); if (tab === 'colour') renderTab(); }); inp.click(); } else { colourOn = i; buildBar(); if (tab === 'colour') renderTab(); } });
    body.append(b);
  });
  edges();
}
function hint(t) {
  return ({ click: 'Tap the picture', drag: 'Drag on the picture', lasso: t.params?.polygonal ? 'Tap the corners, then double-tap to close' : 'Draw round what you want to select', move: 'Drag to move the selected layer', view: 'Drag to move round the picture', zoom: 'Tap to zoom in, Alt and tap to zoom out', rotate: 'Drag to turn the view, double-tap to reset', pick: 'Tap the picture to pick its colour', type: 'Tap where the text goes' })[t.kind] ?? t.name;
}
function topApply() {
  const box = $('topApply'); box.innerHTML = ''; const show = barApply && document.body.classList.contains('no-bar');
  box.hidden = !show; if (!show) return;
  box.append(el('button', { 'aria-label': 'Cancel', onclick: () => { const c = barApply.cancel; barApply = null; c(); buildBar(); } }, svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>')));
  box.append(el('button', { 'aria-label': 'Apply', onclick: () => { const o = barApply.ok; barApply = null; o(); buildBar(); } }, svg('<path d="M20 6 9 17l-5-5"/>')));
}
function edges() {
  const set = (id, p) => { const u = $(id).querySelector('u'); u.style.height = p + '%'; };
  set('edgeSize', Math.pow(settings.size / 500, 1 / 3) * 100); set('edgeOpacity', settings.opacity);
}
for (const [id, key, max] of [['edgeSize', 'size', 500], ['edgeOpacity', 'opacity', 100]]) {
  const e = $(id); const upd = (ev) => { const r = e.getBoundingClientRect(); const f = Math.min(1, Math.max(0, 1 - (ev.clientY - r.top - 20) / (r.height - 40))); settings[key] = Math.max(1, Math.round((key === 'size' ? f * f * f : f) * max)); edges(); };
  e.addEventListener('pointerdown', (ev) => { e.setPointerCapture(ev.pointerId); upd(ev); });
  e.addEventListener('pointermove', (ev) => { if (e.hasPointerCapture(ev.pointerId)) upd(ev); });
}

// ── Right panel ──────────────────────────────────────────────────────────────
function setTab(name) { tab = name; $('tabs').querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name))); renderTab(); }
$('tabs').addEventListener('click', (e) => { const b = e.target.closest('button[data-tab]'); if (b) setTab(b.dataset.tab); });
function renderTab() { const body = $('tabBody'); body.innerHTML = ''; ({ layers: layersTab, colour: colourTab, brushes: brushesTab, adjust: adjustTab })[tab](body); }
const BLENDS = ['Normal', 'Dissolve', 'Darken', 'Multiply', 'Color Burn', 'Linear Burn', 'Darker Color', 'Lighten', 'Screen', 'Color Dodge', 'Linear Dodge', 'Lighter Color', 'Overlay', 'Soft Light', 'Hard Light', 'Vivid Light', 'Linear Light', 'Pin Light', 'Hard Mix', 'Difference', 'Exclusion', 'Subtract', 'Divide', 'Hue', 'Saturation', 'Color', 'Luminosity'];
const BRIT = (s) => s.replace(/Color/g, 'Colour');
function thumb(layer, w = 68, h = 54) {
  const c = el('canvas'); try {
    const b = S.layer_thumbnail(BigInt(layer.id), 96); const dv = new DataView(b.buffer, b.byteOffset); const tw = dv.getUint32(0, true), th = dv.getUint32(4, true);
    if (tw && th) { c.width = tw; c.height = th; c.getContext('2d').putImageData(new ImageData(unpremultiply(new Uint8ClampedArray(b.buffer, b.byteOffset + 8, tw * th * 4)), tw, th), 0, 0); }
  } catch { /* a layer the engine cannot draw alone */ }
  return c;
}
function layersTab(body) {
  if (!info) return; const rows = el('div', { class: 'rows', role: 'listbox', 'aria-label': 'Layers' });
  const active = info.layers.find((l) => l.id === info.activeLayer) ?? info.layers[0];
  for (const l of info.layers) {
    const r = el('div', { class: 'lrow', role: 'option', 'aria-selected': String(l.id === info.activeLayer), tabindex: '0' });
    const th = el('div', { class: 'th' });
    if (l.kind === 'Pixel') th.append(thumb(l)); else th.innerHTML = svg(l.kind === 'Adjustment' ? ICON.adj : l.kind === 'Type' ? ICON.text : l.kind === 'Group' ? ICON.folder : ICON.shape);
    const sub = l.kind === 'Adjustment' ? `Adjustment · ${Math.round(l.opacity * 100)}%` : l.kind === 'Type' ? `Type · ${Math.round(l.opacity * 100)}%` : `${BRIT(l.blend)} · ${Math.round(l.opacity * 100)}%${l.clipped ? ' · clipped' : ''}`;
    const nm = el('div', { class: 'nm' }); nm.innerHTML = `<b></b><small>${sub}</small>`; nm.querySelector('b').textContent = l.name;
    const eye = el('button', { class: 'eye' + (l.visible ? '' : ' off'), 'aria-label': (l.visible ? 'Hide ' : 'Show ') + l.name }, svg(l.visible ? ICON.eye : ICON.eyeOff));
    eye.addEventListener('click', (e) => { e.stopPropagation(); run('layer.setProps', { layer: l.id, visible: !l.visible }); });
    r.append(th, nm, eye); r.addEventListener('click', () => run('layer.select', { layer: l.id }));
    rows.append(r);
  }
  body.append(rows);
  if (!active) return;
  body.append(el('h3', {}, 'Selected layer'));
  const two = el('div', { class: 'two' });
  const blend = el('div', { class: 'field' }, `<small>Blend mode</small><b>${BRIT(active.blend)}</b>${svg(ICON.down)}`);
  const sel = el('select', { 'aria-label': 'Blend mode' }); BLENDS.forEach((b) => sel.append(new Option(BRIT(b), b, false, b === active.blend))); sel.addEventListener('change', () => run('layer.setProps', { layer: active.id, blend: sel.value })); blend.append(sel);
  const fill = el('div', { class: 'field' }, `<small>Fill</small><b>${Math.round(active.fill * 100)}%</b>${svg(ICON.down)}`);
  const fsel = el('select', { 'aria-label': 'Fill' }); [100, 90, 75, 50, 25, 10, 0].forEach((v) => fsel.append(new Option(v + '%', v, false, Math.round(active.fill * 100) === v))); fsel.addEventListener('change', () => run('layer.setProps', { layer: active.id, fill: fsel.value / 100 })); fill.append(fsel);
  two.append(blend, fill); body.append(two);
  const op = slider('Opacity', Math.round(active.opacity * 100), 0, 100, (v) => v + '%', null, (v) => run('layer.setProps', { layer: active.id, opacity: v / 100 })); op.classList.add('pslider'); body.append(op);
  const btns = el('div', { class: 'two' });
  const locks = active.locks ?? {};
  const add = (label, on, fn) => btns.append(el('button', { class: 'btn' + (on ? ' on' : ''), onclick: fn }, label));
  add('Alpha lock', !!locks.transparency, () => run('layer.setProps', { layer: active.id, locks: { transparency: !locks.transparency } }));
  add('Clip below', active.clipped, () => run('layer.setProps', { layer: active.id, clipped: !active.clipped }));
  add('Mask', active.hasMask, () => run(active.hasMask ? 'layer.layerMask.delete' : hasSel ? 'layer.layerMask.revealSelection' : 'layer.layerMask.revealAll'));
  add('Duplicate', false, () => run('layer.duplicate', {}));
  add('Delete', false, () => run('layer.delete', { layer: active.id }));
  btns.append(el('button', { class: 'btn', onclick: () => run('layer.new.layer', {}) }, svg(ICON.plus) + 'Add layer'));
  body.append(btns);
}
// Colour tab (S07Colour): saturation and value square, hue, swatches.
function hexToHsv(hex) { const n = parseInt(hex.slice(1), 16); const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [((h * 60) + 360) % 360, mx ? d / mx : 0, mx]; }
function hsvToHex(h, s, v) { const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return '#' + [f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join(''); }
const SWATCHES = ['#292d37', '#fdf6e6', '#ffc53d', '#f28b3c', '#e0483e', '#c2478f', '#5b62b8', '#2f7fc1', '#2f8f94', '#6aa84f', '#8b5a2b', '#bcbfc8', '#f5764f', '#f0605a', '#45b3b6', '#82c266'];
function colourTab(body) {
  let [h, s, v] = hexToHsv(fg());
  const sv = el('div', { class: 'sv', role: 'slider', 'aria-label': 'Saturation and brightness' }); const svb = el('b'); sv.append(svb);
  const hue = el('div', { class: 'hue', role: 'slider', 'aria-label': 'Hue' }); const hb = el('b'); hue.append(hb);
  const row = el('div', { class: 'hexrow' }); const big = el('div', { class: 'big' }); const inp = el('input', { 'aria-label': 'Hex colour', maxlength: '7' }); row.append(big, inp);
  const paint = () => { const hex = hsvToHex(h, s, v); colours[colourOn] = hex; sv.style.background = hsvToHex(h, 1, 1); svb.style.left = s * 100 + '%'; svb.style.top = (1 - v) * 100 + '%'; svb.style.background = hex; hb.style.left = (h / 360) * 100 + '%'; hb.style.background = hsvToHex(h, 1, 1); big.style.background = hex; if (document.activeElement !== inp) inp.value = hex; };
  const drag = (node, fn) => { node.addEventListener('pointerdown', (e) => { node.setPointerCapture(e.pointerId); fn(e); }); node.addEventListener('pointermove', (e) => { if (node.hasPointerCapture(e.pointerId)) fn(e); }); node.addEventListener('pointerup', () => buildBar()); };
  drag(sv, (e) => { const r = sv.getBoundingClientRect(); s = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); v = 1 - Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)); paint(); });
  drag(hue, (e) => { const r = hue.getBoundingClientRect(); h = Math.min(359.9, Math.max(0, ((e.clientX - r.left) / r.width) * 360)); paint(); });
  inp.addEventListener('change', () => { if (/^#?[0-9a-f]{6}$/i.test(inp.value)) { [h, s, v] = hexToHsv('#' + inp.value.replace('#', '')); paint(); buildBar(); } });
  body.append(sv, hue, row, el('h3', {}, 'Swatches'));
  const sw = el('div', { class: 'sw' }); SWATCHES.forEach((c) => sw.append(el('button', { 'aria-label': c, style: `background:${c}`, onclick: () => { [h, s, v] = hexToHsv(c); paint(); buildBar(); } }))); body.append(sw);
  body.append(el('p', { style: 'margin:0;color:var(--text2);font-size:13px' }, 'Drag a swatch from the bottom bar onto the picture to fill it.'));
  paint();
}
// Brushes tab (S05Brushes): the engine's presets, grouped.
let presets = []; let presetGroup = null;
function brushesTab(body) {
  const groups = [...new Set(presets.map((p) => p.group || 'Brushes'))]; presetGroup ??= groups[0];
  const chips = el('div', { class: 'chips' }); groups.forEach((g) => chips.append(el('button', { class: 'chip' + (g === presetGroup ? ' on' : ''), onclick: () => { presetGroup = g; renderTab(); } }, g.replace(/ Brushes$/, '')))); body.append(chips);
  const list = el('div', { class: 'blist', role: 'listbox', 'aria-label': 'Brushes' });
  presets.filter((p) => (p.group || 'Brushes') === presetGroup).forEach((p) => {
    const r = el('button', { class: 'brow', role: 'option', 'aria-selected': String(settings.brush === p.name) });
    const c = el('canvas', { width: 240, height: 72 }); stroke(c, p); const sp = el('span'); sp.textContent = p.name; r.append(c, sp);
    r.addEventListener('click', () => { settings.brush = p.name; if (p.size) settings.size = Math.round(Math.min(500, p.size)); if (tool().kind !== 'stroke') pickTool(0, 0); buildBar(); renderTab(); });
    list.append(r);
  });
  body.append(list);
  body.append(el('p', { style: 'margin:0;color:var(--text2);font-size:13px' }, 'The same brush works with Brush, Erase and Smudge.'));
}
function stroke(c, p) { const g = c.getContext('2d'); g.strokeStyle = theme() === 'light' ? '#292d37' : '#fdf6e6'; g.lineCap = 'round'; const hard = p.hardness ?? 1; for (let i = 0; i < 60; i++) { const t = i / 59; g.globalAlpha = 0.35 + 0.65 * hard; g.lineWidth = 4 + 10 * Math.sin(t * Math.PI); g.beginPath(); const x = 14 + t * 212, y = 36 + Math.sin(t * 6.3) * 14; g.moveTo(x, y); g.lineTo(x + 4, 36 + Math.sin((t + 0.02) * 6.3) * 14); g.stroke(); } }
// Adjust tab (S12Photo, E63Quick): adjustment layers that stay editable.
const ADJ = [
  ['Light', 'light', [['exposure', 'Exposure', -5, 5, 0.1], ['contrast', 'Contrast', -100, 100, 1], ['highlights', 'Highlights', -100, 100, 1], ['shadows', 'Shadows', -100, 100, 1]]],
  ['Colour', 'vibrance', [['vibrance', 'Vibrance', -100, 100, 1], ['saturation', 'Saturation', -100, 100, 1], ['temperature', 'Temperature', -100, 100, 1], ['tint', 'Tint', -100, 100, 1]]],
  ['Clarity', 'clarityDehaze', [['clarity', 'Clarity', -100, 100, 1], ['dehaze', 'Dehaze', -100, 100, 1]]],
  ['Grain', 'grain', [['amount', 'Amount', 0, 100, 1], ['size', 'Size', 0, 100, 1], ['roughness', 'Roughness', 0, 100, 1]]],
  ['Exposure', 'exposure', [['exposure', 'Exposure', -5, 5, 0.1], ['gamma', 'Gamma', 0.1, 3, 0.01]]],
  ['Brightness', 'brightnessContrast', [['brightness', 'Brightness', -150, 150, 1], ['contrast', 'Contrast', -50, 100, 1]]],
  ['Hue and saturation', 'hueSaturation', [['hue', 'Hue', -180, 180, 1], ['saturation', 'Saturation', -100, 100, 1], ['lightness', 'Lightness', -100, 100, 1]]],
  ['Levels', 'levels', [['inBlack', 'Black', 0, 253, 1], ['gamma', 'Midtones', 0.1, 9.99, 0.01], ['inWhite', 'White', 2, 255, 1]]],
  ['Black & white', 'blackWhite', []], ['Photo filter', 'photoFilter', []], ['Invert', 'invert', []], ['Posterise', 'posterize', [['levels', 'Levels', 2, 32, 1]]],
];
function adjustTab(body) {
  const active = info?.layers.find((l) => l.id === info.activeLayer);
  if (active?.kind === 'Adjustment' && active.adjustment) {
    const spec = ADJ.find((a) => a[1] === active.adjustment.kind);
    const r = el('div', { class: 'lrow', 'aria-selected': 'true' }); r.innerHTML = `<div class="th">${svg(ICON.adj)}</div><div class="nm"><b></b><small>Adjustment layer · stays editable</small></div>`; r.querySelector('b').textContent = active.name; body.append(r);
    for (const [key, label, min, max, step] of spec?.[2] ?? []) {
      const k = 1 / step; const val = active.adjustment.params[key] ?? 0;
      const s = slider(label, val * k, min * k, max * k, (v) => String(+(v / k).toFixed(step < 1 ? 2 : 0)), null, (v) => run('layer.setAdjustment', { layer: active.id, [key]: v / k }));
      s.classList.add('pslider'); body.append(s);
    }
    body.append(el('p', { style: 'margin:0;color:var(--text2);font-size:13px' }, 'Paint on its mask with Brush or Erase to keep the change to one part of the picture.'));
  }
  body.append(el('h3', {}, active?.kind === 'Adjustment' ? 'More adjustments' : 'Add an adjustment'));
  const grid = el('div', { class: 'two' });
  ADJ.forEach(([label, kind, params]) => grid.append(el('button', { class: 'btn', onclick: () => { const p = {}; if (kind === 'grain') p.amount = 25; run('layer.newAdjustmentLayer.' + kind, p); } }, label)));
  body.append(grid);
}

// ── Canvas input: pen, touch, mouse, trackpad ───────────────────────────────
const pointers = new Map(); let gesture = null; let act = null; let spaceDown = false; let poly = null;
function stageCursor() { const k = tool().kind; stage.className = 'stage ' + (k === 'view' || k === 'move' ? 'pan' : 'cross'); }
function strokeParams(t) {
  const p = { ...(t.params ?? {}) };
  if (t.pct) Object.assign(p, { size: settings.size, opacity: settings.opacity, smoothing: settings.smoothing || false });
  else Object.assign(p, { size: settings.size, opacity: settings.opacity / 100, smoothing: settings.smoothing / 100, color: fg() });
  if (settings.brush && !t.pct && t.cmd !== 'paint.backgroundEraser') p.preset = settings.brush;
  if (t.cmd === 'paint.mixerBrush') { delete p.opacity; delete p.smoothing; }
  if (t.cmd === 'paint.backgroundEraser') { delete p.color; delete p.opacity; delete p.smoothing; p.hardness = 0.8; }
  return p;
}
function samples(e) {
  const list = e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]; const r = stage.getBoundingClientRect(); const out = [];
  for (const q of list) { const [x, y] = toDoc(q.clientX - r.left, q.clientY - r.top); const pr = q.pointerType === 'mouse' ? -1 : q.pressure || (q.pointerType === 'touch' ? -1 : 0.5); out.push(x, y, pr, q.tiltX || 0, q.tiltY || 0, q.timeStamp); }
  return new Float64Array(out);
}
function local(e) { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
stage.addEventListener('contextmenu', (e) => e.preventDefault());
stage.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button,.edge')) return;
  closeFloat(); stage.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
  if (e.pointerType === 'pen') penUsed = true;
  const touches = [...pointers.values()].filter((p) => p.type === 'touch');
  if (e.pointerType === 'touch' && (touches.length >= 2 || penUsed)) {
    if (act?.kind === 'stroke' && act.touch && performance.now() - act.t0 < 400) { S.stroke_cancel(); invalidate([2]); act = null; }
    else if (act) endAct(e);
    startGesture(); return;
  }
  if (act) return;
  const [sx, sy] = local(e); const [dx, dy] = toDoc(sx, sy); const t = tool();
  if (spaceDown || e.button === 1 || t.kind === 'view') { userView = true; act = { kind: 'pan', sx, sy, ox: view.ox, oy: view.oy }; stage.classList.add('panning'); return; }
  if (e.altKey && (t.kind === 'stroke' || t.kind === 'click')) { pickColour(dx, dy); return; }
  if (t.kind === 'stroke') {
    try { invalidate(S.stroke_begin(t.cmd, JSON.stringify(strokeParams(t)), samples(e).slice(0, 6))); act = { kind: 'stroke', touch: e.pointerType === 'touch', t0: performance.now() }; }
    catch (err) { toast(plain(err)); }
  } else if (t.kind === 'click') clickTool(t, dx, dy);
  else if (t.kind === 'pick') pickColour(dx, dy);
  else if (t.kind === 'drag') { act = { kind: 'drag', a: [dx, dy] }; overlay = { type: t.shape === 'line' ? 'line' : 'box', pts: [[dx, dy], [dx, dy]], ellipse: !!t.params?.ellipse, crop: t.cmd === 'image.crop' }; }
  else if (t.kind === 'lasso') {
    if (t.params?.polygonal) { poly ??= []; poly.push([dx, dy]); overlay = { type: 'poly', pts: [...poly, [dx, dy]] }; draw(); }
    else { act = { kind: 'lasso' }; overlay = { type: 'lasso', pts: [[dx, dy]] }; }
  } else if (t.kind === 'move') act = { kind: 'move', a: [dx, dy], d: [0, 0] };
  else if (t.kind === 'zoom') zoomAt(sx, sy, e.altKey ? 0.5 : 2);
  else if (t.kind === 'rotate') act = { kind: 'rotate', a0: Math.atan2(sy - view.h / 2, sx - view.w / 2), r0: view.rot, ox: view.ox, oy: view.oy };
  else if (t.kind === 'type') typeAt(dx, dy);
});
stage.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId); if (p) { p.x = e.clientX; p.y = e.clientY; }
  ring(e);
  if (gesture) return moveGesture();
  if (!act) { if (poly && overlay) { const [sx, sy] = local(e); overlay.pts = [...poly, toDoc(sx, sy)]; draw(); } return; }
  const [sx, sy] = local(e); const [dx, dy] = toDoc(sx, sy);
  if (act.kind === 'stroke') { try { invalidate(S.stroke_push(samples(e))); } catch (err) { toast(plain(err)); } }
  else if (act.kind === 'pan') { view.ox = act.ox + sx - act.sx; view.oy = act.oy + sy - act.sy; draw(); }
  else if (act.kind === 'drag') { overlay.pts[1] = [dx, dy]; draw(); }
  else if (act.kind === 'lasso') { overlay.pts.push([dx, dy]); draw(); }
  else if (act.kind === 'move') { act.d = [Math.round(dx - act.a[0]), Math.round(dy - act.a[1])]; const b = info.layers.find((l) => l.id === info.activeLayer)?.bounds; if (b) { overlay = { type: 'box', pts: [[b[0] + act.d[0], b[1] + act.d[1]], [b[2] + act.d[0], b[3] + act.d[1]]] }; draw(); } }
  else if (act.kind === 'rotate') { const a = Math.atan2(sy - view.h / 2, sx - view.w / 2); const [cx, cy] = [view.w / 2, view.h / 2]; const [dcx, dcy] = (() => { view.rot = act.r0; view.ox = act.ox; view.oy = act.oy; return toDoc(cx, cy); })(); view.rot = act.r0 + a - act.a0; const [nx, ny] = toScreen(dcx, dcy); view.ox += cx - nx; view.oy += cy - ny; draw(); }
});
function endAct(e) {
  const a = act; act = null; stage.classList.remove('panning'); if (!a) return; const t = tool();
  if (a.kind === 'stroke') { try { if (e?.type !== 'pointercancel') S.stroke_end(); else S.stroke_cancel(); } catch (err) { toast(plain(err)); } afterChange(); }
  else if (a.kind === 'drag') {
    const [p, q] = overlay.pts; const x = Math.round(Math.min(p[0], q[0])), y = Math.round(Math.min(p[1], q[1])), w = Math.round(Math.abs(q[0] - p[0])), h = Math.round(Math.abs(q[1] - p[1]));
    if (t.cmd === 'paint.gradient') { overlay = null; run(t.cmd, { from: p, to: q, colors: [fg(), colours[(colourOn + 1) % 4]] }); }
    else if (w < 3 || h < 3) { overlay = null; if (t.cmd === 'select.rect') run('select.deselect', {}, true); draw(); }
    else if (t.cmd === 'select.rect') { overlay = null; run(t.cmd, { x, y, width: w, height: h, ...(t.params ?? {}) }); }
    else if (t.cmd === 'shape.create') { overlay = null; run(t.cmd, { ...t.params, rect: [x, y, w, h], fill: fg() }); }
    else if (t.cmd === 'image.crop') { barApply = { label: `Crop to ${w} × ${h}`, ok: () => { overlay = null; run('image.crop', { x, y, width: w, height: h }); }, cancel: () => { overlay = null; draw(); } }; buildBar(); }
  } else if (a.kind === 'lasso') { const pts = overlay.pts.map(([x, y]) => [Math.round(x), Math.round(y)]); overlay = null; if (pts.length > 2) run('select.lasso', { points: pts }); else draw(); }
  else if (a.kind === 'move') { overlay = null; if (a.d[0] || a.d[1]) run('layer.translate', { dx: a.d[0], dy: a.d[1] }); else draw(); }
}
stage.addEventListener('pointerup', (e) => { pointers.delete(e.pointerId); if (gesture) { if (![...pointers.values()].some((p) => p.type === 'touch')) { gestureTap(); gesture = null; } return; } endAct(e); });
stage.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); gesture = null; endAct(e); });
stage.addEventListener('dblclick', () => { if (poly) { const pts = poly.map(([x, y]) => [Math.round(x), Math.round(y)]); poly = null; overlay = null; if (pts.length > 2) run('select.lasso', { points: pts, polygonal: true }); else draw(); } else if (tool().kind === 'rotate') { view.rot = 0; fit(); } });
stage.addEventListener('pointerleave', () => ($('ring').style.display = 'none'));
function ring(e) {
  const r = $('ring'); const t = tool(); if (t.kind !== 'stroke' || e.pointerType === 'touch') { r.style.display = 'none'; return; }
  const [sx, sy] = local(e); const d = Math.max(4, settings.size * view.z); r.style.display = 'block'; r.style.width = r.style.height = d + 'px'; r.style.left = sx + 'px'; r.style.top = sy + 'px';
}
// Two fingers pan and pinch; a quick two-finger tap undoes, three fingers redo, four toggle focus mode.
function startGesture() { userView = true; const ts = [...pointers.values()].filter((p) => p.type === 'touch'); gesture = { start: snapshot(ts), ox: view.ox, oy: view.oy, z: view.z, t0: performance.now(), max: ts.length, moved: false }; }
function snapshot(ts) { const cx = ts.reduce((a, p) => a + p.x, 0) / ts.length, cy = ts.reduce((a, p) => a + p.y, 0) / ts.length; const d = ts.length > 1 ? Math.hypot(ts[0].x - ts[1].x, ts[0].y - ts[1].y) : 0; return { cx, cy, d }; }
function moveGesture() {
  const ts = [...pointers.values()].filter((p) => p.type === 'touch'); if (!ts.length) return; gesture.max = Math.max(gesture.max, ts.length);
  const now = snapshot(ts); const r = stage.getBoundingClientRect(); const k = gesture.start.d && now.d ? now.d / gesture.start.d : 1;
  if (Math.hypot(now.cx - gesture.start.cx, now.cy - gesture.start.cy) > 10 || Math.abs(k - 1) > 0.05) gesture.moved = true;
  const sx = gesture.start.cx - r.left, sy = gesture.start.cy - r.top; view.z = Math.min(64, Math.max(0.02, gesture.z * k));
  view.ox = now.cx - r.left - (sx - gesture.ox) * (view.z / gesture.z); view.oy = now.cy - r.top - (sy - gesture.oy) * (view.z / gesture.z); draw();
}
function gestureTap() { if (gesture.moved || performance.now() - gesture.t0 > 350) return; if (gesture.max === 2) doUndo(); else if (gesture.max === 3) doRedo(); else if (gesture.max === 4) setFocus(!document.body.classList.contains('focus')); }
stage.addEventListener('wheel', (e) => { e.preventDefault(); userView = true; const [sx, sy] = local(e); if (e.ctrlKey || e.metaKey) zoomAt(sx, sy, Math.exp(-e.deltaY * 0.01)); else { view.ox -= e.deltaX; view.oy -= e.deltaY; draw(); } }, { passive: false });

function clickTool(t, x, y) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= docW || y >= docH) return;
  if (t.cmd === 'paint.bucket') run(t.cmd, { x, y, tolerance: settings.tolerance, opacity: settings.opacity, color: fg() });
  else if (t.cmd === 'select.magicWand') run(t.cmd, { x, y, tolerance: settings.tolerance });
  else if (t.cmd === 'paint.magicEraser') run(t.cmd, { x, y, tolerance: settings.tolerance, opacity: settings.opacity });
  else if (t.cmd === 'select.rect') run(t.cmd, t.line === 'row' ? { x: 0, y, width: docW, height: 1, line: 'row' } : { x, y: 0, width: 1, height: docH, line: 'column' });
}
function pickColour(x, y) {
  const c = S.colour_at(Math.round(x), Math.round(y)); if (!c.length) return;
  colours[colourOn] = '#' + [...c].slice(0, 3).map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join(''); buildBar(); if (tab === 'colour') renderTab();
}
function typeAt(x, y) {
  const box = el('div', { class: 'sheet', style: 'left:50%;top:40%;transform:translate(-50%,-50%);padding:14px;min-width:320px' });
  box.innerHTML = '<div class="search" style="position:static;transform:none;box-shadow:none;padding:0;width:auto"><input placeholder="Type your text" aria-label="Text"></div><div class="two" style="margin-top:10px"><button class="btn">Cancel</button><button class="btn on">Add text</button></div>';
  $('work').append(box); const inp = box.querySelector('input'); setTimeout(() => inp.focus(), 50);
  const done = (ok) => { const text = inp.value; box.remove(); if (ok && text.trim()) run('type.create', { x: Math.round(x), y: Math.round(y), text, size: settings.textSize, color: fg() }); };
  const [c, a] = box.querySelectorAll('button'); c.onclick = () => done(false); a.onclick = () => done(true); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
}
// Drag a colour from the bottom bar onto the picture to fill there (S07Colour).
$('barBody').addEventListener('pointerdown', (e) => {
  const sw = e.target.closest('.swatch'); if (!sw) return; const c = sw.querySelector('span').style.background; let moved = false;
  const ghost = el('div', { style: `position:fixed;width:34px;height:34px;border-radius:50%;pointer-events:none;z-index:60;box-shadow:0 4px 14px rgba(0,0,0,.4);background:${c};display:none` }); document.body.append(ghost);
  const mv = (ev) => { if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 12) moved = true; if (moved) { ghost.style.display = 'block'; ghost.style.left = ev.clientX - 17 + 'px'; ghost.style.top = ev.clientY - 17 + 'px'; } };
  const up = (ev) => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); ghost.remove(); if (!moved) return; const r = stage.getBoundingClientRect(); if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) return; const [x, y] = toDoc(ev.clientX - r.left, ev.clientY - r.top); const hex = '#' + c.match(/\d+/g).slice(0, 3).map((n) => (+n).toString(16).padStart(2, '0')).join(''); if (x >= 0 && y >= 0 && x < docW && y < docH) run('paint.bucket', { x: Math.round(x), y: Math.round(y), tolerance: settings.tolerance, color: hex }); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
});

// ── Top bar ──────────────────────────────────────────────────────────────────
function doUndo() { run('edit.undo', {}, true); }
function doRedo() { run('edit.redo', {}, true); }
$('undoBtn').onclick = doUndo; $('redoBtn').onclick = doRedo;
$('focusBtn').onclick = () => setFocus(true); $('focusExit').onclick = () => setFocus(false);
$('timelineBtn').onclick = () => toast('The timeline comes in a later step');
function setFocus(on) { document.body.classList.toggle('focus', on); closeFloat(); setTimeout(resize, 0); }
$('barHandle').onclick = () => { const off = document.body.classList.toggle('no-bar'); $('barHandle').setAttribute('aria-expanded', String(!off)); $('barHandle').innerHTML = `<span>${svg(off ? ICON.up : ICON.down)}</span>`; topApply(); setTimeout(resize, 0); };
$('panelHandle').onclick = () => { const off = document.body.classList.toggle('no-panel'); $('panelHandle').setAttribute('aria-expanded', String(!off)); $('panelHandle').innerHTML = `<span>${svg(off ? ICON.left : ICON.right)}</span>`; setTimeout(resize, 0); };
function sheetAt(anchor, build, alignRight = false) {
  closeFloat(); const box = el('div', { class: 'sheet' }); build(box); document.body.append(box);
  const r = anchor.getBoundingClientRect(); box.style.top = r.bottom + 8 + 'px';
  if (alignRight) box.style.right = innerWidth - r.right + 'px'; else box.style.left = Math.min(r.left, innerWidth - box.offsetWidth - 12) + 'px';
  setTimeout(() => document.addEventListener('pointerdown', outsideSheet, true), 0); return box;
}
function outsideSheet(e) { if (!e.target.closest('.sheet,.search')) closeFloat(); }
const item = (label, fn, extra = '', disabled = false) => { const b = el('button', { class: 'it' }, `<span></span><small>${extra}</small>`); b.querySelector('span').textContent = label; if (disabled) b.disabled = true; b.onclick = () => { closeFloat(); fn(); }; return b; };
$('exportBtn').onclick = () => sheetAt($('exportBtn'), (box) => {
  box.append(item('PNG', () => save('png'), 'Keeps transparency'), item('JPEG', () => save('jpg'), 'Smallest file'), item('PSD', () => save('psd'), 'Keeps layers'), item('WebP', () => save('webp')), item('TIFF', () => save('tif')), el('div', { class: 'sep' }), item('brushFlow file', () => save('pcraft'), 'Everything, to keep working'));
}, true);
async function save(fmt) {
  try {
    const bytes = fmt === 'pcraft' ? S.save_bytes() : S.export_bytes(fmt === 'jpg' ? 'jpg' : fmt, fmt === 'jpg' ? 92 : undefined);
    const name = (info.name || 'Untitled') + '.' + fmt; const type = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', tif: 'image/tiff', psd: 'image/vnd.adobe.photoshop' }[fmt] ?? 'application/octet-stream';
    const blob = new Blob([bytes], { type });
    if (window.showSaveFilePicker && window.top === window) { try { const h = await showSaveFilePicker({ suggestedName: name }); const w = await h.createWritable(); await w.write(blob); await w.close(); toast('Saved ' + name); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = el('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    const warn = fmt === 'pcraft' ? [] : JSON.parse(S.last_warnings() || '[]'); toast(warn.length ? `Saved ${name}. ${warn[0]}` : 'Saved ' + name, warn.length ? 4000 : 2200);
  } catch (e) { toast(plain(e)); }
}
// Gallery button: new picture, open, recent autosave (S00Gallery, E02New).
$('gallery').onclick = () => sheetAt($('gallery'), (box) => {
  box.append(item('New picture', newPicture, '2000 × 1400'), item('New square', () => newPicture(2048, 2048), '2048 × 2048'), item('New phone wallpaper', () => newPicture(1290, 2796), '1290 × 2796'), item('Open a file…', () => $('fileInput').click(), 'PNG, JPEG, PSD and more'));
});
function newPicture(w = 2000, h = 1400) { S.command('file.new', JSON.stringify({ width: w, height: h, background: 'white' })); S.command('layer.new.layer', JSON.stringify({ name: 'Layer 1' })); tiles.clear(); afterChange(); fit(true); }
$('fileInput').onchange = async () => { const f = $('fileInput').files[0]; $('fileInput').value = ''; if (f) openFile(f); };
async function openFile(f) {
  if (f.size > 1.5e9) { toast('That file is too large to open in a browser'); return; }
  toast('Opening ' + f.name + '…', 10000);
  await new Promise((r) => setTimeout(r, 30));
  try { const r = JSON.parse(S.open_bytes(f.name, new Uint8Array(await f.arrayBuffer()))); tiles.clear(); afterChange(); fit(true); toast(r.warnings?.length ? r.warnings[0] : 'Opened ' + f.name); }
  catch (e) { toast('Could not open ' + f.name + ': ' + plain(e), 4000); }
}
stage.addEventListener('dragover', (e) => e.preventDefault());
stage.addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) openFile(f); });
// Menu (E8A to E8I): every engine command that has a menu place.
const MENUS = ['File', 'Edit', 'Image', 'Layer', 'Type', 'Select', 'Filter', 'View', 'Window'];
let commandList = null;
function commandsNow() { commandList = JSON.parse(S.commands()); return commandList; }
const label = (c) => BRIT(c.label.replace(/…$/, ''));
$('menuBtn').onclick = () => { const box = sheetAt($('menuBtn'), () => {}); box.style.width = '420px'; showMenu(box, 'File'); };
function showMenu(box, menu, sub = []) {
  box.innerHTML = ''; const bar = el('div', { class: 'menus' }); MENUS.forEach((m) => bar.append(el('button', { class: 'chip' + (m === menu ? ' on' : ''), onclick: () => showMenu(box, m) }, m))); box.append(bar);
  const list = commandsNow().filter((c) => c.menu[0] === menu && sub.every((s, i) => c.menu[i + 1] === s));
  if (sub.length) box.append(item('‹ ' + sub.join(' › '), () => {}, '', true));
  const seen = new Set();
  for (const c of list) {
    const next = c.menu[sub.length + 1];
    if (next) { if (seen.has(next)) continue; seen.add(next); const b = el('button', { class: 'it' }, `<span>${BRIT(next)}</span><small>›</small>`); b.onclick = () => showMenu(box, menu, [...sub, next]); box.append(b); }
    else box.append(item(label(c), () => runMenu(c), c.params === '{}' ? '' : '…', !c.enabled));
  }
}
function runMenu(c) { const r = run(c.id, {}); if (r !== undefined && c.params !== '{}') toast(label(c) + ' done with its usual settings'); }
// Search (E04Search): every tool and every command.
$('searchBtn').onclick = openSearch;
function openSearch() {
  closeFloat(); const box = el('div', { class: 'search', role: 'dialog', 'aria-label': 'Search' }); box.innerHTML = '<input placeholder="Search every tool and command" aria-label="Search"><div class="res"></div>'; $('app').append(box);
  const inp = box.querySelector('input'), res = box.querySelector('.res'); inp.focus(); let hl = 0, hits = [];
  const all = [...GROUPS.flatMap((g, gi) => g.tools.map((t, ti) => ({ label: t.name, where: g.name + ' tools', fn: () => pickTool(gi, ti) }))), ...commandsNow().filter((c) => c.menu.length).map((c) => ({ label: label(c), where: c.menu.map(BRIT).join(' › '), fn: () => runMenu(c), off: !c.enabled }))];
  const show = () => { const q = inp.value.trim().toLowerCase(); hits = q ? all.filter((h) => h.label.toLowerCase().includes(q)).slice(0, 40) : all.slice(0, 12); res.innerHTML = ''; hits.forEach((h, i) => { const b = item(h.label, h.fn, h.where, h.off); if (i === hl) b.classList.add('hl'); res.append(b); }); };
  inp.addEventListener('input', () => { hl = 0; show(); });
  inp.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { hl = Math.min(hits.length - 1, hl + 1); show(); } else if (e.key === 'ArrowUp') { hl = Math.max(0, hl - 1); show(); } else if (e.key === 'Enter' && hits[hl]) { closeFloat(); hits[hl].fn(); } else if (e.key === 'Escape') closeFloat(); });
  setTimeout(() => document.addEventListener('pointerdown', outsideSheet, true), 0); show();
}

// ── Keyboard ─────────────────────────────────────────────────────────────────
const KEYS = { b: [0, 0], n: [0, 1], e: [2, 0], g: [3, 0], i: [3, 3], l: [4, 0], w: [4, 5], m: [4, 7], v: [5, 0], h: [5, 3], r: [5, 4], z: [5, 5], c: [6, 0], j: [7, 0], u: [8, 0], t: [9, 0] };
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input,select,textarea')) return; const mod = e.ctrlKey || e.metaKey; const k = e.key.toLowerCase();
  if (k === ' ') { spaceDown = true; stage.classList.add('pan'); e.preventDefault(); return; }
  if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); return; }
  if (mod && k === 'y') { e.preventDefault(); doRedo(); return; }
  if (mod && k === 'k') { e.preventDefault(); openSearch(); return; }
  if (mod && k === 's') { e.preventDefault(); save('pcraft'); return; }
  if (mod && k === 'o') { e.preventDefault(); $('fileInput').click(); return; }
  if (mod && k === 'a') { e.preventDefault(); run('select.all'); return; }
  if (mod && k === 'd') { e.preventDefault(); run('select.deselect'); return; }
  if (mod && k === '0') { e.preventDefault(); fit(true); return; }
  if (mod && (k === '=' || k === '+')) { e.preventDefault(); zoomAt(view.w / 2, view.h / 2, 1.25); return; }
  if (mod && k === '-') { e.preventDefault(); zoomAt(view.w / 2, view.h / 2, 0.8); return; }
  if (mod && ['x', 'c', 'v'].includes(k)) { e.preventDefault(); run({ x: 'edit.cut', c: 'edit.copy', v: 'edit.paste' }[k]); return; }
  if (mod) return;
  if (k === '[' || k === ']') { settings.size = Math.max(1, Math.min(500, Math.round(settings.size * (k === ']' ? 1.15 : 1 / 1.15)))); buildBar(); return; }
  if (k === 'x') return runAction({ run: 'swap' });
  if (k === 'escape') { closeFloat(); poly = null; overlay = null; if (barApply) { const c = barApply.cancel; barApply = null; c(); buildBar(); } draw(); return; }
  if (k === 'enter' && barApply) { const o = barApply.ok; barApply = null; o(); buildBar(); return; }
  if (k === 'tab') { e.preventDefault(); setFocus(!document.body.classList.contains('focus')); return; }
  if ((k === 'delete' || k === 'backspace') && hasSel) { run('edit.clear'); return; }
  if (KEYS[k]) pickTool(...KEYS[k]);
});
addEventListener('keyup', (e) => { if (e.key === ' ') { spaceDown = false; stageCursor(); } });

// ── Autosave to browser storage, with recovery (brief section 4, step 2) ────
let saveTimer = 0; let lastSaved = -1;
function db() { return new Promise((ok, no) => { const r = indexedDB.open('brushflow-editor', 1); r.onupgradeneeded = () => r.result.createObjectStore('work'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
function autosaveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(autosave, 2500); }
async function autosave() {
  if (!info || info.revision === lastSaved || act) return;
  try { const bytes = S.save_bytes(); const d = await db(); const tx = d.transaction('work', 'readwrite'); tx.objectStore('work').put({ name: info.name, bytes, at: Date.now() }, 'last'); lastSaved = info.revision; }
  catch { /* storage full or blocked: work carries on */ }
}
async function recover() {
  try {
    const d = await db(); const rec = await new Promise((ok) => { const g = d.transaction('work').objectStore('work').get('last'); g.onsuccess = () => ok(g.result); g.onerror = () => ok(null); });
    if (!rec?.bytes) return false; S.open_bytes((rec.name || 'Untitled') + '.pcraft', rec.bytes); return true;
  } catch { return false; }
}
addEventListener('visibilitychange', () => { if (document.hidden) autosave(); });
addEventListener('message', (e) => { if (e.origin === location.origin && (e.data?.type === 'theme' || e.data?.type === 'cf-theme')) { document.documentElement.dataset.theme = e.data.theme === 'light' ? 'light' : 'dark'; checkerPat = null; buildTools(); buildBar(); renderTab(); draw(); } });

start();
