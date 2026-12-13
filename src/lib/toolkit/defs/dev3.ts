// Developer extras: JSON → types in many languages, HAR viewer & redactor, CSP / security-header checker, .env compare.
// Logic lives in codegen-core.ts.
import { dev, sel, txt, chk, ToolError } from '../define';
import type { ToolDef } from '../types';
import { combine, member } from '../combine';
import { escapeHtml } from '../text-core';
import * as C from '../codegen-core';

const V = 'developer' as const;
const parse = (s: string): unknown => { try { return JSON.parse(s); } catch (e) { throw new ToolError(`That is not valid JSON: ${(e as Error).message}`); } };
const table = (head: string[], rows: (string | number)[][]) => `<table><thead><tr>${head.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${escapeHtml(String(c))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const kb = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(2)} MB` : `${(n / 1024).toFixed(1)} KB`);
const ICON: Record<C.Finding['level'], string> = { high: '✗ High', medium: '! Medium', low: '· Low', ok: '✓ OK' };
const findingsOut = (f: C.Finding[]) => ({ text: f.map(x => `${ICON[x.level].padEnd(9)} ${x.text}`).join('\n'), html: table(['', 'Finding'], f.map(x => [ICON[x.level], x.text])), stats: [['High', String(f.filter(x => x.level === 'high').length)], ['Medium', String(f.filter(x => x.level === 'medium').length)], ['Low', String(f.filter(x => x.level === 'low').length)]] as [string, string][] });

// ── JSON → types ─────────────────────────────────────────────────────────
const LANGS: [C.Target, string, string][] = [['ts', 'TypeScript interfaces', 'types.ts'], ['zod', 'Zod schema (TypeScript)', 'schema.ts'], ['go', 'Go structs', 'types.go'], ['rust', 'Rust structs (serde)', 'types.rs'], ['python', 'Python (Pydantic)', 'models.py'], ['kotlin', 'Kotlin data classes', 'Models.kt'], ['swift', 'Swift Codable structs', 'Models.swift'], ['java', 'Java records (Jackson)', 'Models.java'], ['csharp', 'C# records', 'Models.cs'], ['prisma', 'Prisma models', 'schema.prisma'], ['sql', 'SQL CREATE TABLE', 'schema.sql'], ['jsonschema', 'JSON Schema', 'schema.json']];
export const jsonToTypes: ToolDef = dev(V, {
  id: 'json-to-typescript', name: 'JSON to Types: TypeScript, Zod, Go, Rust, Python & more', icon: 'code', live: true,
  description: 'Turn a JSON sample into TypeScript, Zod, Go, Rust, Python (Pydantic), Kotlin, Swift, Java, C#, Prisma, SQL or JSON Schema. Arrays are merged, so optional and nullable fields are detected.',
  keywords: ['json to zod', 'json to go', 'json to rust', 'json to prisma', 'quicktype', 'pydantic', 'codable', 'json to kotlin', 'json to c#', 'json to sql'],
  example: '{"id":1,"name":"Ada","email":"ada@example.com","created_at":"2026-01-05T10:00:00Z","tags":["admin"],"orders":[{"sku":"A-1","qty":2,"price":9.5},{"sku":"B-2","qty":1,"price":12,"note":null}]}',
  options: [sel('lang', 'Language', LANGS.map(([v, l]): [string, string] => [v, l]), 'ts'), txt('name', 'Root type name', 'Root')],
  run: (s, o) => { if (!s.trim()) return ''; const lang = String(o.lang) as C.Target, code = C.generate(parse(s), lang, String(o.name || 'Root').replace(/\W/g, '') || 'Root'); return { text: code, files: [{ name: LANGS.find(l => l[0] === lang)![2], blob: new Blob([code], { type: 'text/plain' }) }] }; },
});

