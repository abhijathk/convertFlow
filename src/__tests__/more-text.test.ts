import { describe, expect, it } from 'vitest';
import { anagramGroups, areAnagrams, buildRegex, cite, decorate, isPalindrome, keywordDensity, longestPalindrome, merge3, mirror, ngrams, parseAuthors, sentenceCase, smallCaps, subscript, superscript, syllableLine, syllables, titleCase, upsideDown, wordFrequency, zalgo, SYMBOLS, KAOMOJI, italicsToHtml, type Source } from '../lib/toolkit/more-text';

describe('word analysis', () => {
  it('counts words, keeps ties alphabetical, and can drop stop words', () => {
    const r = wordFrequency('The cat and the dog. The CAT!', { minLength: 1, stop: false, top: 10 });
    expect(r.rows.map((x) => [x.term, x.count])).toEqual([['the', 3], ['cat', 2], ['and', 1], ['dog', 1]]);
    expect(r.total).toBe(7);
    expect(r.unique).toBe(4);
    expect(wordFrequency('The cat and the dog.', { minLength: 1, stop: true, top: 10 }).rows.map((x) => x.term)).toEqual(['cat', 'dog']);
    expect(wordFrequency('it’s a dog-friendly café', { minLength: 1, stop: false, top: 9 }).rows.map((x) => x.term)).toContain('dog-friendly');
  });
  it('counts phrases', () => {
    expect(ngrams('red apple red apple green apple', 2, 5, false)[0]).toMatchObject({ term: 'red apple', count: 2 });
    expect(ngrams('a b a b', 3, 5, false).map((x) => x.term)).toEqual(['a b a', 'b a b']);
  });
  it('measures keyword density as share of the page', () => {
    const text = 'blue widgets are great. buy blue widgets today. blue widgets ship fast.';
    const d = keywordDensity(text, 2, 3, true);
    expect(d.total).toBe(12);
    expect(d.rows[0]).toMatchObject({ term: 'blue widgets', count: 3 });
    expect(d.rows[0].percent).toBeCloseTo((3 * 2 * 100) / 12, 5);
  });
  it('checks anagrams and groups them', () => {
    expect(areAnagrams('Listen', 'Silent')).toBe(true);
    expect(areAnagrams('Dormitory', 'dirty room!')).toBe(true);
    expect(areAnagrams('abc', 'ABC')).toBe(false);
    expect(areAnagrams('abc', 'abd')).toBe(false);
    expect(anagramGroups('listen silent enlist tinsel google banana')).toEqual([['listen', 'silent', 'enlist', 'tinsel']]);
  });
  it('finds palindromes', () => {
    expect(isPalindrome('A man, a plan, a canal: Panama')).toBe(true);
    expect(isPalindrome('Hello')).toBe(false);
    expect(isPalindrome('12321')).toBe(true);
    expect(isPalindrome('')).toBe(false);
    expect(longestPalindrome('abaxyzzyxf')).toBe('xyzzyx');
    expect(longestPalindrome('abcd')).toBe('');
    expect(longestPalindrome('Was it a car or a cat I saw?')).toBe('Was it a car or a cat I saw');
  });
  it('estimates syllables for common words', () => {
    const cases: Record<string, number> = { cat: 1, water: 2, beautiful: 3, syllable: 3, banana: 3, jumped: 1, wanted: 2, table: 2, apple: 2, make: 1, hello: 2, radio: 3, people: 2, the: 1, strength: 1, computer: 3, education: 4, nation: 2, station: 2, delicious: 3, musician: 3, vacation: 3 };
    for (const [w, n] of Object.entries(cases)) expect(syllables(w), w).toBe(n);
    expect(syllables('')).toBe(0);
    expect(syllableLine('An old silent pond')).toBe(5);
    expect(syllableLine('A frog jumps into the pond')).toBe(7);
  });
});

