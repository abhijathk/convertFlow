// Review > Thesaurus. There is no word list inside the editor, so a lookup sends the single word to datamuse.com and the
// person is told so before they press the button.
export const THESAURUS_HOST = 'api.datamuse.com';
export const cleanLookup = (s: string): string => s.trim().replace(/\s+/g, ' ').slice(0, 40);
export const validLookup = (s: string) => /^[\p{L}][\p{L}'’ -]*$/u.test(cleanLookup(s));
export interface Match { word: string; score: number }
export function parseMatches(json: unknown, exclude = ''): string[] {
  if (!Array.isArray(json)) return [];
  const seen = new Set<string>([exclude.toLowerCase()]);
  return json.filter((x): x is Match => !!x && typeof (x as Match).word === 'string').sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).map((x) => x.word.trim()).filter((w) => w && w.length <= 40 && !seen.has(w.toLowerCase()) && seen.add(w.toLowerCase())).slice(0, 30);
}
export type Fetcher = (url: string) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;
export async function lookup(word: string, fetcher: Fetcher = (u) => fetch(u)): Promise<{ synonyms: string[]; related: string[] }> {
  const w = cleanLookup(word);
  if (!validLookup(w)) throw new Error('Select or type a single word (letters only) to look up.');
  const get = async (rel: string) => { const r = await fetcher(`https://${THESAURUS_HOST}/words?${rel}=${encodeURIComponent(w)}&max=40`); if (!r.ok) throw new Error('The thesaurus service did not answer. Try again later.'); return parseMatches(await r.json(), w); };
  const synonyms = await get('rel_syn');
  const related = synonyms.length < 6 ? (await get('ml')).filter((x) => !synonyms.includes(x)) : [];
  return { synonyms, related };
}
