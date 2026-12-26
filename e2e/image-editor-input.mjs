// Checks the Image Editor's input layer (public/image-editor/input-layer.js) in a real browser:
// in-between points, steady pen pressure, palm rejection and one press per tap.
// Run: node e2e/image-editor-input.mjs   (needs playwright-core and a Chromium; see scripts/test-all-flavors.mjs)
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const layer = readFileSync(process.env.INPUT_LAYER ?? fileURLToPath(new URL('../public/image-editor/input-layer.js', import.meta.url)), 'utf8');
const exe = process.env.CHROMIUM_PATH;
const browser = await chromium.launch(exe ? { executablePath: exe, args: (process.env.CHROMIUM_ARGS ?? '').split(' ').filter(Boolean) } : {});
const page = await browser.newPage({ viewport: { width: 800, height: 600 }, hasTouch: true });
await page.setContent(`<canvas id="photocraft_canvas" width="800" height="600" style="width:800px;height:600px;display:block"></canvas>`);
await page.addScriptTag({ content: layer });
await page.evaluate(() => {
  const c = document.getElementById('photocraft_canvas'); window.got = [];
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup'])
    c.addEventListener(t, e => window.got.push({ t, type: e.pointerType, x: e.clientX, y: e.clientY, p: e.pressure }));
});
const problems = [];
const check = (ok, what) => { if (!ok) problems.push(what); console.log(ok ? 'pass' : 'FAIL', what); };

// 1. A fast stroke: one move that carries 8 in-between points must reach the editor as 8 moves.
const fast = await page.evaluate(() => {
  window.got = []; const c = document.getElementById('photocraft_canvas');
  const pts = Array.from({ length: 8 }, (_, i) => new PointerEvent('pointermove', { clientX: 100 + 40 * Math.cos(i / 2), clientY: 100 + 40 * Math.sin(i / 2), pressure: 0.5, pointerType: 'pen' }));
  c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 2, pointerType: 'pen', buttons: 1, pressure: .5, clientX: 100, clientY: 100 }));
  const mv = new PointerEvent('pointermove', { bubbles: true, cancelable: true, pointerId: 2, pointerType: 'pen', buttons: 1, pressure: .5, clientX: 120, clientY: 120 });
  Object.defineProperty(mv, 'getCoalescedEvents', { value: () => pts });
  c.dispatchEvent(mv);
  return window.got.filter(g => g.t === 'pointermove').length;
});
check(fast === 8, `fast stroke keeps all 8 in-between points (editor got ${fast})`);

// 2. Pressure: a jump from 0.5 to 1.0 is eased, and a stray 0 while pressed keeps the last value.
const pr = await page.evaluate(() => {
  window.got = []; const c = document.getElementById('photocraft_canvas');
  const send = p => { const e = new PointerEvent('pointermove', { bubbles: true, cancelable: true, pointerId: 2, pointerType: 'pen', buttons: 1, pressure: p, clientX: 130, clientY: 130 }); c.dispatchEvent(e); };
  send(1.0); send(0); return window.got.filter(g => g.t === 'pointermove').map(g => +g.p.toFixed(3));
});
check(pr.length === 2 && pr[0] > 0.5 && pr[0] < 1 && pr[1] === pr[0], `pressure is eased and a stray 0 is ignored (got ${pr.join(', ')})`);

// 3. Palm: touches while the pen is down never reach the editor.
const palm = await page.evaluate(() => {
  window.got = []; const c = document.getElementById('photocraft_canvas');
  const tch = new Touch({ identifier: 9, target: c, clientX: 400, clientY: 400 });
  c.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [tch], changedTouches: [tch] }));
  c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', clientX: 400, clientY: 400 }));
  c.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 2, pointerType: 'pen', clientX: 130, clientY: 130 }));
  return window.got.filter(g => g.t.startsWith('touch') || g.type === 'touch').length;
});
check(palm === 0, `a resting palm while drawing leaves no mark (${palm} touch events got through)`);

// 4. A finger alone still works once the pen is put away.
await page.waitForTimeout(500);
const finger = await page.evaluate(() => {
  window.got = []; const c = document.getElementById('photocraft_canvas');
  const tch = new Touch({ identifier: 10, target: c, clientX: 300, clientY: 300 });
  c.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [tch], changedTouches: [tch] }));
  return window.got.filter(g => g.t === 'touchstart').length;
});
check(finger === 1, 'a finger alone still pans and zooms when no pen is in use');

// 5. One tap, one press: a real touch tap gives one pointer press and no extra mouse press.
await page.evaluate(() => { window.got = []; });
await page.touchscreen.tap(200, 200);
await page.waitForTimeout(300);
const tap = await page.evaluate(() => ({ pd: window.got.filter(g => g.t === 'pointerdown').length, md: window.got.filter(g => g.t === 'mousedown').length }));
check(tap.pd === 1 && tap.md === 0, `one tap gives one press (pointer presses ${tap.pd}, extra mouse presses ${tap.md})`);

// 6. A plain mouse still works untouched.
await page.evaluate(() => { window.got = []; });
await page.mouse.move(50, 50); await page.mouse.down(); await page.mouse.move(80, 80, { steps: 4 }); await page.mouse.up();
const mouse = await page.evaluate(() => ({ down: window.got.filter(g => g.t === 'mousedown').length, moves: window.got.filter(g => g.t === 'pointermove').length }));
check(mouse.down === 1 && mouse.moves >= 4, `a mouse drag still reaches the editor (presses ${mouse.down}, moves ${mouse.moves})`);

await browser.close();
if (problems.length) { console.log(`${problems.length} problem(s)`); process.exit(1); } else console.log('all input checks pass');