// ── HAR ──────────────────────────────────────────────────────────────────
const harView = dev(V, { id: 'x', name: 'HAR viewer', icon: 'table', description: '', placeholder: 'Paste or drop a .har file (DevTools → Network → Export HAR)',
  run: s => { if (!s.trim()) return ''; const r = C.harSummary(C.parseHar(s));
    const text = r.rows.map(x => `${x.method.padEnd(6)} ${String(x.status).padEnd(4)} ${String(x.time).padStart(6)} ms ${kb(x.size).padStart(10)}  ${x.host}${x.path}`).join('\n');
    return { text, stats: [['Requests', String(r.total)], ['Transferred', kb(r.bytes)], ['Errors (4xx/5xx/failed)', String(r.errors)], ['Hosts', String(r.hosts.length)], ['Slowest', r.slowest[0] ? `${r.slowest[0].time} ms` : '—']],
      html: `<h4>Requests</h4>${table(['Method', 'Status', 'Type', 'Size', 'Time', 'URL'], r.rows.slice(0, 500).map(x => [x.method, x.status || 'failed', x.type, kb(x.size), `${x.time} ms`, `${x.host}${x.path}`]))}<h4>Requests per host</h4>${table(['Host', 'Requests'], r.hosts)}` }; } });
const harRedact = dev(V, { id: 'x', name: 'HAR redactor', icon: 'shield', description: '', placeholder: 'Paste or drop a .har file to remove credentials before sharing it',
  options: [chk('bodies', 'Redact tokens and passwords in request bodies', true), chk('responses', 'Remove all response bodies', false)],
  run: (s, o) => { if (!s.trim()) return ''; C.parseHar(s); const r = C.redactHar(s, { bodies: !!o.bodies, responses: !!o.responses }); return { text: r.har, stats: [['Values redacted', String(r.count)]], files: [{ name: 'redacted.har', blob: new Blob([r.har], { type: 'application/json' }) }] }; } });
export const harTool = combine({ id: 'har-analyzer', name: 'HAR Viewer & Redactor', icon: 'table', category: 'developer', audience: 'dev', modeLabel: 'Tool',
  description: 'Open a browser HAR (network log) to see every request, status, size and timing — or strip cookies, auth headers and tokens so it is safe to share with support.',
  keywords: ['har', 'http archive', 'network log', 'sanitize har', 'redact cookies', 'devtools export'] },
  [member('view', 'View requests', harView), member('redact', 'Redact secrets for sharing', harRedact)]);

// ── CSP & headers ────────────────────────────────────────────────────────
const cspCheck = dev(V, { id: 'x', name: 'CSP', icon: 'shield', description: '', live: true, example: "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.example.com; img-src *",
  run: s => { if (!s.trim()) return ''; const r = C.checkCsp(s); const out = findingsOut(r.findings); return { ...out, html: `${out.html}<h4>Directives</h4>${table(['Directive', 'Sources'], Object.entries(r.directives).map(([k, v]) => [k, v.join(' ') || '(none)']))}` }; } });
const headerCheck = dev(V, { id: 'x', name: 'Headers', icon: 'shield', description: '', live: true, example: 'HTTP/2 200\ncontent-type: text/html\nserver: nginx/1.18.0\nx-powered-by: PHP/8.1.2\nset-cookie: sid=abc123; Path=/\nx-frame-options: DENY',
  run: s => (s.trim() ? findingsOut(C.checkHeaders(s)) : '') });
const cspStarter = dev(V, { id: 'x', name: 'Starter', icon: 'shield', description: '', input: 'none', options: [chk('google', 'Allow Google Fonts', false), chk('analytics', 'Allow Google Analytics', false), chk('inlineStyle', "Allow inline styles ('unsafe-inline')", false), chk('report', 'Report-only (test without blocking)', false)],
  run: (_s, o) => { let p = C.STARTER_CSP; if (o.google) p = p.replace("style-src 'self'", "style-src 'self' https://fonts.googleapis.com").replace("font-src 'self'", "font-src 'self' https://fonts.gstatic.com"); if (o.analytics) p = p.replace("script-src 'self'", "script-src 'self' https://www.googletagmanager.com").replace("connect-src 'self'", "connect-src 'self' https://*.google-analytics.com"); if (o.inlineStyle) p = p.replace(/style-src 'self'/, "style-src 'self' 'unsafe-inline'"); const h = `Content-Security-Policy${o.report ? '-Report-Only' : ''}: ${p}`; return { text: `${h}\n\n# Netlify / Cloudflare Pages _headers\n/*\n  ${h}\n\n# nginx\nadd_header Content-Security-Policy${o.report ? '-Report-Only' : ''} "${p}" always;\n\n# HTML meta tag (no frame-ancestors or report-only support)\n<meta http-equiv="Content-Security-Policy" content="${p.replace(/; frame-ancestors 'none'/, '')}">` }; } });
