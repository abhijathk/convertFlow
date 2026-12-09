import { ToolError } from './define';

// Each encoder returns a string of modules: '1' = bar, '0' = space.
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

export function eanCheck(digits: string): number {
  const d = [...digits].reverse().map(Number); let s = 0; d.forEach((v, i) => (s += v * (i % 2 === 0 ? 3 : 1))); return (10 - (s % 10)) % 10;
}
function digitsOnly(s: string, lens: number[], name: string): string {
  const t = s.replace(/[\s-]/g, ''); if (!/^\d+$/.test(t)) throw new ToolError(`${name} uses digits only.`);
  if (!lens.includes(t.length)) throw new ToolError(`${name} needs ${lens.join(' or ')} digits (you gave ${t.length}).`);
  return t;
}
export function normalizeEan(s: string, kind: 'ean13' | 'ean8' | 'upca'): string {
  const len = kind === 'ean13' ? 13 : kind === 'ean8' ? 8 : 12;
  const t = digitsOnly(s, [len - 1, len], kind === 'ean13' ? 'EAN-13' : kind === 'ean8' ? 'EAN-8' : 'UPC-A');
  const body = t.slice(0, len - 1), chk = eanCheck(body);
  if (t.length === len && Number(t[len - 1]) !== chk) throw new ToolError(`Check digit is wrong: should be ${chk}, you entered ${t[len - 1]}.`);
  return body + chk;
}
export function ean13(code: string): string {
  const first = Number(code[0]), par = PARITY[first]; let m = '101';
  for (let i = 1; i <= 6; i++) m += (par[i - 1] === 'L' ? L : G)[Number(code[i])];
  m += '01010'; for (let i = 7; i <= 12; i++) m += R[Number(code[i])]; return m + '101';
}
export const ean8 = (code: string) => '101' + [...code.slice(0, 4)].map(d => L[Number(d)]).join('') + '01010' + [...code.slice(4)].map(d => R[Number(d)]).join('') + '101';
export const upca = (code: string) => ean13('0' + code);

const C39: Record<string, string> = { '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn', A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn', F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn', K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww', O: 'wnnnwnnwn', P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn', U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn', Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '$': 'nwnwnwnnn', '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn', '*': 'nwnnwnwnn' };
export function code39(s: string): string {
  const t = s.toUpperCase(); const bad = [...t].find(c => !(c in C39) || c === '*'); if (bad) throw new ToolError(`Code 39 cannot encode "${bad}". Use A–Z, 0–9 and - . $ / + % space.`);
  const out = [...`*${t}*`].map(ch => [...C39[ch]].map((w, i) => (i % 2 === 0 ? '1' : '0').repeat(w === 'w' ? 3 : 1)).join('')); return out.join('0');
}

const C128 = ['11011001100', '11001101100', '11001100110', '10010011000', '10010001100', '10001001100', '10011001000', '10011000100', '10001100100', '11001001000', '11001000100', '11000100100', '10110011100', '10011011100', '10011001110', '10111001100', '10011101100', '10011100110', '11001110010', '11001011100', '11001001110', '11011100100', '11001110100', '11101101110', '11101001100', '11100101100', '11100100110', '11101100100', '11100110100', '11100110010', '11011011000', '11011000110', '11000110110', '10100011000', '10001011000', '10001000110', '10110001000', '10001101000', '10001100010', '11010001000', '11000101000', '11000100010', '10110111000', '10110001110', '10001101110', '10111011000', '10111000110', '10001110110', '11101110110', '11010001110', '11000101110', '11011101000', '11011100010', '11011101110', '11101011000', '11101000110', '11100010110', '11101101000', '11101100010', '11100011010', '11101111010', '11001000010', '11110001010', '10100110000', '10100001100', '10010110000', '10010000110', '10000101100', '10000100110', '10110010000', '10110000100', '10011010000', '10011000010', '10000110100', '10000110010', '11000010010', '11001010000', '11110111010', '11000010100', '10001111010', '10100111100', '10010111100', '10010011110', '10111100100', '10011110100', '10011110010', '11110100100', '11110010100', '11110010010', '11011011110', '11011110110', '11110110110', '10101111000', '10100011110', '10001011110', '10111101000', '10111100010', '11110101000', '11110100010', '10111011110', '10111101110', '11101011110', '11110101110', '11010000100', '11010010000', '11010011100', '1100011101011'];
export function code128(s: string): string {
  if (!s) throw new ToolError('Enter some text to encode.');
  const bad = [...s].find(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) > 126); if (bad) throw new ToolError('Code 128 (set B) supports printable ASCII only.');
  const useC = /^\d{4,}$/.test(s) && s.length % 2 === 0; const codes: number[] = [useC ? 105 : 104];
  if (useC) for (let i = 0; i < s.length; i += 2) codes.push(Number(s.slice(i, i + 2))); else for (const c of s) codes.push(c.charCodeAt(0) - 32);
  codes.push(codes.reduce((a, c, i) => a + (i === 0 ? c : c * i), 0) % 103, 106); return codes.map(c => C128[c]).join('');
}

/** Render modules as SVG with optional human-readable text. */
export function barcodeSvg(modules: string, o: { text?: string; moduleW: number; height: number; fg: string; bg: string; quiet: number; showText: boolean }): string {
  const w = (modules.length + o.quiet * 2) * o.moduleW, th = o.showText && o.text ? 20 : 0, h = o.height + th + 8;
  let bars = '', i = 0;
  while (i < modules.length) { if (modules[i] === '1') { let j = i; while (j < modules.length && modules[j] === '1') j++; bars += `M${(o.quiet + i) * o.moduleW} 4h${(j - i) * o.moduleW}v${o.height}h-${(j - i) * o.moduleW}z`; i = j; } else i++; }
  const esc = (o.text ?? '').replace(/[<>&"]/g, c => `&#${c.charCodeAt(0)};`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${o.bg}"/><path d="${bars}" fill="${o.fg}"/>${th ? `<text x="${w / 2}" y="${h - 5}" text-anchor="middle" font-family="monospace" font-size="14" fill="${o.fg}">${esc}</text>` : ''}</svg>`;
}
