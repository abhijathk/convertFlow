// What a calculator's input boxes accept, checked before it runs (runTool). Number boxes carry their own limits
// (min/max, see clampOpts); text boxes that take a measurement ("2.4k", "10 nF", "0.5") are checked here by the
// quantity their label names, so a negative mass, resistance or time, a temperature below absolute zero, or letters
// where a number belongs get a plain message instead of a meaningless result.
import type { ToolDef, ToolOpts, ToolOption } from './types';

type Rule = { re: RegExp; kelvin?: boolean; celsius?: boolean };
// Measurements that can't be negative. Voltages are left out where a negative value is meaningful (op-amp inputs).
const NON_NEGATIVE: RegExp[] = [
  /\(Ω|resistance|impedance|\bR[0-9]\b|\bRds|Rθ/i, /\(F\)|capacitance/i, /\(H\)|inductance/i, /\(Hz\)|frequency|baud|clock/i,
  /\bmass\b|\(g\)|\bm \(g\)/i, /volume|\(mL\)|(^|\s)V[₁₂](?=\s|\(|$)/i, /concentration|\(mol\/L\)|(^|\s)C[₁₂](?=\s|\(|$)/i, /amount \(mol|\(mol\)/i,
  /pressure|\(atm\)|(^|\s)P[₁₂](?=\s|\(|$)/i, /\(Ah\)|capacity/i, /\(W\)|power to/i, /turns\b/i, /length|diameter|\(m\)|\(mm\)/i,
  /density/i, /specific heat/i, /electrons/i, /van.t hoff/i, /\bK[bf] \(/i, /power factor/i, /gate charge|\bQg\b/i,
  /current \(A\)|current Ic|load current|output current|drive current/i, /time \(s\)|^time\b/i, /ripple/i,
  /(supply|bus|cell|bank|input|output|excitation|drive|reference) voltage/i, /^voltage \(V\)/i,
  /\(k?Wh\)|energy use/i, /distance|\(km\)/i, /diagonal|inches/i, /\bTBW\b|\(GB\)|memory size|\(bytes\)/i, /hours/i, /price/i,
  /frames per second/i, /velocity factor/i, /permittivity/i,
];
const KELVIN = /\(K\)|T[₁₂] \(K\)/;
const CELSIUS = /\(°C\)|°C\)/;
// Boxes where letters, signs or hex digits are the point (number systems, hex maths, segment codes) are never checked.
const SKIP_MODE = /^(number-systems|hex-tools|digital-design--seg)/;
const HEX = /^\s*(0x)?[0-9a-f]+\s*$/i, RCODE = /^\s*(\d+([.,]\d+)?\s*[RrKkMmGg]?\d*|[RrKkMm]\d+)\s*(Ω|ohms?)?\s*$/;

// a number with an optional SI prefix or unit after it: 0.5, 2.4k, 4k7, 10 nF, 1e-6, 3,3
const NUM = /^\s*([+\-−]?)\s*(\d+(?:[.,]\d+)?|[.,]\d+)(?:\s*e[+\-]?\d+)?\s*(?:[pnuµμmkKMG]?(?:F|H|Hz|Ω|ohms?|V|A|W|s|g|L|l|mol|atm|Pa|bar|°C|K|%)?|[kKMGRrmuµμnp]\d+)\s*$/;
const plain = (l: string) => l.replace(/\s*\((?:blank|optional)[^)]*\)/i, '').trim();

/** The first problem with the boxes of the open screen, as a sentence, or '' when they are fine. */
export function fieldProblem(def: ToolDef, opts: ToolOpts): string {
  const mode = typeof opts.mode === 'string' ? opts.mode : '';
  if (SKIP_MODE.test(mode)) return '';
  for (const o of def.options ?? []) {
    if (o.type !== 'text' || (mode && !o.key.startsWith(mode + '.'))) continue;
    const label = o.label ?? o.key, v = String(opts[o.key] ?? '').trim();
    if (!v) continue;
    if (/\(hex\)/i.test(label)) { if (!HEX.test(v)) return `Enter hex digits (0–9, A–F) for ${plain(label)}.`; continue; }
    if (/4\.7k, 2M2/.test(label)) { if (!RCODE.test(v)) return 'Enter a resistance such as 470, 4.7k, 4k7 or 2M2.'; continue; }
    // ring and shoe sizes can be letters (UK and Australian ring sizes run A to Z½); the tool checks them itself
    if (/^size$/i.test(label.trim())) continue;
    // a box that starts with a plain number takes a number (not boxes for hex, patterns or characters)
    // (optional boxes that start blank count when their label names a measurement, like a divider's load resistance)
    const measure = NON_NEGATIVE.some(r => r.test(label)) || KELVIN.test(label) || CELSIUS.test(label), d = String(o.default ?? '');
    if (!(NUM.test(d) || (d.trim() === '' && measure)) || /hex|0x|pattern|characters|formula|name/i.test(label)) continue;
    const m = NUM.exec(v);
    if (!m) return `Enter a number for ${plain(label)}.`;
    if (!measure) continue;
    const n = Number((m[1] === '−' ? '-' : m[1]) + m[2].replace(',', '.'));
    if (KELVIN.test(label)) { if (n <= 0) return `${plain(label)} must be above 0 K.`; continue; }
    if (CELSIUS.test(label)) { if (n < -273.15) return `${plain(label)} is below absolute zero (−273.15 °C).`; continue; }
    if (n < 0) return `${plain(label)} can't be negative.`;
  }
  return '';
}

// Counts that only make sense as whole numbers: the calculation rounds them, and the form says so.
export const WHOLE = new Set([
  'coordination-organometallic--cft.n1', 'coordination-organometallic--cft.n2', 'coordination-organometallic--om.n1', 'coordination-organometallic--om.n2', 'coordination-organometallic--om.n3',
  'i2c.r', 'i2c.w', 'spi.bytes', 'analog-design--filter.order', 'electronics-calculators--led.n', 'loan.grace',
  'computer-hardware-calculators--uart.bytes', 'computer-hardware-calculators--uart.data', 'computer-hardware-calculators--uart.stop',
  'digital-design--regdec.bits', 'electronics-calculators--adc.bits', 'electronics-calculators--adc.code', 'electronics-calculators--pwm.bits',
  'synthesis-studio--route.max', 'computer-hardware-calculators--cache.addr', 'computer-hardware-calculators--cache.line', 'computer-hardware-calculators--raid.disks',
  'computer-hardware-calculators--psu.drives', 'power-design--packs.p', 'power-design--packs.s', 'solution-calculators--serial.steps',
]);
export const isWhole = (o: Pick<ToolOption, 'key'>) => WHOLE.has(o.key);

/**
 * Which keys a box needs. Boxes with a pad get the app's own keypad, which shows only those keys (phone number pads
 * often have no minus sign, and none has hex letters or SI prefixes); mode is the phone keyboard to fall back to.
 */
export type Pad = 'decimal' | 'whole' | 'hex' | 'binary' | 'measure';
export type Keyboard = { pad: Pad | null; mode: 'decimal' | 'numeric' | 'text'; sign: boolean; caps: 'off' | 'characters' | 'sentences'; extra: string[] };
const NO_SIGN = /width|height|viewport|seed|divisor|target voltage|code|ratio|÷/i;
export const PREFIXES = ['p', 'n', 'µ', 'm', 'k', 'M', 'G'];
// SI prefixes only where the quantity takes them (4.7k Ω, 10n F, 16M Hz, 64k bytes)
const TAKES_PREFIX = /code or value|Ω|ohm|\((?:F|H|Hz|s|W|C|A|V)\)|bytes|resistance|capacitance|inductance|frequency|clock/i;
// boxes that hold words, formulas or mixed text always get the phone keyboard
const WORDS = /name|formula|salt|species|gas \(|gas$|element|reagent|unit\b|search|address|code\)|letter|description|notes?|title|author|category|language|email|website|ka values|ksp|reaction quotient|substituent|characters|pattern|date|time zone|binary|0b|inf|nan/i;
export function keyboardFor(o: Pick<ToolOption, 'key' | 'type' | 'label' | 'min' | 'default'>): Keyboard {
  const label = o.label ?? o.key, mode = o.key.split('.')[0];
  const negOk = !NON_NEGATIVE.some(r => r.test(label)) && !KELVIN.test(label) && !NO_SIGN.test(label);
  if (o.type === 'number') {
    const whole = isWhole(o);
    return { pad: whole ? 'whole' : 'decimal', mode: whole ? 'numeric' : 'decimal', sign: negOk && !(typeof o.min === 'number' && o.min >= 0) && !whole, caps: 'off', extra: [] };
  }
  const phone: Keyboard = { pad: null, mode: 'text', sign: false, caps: /name|title|description|notes?|message|label|address|subject/i.test(label) ? 'sentences' : 'off', extra: [] };
  if (o.type !== 'text') return { ...phone, caps: 'off' };
  // a ring or shoe size can be a letter (UK L, N½), so it keeps the phone keyboard
  if (/^size$/i.test(label.trim())) return phone;
  const d = String(o.default ?? '');
  if (!/binary|0b|inf|nan|decimal/i.test(label) && (/\(hex\b|\bhex\)|\(hex,|\bhex\b.*\(|as hex/i.test(label) || (/^hex-tools/.test(mode) && /^[\s0-9a-fx]+$/i.test(d) && d.trim() !== ''))) {
    return { pad: 'hex', mode: 'text', sign: false, caps: 'characters', extra: /\s/.test(d) || /bytes|data/i.test(label) ? [' '] : [] };
  }
  if (/\(bin(ary)?\)/i.test(label) && /^[01\s]+$/.test(d)) return { pad: 'binary', mode: 'numeric', sign: false, caps: 'off', extra: /\s/.test(d) ? [' '] : [] };
  if (/4\.7k, 2M2/.test(label)) return { pad: 'measure', mode: 'text', sign: false, caps: 'off', extra: ['R', 'k', 'M', 'G'] };
  if (SKIP_MODE.test(mode) || WORDS.test(label)) return phone;
  // a measurement: shorthand like 4.7k or 10n, or a number box that may be left blank ("V₂ (blank = unknown)")
  const blankNumber = d.trim() === '' && (/\((?:blank|optional)|blank =|, optional\)/i.test(label) || /\([^)]*Ω/.test(label) || /\((?:[^)]*\b(?:L|mL|J|kJ|V|A|W|g|%|Ω|K|°C|M|mol|atm|Pa|s|Hz|F|H)\b)/.test(label));
  if (NUM.test(d) || blankNumber) {
    return { pad: 'measure', mode: 'text', sign: negOk || CELSIUS.test(label), caps: 'off', extra: TAKES_PREFIX.test(label) ? PREFIXES : [] };
  }
  return phone;
}
