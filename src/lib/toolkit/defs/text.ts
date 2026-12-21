import { consumer as c, sel, num, txt, chk, fmt, ToolError } from '../define';
import { combine, member } from '../combine';
import type { ToolDef, ToolOutput } from '../types';
import { asciiBanner, listConverter } from './dev2';
import {
  CASES, FANCY, perLine, lines, wordList, countSentences, countParagraphs, utf8Bytes,
  topWords, slugify, markdownToHtml, htmlToMarkdown, decodeEntities, diffLines, fancyToPlain, rng,
} from '../text-core';

const T = 'text' as const;
const LIVE = { live: true } as const;
const SAMPLE = 'The quick brown fox jumps over the lazy dog. It was a bright cold day in April, and the clocks were striking thirteen.\n\nA second paragraph goes here, with a few more words to count.';

// ── Counters ─────────────────────────────────────────────────────────────

const wordCounter = c(T, {
  id: 'word-counter', name: 'Word Counter', icon: 'count', ...LIVE,
  description: 'Words, characters, sentences, paragraphs, lines, reading and speaking time, and top keywords.',
  keywords: ['count', 'characters', 'reading time', 'keyword'], example: SAMPLE, placeholder: 'Type or paste text, or drop a .txt file…',
  options: [num('wpm', 'Reading speed (wpm)', 238, 50, 600)],
  run: (s, o): ToolOutput => {
    const words = s.trim() ? (s.trim().match(/\S+/g) ?? []).length : 0;
    const wl = wordList(s);
    const chars = [...s].length;
    const noSpace = [...s.replace(/\s/g, '')].length;
    const longest = wl.reduce((a, b) => (b.length > a.length ? b : a), '');
    const kw = topWords(s, 8);
    const readMin = words / Number(o.wpm || 238);
    const dur = (m: number) => (m < 1 ? `${Math.max(words ? 1 : 0, Math.round(m * 60))} sec` : `${Math.floor(m)} min ${Math.round((m % 1) * 60)} sec`);
    return {
      text: kw.length ? 'Top keywords\n' + kw.map(([w, n]) => `  ${w} × ${n}`).join('\n') : 'No repeated keywords yet.',
      stats: [
        ['Words', fmt(words, 0)], ['Characters', fmt(chars, 0)], ['No spaces', fmt(noSpace, 0)],
        ['Sentences', fmt(countSentences(s), 0)], ['Paragraphs', fmt(countParagraphs(s), 0)],
        ['Lines', fmt(s ? lines(s).length : 0, 0)], ['Unique words', fmt(new Set(wl).size, 0)],
        ['Reading time', dur(readMin)], ['Speaking time', dur(words / 130)],
        ['Avg word length', wl.length ? (wl.join('').length / wl.length).toFixed(1) : '0'],
        ['Longest word', longest || '—'], ['UTF-8 bytes', fmt(utf8Bytes(s), 0)],
      ],
    };
  },
});

const textAnalyzer = c(T, {
  id: 'text-analyzer', name: 'Text Analyzer', icon: 'count', ...LIVE, example: SAMPLE,
  description: 'Readability score, vocabulary richness, sentence length and most-used words.',
  run: s => {
    const wl = wordList(s), sent = Math.max(1, countSentences(s));
    const syll = (w: string) => Math.max(1, (w.toLowerCase().replace(/e$/, '').match(/[aeiouy]+/g) ?? []).length);
    const sy = wl.reduce((a, w) => a + syll(w), 0);
    const flesch = wl.length ? 206.835 - 1.015 * (wl.length / sent) - 84.6 * (sy / wl.length) : 0;
    const grade = wl.length ? 0.39 * (wl.length / sent) + 11.8 * (sy / wl.length) - 15.59 : 0;
    const band = flesch >= 90 ? 'Very easy' : flesch >= 70 ? 'Easy' : flesch >= 60 ? 'Plain English' : flesch >= 50 ? 'Fairly hard' : flesch >= 30 ? 'Hard' : 'Very hard';
    return {
      text: 'Most used words\n' + topWords(s, 12).map(([w, n]) => `  ${w} × ${n}`).join('\n'),
      stats: [['Words', fmt(wl.length, 0)], ['Sentences', fmt(sent, 0)], ['Words / sentence', (wl.length / sent).toFixed(1)], ['Flesch ease', `${flesch.toFixed(0)} (${band})`], ['Grade level', grade.toFixed(1)], ['Vocabulary richness', wl.length ? ((new Set(wl).size / wl.length) * 100).toFixed(0) + '%' : '0%']],
    };
  },
});