describe('text effects', () => {
  it('flips, mirrors and decorates', () => {
    expect(upsideDown('hello')).toBe('ollǝɥ');
    expect(mirror('pa')).toBe('aq');
    expect(decorate('ab c', 'strikethrough')).toBe('a̶b̶ c̶');
    expect(superscript('x2')).toBe('ˣ²');
    expect(subscript('H2O')).toBe('ₕ₂ₒ');
    expect(smallCaps('Abc')).toBe('ᴀʙᴄ');
  });
  it('adds zalgo marks without changing the letters', () => {
    let s = 7;
    const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const z = zalgo('abc d', 4, rng);
    expect([...z.normalize('NFD')].filter((c) => !/[̀-ͯ]/.test(c)).join('')).toBe('abc d');
    expect(z.length).toBeGreaterThan(10);
    expect(zalgo('hi', 3, () => 0.5)).toBe(zalgo('hi', 3, () => 0.5));
  });
  it('has symbol and kaomoji collections', () => {
    expect(Object.keys(SYMBOLS).length).toBeGreaterThan(8);
    for (const v of Object.values(SYMBOLS)) expect(v.split(' ').length).toBeGreaterThan(5);
    expect(Object.keys(KAOMOJI)).toEqual(expect.arrayContaining(['Happy', 'Shrug', 'Table flip']));
  });
});

describe('citations', () => {
  const base: Source = { type: 'book', authors: parseAuthors('Smith, John A.; Doe, Jane'), title: 'Learning To Code', container: '', year: '2020', month: '', day: '', publisher: 'Pearson', city: 'New York', edition: '', volume: '', issue: '', pages: '', doi: '', url: '', accessed: '' };
  it('parses authors, including organisations', () => {
    expect(parseAuthors('Smith, John A.; Doe, Jane')).toEqual([{ last: 'Smith', first: 'John A.' }, { last: 'Doe', first: 'Jane' }]);
    expect(parseAuthors('World Health Organization')).toEqual([{ last: 'World Health Organization', first: '', org: true }]);
  });
  it('formats a book in every style', () => {
    const c = cite(base);
    expect(c.apa).toBe('Smith, J. A., & Doe, J. (2020). *Learning to code*. Pearson.');
    expect(c.mla).toBe('Smith, John A., and Jane Doe. *Learning to Code*. Pearson, 2020.');
    expect(c.chicago).toBe('Smith, John A., and Jane Doe. 2020. *Learning to Code*. New York: Pearson.');
    expect(c.harvard).toBe('Smith, J.A. and Doe, J. (2020) *Learning to Code*. New York: Pearson.');
    expect(c.ieee).toBe('J. A. Smith and J. Doe, *Learning to Code*. New York: Pearson, 2020.');
    expect(c.bibtex).toContain('@book{smith2020learning,');
    expect(c.bibtex).toContain('author = {Smith, John A. and Doe, Jane},');
  });
  it('formats a journal article', () => {
    const c = cite({ ...base, type: 'article', authors: parseAuthors('Smith, John'), title: 'Deep Learning in Practice', container: 'Journal Of AI', year: '2019', volume: '12', issue: '3', pages: '45-67', doi: '10.1000/xyz', publisher: '', city: '' });
    expect(c.apa).toBe('Smith, J. (2019). Deep learning in practice. *Journal of AI*, *12*(3), 45–67. https://doi.org/10.1000/xyz');
    expect(c.mla).toBe('Smith, John. "Deep Learning in Practice." *Journal of AI*, vol. 12, no. 3, 2019, pp. 45–67, https://doi.org/10.1000/xyz.');
    expect(c.chicago).toBe('Smith, John. 2019. "Deep Learning in Practice." *Journal of AI* 12 (3): 45–67. https://doi.org/10.1000/xyz.');
    expect(c.ieee).toContain('J. Smith, "Deep learning in practice," *Journal of AI*, vol. 12, no. 3, pp. 45–67, 2019, doi: 10.1000/xyz.');
    expect(c.bibtex).toContain('pages = {45--67},');
  });
  it('formats a web page, with and without an author', () => {
    const w = { ...base, type: 'web' as const, authors: parseAuthors('Lee, Ann'), title: 'Why sleep matters', container: 'Health Weekly', year: '2023', month: '4', day: '9', url: 'https://example.com/sleep', publisher: '', city: '', accessed: '2 May 2023' };
    expect(cite(w).apa).toBe('Lee, A. (2023, April 9). *Why sleep matters*. Health Weekly. https://example.com/sleep');
    expect(cite(w).mla).toContain('Lee, Ann. "Why Sleep Matters." *Health Weekly*, 9 Apr. 2023, https://example.com/sleep. Accessed 2 May 2023.');
    expect(cite({ ...w, authors: [] }).apa.startsWith('*Why sleep matters*.')).toBe(true);
  });
  it('shortens long author lists the way each style does', () => {
    const many = parseAuthors('A, Ann; B, Bob; C, Cy; D, Di');
    const c = cite({ ...base, authors: many });
    expect(c.mla).toContain('A, Ann, et al.');
    expect(c.harvard).toContain('A, A. et al.');
    expect(c.apa.startsWith('A, A., B, B., C, C., & D, D. (2020)')).toBe(true);
  });
  it('asks for what is missing and escapes BibTeX specials', () => {
    expect(() => cite({ ...base, title: '' })).toThrow(/title/);
    expect(() => cite({ ...base, authors: [] })).toThrow(/author/);
    expect(cite({ ...base, authors: parseAuthors('Smith, J'), publisher: 'A & B Press' }).bibtex).toContain('publisher = {A \\& B Press}');
  });
  it('converts title case and sentence case sensibly', () => {
    expect(sentenceCase('The Rise Of NASA: A New Era')).toBe('The rise of NASA: A new era');
    expect(titleCase('the art of war: a study in tactics')).toBe('The Art of War: A Study in Tactics');
    expect(italicsToHtml('a *b* <c>')).toBe('a <i>b</i> &lt;c>');
  });
});

