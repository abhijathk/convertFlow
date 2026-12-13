// JSON → types in many languages from one inferred shape, plus HAR analysis/redaction, CSP & security-header
// checks and .env comparison. Pure functions — unit-tested.

// ══ Shape inference ════════════════════════════════════════════════════════
export type Shape =
  | { k: 'null' } | { k: 'bool' } | { k: 'int' } | { k: 'float' } | { k: 'string'; date?: boolean; email?: boolean; uuid?: boolean }
  | { k: 'array'; of: Shape } | { k: 'object'; name: string; fields: { key: string; shape: Shape; optional: boolean; nullable: boolean }[] } | { k: 'any' };
const pascal = (s: string) => (s.replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : '')).replace(/^./, c => c.toUpperCase()) || 'Item').replace(/^(\d)/, 'N$1');
const singular = (s: string) => s.replace(/ies$/, 'y').replace(/([^s])s$/, '$1');
const ISO = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
function infer(v: unknown, name: string): Shape {
  if (v === null || v === undefined) return { k: 'null' };
  if (typeof v === 'boolean') return { k: 'bool' };
  if (typeof v === 'number') return Number.isInteger(v) ? { k: 'int' } : { k: 'float' };
  if (typeof v === 'string') return { k: 'string', date: ISO.test(v), email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), uuid: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) };
  if (Array.isArray(v)) return { k: 'array', of: v.length ? v.map(x => infer(x, singular(name))).reduce((a, b) => merge(a, b)) : { k: 'any' } };
  return { k: 'object', name: pascal(name), fields: Object.entries(v as object).map(([key, x]) => { const s = infer(x, key); return { key, shape: s, optional: false, nullable: s.k === 'null' }; }) };
}
function merge(a: Shape, b: Shape): Shape {
  if (a.k === 'any') return b; if (b.k === 'any') return a;
  if (a.k === 'null') return b.k === 'null' ? a : markNull(b); if (b.k === 'null') return markNull(a);
  if (a.k === 'int' && b.k === 'float') return b; if (a.k === 'float' && b.k === 'int') return a;
  if (a.k === 'string' && b.k === 'string') return { k: 'string', date: a.date && b.date, email: a.email && b.email, uuid: a.uuid && b.uuid };
  if (a.k === 'array' && b.k === 'array') return { k: 'array', of: merge(a.of, b.of) };
  if (a.k === 'object' && b.k === 'object') {
    const keys = [...new Set([...a.fields.map(f => f.key), ...b.fields.map(f => f.key)])];
    return { k: 'object', name: a.name, fields: keys.map(key => { const fa = a.fields.find(f => f.key === key), fb = b.fields.find(f => f.key === key); if (fa && fb) { const s = merge(fa.shape, fb.shape); return { key, shape: s, optional: fa.optional || fb.optional, nullable: fa.nullable || fb.nullable || fa.shape.k === 'null' || fb.shape.k === 'null' }; } const f = (fa ?? fb)!; return { ...f, optional: true }; }) };
  }
  return a.k === b.k ? a : { k: 'any' };
}
const NULLS = new WeakSet<object>();
function markNull(s: Shape): Shape { const c = { ...s } as Shape; NULLS.add(c); return c; }
export const isNullable = (s: Shape) => NULLS.has(s);
export function inferShape(v: unknown, rootName = 'Root'): Shape { return infer(v, rootName); }
/** All object shapes, children first, de-duplicated by name. */
function objects(s: Shape, out: Map<string, Extract<Shape, { k: 'object' }>> = new Map()): Extract<Shape, { k: 'object' }>[] {
  const walk = (x: Shape) => { if (x.k === 'array') walk(x.of); if (x.k === 'object') { for (const f of x.fields) walk(f.shape); let n = x.name, i = 2; while (out.has(n) && JSON.stringify(out.get(n)!.fields.map(f => f.key)) !== JSON.stringify(x.fields.map(f => f.key))) n = `${x.name}${i++}`; x.name = n; if (!out.has(n)) out.set(n, x); } };
  walk(s); return [...out.values()];
}
const camel = (s: string) => { const p = pascal(s); return p[0].toLowerCase() + p.slice(1); };
const snake = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^A-Za-z0-9]+/g, '_').toLowerCase().replace(/^(\d)/, '_$1');
const ident = (s: string) => /^[A-Za-z_$][\w$]*$/.test(s);

