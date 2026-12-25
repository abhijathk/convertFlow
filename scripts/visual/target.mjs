// Phone screenshots of a Flow app's web build (see docs/flow-app-standards.md, Visual tests).
// Needs Playwright: npx -y -p playwright node scripts/visual/<script>.mjs ... (or set CHROME_PATH to a Chrome or Chromium).
// Full-length screenshots of chosen screens: node target.mjs <cat> <distDir> <outDir> <theme> "Tool name|Screen name|file" ...
import { chromium as pw } from 'playwright-core';
import http from 'node:http';
import { readFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
const [cat, dist, out, theme, ...targets] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.wasm': 'application/wasm' };
const srv = http.createServer((q, r) => { let f = join(dist, decodeURIComponent(q.url.split('?')[0])); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html'); if (!existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)); }).listen(0);
const b = await pw.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true });
for (const t of targets) {
  const [tool, screen, file] = t.split('|');
  const ctx = await b.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: theme });
  await ctx.addInitScript(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [`cf:flavor-${cat}:theme`, theme]);
  const p = await ctx.newPage(); p.setDefaultTimeout(15000);
  try {
    await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForSelector('.content h2'); await p.waitForTimeout(1200);
    await p.locator('nav button[aria-label="Tools"], button[aria-label="Tools"]').last().click(); await p.waitForTimeout(600);
    await p.locator('.content .card button.list').filter({ hasText: tool }).first().click(); await p.waitForTimeout(1500);
    if (screen) { await p.locator('.content .card button.list').filter({ hasText: new RegExp('^' + screen.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).first().click(); await p.waitForTimeout(2500); }
    // grow the window to the screen's full length, since the app scrolls inside its own box
    const h = await p.evaluate(() => Math.ceil((document.querySelector('.content')?.scrollHeight ?? 800) + 140));
    await p.setViewportSize({ width: 360, height: Math.min(h, 7000) }); await p.waitForTimeout(800);
    await p.screenshot({ path: join(out, file + '.png') }); console.log('ok', file, h);
  } catch (e) { console.log('fail', file, String(e).slice(0, 160)); }
  await ctx.close();
}
await b.close(); srv.close();
