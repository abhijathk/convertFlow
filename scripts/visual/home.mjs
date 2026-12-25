// Phone screenshots of a Flow app's web build (see docs/flow-app-standards.md, Visual tests).
// Needs Playwright: npx -y -p playwright node scripts/visual/<script>.mjs ... (or set CHROME_PATH to a Chrome or Chromium).
import { chromium as pw } from 'playwright-core'; import http from 'node:http'; import { readFileSync, existsSync, statSync } from 'node:fs'; import { join, extname } from 'node:path';
const [cat, dist, out, theme, w, h] = process.argv.slice(2);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const srv = http.createServer((q, r) => { let f = join(dist, decodeURIComponent(q.url.split('?')[0])); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html'); if (!existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)); }).listen(0);
const b = await pw.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true });
const ctx = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: theme, timezoneId: process.env.TZ_ID || undefined });
// AT=2026-12-25T18:00+10:00 sets the page's clock, to check the greeting at a given time
if (process.env.AT) await ctx.clock?.install?.({ time: new Date(process.env.AT) });
await ctx.addInitScript(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [`cf:flavor-${cat}:theme`, theme]);
const p = await ctx.newPage(); await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForSelector('.content h2'); await p.waitForTimeout(1500);
await p.screenshot({ path: out }); console.log('ok', out); await b.close(); srv.close();
