// Phone screenshots of a Flow app's web build (see docs/flow-app-standards.md, Visual tests).
// Needs Playwright: npx -y -p playwright node scripts/visual/<script>.mjs ... (or set CHROME_PATH to a Chrome or Chromium).
// Screenshots of a section app's web build at phone sizes, in light and dark, plus layout checks done in the page.
// Usage: node shots.mjs <cat> <distDir> <outDir> [full]
import { chromium as pw } from 'playwright-core';
import http from 'node:http';
import { readFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
const [cat, dist, out, full] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.wasm': 'application/wasm', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.txt': 'text/plain' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); let f = join(dist, p); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html'); if (!existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)); }).listen(0);
const port = srv.address().port, url = `http://127.0.0.1:${port}/`;
const exe = process.env.CHROME_PATH || undefined, args = [];
let b = await pw.launch({ executablePath: exe, args, headless: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const report = [];
// layout checks: something sticking out past the screen's edge (outside boxes that scroll or zoom), text clipped
const CHECK = `(() => { const W = innerWidth, bad = [];
  for (const e of document.querySelectorAll('.content *, nav *')) {
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (e.closest('[data-zoom], [data-table-scroll], .tbl, .scrollx, .chips, .tabs, svg, .pick, .cardimg')) continue;
    const cs = getComputedStyle(e); if (cs.position === 'fixed' || cs.visibility === 'hidden') continue;
    if (r.right > W + 1 || r.left < -1) bad.push('past the edge: ' + (e.className || e.tagName) + ' "' + (e.textContent || '').trim().slice(0, 40) + '" ' + Math.round(r.left) + '–' + Math.round(r.right));
    if (e.children.length === 0 && (e.textContent || '').trim() && e.scrollWidth > e.clientWidth + 2 && cs.overflow !== 'visible' && cs.textOverflow !== 'ellipsis' && !/-webkit-box/.test(cs.display)) bad.push('text cut off: "' + e.textContent.trim().slice(0, 40) + '"');
  }
  return [...new Set(bad)].slice(0, 12); })()`;
async function session(w, h, theme) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: theme });
  await ctx.addInitScript(([k, t]) => { try { localStorage.setItem(k, JSON.stringify(t)); } catch {} }, [`cf:flavor-${cat}:theme`, theme]);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForSelector('.content h2', { timeout: 30000 }); await p.waitForTimeout(1800);
  return { ctx, p, errs };
}
const tab = async (p, l) => { await p.locator(`nav button[aria-label="${l}"], button[aria-label="${l}"]`).last().click(); await p.waitForTimeout(600); };
const shot = async (p, name, where) => { await p.screenshot({ path: join(out, `${name}.png`) }); const bad = await p.evaluate(CHECK); report.push({ name, bad }); };
const themes = (process.env.THEMES || 'light,dark').split(',');
for (const [w, h] of [[360, 800], [412, 915]]) for (const theme of themes) {
  if (!b.isConnected()) b = await pw.launch({ executablePath: exe, args, headless: true });
  log('session', w, theme);
  const { ctx, p, errs } = await session(w, h, theme);
  p.setDefaultTimeout(15000);
  try {
  await shot(p, `${cat}-home-${theme}-${w}x${h}`);
  if (full && w === 360) {
    await p.screenshot({ path: join(out, `${cat}-home-${theme}-${w}-full.png`), fullPage: true });
    for (const t of ['Tools', 'Saved', 'History', 'Settings']) { await tab(p, t); await shot(p, `${cat}-${t.toLowerCase()}-${theme}`); }
    await tab(p, 'Tools');
    const tools = await p.locator('.content .card button.list strong').allTextContents();
    for (const [i, name] of tools.entries()) {
      await tab(p, 'Tools'); await tab(p, 'Tools');
      await p.locator('.content .card button.list').filter({ hasText: name }).first().click(); await p.waitForTimeout(1500);
      const slug = `${cat}-t${String(i + 1).padStart(2, '0')}-${theme}`; log(slug, name);
      await shot(p, slug);
      const rows = p.locator('.content .card button.list');
      if (await rows.count() && !(await p.locator('.custom').count())) { await rows.first().click(); await p.waitForTimeout(1600); await p.screenshot({ path: join(out, `${slug}-screen.png`), fullPage: true }); report.push({ name: slug + '-screen', bad: await p.evaluate(CHECK) }); }
      else await p.screenshot({ path: join(out, `${slug}-full.png`), fullPage: true });
    }
  }
  } catch (e) { report.push({ name: `${cat}-${theme}-${w} stopped`, bad: [String(e).slice(0, 200)] }); }
  if (errs.length) report.push({ name: `${cat}-${theme}-${w} page errors`, bad: errs.slice(0, 5) });
  await ctx.close().catch(() => {});
}
await b.close(); srv.close();
for (const r of report) if (r.bad.length) console.log(`! ${r.name}:\n   ${r.bad.join('\n   ')}`);
console.log(`done ${cat}: ${report.length} checks, ${report.filter(r => r.bad.length).length} with findings`);