// ── Case tools ───────────────────────────────────────────────────────────
const CASE_CHOICES: [string, string][] = [['upper', 'UPPER CASE'], ['lower', 'lower case'], ['title', 'Title Case'], ['capital', 'Capitalize Every Word'], ['sentence', 'Sentence case'], ['camel', 'camelCase'], ['pascal', 'PascalCase'], ['snake', 'snake_case'], ['kebab', 'kebab-case'], ['constant', 'CONSTANT_CASE'], ['train', 'Train-Case'], ['cobol', 'COBOL-CASE'], ['dot', 'dot.case'], ['path', 'path/case'], ['flat', 'flatcase'], ['alternating', 'aLtErNaTiNg'], ['inverse', 'iNVERSE (swap case)']];
const WORDY = new Set(['camel', 'pascal', 'snake', 'kebab', 'constant', 'dot', 'path', 'flat', 'train', 'cobol']);
const applyCase = (k: string, s: string) => (WORDY.has(k) ? perLine(CASES[k])(s) : CASES[k](s));

const caseConverter = c(T, {
  id: 'case-converter', name: 'Case Converter', icon: 'case', ...LIVE, example: 'hello world from the case converter',
  description: 'Convert text to any case: upper, lower, title, sentence, camel, Pascal, snake, kebab, constant, train, COBOL, dot, path, flat, alternating or swapped.',
  keywords: ['uppercase', 'lowercase', 'camelcase', 'snake_case'],
  options: [sel('mode', 'Convert to', CASE_CHOICES)],
  run: (s, o) => applyCase(String(o.mode), s),
});
// ── Line tools ───────────────────────────────────────────────────────────
const lineTool = (id: string, name: string, desc: string, icon: string, fn: (ls: string[], o: Record<string, string | number | boolean>) => string[], options: ToolDef['options'] = []): ToolDef =>
  c(T, { id, name, description: desc, icon, ...LIVE, options, example: 'banana\napple\ncherry\napple\n\nbanana', run: (s, o) => fn(lines(s), o).join('\n') });

const dedupeLines = lineTool('remove-duplicate-lines', 'Remove Duplicate Lines', 'Keep the first occurrence of each line.', 'dedupe', (ls, o) => {
  const seen = new Set<string>();
  return ls.filter(l => {
    let k = o.ignoreCase ? l.toLowerCase() : l;
    if (o.trim) k = k.trim();
    if (seen.has(k)) return false;
    seen.add(k); return true;
  });
}, [chk('ignoreCase', 'Ignore case'), chk('trim', 'Ignore surrounding spaces', true)]);

const sortLines = lineTool('sort-lines', 'Sort Lines', 'Sort alphabetically, naturally, numerically or by length.', 'sort', (ls, o) => {
  const dir = o.order === 'desc' ? -1 : 1;
  const key = (l: string) => (o.ignoreCase ? l.toLowerCase() : l);
  const cmp: Record<string, (a: string, b: string) => number> = {
    alpha: (a, b) => key(a).localeCompare(key(b)),
    natural: (a, b) => key(a).localeCompare(key(b), undefined, { numeric: true }),
    numeric: (a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0),
    length: (a, b) => a.length - b.length,
  };
  return [...ls].sort((a, b) => dir * cmp[String(o.by)](a, b));
}, [sel('by', 'Sort by', [['alpha', 'Alphabetical'], ['natural', 'Natural (file2 before file10)'], ['numeric', 'Numeric'], ['length', 'Length']]), sel('order', 'Order', [['asc', 'Ascending'], ['desc', 'Descending']]), chk('ignoreCase', 'Ignore case', true)]);

