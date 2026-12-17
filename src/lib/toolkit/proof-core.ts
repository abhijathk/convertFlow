// Spelling and basic grammar checks. Spelling uses the Hunspell en_US dictionary through nspell (data in public/dict, loaded
// the first time it is needed); the grammar rules are a short, honest list of patterns that are almost always mistakes.
import { ToolError } from './define';

export interface Speller { correct(w: string): boolean; suggest(w: string): string[]; add(w: string): void }
export type DictLoader = () => Promise<{ aff: Uint8Array; dic: Uint8Array }>;

let loader: DictLoader = async () => {
  const inNode = typeof process !== 'undefined' && !!process.versions?.node && (typeof window === 'undefined' || /jsdom/i.test(navigator.userAgent));
  if (inNode) {
    // Tests and server runs read the files straight from disk.
    const spec = 'node:fs/promises';
    const fs = (await import(/* @vite-ignore */ spec)) as typeof import('node:fs/promises');
    return { aff: await fs.readFile('public/dict/en.aff'), dic: await fs.readFile('public/dict/en.dic') };
  }
  const get = async (name: string) => {
    const r = await fetch(`/dict/${name}`);
    if (!r.ok) throw new ToolError('The dictionary could not be downloaded. Check your connection and try again.');
    return new Uint8Array(await r.arrayBuffer());
  };
  const [aff, dic] = await Promise.all([get('en.aff'), get('en.dic')]);
  return { aff, dic };
};
export const setDictLoader = (l: DictLoader) => { loader = l; cached = null; };
let cached: Promise<Speller> | null = null;
export function loadSpeller(): Promise<Speller> {
  cached ??= (async () => {
    const [{ default: nspell }, dict] = await Promise.all([import('nspell'), loader()]);
    // nspell reads text (Buffers stringify to text, a plain Uint8Array would not), so decode the bytes first.
    const text = (b: Uint8Array) => new TextDecoder('utf-8').decode(b);
    return (nspell as unknown as (d: { aff: string; dic: string }) => Speller)({ aff: text(dict.aff), dic: text(dict.dic) });
  })();
  cached.catch(() => { cached = null; });
  return cached;
}

/** Common British spellings, accepted when the dictionary only knows the American form. */
export function americanForms(w: string): string[] {
  const l = w.toLowerCase(), out = new Set<string>();
  const rules: [RegExp, string][] = [[/our(s|ed|ing|able|ite)?$/, 'or$1'], [/ise(s|d)?$/, 'ize$1'], [/ising$/, 'izing'], [/isation(s)?$/, 'ization$1'], [/yse(s|d)?$/, 'yze$1'], [/ysing$/, 'yzing'], [/tre(s)?$/, 'ter$1'], [/ence(s)?$/, 'ense$1'], [/ogue(s)?$/, 'og$1'], [/ll(ed|ing|er|ers)$/, 'l$1'], [/ae/, 'e'], [/oe/, 'e'], [/ou/, 'o']];
  for (const [re, to] of rules) if (re.test(l)) out.add(l.replace(re, to));
  return [...out].filter((x) => x !== l);
}

