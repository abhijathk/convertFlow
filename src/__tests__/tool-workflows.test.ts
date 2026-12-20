// @vitest-environment node
import { it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { scan, formFields, fill } from '../lib/toolkit/pdf-workflows';
import { check, compare, merge, pivot, split, validate, jsonRows, readTable } from '../lib/toolkit/table-workflows';
import { actions, actionKeys, intent, uniqueFiles } from '../lib/toolkit/discovery';
import { TOOL_META, searchMeta } from '../lib/toolkit/meta';
import { cards } from '../lib/toolkit/contact-files';
import { search } from '../lib/home/open';
const t = [
  ['id', 'amount', 'group'],
  ['01', '2', 'a'],
  ['02', '4', 'a'],
  ['03', '6', 'b'],
];
it('compares by keys and column names', () => {
  expect(
    compare(
      t,
      [...t].map((r) => [...r].reverse()).map((r, i, a) => (i ? a[a.length - i] : r)),
      ['id'],
    ),
  ).toHaveLength(1);
  const result = compare(t, [t[0], ['1', '2', 'a'], ['02', '5', 'a'], t[3], t[3], ['', '1', 'a']], ['id']);
  expect(result.slice(1).map((r) => r[0])).toEqual(['Removed', 'Modified', 'Ambiguous', 'Added', 'Ambiguous']);
});
it('checks schema, splits and aligns tables', () => {
  expect(() => check([['x', 'x']])).toThrow();
  expect(() => check([['a'], ['a', 'b']])).toThrow();
  expect(validate(t, '{"amount":{"type":"integer","max":4},"group":{"unique":true}}')).toHaveLength(3);
  expect(() => validate(t, '{"amount":{"mn":2}}')).toThrow();
  const parts = [...split(t, 'group', 1).values()];
  expect(merge(parts).table).toEqual(t);
  expect(
    merge([
      t,
      [
        ['amount', 'id'],
        ['no', '07'],
      ],
    ]),
  ).toEqual({ table: [...t, ['07', 'no', '']], conflicts: ['amount'] });
  expect(split(t, '', 2).size).toBe(2);
});
it('computes weighted grand averages, counts and filtered sums', () => {
  expect(pivot(t, 'group', '', 'amount', 'Average', '', '').at(-1)).toEqual(['Grand total', '4']);
  expect(pivot(t, 'group', '', 'amount', 'Sum', 'group', 'a').at(-1)).toEqual(['Grand total', '6']);
  expect(pivot([...t, ['04', '', '']], 'group', 'group', '', 'Count', '', '').at(-1)).toEqual([
    'Grand total',
    '2',
    '1',
    '1',
    '4',
  ]);
});
it('keeps nested paths distinct and preserves CSV and workbook zeros', async () => {
  expect(jsonRows('{"n":{"id":"01"},"n/id":2}')).toEqual([
    ['n/id', 'n~1id'],
    ['01', '2'],
  ]);
  expect(await readTable(new File(['id\n001'], 'a.csv'))).toEqual([['id'], ['001']]);
  const x = await import('xlsx'),
    book = x.utils.book_new();
  x.utils.book_append_sheet(book, x.utils.aoa_to_sheet(t), 'A');
  expect(await readTable(new File([x.write(book, { type: 'array', bookType: 'xlsx' })], 'a.xlsx'))).toEqual(t);
});
it('escapes Unicode, folds lines, skips duplicate events and normalises zones', async () => {
  const row = ['Jo, Zoë; ' + 'α'.repeat(80), '2026-01-01T10:00+10:00', '2026-01-01T11:00+10:00'];
  const data = await cards([['a', 'b', 'c'], row, row], 'calendar', { Title: 'a', Start: 'b', End: 'c' });
  expect(data.skipped).toBe(1);
  expect(data.text).toContain('20260101T000000Z');
  expect(data.text.split('\r\n').every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
  expect(
    (
      await cards(
        [
          ['n', 'p'],
          ['Zoë, Jr', '011'],
        ],
        'contacts',
        { Name: 'n', Phone: 'p' },
      )
    ).text,
  ).toContain('FN:Zoë\\, Jr');
});
it('reopens editable forms and checks flattened output and metadata', async () => {
  const doc = await PDFDocument.create(),
    page = doc.addPage(),
    form = doc.getForm();
  form.createTextField('Name').addToPage(page);
  form.createCheckBox('OK').addToPage(page);
  const bytes = (await doc.save()).buffer as ArrayBuffer;
  expect((await scan(bytes))[0][1]).toBe('Missing');
  for (const flat of [false, true]) {
    const saved = await fill(bytes, { Name: 'Test', OK: true }, flat);
    expect((await formFields(saved.buffer as ArrayBuffer)).map((f) => f.value)).toEqual(flat ? [] : ['Test', true]);
  }
});
it('resolves actions in both indexes and preserves colliding downloads', () => {
  const home = TOOL_META.map((t) => ({ id: t.id, n: t.name, d: t.description, k: '', s: '', a: '' }));
  for (const k of actionKeys) {
    const [id, ...queries] = actions[k];
    for (const q of queries) {
      expect(intent(q).action).toBe(k);
      expect(searchMeta(TOOL_META, q)[0]?.id).toBe(id);
      expect(search(home, q)[0]?.id).toBe(id);
    }
  }
  expect(uniqueFiles(['../a.txt', 'A.txt', 'a.txt'].map((name) => ({ name }))).map((f) => f.name)).toEqual([
    'a.txt',
    'A-2.txt',
    'a-3.txt',
  ]);
});
import { stageFile, takeFile, limit } from '../lib/home/transfer';
import { vi } from 'vitest';
it('transfers a binary file once to the chosen destination with size and expiry checks', async () => {
  const map = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => map.get(k),
    setItem: (k: string, v: string) => map.set(k, v),
    removeItem: (k: string) => map.delete(k),
  });
  try {
    const file = new File([Uint8Array.of(0, 255, 64)], '1.xlsx');
    await stageFile(file, 'sheet');
    expect(takeFile('word')).toBeUndefined();
    expect(new Uint8Array(await takeFile('sheet')!.arrayBuffer())).toEqual(Uint8Array.of(0, 255, 64));
    expect(takeFile('sheet')).toBeUndefined();
    await expect(stageFile(new File([new Uint8Array(limit + 1)], 'big'), 'sheet')).rejects.toThrow();
    vi.useFakeTimers();
    await stageFile(file, 'sheet');
    vi.advanceTimersByTime(61000);
    expect(takeFile('sheet')).toBeUndefined();
    expect(map.size).toBe(0);
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