const reverseLines = lineTool('reverse-lines', 'Reverse Lines', 'Flip the order of lines.', 'sort', ls => [...ls].reverse());
const shuffleLines = lineTool('shuffle-lines', 'Shuffle Lines', 'Randomly reorder lines.', 'dice', ls => {
  const a = [...ls], r = rng();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
});
const lineNumbers = lineTool('line-numbers', 'Line Numbers', 'Add (or strip) line numbers.', 'count', (ls, o) => {
  if (o.strip) return ls.map(l => l.replace(/^\s*\d+[.):\t ]\s?/, ''));
  const start = Number(o.start) || 1, w = String(start + ls.length - 1).length;
  return ls.map((l, i) => `${o.pad ? String(start + i).padStart(w, '0') : start + i}${o.sep}${l}`);
}, [num('start', 'Start at', 1), txt('sep', 'Separator', '. '), chk('pad', 'Zero-pad'), chk('strip', 'Remove numbers instead')]);

const textCleaner = c(T, {
  id: 'text-cleaner', name: 'Text Cleaner', icon: 'dedupe', ...LIVE,
  description: 'Tidy pasted text in one pass: spaces, blank lines, smart quotes, HTML tags, invisible characters and accents.',
  keywords: ['clean', 'format', 'normalize', 'trim', 'whitespace', 'strip html', 'smart quotes'], example: '  “Smart” quotes — and   odd\u00a0spaces  \n\n\n<b>HTML</b> tags\u200b here  \n  more   text  ',
  options: [chk('trim', 'Trim each line', true), chk('spaces', 'Collapse repeated spaces', true), sel('blank', 'Blank lines', [['keep', 'Keep'], ['collapse', 'Collapse runs to one'], ['remove', 'Remove all']], 'collapse'), sel('quotes', 'Quotes, dashes, ellipses', [['keep', 'Leave as is'], ['straight', 'Make straight'], ['smart', 'Make typographic']]), chk('html', 'Strip HTML tags'), chk('invisible', 'Remove zero-width characters', true), chk('ascii', 'Strip accents'), chk('oneLine', 'Join everything into one line')],
  run: (s, o) => {
    let r = s;
    if (o.html) r = decodeEntities(r.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ''));
    if (o.invisible) r = r.replace(/[\u200b-\u200d\u2060\ufeff]/g, '');
    if (o.quotes === 'straight') r = r.replace(/[“”„‟]/g, '"').replace(/[‘’‚‛]/g, "'").replace(/[—–]/g, '-').replace(/…/g, '...');
    if (o.quotes === 'smart') r = r.replace(/(^|[\s([{\u2014])"/g, '$1“').replace(/"/g, '”').replace(/(^|[\s([{\u2014])'/g, '$1‘').replace(/'/g, '’').replace(/\s?--\s?/g, '—').replace(/\.\.\./g, '…');
    if (o.ascii) r = r.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    r = r.replace(/\u00a0/g, ' ');
    let ls = lines(r);
    if (o.spaces) ls = ls.map(l => l.replace(/[ \t]+/g, ' '));
    if (o.trim) ls = ls.map(l => l.trim());
    if (o.blank === 'remove') ls = ls.filter(l => l.trim());
    else if (o.blank === 'collapse') ls = ls.filter((l, i) => l.trim() || (i > 0 && ls[i - 1].trim()));
    let out = ls.join('\n');
    if (o.oneLine) out = out.replace(/\s*\n\s*/g, ' ').trim();
    return out;
  },
});

const findReplace = c(T, {
  id: 'find-replace', name: 'Find & Replace', icon: 'diff', ...LIVE, example: 'cat sat on the mat. The cat purred.',
  description: 'Find and replace text with optional case matching, whole words or regular expressions.',
  options: [txt('find', 'Find', 'cat'), txt('replace', 'Replace with', 'dog'), chk('regex', 'Regular expression'), chk('matchCase', 'Match case'), chk('whole', 'Whole words')],
  run: (s, o) => {
    const find = String(o.find);
    if (!find) return { text: s, stats: [['Replacements', '0']] };
    let src = o.regex ? find : find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (o.whole) src = `\\b(?:${src})\\b`;
    let re: RegExp;
    try { re = new RegExp(src, 'g' + (o.matchCase ? '' : 'i') + 'u'); } catch (e) { throw new ToolError('Invalid pattern: ' + (e as Error).message); }
    let n = 0;
    const out = s.replace(re, (...a) => { n++; return String(o.replace).replace(/\$(\d|&)/g, (_m, g: string) => (g === '&' ? a[0] : (a[Number(g)] as string) ?? '')); });
    return { text: out, stats: [['Replacements', String(n)]] };
  },
});

// ── Extractors ───────────────────────────────────────────────────────────
const extractor = (id: string, name: string, icon: string, re: RegExp, clean?: (m: string) => string): ToolDef =>
  c(T, {
    id, name, icon, ...LIVE, description: `${name.replace('Extract ', 'Pull every ')} out of any text.`, example: 'Contact hi@example.com or +1 (555) 010-9999, see https://example.com/a?b=1 #news @jelly 3.14 and 42',
    options: [chk('unique', 'Remove duplicates', true), chk('sort', 'Sort A–Z')],
    run: (s, o) => {
      let m = (s.match(re) ?? []).map(x => (clean ? clean(x) : x));
      if (o.unique) m = [...new Set(m)];
      if (o.sort) m.sort((a, b) => a.localeCompare(b));
      return { text: m.join('\n'), stats: [['Found', String(m.length)]] };
    },
  });

const dupWords = c(T, {
  id: 'duplicate-word-finder', name: 'Duplicate Word Finder', icon: 'dedupe', ...LIVE, example: 'This is is a test of the the system, and and it works.',
  description: 'Find words typed twice in a row, and the most repeated words overall.',
  run: s => {
    const hits = [...s.matchAll(/\b([\p{L}\p{N}']+)\s+\1\b/giu)].map(m => m[1]);
    const rep = topWords(s, 10, 1).filter(([, n]) => n > 1);
    return { text: (hits.length ? 'Back-to-back repeats\n' + hits.map(h => `  ${h} ${h}`).join('\n') + '\n\n' : '') + (rep.length ? 'Most repeated\n' + rep.map(([w, n]) => `  ${w} × ${n}`).join('\n') : 'No repeated words.'), stats: [['Back-to-back', String(hits.length)]] };
  },
});
const repPhrases = c(T, {
  id: 'repeated-phrase-finder', name: 'Repeated Phrase Finder', icon: 'dedupe', ...LIVE, example: 'we need to ship the product. we need to ship it fast. ship the product today',
  description: 'Spot phrases of 2–6 words that appear more than once.',
  options: [num('size', 'Words per phrase', 3, 2, 6), num('min', 'Minimum repeats', 2, 2, 20)],
  run: (s, o) => {
    const w = wordList(s), k = Number(o.size), m = new Map<string, number>();
    for (let i = 0; i + k <= w.length; i++) { const p = w.slice(i, i + k).join(' '); m.set(p, (m.get(p) ?? 0) + 1); }
    const r = [...m].filter(([, n]) => n >= Number(o.min)).sort((a, b) => b[1] - a[1]);
    return r.length ? r.map(([p, n]) => `${n} × ${p}`).join('\n') : 'No repeated phrases found.';
  },
});

const whitespaceViz = c(T, {
  id: 'whitespace-visualizer', name: 'Whitespace Visualizer', icon: 'lorem', ...LIVE, example: 'tab\there  two spaces\nline two  nbsp\r\n',
  description: 'Make spaces, tabs, line breaks and invisible characters visible.',
  run: s => s.replace(/ /g, '·').replace(/\t/g, '→   ').replace(/\r/g, '␍').replace(/\n/g, '¶\n').replace(/ /g, '⍽').replace(/​/g, '[ZWSP]').replace(/﻿/g, '[BOM]'),
});

const slugGen = c(T, {
  id: 'slug-generator', name: 'Slug Generator', icon: 'slug', ...LIVE, example: 'Hello, World! This is a Title — with Ünicode',
  description: 'Turn titles into clean URL slugs, one per line.',
  options: [sel('sep', 'Separator', [['-', 'Hyphen (-)'], ['_', 'Underscore (_)']]), num('max', 'Max length (0 = none)', 0, 0, 200)],
  run: (s, o) => lines(s).map(l => { let r = slugify(l, String(o.sep)); if (Number(o.max) > 0) r = r.slice(0, Number(o.max)).replace(/[-_]+$/, ''); return r; }).join('\n'),
});

const LOREM = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum'.split(' ');
const lorem = c(T, {
  id: 'lorem-ipsum', name: 'Lorem Ipsum', icon: 'lorem', input: 'none', description: 'Placeholder paragraphs, sentences or words.',
  options: [sel('unit', 'Generate', [['paragraphs', 'Paragraphs'], ['sentences', 'Sentences'], ['words', 'Words']]), num('count', 'How many', 3, 1, 200), chk('classic', 'Start with “Lorem ipsum dolor sit amet”', true)],
  run: (_s, o) => {
    const r = rng(), word = () => LOREM[Math.floor(r() * LOREM.length)];
    const sentence = (first: boolean) => {
      const n = 8 + Math.floor(r() * 10);
      const w = Array.from({ length: n }, word);
      if (first && o.classic) w.splice(0, 5, 'lorem', 'ipsum', 'dolor', 'sit', 'amet');
      return w.join(' ').replace(/^./, ch => ch.toUpperCase()) + '.';
    };
    const k = Number(o.count);
    if (o.unit === 'words') { const w = Array.from({ length: k }, word); if (o.classic) w.splice(0, Math.min(5, k), ...LOREM.slice(0, 5).slice(0, Math.min(5, k))); return w.join(' '); }
    if (o.unit === 'sentences') return Array.from({ length: k }, (_, i) => sentence(i === 0)).join(' ');
    return Array.from({ length: k }, (_, p) => Array.from({ length: 4 + Math.floor(r() * 3) }, (_, i) => sentence(p === 0 && i === 0)).join(' ')).join('\n\n');
  },
});

// ── Diff ─────────────────────────────────────────────────────────────────
const diffTool = (id: string, name: string, desc: string): ToolDef => c(T, {
  id, name, description: desc, icon: 'diff', input: 'two', live: true, inputLabel: 'Original', input2Label: 'Changed',
  example: 'one\ntwo\nthree\nfour', example2: 'one\nthree\nfour\nfive', options: [chk('ignoreSpace', 'Ignore whitespace'), chk('ignoreCase', 'Ignore case'), chk('onlyChanges', 'Show only changes')],
  run: (a, o, b = '') => {
    const norm = (l: string) => { let r = l; if (o.ignoreSpace) r = r.replace(/\s+/g, ' ').trim(); if (o.ignoreCase) r = r.toLowerCase(); return r; };
    const A = lines(a), B = lines(b);
    const d = diffLines(A.map(norm), B.map(norm));
    let ia = 0, ib = 0;
    const rows = d.map(x => ({ t: x.t, v: x.t === '+' ? B[ib++] : x.t === '-' ? A[ia++] : (ia++, B[ib++]) }));
    const added = rows.filter(r => r.t === '+').length, removed = rows.filter(r => r.t === '-').length;
    const shown = o.onlyChanges ? rows.filter(r => r.t !== ' ') : rows;
    return {
      text: shown.map(r => `${r.t === ' ' ? ' ' : r.t} ${r.v}`).join('\n'),
      stats: [['Added', String(added)], ['Removed', String(removed)], ['Unchanged', String(rows.length - added - removed)], ['Identical', added + removed === 0 ? 'Yes' : 'No']],
    };
  },
});

// ── Markdown ─────────────────────────────────────────────────────────────
const MD_SAMPLE = '# Title\n\nSome **bold**, *italic* and `code`.\n\n## List\n\n- one\n- two\n\n[A link](https://example.com)\n\n| a | b |\n|---|---|\n| 1 | 2 |';
const mdEditor = c(T, {
  id: 'markdown-editor', name: 'Markdown Editor', icon: 'md', ...LIVE, example: MD_SAMPLE, filename: 'document.html',
  description: 'Write Markdown with a live preview. Copy or download the HTML (or switch to the Markdown itself).',
  options: [sel('out', 'Copy / download', [['html', 'HTML'], ['md', 'Markdown']])],
  run: (s, o) => { const html = markdownToHtml(s); return { text: o.out === 'md' ? s : html, html, stats: [['Words', String((s.match(/\S+/g) ?? []).length)], ['Characters', String(s.length)]] }; },
});
const htmlToMd = c(T, { id: 'html-to-markdown', name: 'HTML to Markdown', icon: 'md', ...LIVE, example: '<h1>Title</h1><p>Some <strong>bold</strong> and <a href="https://example.com">a link</a>.</p><ul><li>one</li><li>two</li></ul>', filename: 'converted.md', description: 'Convert HTML to Markdown.', run: s => htmlToMarkdown(s) });

const mdToc = c(T, {
  id: 'markdown-toc', name: 'Markdown TOC', icon: 'lorem', ...LIVE, example: '# Intro\n## Install\n## Usage\n### CLI\n# License', description: 'Generate a linked table of contents from Markdown headings.',
  options: [num('max', 'Deepest heading level', 4, 1, 6), sel('bullet', 'Bullet', [['-', 'Dash'], ['*', 'Asterisk'], ['1.', 'Numbered']])],
  run: (s, o) => {
    let fenced = false; const seen = new Map<string, number>(); const out: string[] = [];
    for (const l of lines(s)) {
      if (/^```/.test(l)) { fenced = !fenced; continue; }
      const m = !fenced && l.match(/^(#{1,6})\s+(.+?)\s*#*$/);
      if (!m || m[1].length > Number(o.max)) continue;
      const base = slugify(m[2].replace(/[`*_[\]]/g, '')), n = seen.get(base) ?? 0; seen.set(base, n + 1);
      out.push(`${'  '.repeat(m[1].length - 1)}${o.bullet} [${m[2].replace(/[`*_]/g, '')}](#${n ? `${base}-${n}` : base})`);
    }
    return out.join('\n');
  },
});
const mdLinks = c(T, {
  id: 'markdown-link-extractor', name: 'Markdown Link Extractor', icon: 'slug', ...LIVE, example: 'See [docs](https://a.dev/docs) and ![logo](https://a.dev/l.png) or <https://b.dev>.', description: 'List every link and image in a Markdown document.',
  run: s => {
    const r: string[] = [];
    for (const m of s.matchAll(/(!?)\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|<(https?:\/\/[^>]+)>/g)) r.push(m[4] ? `link\t${m[4]}` : `${m[1] ? 'image' : 'link'}\t${m[3]}\t${m[2]}`);
    return { text: r.join('\n'), stats: [['Links', String(r.length)]] };
  },
});
const mdFormat = c(T, {
  id: 'markdown-formatter', name: 'Markdown Formatter', icon: 'md', ...LIVE, example: '#Title\n*  item one\n*  item two\n\n\n\nText   with  gaps  \n', filename: 'formatted.md', description: 'Tidy Markdown: heading spacing, bullet style, blank lines and trailing spaces.',
  run: s => lines(s).map(l => l.replace(/\s+$/, '').replace(/^(#{1,6})([^#\s])/, '$1 $2').replace(/^(\s*)[*+]\s+/, '$1- ')).join('\n').replace(/\n{3,}/g, '\n\n').replace(/^(#{1,6} .*)\n(?!\n)/gm, '$1\n\n').trim() + '\n',
});

// ── Fancy text ───────────────────────────────────────────────────────────
const fancyAll = c(T, {
  id: 'fancy-text-generator', name: 'Fancy Text Generator', icon: 'case', ...LIVE, example: 'Hello World', description: 'See your text in every Unicode style at once — copy the one you like.',
  run: s => Object.entries(FANCY).map(([k, f]) => `${k.replace(/([A-Z])/g, ' $1').toLowerCase().padEnd(14)} ${f(s)}`).join('\n'),
});
const fancyPlain = c(T, { id: 'fancy-to-plain-text', name: 'Fancy to Plain Text', icon: 'case', ...LIVE, example: '𝐇𝐞𝐥𝐥𝐨 𝓦𝓸𝓻𝓵𝓭 ⓣⓔⓢⓣ', description: 'Convert styled Unicode text back to normal letters.', run: s => fancyToPlain(s) });

const unicodeInspector = c(T, {
  id: 'unicode-inspector', name: 'Unicode Inspector', icon: 'hash', ...LIVE, example: 'Café 👍 ñ​',
  description: 'Show the code point, UTF-8 bytes and name category of every character.',
  run: s => {
    const rows = [...s].slice(0, 2000).map(ch => {
      const cp = ch.codePointAt(0)!;
      const bytes = [...new TextEncoder().encode(ch)].map(b => b.toString(16).padStart(2, '0')).join(' ');
      const cat = /\p{L}/u.test(ch) ? 'letter' : /\p{N}/u.test(ch) ? 'number' : /\p{P}/u.test(ch) ? 'punct' : /\p{S}/u.test(ch) ? 'symbol' : /\s/.test(ch) ? 'space' : /\p{Cf}|\p{Cc}/u.test(ch) ? 'control/format' : 'other';
      return `U+${cp.toString(16).toUpperCase().padStart(4, '0')}  ${(/\p{Cc}|\p{Cf}/u.test(ch) || /\s/.test(ch) ? '·' : ch).padEnd(3)} ${bytes.padEnd(12)} ${cat}`;
    });
    return { text: rows.join('\n'), stats: [['Characters', String([...s].length)], ['UTF-8 bytes', String(utf8Bytes(s))], ['UTF-16 units', String(s.length)]] };
  },
});

// ── Encrypt / decrypt (AES-GCM, PBKDF2) ──────────────────────────────────
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/\s/g, '')), ch => ch.charCodeAt(0));
async function deriveKey(pw: string, salt: Uint8Array, usage: KeyUsage[]): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, usage);
}
const encryptText = c(T, {
  id: 'encrypt-text', name: 'Encrypt Text', icon: 'lock', description: 'Encrypt text with a password (AES-256-GCM). Nothing leaves your device.', example: 'Meet me at noon.',
  options: [txt('password', 'Password')],
  run: async (s, o) => {
    if (!o.password) throw new ToolError('Enter a password.');
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await deriveKey(String(o.password), salt, ['encrypt']), new TextEncoder().encode(s)));
    const all = new Uint8Array(28 + ct.length); all.set(salt); all.set(iv, 16); all.set(ct, 28);
    return 'JK1.' + b64(all);
  },
});
const decryptText = c(T, {
  id: 'decrypt-text', name: 'Decrypt Text', icon: 'lock', description: 'Decrypt text produced by Encrypt Text using the same password.', placeholder: 'Paste the JK1.… text',
  options: [txt('password', 'Password')],
  run: async (s, o) => {
    if (!o.password) throw new ToolError('Enter a password.');
    try {
      const all = unb64(s.trim().replace(/^JK1\./, ''));
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(16, 28) }, await deriveKey(String(o.password), all.slice(0, 16), ['decrypt']), all.slice(28));
      return new TextDecoder().decode(pt);
    } catch { throw new ToolError('Could not decrypt — wrong password or damaged text.'); }
  },
});