/** Puts suggestions that undo a swapped-letter typo (teh → the) first, then keeps the dictionary's own order. */
export function rankSuggestions(word: string, list: string[]): string[] {
  const w = word.toLowerCase();
  const swapped = (c: string) => { const x = c.toLowerCase(); if (x.length !== w.length) return false; let d = 0; for (let i = 0; i < w.length; i++) if (w[i] !== x[i]) { if (d || w[i] !== x[i + 1] || w[i + 1] !== x[i]) return false; d = 1; i++; } return d === 1; };
  return [...list.filter(swapped), ...list.filter((c) => !swapped(c))];
}
export interface Misspelling { word: string; index: number; line: number; column: number; suggestions: string[]; count?: number }
const WORD = /[\p{L}][\p{L}\p{M}'’]*[\p{L}\p{M}]|[\p{L}]/gu;
const SKIP = /(?:https?:\/\/|www\.)\S+|[\w.+-]+@[\w-]+\.[\w.-]+/g;

export interface SpellOpts { british?: boolean; ignoreCaps?: boolean; ignoreWords?: string[]; maxSuggestions?: number }
export function lineCol(text: string, index: number): [number, number] {
  const before = text.slice(0, index), line = before.split('\n').length;
  return [line, index - before.lastIndexOf('\n')];
}
export function findMisspellings(text: string, sp: Speller, o: SpellOpts = {}): Misspelling[] {
  const ignore = new Set((o.ignoreWords ?? []).map((w) => w.toLowerCase()));
  const masked = text.replace(SKIP, (m) => ' '.repeat(m.length));
  const out: Misspelling[] = [];
  for (const m of masked.matchAll(WORD)) {
    const raw = m[0].replace(/’/g, "'"), word = raw.replace(/^'+|'+$/g, '');
    if (!word || ignore.has(word.toLowerCase())) continue;
    if (o.ignoreCaps !== false && word.length > 1 && word === word.toUpperCase()) continue;
    if (/\d/.test(word) || sp.correct(word) || sp.correct(word.toLowerCase()) && word[0] === word[0].toUpperCase() && word.slice(1) === word.slice(1).toLowerCase()) continue;
    if (/^[A-Z][a-z]+(?:[A-Z][a-z]+)+$/.test(word)) continue; // CamelCase names
    if (o.british && americanForms(word).some((a) => sp.correct(a))) continue;
    const [line, column] = lineCol(text, m.index!);
    out.push({ word, index: m.index!, line, column, suggestions: rankSuggestions(word, sp.suggest(word)).slice(0, o.maxSuggestions ?? 5) });
  }
  return out;
}
export function groupMisspellings(list: Misspelling[]): Misspelling[] {
  const by = new Map<string, Misspelling>();
  for (const m of list) { const k = m.word.toLowerCase(), f = by.get(k); if (f) f.count = (f.count ?? 1) + 1; else by.set(k, { ...m, count: 1 }); }
  return [...by.values()];
}
/** Replaces every misspelling that has a suggestion, keeping the original capitalisation style. */
export function autocorrect(text: string, list: Misspelling[]): { text: string; fixes: [string, string][] } {
  let out = text; const fixes: [string, string][] = [];
  for (const m of [...list].sort((a, b) => b.index - a.index)) {
    const s = m.suggestions[0]; if (!s) continue;
    const fixed = m.word === m.word.toUpperCase() && m.word.length > 1 ? s.toUpperCase() : /^[A-Z]/.test(m.word) && /^[a-z]/.test(s) ? s[0].toUpperCase() + s.slice(1) : s;
    out = out.slice(0, m.index) + fixed + out.slice(m.index + m.word.length); fixes.unshift([m.word, fixed]);
  }
  return { text: out, fixes };
}

// ── Grammar ──
export interface GrammarIssue { rule: string; message: string; index: number; line: number; text: string; fix?: string }
const VOWEL_SOUND_EXCEPTIONS = /^(hour|honest|honou?r|heir|herb)/i, CONSONANT_SOUND = /^(uni([^nmd]|$)|use|usu|uti|eu|one|once|ubiq)/i;
export function checkGrammar(text: string): GrammarIssue[] {
  const issues: GrammarIssue[] = [];
  const add = (rule: string, message: string, index: number, len: number, fix?: string) => { const [line] = lineCol(text, index); issues.push({ rule, message, index, line, text: text.slice(index, index + len), fix }); };
  for (const m of text.matchAll(/\b([\p{L}']+)(\s+)\1\b/giu)) if (!/^\d+$/.test(m[1]) && !/^(that|had)$/i.test(m[1])) add('repeated-word', `The word “${m[1]}” is repeated.`, m.index!, m[0].length, m[1]);
  for (const m of text.matchAll(/\b(a|an)\s+([\p{L}][\p{L}'-]*)/giu)) {
    const art = m[1].toLowerCase(), w = m[2];
    if (w.length < 2 || w === w.toUpperCase()) continue; // acronyms read by letter name
    const vowel = (/^[aeiou]/i.test(w) && !CONSONANT_SOUND.test(w)) || VOWEL_SOUND_EXCEPTIONS.test(w);
    if (art === 'a' && vowel) add('a-an', `Use “an” before “${w}”.`, m.index!, m[0].length, `${m[1] === 'A' ? 'An' : 'an'} ${w}`);
    else if (art === 'an' && !vowel) add('a-an', `Use “a” before “${w}”.`, m.index!, m[0].length, `${m[1] === 'An' ? 'A' : 'a'} ${w}`);
  }
  for (const m of text.matchAll(/\b(could|should|would|must|might)\s+of\b/gi)) add('of-have', `“${m[1]} of” should be “${m[1]} have”.`, m.index!, m[0].length, `${m[1]} have`);
  for (const m of text.matchAll(/\b(\w+)[ \t]+([,.;:!?])/g)) add('space-before-punctuation', 'Remove the space before the punctuation mark.', m.index!, m[0].length, m[1] + m[2]);
  for (const m of text.matchAll(/([^\s.])\.(?:[ \t]+|[ \t]*\n\s*)([a-z])/g)) { const before = text.slice(Math.max(0, m.index! - 4), m.index! + 1); if (/\b(e\.g|i\.e|etc|vs|Mr|Mrs|Ms|Dr)$/i.test(before) || /\d$/.test(m[1])) continue; add('capital-after-period', 'A new sentence should start with a capital letter.', m.index! + m[0].length - 1, 1, m[2].toUpperCase()); }
  for (const m of text.matchAll(/(?<=\S)[ ]{2,}(?=\S)/g)) add('double-space', 'There is more than one space here.', m.index!, m[0].length, ' ');
  for (const m of text.matchAll(/([!?]){2,}|\.{4,}|,{2,}/g)) add('double-punctuation', 'Repeated punctuation.', m.index!, m[0].length, m[0][0]);
  for (const m of text.matchAll(/\b(your|their|its|there)\s+(welcome|going|coming|doing|being)\b/gi)) add('confusable', `Did you mean “${/^your$/i.test(m[1]) ? "you're" : /^their$/i.test(m[1]) ? "they're" : /^its$/i.test(m[1]) ? "it's" : "they're"}”?`, m.index!, m[0].length);
  for (const m of text.matchAll(/\b(alot|irregardless)\b/gi)) add('common-error', `“${m[1]}” is a common mistake.`, m.index!, m[0].length, ({ alot: 'a lot', irregardless: 'regardless' } as Record<string, string>)[m[1].toLowerCase()]);
  return issues.sort((a, b) => a.index - b.index);
}
export function applyGrammarFixes(text: string, issues: GrammarIssue[]): string {
  let out = text, edge = Infinity;
  for (const i of [...issues].filter((x) => x.fix !== undefined).sort((a, b) => b.index - a.index)) {
    if (i.index + i.text.length > edge) continue; // overlapping fix already applied
    out = out.slice(0, i.index) + i.fix + out.slice(i.index + i.text.length); edge = i.index;
  }
  return out;
}
export const parseWordList = (s: string) => s.split(/[\s,;]+/).map((w) => w.trim()).filter(Boolean);
/** Applies every available fix, repeating a few times because one fix can reveal or overlap another. */
export function fixGrammar(text: string): { text: string; count: number } {
  let out = text, count = 0;
  for (let i = 0; i < 4; i++) { const issues = checkGrammar(out).filter((x) => x.fix !== undefined); if (!issues.length) break; const next = applyGrammarFixes(out, issues); if (next === out) break; count += issues.length; out = next; }
  return { text: out, count };
}
