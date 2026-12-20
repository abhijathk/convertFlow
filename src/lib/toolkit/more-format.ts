// Format conversion for the "Config & Data Format Converter": XML, TOML, INI and Java .properties to and from JSON.
// Written to follow the published rules of each format (TOML 1.0, the Java Properties spec) and tested against their examples.
import { ToolError } from './define';

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
const isObj = (v: unknown): v is { [k: string]: Json } => typeof v === 'object' && v !== null && !Array.isArray(v);
// Keys come from the user's document: read only own properties and refuse "__proto__", so a crafted file can never
// walk into Object.prototype and change every object in the page.
const own = (o: object, k: string): unknown => (Object.hasOwn(o, k) ? (o as Record<string, unknown>)[k] : undefined);
const safe = (k: string) => { if (k === '__proto__') throw new ToolError('The key "__proto__" is not allowed.'); return k; };
export function parseJson(s: string): Json {
  try {
    return JSON.parse(s) as Json;
  } catch (e) {
    throw new ToolError('That is not valid JSON: ' + (e as Error).message);
  }
}
export const toJson = (v: unknown) => JSON.stringify(v, null, 2);

// ── XML ──
export interface XmlOptions {
  attrPrefix: string;
  textKey: string;
  typed: boolean;
}
const typed = (s: string, on: boolean): Json => {
  if (!on) return s;
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(s) && Number.isFinite(Number(s)) && String(Number(s)) === s.replace(/^(-?)0+(?=\d)/, '$1')) return Number(s);
  return s;
};
/** XML to a JSON value: attributes get `attrPrefix`, mixed text goes under `textKey`, repeated elements become arrays. */
export function xmlToJson(xml: string, o: XmlOptions): Json {
  const doc = new DOMParser().parseFromString(xml.trim(), 'application/xml');
  const bad = doc.getElementsByTagName('parsererror')[0];
  if (bad || !doc.documentElement) throw new ToolError('That is not well-formed XML: ' + (bad?.textContent ?? 'no root element').replace(/\s+/g, ' ').trim().slice(0, 200));
  const conv = (el: Element): Json => {
    const out: { [k: string]: Json } = {};
    for (const a of Array.from(el.attributes)) out[safe(o.attrPrefix + a.name)] = typed(a.value, o.typed);
    let text = '';
    for (const n of Array.from(el.childNodes)) {
      if (n.nodeType === 3 || n.nodeType === 4) text += n.nodeValue ?? '';
      else if (n.nodeType === 1) {
        const c = n as Element, v = conv(c);
        if (Object.hasOwn(out, safe(c.nodeName))) {
          const prev = out[c.nodeName];
          out[c.nodeName] = Array.isArray(prev) ? [...prev, v] : [prev, v];
        } else out[c.nodeName] = v;
      }
    }
    // An element that holds only text becomes a plain value; mixed content keeps its text under textKey.
    const t = text.trim();
    if (!Object.keys(out).length) return typed(t, o.typed);
    if (t) out[o.textKey] = typed(t, o.typed);
    return out;
  };
  return { [doc.documentElement.nodeName]: conv(doc.documentElement) };
}
const esc = (s: string, attr = false) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(attr ? /"/g : /(?!)/g, '&quot;');
const NAME = /^[A-Za-z_][\w.\-]*(:[A-Za-z_][\w.\-]*)?$/;
export function jsonToXml(value: Json, o: XmlOptions & { root: string; declaration: boolean; indent: number }): string {
  const nameOk = (n: string) => {
    if (NAME.test(n)) return n;
    throw new ToolError(`"${n}" cannot be an XML element name. Names must start with a letter or underscore and contain letters, digits, dots, dashes or underscores.`);
  };
  const pad = (d: number) => (o.indent ? '\n' + ' '.repeat(o.indent * d) : '');
  const scalar = (v: Json) => (v === null ? '' : String(v));
  const el = (name: string, v: Json, d: number): string => {
    nameOk(name);
    if (Array.isArray(v)) return v.map((x) => el(name, x, d)).join('');
    if (!isObj(v)) return `${d ? pad(d) : ''}<${name}${scalar(v) === '' ? '/>' : `>${esc(scalar(v))}</${name}>`}`;
    let attrs = '', text = '', kids = '';
    for (const [k, x] of Object.entries(v)) {
      if (o.attrPrefix && k.startsWith(o.attrPrefix) && k.length > o.attrPrefix.length) {
        if (isObj(x) || Array.isArray(x)) throw new ToolError(`The attribute "${k}" must be a plain value, not an object or list.`);
        attrs += ` ${nameOk(k.slice(o.attrPrefix.length))}="${esc(scalar(x), true)}"`;
      } else if (k === o.textKey) text = esc(scalar(x));
      else kids += el(k, x, d + 1);
    }
    if (!kids && !text) return `${d ? pad(d) : ''}<${name}${attrs}/>`;
    return `${d ? pad(d) : ''}<${name}${attrs}>${text}${kids}${kids ? pad(d) : ''}</${name}>`;
  };
  let body: string;
  if (isObj(value) && Object.keys(value).length === 1 && !o.root && !Array.isArray(Object.values(value)[0])) {
    const [k, v] = Object.entries(value)[0];
    body = el(k, v, 0);
  } else body = el(o.root || 'root', value, 0);
  return (o.declaration ? '<?xml version="1.0" encoding="UTF-8"?>\n' : '') + body;
}

// ── TOML 1.0 ──
const BARE = /^[A-Za-z0-9_-]+$/;
class TomlReader {
  i = 0;
  constructor(readonly s: string) {}
  line() {
    return this.s.slice(0, this.i).split('\n').length;
  }
  fail(msg: string): never {
    throw new ToolError(`TOML error on line ${this.line()}: ${msg}`);
  }
  peek(n = 1) {
    return this.s.substr(this.i, n);
  }
  ws() {
    while (this.s[this.i] === ' ' || this.s[this.i] === '\t') this.i++;
  }
  comment() {
    if (this.s[this.i] === '#') while (this.i < this.s.length && this.s[this.i] !== '\n') this.i++;
  }
  /** Skip blanks, comments and newlines. */
  skip() {
    for (;;) {
      this.ws();
      this.comment();
      if (this.s[this.i] === '\r' && this.s[this.i + 1] === '\n') this.i++;
      if (this.s[this.i] === '\n') this.i++;
      else return;
    }
  }
  key(): string[] {
    const parts: string[] = [];
    for (;;) {
      this.ws();
      const c = this.s[this.i];
      if (c === '"' || c === "'") parts.push(this.string());
      else {
        const m = /^[A-Za-z0-9_-]+/.exec(this.s.slice(this.i));
        if (!m) this.fail('expected a key');
        parts.push(m[0]);
        this.i += m[0].length;
      }
      this.ws();
      if (this.s[this.i] === '.') this.i++;
      else return parts;
    }
  }
  string(): string {
    const q = this.s[this.i];
    const multi = this.peek(3) === q.repeat(3);
    this.i += multi ? 3 : 1;
    if (multi && this.s[this.i] === '\n') this.i++;
    else if (multi && this.peek(2) === '\r\n') this.i += 2;
    let out = '';
    for (;;) {
      if (this.i >= this.s.length) this.fail('unterminated string');
      const c = this.s[this.i];
      if (multi ? this.peek(3) === q.repeat(3) : c === q) {
        if (multi) {
          // up to two extra quotes may sit just before the closing three
          let extra = 0;
          while (this.s[this.i + 3 + extra] === q && extra < 2) extra++;
          out += q.repeat(extra);
          this.i += 3 + extra;
        } else this.i++;
        return out;
      }
      if (!multi && (c === '\n' || c === '\r')) this.fail('a single-line string cannot contain a line break');
      if (c === '\\' && q === '"') {
        const n = this.s[this.i + 1];
        const simple: Record<string, string> = { b: '\b', t: '\t', n: '\n', f: '\f', r: '\r', '"': '"', '\\': '\\' };
        if (n in simple) (out += simple[n]), (this.i += 2);
        else if (n === 'u' || n === 'U') {
          const len = n === 'u' ? 4 : 8, hex = this.s.substr(this.i + 2, len);
          if (!new RegExp(`^[0-9a-fA-F]{${len}}$`).test(hex)) this.fail('bad \\' + n + ' escape');
          const cp = parseInt(hex, 16);
          if (cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) this.fail('not a valid Unicode character');
          out += String.fromCodePoint(cp);
          this.i += 2 + len;
        } else if (multi && /[ \t\r\n]/.test(n ?? '')) {
          // a backslash at the end of a line trims the line break and the blanks after it
          this.i++;
          while (/[ \t\r\n]/.test(this.s[this.i] ?? '')) this.i++;
        } else this.fail('unknown escape \\' + n);
      } else (out += c), this.i++;
    }
  }
  value(): unknown {
    this.ws();
    const c = this.s[this.i];
    if (c === '"' || c === "'") return this.string();
    if (c === '[') return this.array();
    if (c === '{') return this.inline();
    const m = /^[^\s,\]}#]+/.exec(this.s.slice(this.i));
    if (!m) this.fail('expected a value');
    let t = m[0];
    // a date and a time may be separated by one space
    if (/^\d{4}-\d{2}-\d{2}$/.test(t) && /^ \d{2}:\d{2}/.test(this.s.slice(this.i + t.length))) {
      const rest = /^ [^\s,\]}#]+/.exec(this.s.slice(this.i + t.length))!;
      t += rest[0];
    }
    this.i += t.length;
    if (t === 'true') return true;
    if (t === 'false') return false;
    if (/^\d{4}-\d{2}-\d{2}([Tt ]\d{2}:\d{2}:\d{2}(\.\d+)?([Zz]|[+-]\d{2}:\d{2})?)?$|^\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(t)) return t;
    if (/^[+-]?inf$/.test(t)) return t.startsWith('-') ? -Infinity : Infinity;
    if (/^[+-]?nan$/.test(t)) return NaN;
    if (/^0x[0-9a-fA-F]+(_[0-9a-fA-F]+)*$/.test(t)) return parseInt(t.slice(2).replace(/_/g, ''), 16);
    if (/^0o[0-7]+(_[0-7]+)*$/.test(t)) return parseInt(t.slice(2).replace(/_/g, ''), 8);
    if (/^0b[01]+(_[01]+)*$/.test(t)) return parseInt(t.slice(2).replace(/_/g, ''), 2);
    if (/^[+-]?(0|[1-9](_?\d)*)$/.test(t)) return Number(t.replace(/_/g, ''));
    if (/^[+-]?(0|[1-9](_?\d)*)(\.\d(_?\d)*)?([eE][+-]?\d(_?\d)*)?$/.test(t) && /[.eE]/.test(t)) return Number(t.replace(/_/g, ''));
    this.fail(`cannot read the value "${t}"`);
  }
  array(): unknown[] {
    this.i++;
    const out: unknown[] = [];
    for (;;) {
      this.skip();
      if (this.s[this.i] === ']') return this.i++, out;
      out.push(this.value());
      this.skip();
      if (this.s[this.i] === ',') this.i++;
      else if (this.s[this.i] !== ']') this.fail('expected "," or "]" in the array');
    }
  }
  inline(): Record<string, unknown> {
    this.i++;
    const out: Record<string, unknown> = {};
    this.ws();
    if (this.s[this.i] === '}') return this.i++, out;
    for (;;) {
      this.ws();
      const k = this.key();
      this.ws();
      if (this.s[this.i] !== '=') this.fail('expected "=" after the key');
      this.i++;
      this.assign(out, k, this.value());
      this.ws();
      if (this.s[this.i] === ',') this.i++;
      else if (this.s[this.i] === '}') return this.i++, out;
      else this.fail('expected "," or "}" in the inline table');
    }
  }
  /** Set `path` inside `obj`, creating tables on the way and refusing to overwrite. */
  assign(obj: Record<string, unknown>, path: string[], v: unknown) {
    let cur = obj;
    for (const p of path.slice(0, -1)) {
      const next = own(cur, safe(p));
      if (next === undefined) cur = cur[p] = {} as Record<string, unknown>;
      else if (isObj(next)) cur = next as Record<string, unknown>;
      else this.fail(`"${p}" is already defined as a value`);
    }
    const last = path[path.length - 1];
    if (Object.hasOwn(cur, safe(last))) this.fail(`the key "${path.join('.')}" is defined twice`);
    cur[last] = v;
  }
}
export function parseToml(src: string): Record<string, unknown> {
  const r = new TomlReader(src);
  const root: Record<string, unknown> = {};
  let table = root;
  for (;;) {
    r.skip();
    if (r.i >= src.length) return root;
    if (src[r.i] === '[') {
      const arr = src[r.i + 1] === '[';
      r.i += arr ? 2 : 1;
      const path = r.key();
      r.ws();
      if (r.peek(arr ? 2 : 1) !== (arr ? ']]' : ']')) r.fail('expected the closing bracket of the table name');
      r.i += arr ? 2 : 1;
      let cur = root;
      path.forEach((p, idx) => {
        const last = idx === path.length - 1;
        let next = own(cur, safe(p));
        if (last && arr) {
          if (next === undefined) next = cur[p] = [];
          if (!Array.isArray(next)) r.fail(`"${p}" is not an array of tables`);
          const t = {};
          (next as unknown[]).push(t);
          cur = t;
        } else {
          if (next === undefined) next = cur[p] = {};
          if (Array.isArray(next)) next = next[next.length - 1];
          if (!isObj(next)) r.fail(`"${p}" is already defined as a value`);
          if (last && !arr && (next as { __done?: boolean }).__done) r.fail(`the table [${path.join('.')}] is defined twice`);
          cur = next as Record<string, unknown>;
        }
      });
      table = cur;
    } else {
      const k = r.key();
      r.ws();
      if (src[r.i] !== '=') r.fail('expected "=" after the key');
      r.i++;
      r.assign(table, k, r.value());
    }
    r.ws();
    r.comment();
    if (r.i < src.length && src[r.i] !== '\n' && src[r.i] !== '\r') r.fail('unexpected text after the value');
  }
}
const tomlKey = (k: string) => (BARE.test(k) ? k : JSON.stringify(k));
function tomlValue(v: unknown, path: string): string {
  if (v === null || v === undefined) throw new ToolError(`TOML has no null value (at "${path}"). Remove it or replace it with a string.`);
  if (typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return Number.isNaN(v) ? 'nan' : !Number.isFinite(v) ? (v > 0 ? 'inf' : '-inf') : Number.isInteger(v) ? String(v) : String(v).includes('e') && !String(v).includes('.') ? String(v).replace('e', '.0e') : String(v);
  if (Array.isArray(v)) return '[' + v.map((x, i) => tomlValue(x, `${path}[${i}]`)).join(', ') + ']';
  return '{ ' + Object.entries(v as object).map(([k, x]) => `${tomlKey(k)} = ${tomlValue(x, path + '.' + k)}`).join(', ') + ' }';
}
export function stringifyToml(root: unknown): string {
  if (!isObj(root)) throw new ToolError('TOML needs an object at the top level (key-value pairs), not a list or a single value.');
  const out: string[] = [];
  const isTableArray = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every(isObj);
  const emit = (obj: { [k: string]: Json }, path: string[]) => {
    const head: string[] = [];
    for (const [k, v] of Object.entries(obj)) if (!isObj(v) && !isTableArray(v)) head.push(`${tomlKey(k)} = ${tomlValue(v, [...path, k].join('.'))}`);
    if (path.length && (head.length || !Object.values(obj).some((v) => isObj(v) || isTableArray(v)))) out.push((out.length ? '\n' : '') + `[${path.map(tomlKey).join('.')}]`);
    out.push(...head);
    for (const [k, v] of Object.entries(obj)) {
      if (isObj(v)) emit(v, [...path, k]);
      else if (isTableArray(v))
        for (const t of v as { [k: string]: Json }[]) {
          out.push((out.length ? '\n' : '') + `[[${[...path, k].map(tomlKey).join('.')}]]`);
          const sub: string[] = [];
          for (const [kk, vv] of Object.entries(t)) if (!isObj(vv) && !isTableArray(vv)) sub.push(`${tomlKey(kk)} = ${tomlValue(vv, kk)}`);
          out.push(...sub);
          for (const [kk, vv] of Object.entries(t)) if (isObj(vv)) emit({ [kk]: vv } as { [k: string]: Json }, [...path, k]);
        }
    }
  };
  emit(root, []);
  return out.join('\n') + '\n';
}

// ── INI ──
const iniValue = (raw: string, infer: boolean): Json => {
  let v = raw.trim();
  const q = /^(["'])(.*)\1$/.exec(v);
  if (q) return q[2];
  if (!infer) return v;
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(v)) return Number(v);
  return (v = v);
};
export function parseIni(src: string, infer: boolean, nest: boolean): Json {
  const root: { [k: string]: Json } = {};
  let cur = root;
  for (const [n, raw] of src.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line || line[0] === ';' || line[0] === '#') continue;
    const sec = /^\[(.+)\]$/.exec(line);
    if (sec) {
      cur = root;
      const parts = nest ? sec[1].split('.').map((s) => s.trim()) : [sec[1].trim()];
      for (const p of parts.map(safe)) {
        if (!isObj(own(cur, p))) cur[p] = {};
        cur = cur[p] as { [k: string]: Json };
      }
      continue;
    }
    const m = /^([^=:]+?)\s*[=:]\s*(.*)$/.exec(line);
    if (!m) throw new ToolError(`INI error on line ${n + 1}: expected "key = value" or "[section]".`);
    let k = safe(m[1].trim());
    const v = iniValue(m[2], infer);
    if (k.endsWith('[]')) {
      k = safe(k.slice(0, -2));
      const prev = own(cur, k);
      cur[k] = Array.isArray(prev) ? [...prev, v] : [v];
    } else cur[k] = v;
  }
  return root;
}
export function stringifyIni(v: unknown): string {
  if (!isObj(v)) throw new ToolError('INI needs an object at the top level.');
  const out: string[] = [];
  const pair = (k: string, x: Json): string[] => {
    if (isObj(x)) throw new ToolError(`INI cannot nest "${k}" any deeper than one section level here.`);
    if (Array.isArray(x)) return x.map((y) => `${k}[] = ${y === null ? '' : String(y)}`);
    return [`${k} = ${x === null ? '' : String(x)}`];
  };
  const walk = (o: { [k: string]: Json }, path: string[]) => {
    const scalars = Object.entries(o).filter(([, x]) => !isObj(x));
    if (path.length) out.push((out.length ? '\n' : '') + `[${path.join('.')}]`);
    for (const [k, x] of scalars) out.push(...pair(k, x));
    for (const [k, x] of Object.entries(o)) if (isObj(x)) walk(x, [...path, k]);
  };
  walk(v, []);
  return out.join('\n') + '\n';
}

// ── Java .properties ──
const unescapeProp = (s: string) =>
  s.replace(/\\(u[0-9a-fA-F]{4}|.)/g, (_, c: string) => (c.length === 5 ? String.fromCharCode(parseInt(c.slice(1), 16)) : ({ t: '\t', n: '\n', r: '\r', f: '\f' } as Record<string, string>)[c] ?? c));
export function parseProperties(src: string, nest: boolean): Json {
  const flat: [string, string][] = [];
  const lines = src.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].replace(/^[ \t\f]+/, '');
    if (!line || line[0] === '#' || line[0] === '!') continue;
    // a line ending in an odd number of backslashes continues on the next one
    while (/(^|[^\\])(\\\\)*\\$/.test(line) && i + 1 < lines.length) line = line.slice(0, -1) + lines[++i].replace(/^[ \t\f]+/, '');
    let k = 0;
    while (k < line.length && !/[=:\s]/.test(line[k])) k += line[k] === '\\' ? 2 : 1;
    const key = unescapeProp(line.slice(0, k));
    let rest = line.slice(k).replace(/^[ \t\f]*/, '');
    if (rest[0] === '=' || rest[0] === ':') rest = rest.slice(1).replace(/^[ \t\f]*/, '');
    flat.push([key, unescapeProp(rest)]);
  }
  if (!nest) return Object.fromEntries(flat);
  const root: { [k: string]: Json } = {};
  for (const [k, v] of flat) {
    let cur = root;
    const parts = k.split('.').map(safe);
    parts.slice(0, -1).forEach((p) => {
      if (!isObj(own(cur, p))) cur[p] = {};
      cur = cur[p] as { [k: string]: Json };
    });
    cur[parts[parts.length - 1]] = v;
  }
  return root;
}
const escProp = (s: string, key: boolean) =>
  [...s]
    .map((c, i) => {
      if (c === '\\') return '\\\\';
      if (c === '\n') return '\\n';
      if (c === '\r') return '\\r';
      if (c === '\t') return '\\t';
      if (c === '\f') return '\\f';
      if (key && /[=: #!]/.test(c)) return '\\' + c;
      if (!key && c === ' ' && i === 0) return '\\ ';
      if (!key && (c === '#' || c === '!') && i === 0) return '\\' + c;
      const cp = c.codePointAt(0)!;
      return cp > 126 || cp < 32 ? [...c].map((u) => '\\u' + u.charCodeAt(0).toString(16).padStart(4, '0')).join('') : c;
    })
    .join('');
export function stringifyProperties(v: unknown): string {
  if (!isObj(v)) throw new ToolError('A .properties file needs an object at the top level.');
  const out: string[] = [];
  const walk = (x: Json, path: string) => {
    if (isObj(x)) for (const [k, y] of Object.entries(x)) walk(y, path ? `${path}.${k}` : k);
    else if (Array.isArray(x)) x.forEach((y, i) => walk(y, `${path}.${i}`));
    else out.push(`${escProp(path, true)}=${escProp(x === null ? '' : String(x), false)}`);
  };
  walk(v, '');
  return out.join('\n') + '\n';
}