export type Target = 'ts' | 'zod' | 'go' | 'rust' | 'python' | 'kotlin' | 'swift' | 'java' | 'csharp' | 'prisma' | 'sql' | 'jsonschema';
export function generate(json: unknown, target: Target, rootName = 'Root'): string {
  let root = inferShape(json, rootName); if (root.k === 'array') { root = root.of.k === 'object' ? root.of : root; }
  const objs = objects(root), nul = (f: { nullable: boolean; shape: Shape }) => f.nullable || isNullable(f.shape);
  const t = (s: Shape, lang: Target): string => {
    const prim: Record<string, Record<string, string>> = {
      ts: { null: 'null', bool: 'boolean', int: 'number', float: 'number', string: 'string', any: 'unknown' }, go: { null: 'interface{}', bool: 'bool', int: 'int64', float: 'float64', string: 'string', any: 'interface{}' },
      rust: { null: 'Option<serde_json::Value>', bool: 'bool', int: 'i64', float: 'f64', string: 'String', any: 'serde_json::Value' }, python: { null: 'None', bool: 'bool', int: 'int', float: 'float', string: 'str', any: 'Any' },
      kotlin: { null: 'Any?', bool: 'Boolean', int: 'Long', float: 'Double', string: 'String', any: 'Any' }, swift: { null: 'String?', bool: 'Bool', int: 'Int', float: 'Double', string: 'String', any: 'String' },
      java: { null: 'Object', bool: 'boolean', int: 'long', float: 'double', string: 'String', any: 'Object' }, csharp: { null: 'object?', bool: 'bool', int: 'long', float: 'double', string: 'string', any: 'object' },
    };
    if (s.k === 'object') return s.name;
    if (s.k === 'array') { const inner = t(s.of, lang); return { ts: `${/[|&]/.test(inner) ? `(${inner})` : inner}[]`, go: `[]${inner}`, rust: `Vec<${inner}>`, python: `list[${inner}]`, kotlin: `List<${inner}>`, swift: `[${inner}]`, java: `List<${box(inner)}>`, csharp: `List<${inner}>` }[lang as 'ts'] ?? inner; }
    if (s.k === 'string' && s.date) return ({ ts: 'string', go: 'time.Time', rust: 'String', python: 'datetime', kotlin: 'String', swift: 'Date', java: 'String', csharp: 'DateTime' } as Record<string, string>)[lang] ?? 'string';
    return prim[lang]?.[s.k] ?? 'any';
  };
  const box = (j: string) => ({ boolean: 'Boolean', long: 'Long', double: 'Double', int: 'Integer' } as Record<string, string>)[j] ?? j;
  const L: string[] = [];
  switch (target) {
    case 'ts': for (const o of objs) { L.push(`export interface ${o.name} {`); for (const f of o.fields) L.push(`  ${ident(f.key) ? f.key : JSON.stringify(f.key)}${f.optional ? '?' : ''}: ${t(f.shape, 'ts')}${nul(f) && f.shape.k !== 'null' ? ' | null' : ''};`); L.push('}', ''); } break;
    case 'zod': {
      L.push("import { z } from 'zod';", '');
      const zt = (s: Shape): string => s.k === 'object' ? `${s.name}Schema` : s.k === 'array' ? `z.array(${zt(s.of)})` : s.k === 'string' ? (s.date ? 'z.string().datetime({ offset: true })' : s.email ? 'z.string().email()' : s.uuid ? 'z.string().uuid()' : 'z.string()') : s.k === 'int' ? 'z.number().int()' : s.k === 'float' ? 'z.number()' : s.k === 'bool' ? 'z.boolean()' : s.k === 'null' ? 'z.null()' : 'z.unknown()';
      for (const o of objs) { L.push(`export const ${o.name}Schema = z.object({`); for (const f of o.fields) { let z = zt(f.shape); if (nul(f) && f.shape.k !== 'null') z += '.nullable()'; if (f.optional) z += '.optional()'; L.push(`  ${ident(f.key) ? f.key : JSON.stringify(f.key)}: ${z},`); } L.push('});', `export type ${o.name} = z.infer<typeof ${o.name}Schema>;`, ''); }
      break;
    }
    case 'go': { const needsTime = objs.some(o => o.fields.some(f => f.shape.k === 'string' && f.shape.date)); L.push('package main', ''); if (needsTime) L.push('import "time"', ''); for (const o of objs) { L.push(`type ${o.name} struct {`); for (const f of o.fields) L.push(`\t${pascal(f.key)} ${nul(f) || f.optional ? (f.shape.k === 'object' ? '*' : '') : ''}${t(f.shape, 'go')} \`json:"${f.key}${f.optional ? ',omitempty' : ''}"\``); L.push('}', ''); } break; }
    case 'rust': L.push('use serde::{Deserialize, Serialize};', ''); for (const o of objs) { L.push('#[derive(Debug, Clone, Serialize, Deserialize)]', `pub struct ${o.name} {`); for (const f of o.fields) { const n = snake(f.key), ty = t(f.shape, 'rust'); if (n !== f.key) L.push(`    #[serde(rename = "${f.key}")]`); if (f.optional) L.push('    #[serde(default, skip_serializing_if = "Option::is_none")]'); L.push(`    pub ${['type', 'match', 'ref', 'self', 'move', 'fn', 'impl', 'mod', 'use', 'struct', 'enum', 'loop', 'where'].includes(n) ? `r#${n}` : n}: ${(nul(f) || f.optional) && !ty.startsWith('Option<') ? `Option<${ty}>` : ty},`); } L.push('}', ''); } break;
    case 'python': L.push('from __future__ import annotations', 'from datetime import datetime', 'from typing import Any, Optional', 'from pydantic import BaseModel, Field', ''); for (const o of objs) { L.push(`class ${o.name}(BaseModel):`); if (!o.fields.length) L.push('    pass'); for (const f of o.fields) { const n = snake(f.key), ty = t(f.shape, 'python'), opt = nul(f) || f.optional; L.push(`    ${n}: ${opt ? `Optional[${ty}]` : ty}${n !== f.key ? ` = Field(${opt ? 'None, ' : ''}alias="${f.key}")` : opt ? ' = None' : ''}`); } L.push(''); } break;
    case 'kotlin': L.push('import kotlinx.serialization.SerialName', 'import kotlinx.serialization.Serializable', ''); for (const o of objs) { L.push('@Serializable', `data class ${o.name}(`); o.fields.forEach((f, i) => L.push(`    ${camel(f.key) !== f.key ? `@SerialName("${f.key}") ` : ''}val ${camel(f.key)}: ${t(f.shape, 'kotlin')}${nul(f) || f.optional ? '? = null' : ''}${i < o.fields.length - 1 ? ',' : ''}`)); L.push(')', ''); } break;
    case 'swift': L.push('import Foundation', ''); for (const o of objs) { L.push(`struct ${o.name}: Codable {`); for (const f of o.fields) L.push(`    let ${camel(f.key)}: ${t(f.shape, 'swift')}${nul(f) || f.optional ? '?' : ''}`); if (o.fields.some(f => camel(f.key) !== f.key)) { L.push('', '    enum CodingKeys: String, CodingKey {'); for (const f of o.fields) L.push(`        case ${camel(f.key)}${camel(f.key) !== f.key ? ` = "${f.key}"` : ''}`); L.push('    }'); } L.push('}', ''); } break;
    case 'java': L.push('import java.util.List;', 'import com.fasterxml.jackson.annotation.JsonProperty;', ''); for (const o of objs) { L.push(`public record ${o.name}(`); o.fields.forEach((f, i) => { const ty = t(f.shape, 'java'); L.push(`    ${camel(f.key) !== f.key ? `@JsonProperty("${f.key}") ` : ''}${nul(f) || f.optional ? box(ty) : ty} ${camel(f.key)}${i < o.fields.length - 1 ? ',' : ''}`); }); L.push(') {}', ''); } break;
    case 'csharp': L.push('using System;', 'using System.Collections.Generic;', 'using System.Text.Json.Serialization;', ''); for (const o of objs) { L.push(`public record ${o.name}`, '{'); for (const f of o.fields) { const ty = t(f.shape, 'csharp'); L.push(`    [JsonPropertyName("${f.key}")]`, `    public ${ty}${(nul(f) || f.optional) && !ty.endsWith('?') ? '?' : ''} ${pascal(f.key)} { get; init; }${!(nul(f) || f.optional) && ty === 'string' ? ' = "";' : ''}`); } L.push('}', ''); } break;
    case 'prisma': for (const o of objs) { L.push(`model ${o.name} {`); const hasId = o.fields.some(f => /^id$/i.test(f.key)); if (!hasId) L.push('  id        Int      @id @default(autoincrement())'); for (const f of o.fields) { if (f.shape.k === 'object' || (f.shape.k === 'array' && f.shape.of.k === 'object')) { L.push(`  ${camel(f.key).padEnd(9)} ${f.shape.k === 'object' ? f.shape.name : (f.shape as { of: { name: string } }).of.name}${f.shape.k === 'array' ? '[]' : '?'}`); continue; } const base = f.shape.k === 'array' ? 'Json' : f.shape.k === 'int' ? 'Int' : f.shape.k === 'float' ? 'Float' : f.shape.k === 'bool' ? 'Boolean' : f.shape.k === 'string' ? (f.shape.date ? 'DateTime' : 'String') : 'Json'; const isId = /^id$/i.test(f.key); L.push(`  ${camel(f.key).padEnd(9)} ${base}${(nul(f) || f.optional) && !isId ? '?' : ''}${isId ? (base === 'Int' ? ' @id @default(autoincrement())' : ' @id') : ''}${f.shape.k === 'string' && f.shape.email ? ' @unique' : ''}${camel(f.key) !== f.key ? ` @map("${f.key}")` : ''}`); } L.push('}', ''); } break;
    case 'sql': for (const o of objs) { L.push(`CREATE TABLE ${snake(o.name)} (`); const cols = o.fields.filter(f => f.shape.k !== 'object').map(f => { const ty = f.shape.k === 'int' ? 'BIGINT' : f.shape.k === 'float' ? 'DOUBLE PRECISION' : f.shape.k === 'bool' ? 'BOOLEAN' : f.shape.k === 'string' ? (f.shape.date ? 'TIMESTAMP' : f.shape.uuid ? 'UUID' : 'TEXT') : 'JSON'; return `  ${snake(f.key)} ${ty}${/^id$/i.test(f.key) ? ' PRIMARY KEY' : nul(f) || f.optional ? '' : ' NOT NULL'}`; }); L.push(cols.join(',\n'), ');', ''); } break;
    case 'jsonschema': {
      const js = (s: Shape): object => s.k === 'object' ? { type: 'object', properties: Object.fromEntries(s.fields.map(f => [f.key, nul(f) && f.shape.k !== 'null' ? { anyOf: [js(f.shape), { type: 'null' }] } : js(f.shape)])), required: s.fields.filter(f => !f.optional).map(f => f.key), additionalProperties: false } : s.k === 'array' ? { type: 'array', items: js(s.of) } : s.k === 'string' ? { type: 'string', ...(s.date ? { format: 'date-time' } : s.email ? { format: 'email' } : s.uuid ? { format: 'uuid' } : {}) } : s.k === 'int' ? { type: 'integer' } : s.k === 'float' ? { type: 'number' } : s.k === 'bool' ? { type: 'boolean' } : s.k === 'null' ? { type: 'null' } : {};
      return JSON.stringify({ $schema: 'https://json-schema.org/draft/2020-12/schema', title: rootName, ...js(root) }, null, 2);
    }
  }
  return L.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

// ══ HAR ════════════════════════════════════════════════════════════════════
interface HarEntry { startedDateTime?: string; time?: number; request: { method: string; url: string; headers?: { name: string; value: string }[]; cookies?: unknown[]; postData?: { text?: string; mimeType?: string; params?: unknown[] }; queryString?: { name: string; value: string }[] }; response: { status: number; statusText?: string; headers?: { name: string; value: string }[]; cookies?: unknown[]; content?: { size?: number; mimeType?: string; text?: string }; bodySize?: number; _transferSize?: number }; timings?: Record<string, number> }
export function parseHar(text: string): HarEntry[] { let j: { log?: { entries?: HarEntry[] } }; try { j = JSON.parse(text); } catch { throw new Error('This is not valid JSON. Export the HAR file from your browser’s Network panel.'); } const e = j?.log?.entries; if (!Array.isArray(e)) throw new Error('No log.entries found — this does not look like a HAR file.'); return e; }
export function harSummary(entries: HarEntry[]) {
  const rows = entries.map(e => { let host = '', path = e.request.url; try { const u = new URL(e.request.url); host = u.host; path = u.pathname + (u.search ? u.search.slice(0, 60) : ''); } catch { /* keep */ } const size = e.response._transferSize ?? e.response.bodySize ?? e.response.content?.size ?? 0; return { method: e.request.method, status: e.response.status, host, path, type: (e.response.content?.mimeType ?? '').split(';')[0], size: Math.max(0, size), time: Math.round(e.time ?? 0) }; });
  const byHost = new Map<string, number>(); for (const r of rows) byHost.set(r.host, (byHost.get(r.host) ?? 0) + 1);
  return { rows, total: rows.length, bytes: rows.reduce((s, r) => s + r.size, 0), errors: rows.filter(r => r.status >= 400 || r.status === 0).length, slowest: [...rows].sort((a, b) => b.time - a.time).slice(0, 5), hosts: [...byHost.entries()].sort((a, b) => b[1] - a[1]) };
}
const SECRET_HEADERS = /^(authorization|proxy-authorization|cookie|set-cookie|x-api-key|api-key|x-auth-token|x-csrf-token|x-xsrf-token|x-amz-security-token|x-goog-api-key)$/i;
const SECRET_PARAMS = /^(access_token|id_token|refresh_token|token|api_key|apikey|key|secret|password|passwd|pwd|session|sessionid|sid|auth|code|client_secret|signature|sig)$/i;
/** Remove credentials from a HAR: secret headers, cookies, tokens in query strings and JSON/form bodies; optionally response bodies. */
export function redactHar(text: string, o: { bodies: boolean; responses: boolean }): { har: string; count: number } {
  const j = JSON.parse(text) as { log: { entries: HarEntry[] } }; let count = 0; const R = '[REDACTED]';
  const hdr = (hs?: { name: string; value: string }[]) => hs?.forEach(h => { if (SECRET_HEADERS.test(h.name) && h.value !== R) { h.value = R; count++; } });
  const url = (u: string) => { try { const x = new URL(u); let ch = false; for (const k of [...x.searchParams.keys()]) if (SECRET_PARAMS.test(k)) { x.searchParams.set(k, R); ch = true; count++; } return ch ? x.toString() : u; } catch { return u; } };
  const body = (t?: string) => { if (!t) return t; try { const v = JSON.parse(t); const walk = (x: unknown) => { if (x && typeof x === 'object') for (const [k, val] of Object.entries(x as Record<string, unknown>)) { if (SECRET_PARAMS.test(k) && typeof val !== 'object') { (x as Record<string, unknown>)[k] = R; count++; } else walk(val); } }; walk(v); return JSON.stringify(v); } catch { return t.replace(/((?:^|&)(?:access_token|token|password|secret|client_secret|api_key|code)=)[^&]*/gi, (_, p) => { count++; return p + R; }); } };
  for (const e of j.log.entries) {
    hdr(e.request.headers); hdr(e.response.headers); if (e.request.cookies?.length) { count += e.request.cookies.length; e.request.cookies = []; } if (e.response.cookies?.length) { count += e.response.cookies.length; e.response.cookies = []; }
    e.request.url = url(e.request.url); e.request.queryString?.forEach(q => { if (SECRET_PARAMS.test(q.name)) { q.value = R; count++; } });
    if (o.bodies && e.request.postData) e.request.postData.text = body(e.request.postData.text);
    if (o.responses && e.response.content?.text) { e.response.content.text = ''; count++; }
  }
  return { har: JSON.stringify(j, null, 2), count };
}

// ══ CSP & security headers ═════════════════════════════════════════════════
export interface Finding { level: 'high' | 'medium' | 'low' | 'ok'; text: string }
export function checkCsp(policy: string): { directives: Record<string, string[]>; findings: Finding[] } {
  const d: Record<string, string[]> = {}; for (const part of policy.replace(/^content-security-policy(-report-only)?\s*:\s*/i, '').split(';')) { const [name, ...vals] = part.trim().split(/\s+/); if (name) d[name.toLowerCase()] = vals; }
  const f: Finding[] = [], src = (k: string) => d[k] ?? d['default-src'], script = d['script-src-elem'] ?? src('script-src');
  if (!Object.keys(d).length) return { directives: d, findings: [{ level: 'high', text: 'The policy is empty.' }] };
  if (!d['default-src']) f.push({ level: 'medium', text: 'No default-src: anything not covered by another directive is allowed.' });
  if (!script) f.push({ level: 'high', text: 'Scripts are unrestricted (no script-src or default-src).' });
  else {
    const nonce = script.some(v => /^'(nonce|sha256|sha384|sha512)-/.test(v)), strict = script.includes("'strict-dynamic'");
    if (script.includes("'unsafe-inline'") && !nonce) f.push({ level: 'high', text: "script-src allows 'unsafe-inline' — inline scripts (and most XSS) can run." });
    if (script.includes("'unsafe-eval'")) f.push({ level: 'medium', text: "script-src allows 'unsafe-eval' (eval, new Function)." });
    if (script.some(v => v === '*' || /^(https?:|data:|blob:)$/.test(v))) f.push({ level: 'high', text: 'script-src allows any host or scheme (*, https:, data: or blob:).' });
    if (script.some(v => /\*\./.test(v))) f.push({ level: 'low', text: 'script-src uses wildcard subdomains — make sure none can host user content.' });
    if (nonce || strict) f.push({ level: 'ok', text: `Scripts are controlled with ${strict ? "'strict-dynamic' and " : ''}nonces or hashes — good.` });
  }
  if (!d['object-src'] && !(d['default-src'] ?? []).includes("'none'")) f.push({ level: 'medium', text: "Set object-src 'none' to block plugins (Flash, Java)." });
  if (!d['base-uri']) f.push({ level: 'medium', text: "Set base-uri 'self' (or 'none') to stop <base> tag injection." });
  if (!d['frame-ancestors']) f.push({ level: 'medium', text: "No frame-ancestors: the page can be framed (clickjacking). Use 'self' or 'none'." });
  if (!d['form-action']) f.push({ level: 'low', text: 'No form-action: forms can post anywhere.' });
  if (src('style-src')?.includes("'unsafe-inline'")) f.push({ level: 'low', text: "style-src allows 'unsafe-inline' (common, but enables CSS injection)." });
  if (!d['upgrade-insecure-requests']) f.push({ level: 'low', text: 'Consider upgrade-insecure-requests.' });
  if (d['report-uri'] || d['report-to']) f.push({ level: 'ok', text: 'Violation reporting is configured.' });
  return { directives: d, findings: f };
}
export const STARTER_CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests";
export function checkHeaders(raw: string): Finding[] {
  const h = new Map<string, string>(); for (const line of raw.split(/\r?\n/)) { const m = line.match(/^([\w-]+)\s*:\s*(.*)$/); if (m) h.set(m[1].toLowerCase(), m[2].trim()); }
  if (!h.size) return [{ level: 'high', text: 'Paste response headers, one per line (Name: value).' }];
  const f: Finding[] = [], has = (k: string) => h.has(k);
  const hsts = h.get('strict-transport-security'); if (!hsts) f.push({ level: 'high', text: 'Missing Strict-Transport-Security (HSTS).' }); else { const age = Number(hsts.match(/max-age=(\d+)/i)?.[1] ?? 0); f.push(age >= 15552000 ? { level: 'ok', text: `HSTS max-age ${Math.round(age / 86400)} days${/includesubdomains/i.test(hsts) ? ', includes subdomains' : ''}.` } : { level: 'medium', text: 'HSTS max-age is under 180 days.' }); }
  if (!has('content-security-policy')) f.push({ level: 'high', text: 'Missing Content-Security-Policy.' }); else { const c = checkCsp(h.get('content-security-policy')!); const worst = c.findings.filter(x => x.level === 'high').length; f.push({ level: worst ? 'medium' : 'ok', text: `Content-Security-Policy present${worst ? ` but has ${worst} serious issue(s) — check it in the CSP mode` : ''}.` }); }
  const xcto = h.get('x-content-type-options'); f.push(xcto?.toLowerCase() === 'nosniff' ? { level: 'ok', text: 'X-Content-Type-Options: nosniff.' } : { level: 'medium', text: 'Set X-Content-Type-Options: nosniff.' });
  if (!has('x-frame-options') && !/frame-ancestors/i.test(h.get('content-security-policy') ?? '')) f.push({ level: 'medium', text: 'No clickjacking protection (X-Frame-Options or CSP frame-ancestors).' });
  f.push(has('referrer-policy') ? { level: 'ok', text: `Referrer-Policy: ${h.get('referrer-policy')}.` } : { level: 'low', text: 'Set Referrer-Policy (e.g. strict-origin-when-cross-origin).' });
  if (!has('permissions-policy')) f.push({ level: 'low', text: 'Consider a Permissions-Policy to switch off unused browser features.' });
  if (has('cross-origin-opener-policy')) f.push({ level: 'ok', text: `Cross-Origin-Opener-Policy: ${h.get('cross-origin-opener-policy')}.` });
  for (const k of ['server', 'x-powered-by', 'x-aspnet-version', 'x-aspnetmvc-version']) if (has(k) && /\d/.test(h.get(k)!)) f.push({ level: 'low', text: `${k} reveals a version (${h.get(k)}).` });
  const sc = [...raw.matchAll(/^set-cookie\s*:\s*(.*)$/gim)].map(m => m[1]); for (const c of sc) { const name = c.split('=')[0]; const miss = ['Secure', 'HttpOnly', 'SameSite'].filter(a => !new RegExp(`;\\s*${a}`, 'i').test(c)); if (miss.length) f.push({ level: 'medium', text: `Cookie ${name} is missing ${miss.join(', ')}.` }); }
  return f;
}

// ══ .env ═══════════════════════════════════════════════════════════════════
export function parseEnv(s: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const line of s.split(/\r?\n/)) { const t = line.trim(); if (!t || t.startsWith('#')) continue; const x = t.replace(/^export\s+/, '').match(/^([\w.-]+)\s*=\s*(.*)$/); if (!x) continue; let v = x[2]; const q = v.match(/^(['"])([\s\S]*)\1\s*(#.*)?$/); v = q ? q[2] : v.replace(/\s+#.*$/, ''); m.set(x[1], v); }
  return m;
}
const SECRETISH = /(secret|token|password|passwd|pwd|key|private|credential|auth|dsn|salt|signature|webhook)/i;
export function envDiff(a: string, b: string) {
  const A = parseEnv(a), B = parseEnv(b), keys = [...new Set([...A.keys(), ...B.keys()])].sort();
  return { onlyA: keys.filter(k => A.has(k) && !B.has(k)), onlyB: keys.filter(k => !A.has(k) && B.has(k)), changed: keys.filter(k => A.has(k) && B.has(k) && A.get(k) !== B.get(k)), same: keys.filter(k => A.has(k) && B.has(k) && A.get(k) === B.get(k)), a: A, b: B };
}
/** An .env.example: same keys, secrets blanked, safe values kept. */
export function envExample(s: string, keepSafe = true): string { return [...parseEnv(s).entries()].map(([k, v]) => `${k}=${!keepSafe || SECRETISH.test(k) || v.length > 40 ? '' : /^(true|false|\d+|localhost|development|production|test|[\w.-]+\.(local|test))$/i.test(v) ? v : ''}`).join('\n') + '\n'; }
export const mask = (k: string, v: string) => (SECRETISH.test(k) ? (v.length <= 4 ? '••••' : `${v.slice(0, 2)}••••${v.slice(-2)}`) : v);