export const cspTool = combine({ id: 'csp-header-checker', name: 'CSP & Security Header Checker', icon: 'shield', category: 'developer', audience: 'dev', modeLabel: 'Check',
  description: 'Score a Content-Security-Policy for unsafe-inline, wildcards and missing directives, audit pasted response headers (HSTS, cookies, framing), or build a starter policy.',
  keywords: ['content security policy', 'csp evaluator', 'security headers', 'hsts', 'x-frame-options', 'cookie flags', 'securityheaders'] },
  [member('csp', 'Evaluate a CSP', cspCheck), member('headers', 'Audit response headers', headerCheck), member('starter', 'Build a starter CSP', cspStarter)]);

// ── .env ─────────────────────────────────────────────────────────────────
const envCompare = dev(V, { id: 'x', name: 'Compare', icon: 'diff', description: '', input: 'two', live: true, inputLabel: '.env (e.g. local)', input2Label: '.env (e.g. production or .env.example)',
  example: 'DATABASE_URL=postgres://localhost/app\nAPI_KEY=dev-123\nDEBUG=true\nPORT=3000', example2: 'DATABASE_URL=postgres://db.internal/app\nAPI_KEY=live-9f8e7d\nPORT=3000\nSENTRY_DSN=https://x@sentry.io/1',
  options: [chk('show', 'Show secret values (otherwise masked)', false)],
  run: (a, o, b = '') => { const d = C.envDiff(a, b), v = (k: string, x?: string) => (x === undefined ? '' : o.show ? x : C.mask(k, x));
    const lines = [...d.onlyA.map(k => `- ${k}  (only in first)`), ...d.onlyB.map(k => `+ ${k}  (only in second)`), ...d.changed.map(k => `~ ${k}: ${v(k, d.a.get(k))} → ${v(k, d.b.get(k))}`)];
    return { text: lines.join('\n') || 'Both files have the same keys and values.', stats: [['Only in first', String(d.onlyA.length)], ['Only in second', String(d.onlyB.length)], ['Different values', String(d.changed.length)], ['Identical', String(d.same.length)]],
      html: table(['Key', 'First', 'Second', ''], [...new Set([...d.a.keys(), ...d.b.keys()])].sort().map(k => [k, v(k, d.a.get(k)) || '—', v(k, d.b.get(k)) || '—', d.onlyA.includes(k) ? 'missing in second' : d.onlyB.includes(k) ? 'missing in first' : d.changed.includes(k) ? 'different' : 'same'])) }; } });
const envEx = dev(V, { id: 'x', name: 'Example', icon: 'file', description: '', live: true, example: 'DATABASE_URL=postgres://user:pw@localhost/app\nSTRIPE_SECRET_KEY=sk_test_123\nNODE_ENV=development\nPORT=3000',
  run: s => { if (!s.trim()) return ''; const t = C.envExample(s); return { text: t, files: [{ name: '.env.example', blob: new Blob([t], { type: 'text/plain' }) }] }; } });
export const envTool = combine({ id: 'env-compare', name: '.env Compare & Example Generator', icon: 'diff', category: 'developer', audience: 'dev', modeLabel: 'Tool',
  description: 'Compare two .env files to find missing keys and changed values (secrets masked), or make a safe .env.example with the secrets blanked.',
  keywords: ['dotenv', 'env diff', 'environment variables', '.env.example', 'missing env vars'] },
  [member('diff', 'Compare two .env files', envCompare), member('example', 'Make .env.example', envEx)]);

