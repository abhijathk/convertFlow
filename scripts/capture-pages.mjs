// Captures every screen of a section app's web build at phone size and makes one gallery page.
// usage:
//   node scripts/build-flavor.mjs business            # builds dist-flavor/business
//   npm i -D playwright && npx playwright install chromium   # once
//   node scripts/capture-pages.mjs business           # → store-assets/business/pages/ (PNGs + index.html)
// Screens: Home, Tools, Saved, History, Settings, each tool's list, and every converter or calculator
// with its default values, in light mode at 412 × 915 (a Pixel-size phone, 2.625× scale).
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { chromium } from 'playwright';

const flavor = process.argv[2];
if (!flavor) { console.error('usage: capture-pages.mjs <flavor>'); process.exit(1); }
const root = join('dist-flavor', flavor), out = join('store-assets', flavor, 'pages');
if (!existsSync(join(root, 'index.html'))) { console.error(`build it first: node scripts/build-flavor.mjs ${flavor}`); process.exit(1); }
mkdirSync(out, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.webp': 'image/webp' };
const server = createServer((req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  let f = join(root, p);
  if (!f.startsWith(root) || !existsSync(f) || statSync(f).isDirectory()) f = join(root, 'index.html');
  res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f));
}).listen(0);
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true, colorScheme: 'light' });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
await page.goto(url); await page.waitForSelector('.shell'); await page.waitForTimeout(1500);

const shots = [];   // { group, title, file }
let n = 0;
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
async function shot(group, title) {
  const file = `${String(++n).padStart(3, '0')}-${slug(title)}.png`;
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(out, file), fullPage: false });
  shots.push({ group, title, file });
}
const nav = label => page.click(`[aria-label="${label}"]`);
const rows = () => page.$$eval('.content .card button.list', bs => bs.map(b => b.querySelector('strong')?.textContent?.trim() ?? ''));
const exact = t => new RegExp(`^${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
const openRow = name => page.locator('.content .card button.list', { has: page.locator('strong', { hasText: exact(name) }) }).first().click();

for (const tab of ['Home', 'Tools', 'Saved', 'History', 'Settings']) { await nav(tab); await shot('App', tab); }

await nav('Tools'); const tools = await rows();
for (const tool of tools) {
  await nav('Tools'); await openRow(tool); await page.waitForTimeout(800);
  await shot(tool, tool);
  if (await page.$('.custom')) continue;              // a tool with its own screen (invoice generator)
  const items = await rows();
  for (const item of items) {
    await nav('Tools'); await openRow(tool); await page.waitForTimeout(400); await openRow(item); await page.waitForTimeout(900);
    await shot(tool, item);
  }
}
await browser.close(); server.close();

const groups = [...new Set(shots.map(s => s.group))];
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
writeFileSync(join(out, 'index.html'), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${flavor}Flow screens</title>
<style>body{margin:0;font:15px/1.5 system-ui,sans-serif;background:#f8f4ea;color:#292d37}h1,h2{margin:24px 16px 8px}nav{display:flex;gap:8px;overflow-x:auto;padding:0 16px 8px}nav a{white-space:nowrap;background:#fff;border-radius:20px;padding:6px 12px;color:inherit;text-decoration:none}
.g{display:flex;gap:14px;overflow-x:auto;padding:8px 16px 20px;scroll-snap-type:x mandatory}figure{margin:0;flex:none;width:min(240px,62vw);scroll-snap-align:start}img{width:100%;border-radius:18px;box-shadow:0 4px 18px #0002}figcaption{font-size:13px;margin-top:6px}</style>
<h1>${flavor}Flow: ${shots.length} screens</h1><nav>${groups.map((g, i) => `<a href="#g${i}">${esc(g)}</a>`).join('')}</nav>
${groups.map((g, i) => `<h2 id="g${i}">${esc(g)}</h2><div class="g">${shots.filter(s => s.group === g).map(s => `<figure><img loading="lazy" src="${s.file}" alt="${esc(s.title)}"><figcaption>${esc(s.title)}</figcaption></figure>`).join('')}</div>`).join('\n')}`);
console.log(`${shots.length} screens → ${out}/index.html`);
if (errors.length) { console.log('page errors:\n' + errors.join('\n')); process.exitCode = 1; }