const T0 = { category: T, audience: 'consumer' } as const;

const lineTools = combine({ id: 'line-tools', name: 'Line Tools', description: 'Sort, reverse, shuffle, de-duplicate and number lines of text.', icon: 'sort', keywords: ['sort lines', 'remove duplicate lines', 'reverse', 'shuffle', 'line numbers', 'unique'], ...T0 }, [
  member('sort', 'Sort lines', sortLines), member('dedupe', 'Remove duplicate lines', dedupeLines), member('reverse', 'Reverse line order', reverseLines), member('shuffle', 'Shuffle lines', shuffleLines), member('number', 'Add / remove line numbers', lineNumbers),
]);
const extractors = combine({ id: 'text-extractor', name: 'Text Extractor', description: 'Pull URLs, emails, hashtags, mentions, numbers or phone numbers out of any text.', icon: 'mail', keywords: ['extract', 'urls', 'emails', 'hashtags', 'mentions', 'numbers', 'phone'], modeLabel: 'Extract', ...T0 }, [
  member('urls', 'URLs', extractor('x', 'x', 'slug', /\bhttps?:\/\/[^\s<>"')\]]+/gi, m => m.replace(/[.,;:!?]+$/, ''))),
  member('emails', 'Email addresses', extractor('x', 'x', 'mail', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)),
  member('hashtags', 'Hashtags', extractor('x', 'x', 'hash', /(?<![\w&])#[\p{L}\p{N}_]+/gu)),
  member('mentions', '@mentions', extractor('x', 'x', 'mail', /(?<![\w@])@[\w.]{1,30}\w/g)),
  member('numbers', 'Numbers', extractor('x', 'x', 'count', /(?<![\w.,])(?:-(?=\d))?\d{1,3}(?:,\d{3})+(?:\.\d+)?(?!\d)|(?<![\w.,])(?:-(?=\d))?\d+(?:\.\d+)?(?!\d)/g)),
  member('phones', 'Phone numbers', extractor('x', 'x', 'count', /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]?\d{3,4}[\s.-]?\d{3,4}\b/g, m => m.trim())),
]);
const repeatFinder = combine({ id: 'repeat-finder', name: 'Repeat Finder', description: 'Find words typed twice in a row and phrases that repeat.', icon: 'dedupe', keywords: ['duplicate words', 'repeated phrases'], ...T0 }, [member('words', 'Repeated words', dupWords), member('phrases', 'Repeated phrases', repPhrases)]);
const markdownTools = combine({ id: 'markdown-tools', name: 'Markdown Tools', description: 'Format Markdown, build a table of contents, or list every link.', icon: 'md', keywords: ['markdown toc', 'markdown formatter', 'link extractor'], ...T0 }, [member('format', 'Format / tidy', mdFormat), member('toc', 'Table of contents', mdToc), member('links', 'Extract links', mdLinks)]);
const textEncryption = combine({ id: 'text-encryption', name: 'Encrypt / Decrypt Text', description: 'Protect text with a password (AES-256-GCM) or decrypt it again. Nothing leaves your device.', icon: 'lock', keywords: ['encrypt', 'decrypt', 'password', 'aes'], ...T0 }, [member('encrypt', 'Encrypt', encryptText), member('decrypt', 'Decrypt', decryptText)]);

const latexEditor = c('mathlab', { id: 'latex-editor', name: 'LaTeX Math Editor', icon: 'md', input: 'none', custom: 'latex', keywords: ['latex', 'equation', 'katex', 'math formula', 'mathml', 'formula editor'], description: 'Write maths in LaTeX and see it rendered live. Copy the LaTeX, HTML or MathML, or download a standalone page.', run: () => '' });
export const textTools: ToolDef[] = [latexEditor, wordCounter, textAnalyzer, caseConverter, textCleaner, findReplace, lineTools, extractors, repeatFinder, whitespaceViz, unicodeInspector, slugGen, lorem, diffTool('text-diff', 'Text Diff', 'Compare two texts line by line and see what changed.'), mdEditor, markdownTools, htmlToMd, fancyAll, fancyPlain, textEncryption, asciiBanner, listConverter];
