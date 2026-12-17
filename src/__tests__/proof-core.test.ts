import { describe, expect, it } from 'vitest';
import { setDictLoader, fixGrammar, americanForms, applyGrammarFixes, autocorrect, checkGrammar, findMisspellings, groupMisspellings, lineCol, loadSpeller, parseWordList } from '../lib/toolkit/proof-core';

describe('spelling', async () => {
  const sp = await loadSpeller();
  it('finds real misspellings with positions and suggestions', () => {
    const r = findMisspellings('The quick brwon fox\njumps ovr the lazy dog.', sp);
    expect(r.map((m) => m.word)).toEqual(['brwon', 'ovr']);
    expect(r[0]).toMatchObject({ line: 1, column: 11 }); expect(r[1]).toMatchObject({ line: 2, column: 7 });
    expect(r[0].suggestions).toContain('brown'); expect(r[1].suggestions.length).toBeGreaterThan(0);
  });
  it('leaves correct words, names, caps, numbers, links and ignored words alone', () => {
    expect(findMisspellings('Paris is nice. NASA and FBI. Visit https://exmple.com or me@exmple.org. Route 66, A1B2.', sp)).toEqual([]);
    expect(findMisspellings('Zorblax rules', sp, { ignoreWords: ['zorblax'] })).toEqual([]);
    expect(findMisspellings("It's don't can’t", sp)).toEqual([]);
    expect(findMisspellings('GreenSock and YouTube', sp)).toEqual([]);
    expect(findMisspellings('NASAA is odd', sp, { ignoreCaps: false }).length).toBe(1);
  });
  it('can accept British spellings', () => {
    expect(findMisspellings('colour organise centre', sp).map((m) => m.word)).toEqual(['colour', 'organise', 'centre']);
    expect(findMisspellings('colour organise centre', sp, { british: true })).toEqual([]);
    expect(americanForms('colour')).toContain('color'); expect(americanForms('cat')).toEqual([]);
  });
  it('groups and autocorrects', () => {
    const list = findMisspellings('teh cat and Teh dog and TEH bird recieve', sp);
    expect(groupMisspellings(list).find((m) => m.word.toLowerCase() === 'teh')!.count).toBe(2) // TEH in capitals is ignored;
    const fixed = autocorrect('I recieve teh mail', findMisspellings('I recieve teh mail', sp));
    expect(fixed.text).toBe('I receive the mail'); expect(fixed.fixes).toEqual([['recieve', 'receive'], ['teh', 'the']]);
    expect(autocorrect('Recieve', findMisspellings('Recieve', sp)).text).toBe('Receive');
    expect(autocorrect('fine text', []).text).toBe('fine text');
  });
  it('maps positions to lines', () => { expect(lineCol('ab\ncd', 4)).toEqual([2, 2]); expect(lineCol('abc', 0)).toEqual([1, 1]); expect(parseWordList('a, b;c\nd')).toEqual(['a', 'b', 'c', 'd']); });
});
describe('grammar', () => {
  const rules = (t: string) => checkGrammar(t).map((i) => i.rule);
  it('catches the patterns it claims to', () => {
    expect(rules('This is is wrong.')).toEqual(['repeated-word']);
    expect(rules('I ate a apple and an banana.')).toEqual(['a-an', 'a-an']);
    expect(rules('You could of won.')).toEqual(['of-have']);
    expect(rules('Hello , world .')).toEqual(['space-before-punctuation', 'space-before-punctuation']);
    expect(rules('It ended. then we left.')).toEqual(['capital-after-period']);
    expect(rules('Too  many spaces here')).toEqual(['double-space']);
    expect(rules('Really?? Yes....')).toEqual(['double-punctuation', 'double-punctuation']);
    expect(rules('Your welcome, I like it alot')).toEqual(['confusable', 'common-error']);
  });
  it('does not flag fine text', () => {
    expect(rules('An hour later, a university student ate an honest meal. We use a unit. That that is fine; it had had its day. See e.g. this, i.e. that. He paid $3.50 then left.')).toEqual([]);
    expect(rules('An NBA player and a FBI agent.')).toEqual([]);
    expect(rules('')).toEqual([]);
  });
  it('applies fixes without overlapping edits', () => {
    expect(fixGrammar('This is is a apple .').text).toBe('This is an apple.');
    const t = 'I could of left , alot  ways';
    const out = applyGrammarFixes(t, checkGrammar(t));
    expect(out).toContain('could have'); expect(out).toContain('a lot'); expect(out).not.toContain(' ,');
  });
});

describe('dictionary loading', () => {
  it('works when the files arrive as plain Uint8Arrays (as fetch gives them in a browser)', async () => {
    const fs = await import('node:fs/promises');
    setDictLoader(async () => ({ aff: new Uint8Array(await fs.readFile('public/dict/en.aff')), dic: new Uint8Array(await fs.readFile('public/dict/en.dic')) }));
    const sp = await loadSpeller();
    expect(findMisspellings('This is a fine sentense.', sp).map((m) => m.word)).toEqual(['sentense']);
  });
});
