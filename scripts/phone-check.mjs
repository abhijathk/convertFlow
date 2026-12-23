// Phone readability check on a real browser: the same three rules as e2e/phone-check.ts, measured with
// real layout. Run it on your Mac before a release; it exits with 1 when any screen fails.
// usage:
//   node scripts/build-flavor.mjs chemistry
//   npm i -D playwright && npx playwright install chromium   # once
//   node scripts/phone-check.mjs chemistry
// Rules, at 360 × 780 (a small Android phone):
//   - no text under 12 px (SVG text measured as drawn);
//   - nothing wider than the screen unless it sits in a view that zooms to fit ([data-zoom]);
//     a data table in its own scroll box is listed as a note;
//   - buttons, links and fields at least 40 px tall.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { chromium } from 'playwright';

const flavor = process.argv[2];
if (!flavor) { console.error('usage: phone-check.mjs <flavor>'); process.exit(1); }
const root = join('dist-flavor', flavor);
if (!existsSync(join(root, 'index.html'))) { console.error(`build it first: node scripts/build-flavor.mjs ${flavor}`); process.exit(1); }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  let f = join(root, p);
  if (!f.startsWith(root) || !existsSync(f) || statSync(f).isDirectory()) f = join(root, 'index.html');
  res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f));
}).listen(0);
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: 'light' });
await page.goto(url); await page.waitForSelector('.shell'); await page.waitForTimeout(1500);

const found = { text: new Map(), wide: new Map(), tap: new Map(), notes: new Map() };
async function check(where) {
  await page.waitForTimeout(500);
  const f = await page.evaluate(({ MIN_TEXT, MIN_TAP }) => {
    const out = { text: [], wide: [], tap: [], notes: [] };
    const W = innerWidth;
    const name = el => { const c = [...el.classList].filter(x => !x.startsWith('svelte-')).slice(0, 2).join('.'); return el.tagName.toLowerCase() + (c ? '.' + c : ''); };
    const shown = el => { const r = el.getBoundingClientRect(); if (!r.width || !r.height) return false; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) return false; } return true; };
    const scroller = el => { for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) { const ox = getComputedStyle(e).overflowX; if ((ox === 'auto' || ox === 'scroll') && e.scrollWidth > e.clientWidth + 1) return e; } return null; };
    for (const el of document.querySelectorAll('.shell *')) {
      if (!shown(el)) continue;
      const tag = el.tagName.toLowerCase();
      if (tag === 'text' || tag === 'tspan') { const px = parseFloat(getComputedStyle(el).fontSize) * (el.getScreenCTM()?.a ?? 1); if (px < MIN_TEXT && el.textContent.trim()) out.text.push(`${name(el.closest('svg').parentElement)} svg text drawn at ${px.toFixed(1)} px`); continue; }
      if (el.closest('svg')) continue;
      const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
      if (own && !el.closest('[data-zoom]')) { const px = parseFloat(getComputedStyle(el).fontSize); if (px < MIN_TEXT - 0.05) out.text.push(`${name(el)} at ${px.toFixed(1)} px`); }
      const r = el.getBoundingClientRect();
      if ((r.right > W + 1 || r.left < -1) && !el.closest('[data-zoom]')) {
        const sc = scroller(el);
        if (!sc) out.wide.push(`${name(el)} reaches ${Math.round(r.left)}..${Math.round(r.right)} px`);
        else if (sc.querySelector('table')) out.notes.push(`${name(sc)} scrolls sideways (${sc.scrollWidth} px)`);
        else out.wide.push(`${name(sc)} scrolls sideways (${sc.scrollWidth} px) with no zoom`);
      }
      if (el.matches('button, a[href], select, input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([type=radio]):not([type=range]), summary, [role=button], [role=tab], [role=gridcell]') && !el.disabled) {
        const t = el.closest('label') ?? el; const h = t.getBoundingClientRect().height;
        if (h < MIN_TAP - 0.5) out.tap.push(`${name(el)} ${Math.round(h)} px tall`);
      }
    }
    if (document.documentElement.scrollWidth > W + 1) out.wide.push(`page is ${document.documentElement.scrollWidth} px wide`);
    return out;
  }, { MIN_TEXT: 12, MIN_TAP: 40 });
  for (const k of Object.keys(found)) for (const line of new Set(f[k])) { const l = found[k].get(line) ?? []; l.push(where); found[k].set(line, l); }
}
const nav = label => page.click(`[aria-label="${label}"]`);
const rows = () => page.$$eval('.content .card button.list', bs => bs.map(b => b.querySelector('strong')?.textContent?.trim() ?? ''));
const exact = t => new RegExp(`^${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
const openRow = name => page.locator('.content .card button.list', { has: page.locator('strong', { hasText: exact(name) }) }).first().click();

for (const tab of ['Home', 'Tools', 'Saved', 'History', 'Settings']) { await nav(tab); await check(tab); }
await nav('Tools'); const tools = await rows();
for (const tool of tools) {
  await nav('Tools'); await openRow(tool); await page.waitForTimeout(1200);
  if (await page.$('.custom')) { await check(tool); continue; }
  for (const item of await rows()) { await nav('Tools'); await openRow(tool); await page.waitForTimeout(400); await openRow(item); await page.waitForTimeout(900); await check(`${tool} › ${item}`); }
}
await browser.close(); server.close();

let fails = 0;
for (const [k, head] of [['text', 'Text too small'], ['wide', 'Wider than the screen'], ['tap', 'Tap target too small'], ['notes', 'Notes']]) {
  if (!found[k].size) continue; if (k !== 'notes') fails += found[k].size;
  console.log(`${head} (${found[k].size}):`);
  for (const [line, where] of found[k]) console.log(`  - ${line} | ${where.slice(0, 3).join('; ')}${where.length > 3 ? ` +${where.length - 3} more` : ''}`);
}
console.log(`${flavor}Flow phone check: ${fails} problem(s)`);
process.exitCode = fails ? 1 : 0;