// ── Fonts ────────────────────────────────────────────────────────────────
const human = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(2)} MB` : `${(n / 1024).toFixed(1)} KB`);
export const fontConverter: ToolDef = dev(V, {
  id: 'font-converter', name: 'Font Converter: TTF, OTF, WOFF & WOFF2', icon: 'case', input: 'files', multiple: true, accept: '.ttf,.otf,.woff,.woff2',
  description: 'Convert fonts between TTF/OTF and the web formats WOFF2 and WOFF (and back), see the family, weight, glyph count and licence, and get a ready @font-face rule.',
  keywords: ['ttf to woff2', 'woff2 to ttf', 'otf to woff', 'webfont generator', 'font-face', 'font squirrel'],
  options: [sel('to', 'Convert to', [['web', 'WOFF2 + WOFF (for websites)'], ['woff2', 'WOFF2 only'], ['woff', 'WOFF only'], ['sfnt', 'TTF / OTF (desktop install)']], 'web')],
  run: () => '',
  runFiles: async (files, o) => {
    const F = await import('../font-core'), out: { name: string; blob: Blob }[] = [], css: string[] = [], info: string[] = []; let before = 0;
    for (const f of files) {
      const b = new Uint8Array(await f.arrayBuffer()), kind = F.sniffFont(b), stem = f.name.replace(/\.[^.]+$/, ''); before += f.size;
      if (!kind) throw new ToolError(`${f.name} is not a TTF, OTF, WOFF or WOFF2 font.`);
      if (kind === 'ttc') throw new ToolError(`${f.name} is a font collection (TTC). Extract a single font first.`);
      let sfnt: Uint8Array;
      try { sfnt = kind === 'woff' ? await F.woffToSfnt(b) : kind === 'woff2' ? await (await import('../woff2')).woff2Decompress(b) : b; } catch (e) { throw new ToolError(`Could not read ${f.name}: ${(e as Error).message}`); }
      const i = F.fontInfo(sfnt), ext = new DataView(sfnt.buffer, sfnt.byteOffset).getUint32(0) === 0x4f54544f ? 'otf' : 'ttf', made: { url: string; format: string }[] = [];
      const add = (name: string, data: Uint8Array, mime: string) => out.push({ name, blob: new Blob([data as BlobPart], { type: mime }) });
      if ((o.to === 'web' || o.to === 'woff2') && kind !== 'woff2') { add(`${stem}.woff2`, await (await import('../woff2')).woff2Compress(sfnt), 'font/woff2'); made.push({ url: `${stem}.woff2`, format: 'woff2' }); }
      else if (o.to === 'web' || o.to === 'woff2') made.push({ url: f.name, format: 'woff2' });
      if ((o.to === 'web' || o.to === 'woff') && kind !== 'woff') { add(`${stem}.woff`, await F.sfntToWoff(sfnt), 'font/woff'); made.push({ url: `${stem}.woff`, format: 'woff' }); }
      if (o.to === 'sfnt') { if (kind === 'ttf' || kind === 'otf') throw new ToolError(`${f.name} is already ${kind.toUpperCase()}.`); add(`${stem}.${ext}`, sfnt, `font/${ext}`); made.push({ url: `${stem}.${ext}`, format: ext === 'otf' ? 'opentype' : 'truetype' }); }
      css.push(F.fontFaceCss(i, made));
      info.push(`${f.name}: ${i.family} ${i.style} — weight ${i.weight}${i.italic ? ', italic' : ''}, ${i.glyphs.toLocaleString()} glyphs, ${i.unitsPerEm} units/em${i.version ? `, version ${i.version}` : ''}${i.license ? `\n  Licence: ${i.license}` : ''}`);
    }
    if (!out.length) throw new ToolError('Nothing to convert — the files are already in that format.');
    const after = out.reduce((s, x) => s + x.blob.size, 0);
    return { text: `${info.join('\n')}\n\n${css.join('\n\n')}`, files: out, stats: [['Fonts', String(files.length)], ['Input', human(before)], ['Output', human(after)]] };
  },
});