describe('3-way merge', () => {
  it('takes changes made on only one side', () => {
    expect(merge3('a\nb\nc\nd', 'a\nB\nc\nd', 'a\nb\nc\nD')).toEqual({ text: 'a\nB\nc\nD', conflicts: 0 });
    // changes to touching lines are a conflict, as in git
    expect(merge3('a\nb\nc', 'a\nB\nc', 'a\nb\nC').conflicts).toBe(1);
  });
  it('takes the same change from both sides once', () => {
    expect(merge3('a\nb\nc', 'a\nX\nc', 'a\nX\nc')).toEqual({ text: 'a\nX\nc', conflicts: 0 });
  });
  it('marks real conflicts', () => {
    const r = merge3('a\nb\nc', 'a\nX\nc', 'a\nY\nc');
    expect(r.conflicts).toBe(1);
    expect(r.text).toBe('a\n<<<<<<< ours\nX\n=======\nY\n>>>>>>> theirs\nc');
  });
  it('merges insertions and deletions in different places', () => {
    const r = merge3('1\n2\n3\n4\n5', '1\n2\nnew\n3\n4\n5', '1\n2\n3\n5');
    expect(r).toEqual({ text: '1\n2\nnew\n3\n5', conflicts: 0 });
  });
  it('handles one side deleting what the other edited as a conflict', () => {
    const r = merge3('a\nb\nc', 'a\nc', 'a\nB\nc');
    expect(r.conflicts).toBe(1);
  });
});

describe('regex builder', () => {
  it('builds from examples and checks them', () => {
    expect(buildRegex(['AB-123', 'XY-9876'], true).pattern).toBe('^[A-Z]{2}-\\d{3,4}$');
    expect(buildRegex(['2026-03-01', '1999-12-31'], true).pattern).toBe('^\\d{4}-\\d{2}-\\d{2}$');
    expect(buildRegex(['cat', 'horse'], false).pattern).toBe('[a-z]{3,5}');
    expect(buildRegex(['a.b'], true).pattern).toBe('^a\\.b$');
    expect(buildRegex(['x@y.com', 'ab@cd.org'], true).pattern).toBe('^[a-z]{1,2}@[a-z]{1,2}\\.[a-z]{3}$');
  });
  it('refuses examples of different shape or that match the counter-examples', () => {
    expect(() => buildRegex(['AB-123', 'AB123'], true)).toThrow(/share one shape/);
    expect(() => buildRegex([], true)).toThrow(/at least one example/);
    expect(() => buildRegex(['abc', 'abd'], true, ['abe'])).toThrow(/also match: abe/);
    expect(buildRegex(['AB-123'], true, ['ab-123']).pattern).toBe('^AB-123$');
  });
});
