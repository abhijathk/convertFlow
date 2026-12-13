import { describe, it, expect } from 'vitest';
import * as S from '../lib/toolkit/sheet-core';

const sheet = (cells: Record<string, string>) => { const raw = new Map<string, string>(); for (const [a, v] of Object.entries(cells)) { const [r, c] = S.parseAddr(a)!; raw.set(`${r},${c}`, v); } const vals = S.recalc(raw); return (a: string) => { const [r, c] = S.parseAddr(a)!; return S.display(vals.get(`${r},${c}`) ?? null); }; };
describe('formula engine', () => {
  it('arithmetic and precedence (Excel rules)', () => {
    const g = sheet({ A1: '=1+2*3', A2: '=(1+2)*3', A3: '=2^3^2', A4: '=-2^2', A5: '=10/4', A6: '=50%', A7: '="a"&1+1', A8: '=1/0', A9: '=3>2' });
    expect([g('A1'), g('A2'), g('A3'), g('A4'), g('A5'), g('A6'), g('A7'), g('A8'), g('A9')]).toEqual(['7', '9', '512', '4', '2.5', '0.5', 'a2', '#DIV/0!', 'TRUE']);
  });
  it('references, ranges and functions', () => {
    const g = sheet({ A1: '10', A2: '20', A3: '30', A4: 'x', B1: '=SUM(A1:A4)', B2: '=AVERAGE(A1:A3)', B3: '=MAX(A1:A3)-MIN(A1:A3)', B4: '=COUNT(A1:A4)', B5: '=COUNTA(A1:A4)', B6: '=ROUND(2.345,2)', B7: '=IF(A1>5,"big","small")', B8: '=SUMIF(A1:A3,">15")', B9: '=COUNTIF(A1:A4,"x")', B10: '=A1*$A$2' });
    expect(['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10'].map(g)).toEqual(['60', '20', '20', '3', '4', '2.35', 'big', '50', '1', '200']);
  });
  it('lookups and text', () => {
    const g = sheet({ A1: 'apple', B1: '1.2', A2: 'pear', B2: '0.8', A3: 'plum', B3: '2', C1: '=VLOOKUP("pear",A1:B3,2,FALSE)', C2: '=INDEX(B1:B3,MATCH("plum",A1:A3,0))', C3: '=XLOOKUP("kiwi",A1:A3,B1:B3,"none")', C4: '=UPPER(LEFT(A1,3))&LEN(A2)', C5: '=IFERROR(VLOOKUP("x",A1:B3,2,FALSE),"missing")', C6: '=TEXT(1234.5,"#,##0.00")', C7: '=SUBSTITUTE("a-b-c","-","+")' });
    expect(['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7'].map(g)).toEqual(['0.8', '2', 'none', 'APP4', 'missing', '1,234.50', 'a+b+c']);
  });
  it('errors: cycles, bad names, bad refs', () => {
    const g = sheet({ A1: '=B1', B1: '=A1', C1: '=FOO(1)', D1: '=1+', E1: '=A1+1' });
    expect([g('A1'), g('C1'), g('D1'), g('E1')]).toEqual(['#CYCLE!', '#NAME?', '#ERROR!', '#CYCLE!']);
  });
  it('dates and finance', () => {
    const g = sheet({ A1: '=DATE(2027,3,15)', A2: '=YEAR(A1)&"-"&MONTH(A1)&"-"&DAY(A1)', A3: '=ROUND(PMT(0.05/12,360,300000),2)', A4: '=DAYS(DATE(2027,1,1),DATE(2026,1,1))' });
    expect([g('A1'), g('A2'), g('A3'), g('A4')]).toEqual(['46461', '2027-3-15', '-1610.46', '365']);
  });
  it('literals', () => { expect(S.literal('1,234')).toBe(1234); expect(S.literal('12%')).toBe(0.12); expect(S.literal('007')).toBe('007'); expect(S.literal('TRUE')).toBe(true); expect(S.literal('$5')).toBe(5); });
  it('shifts relative references', () => { expect(S.shiftFormula('=A1+$B$1+B$2+"A1"', 2, 1)).toBe('=B3+$B$1+C$2+"A1"'); expect(S.shiftFormula('=A1', -1, 0)).toBe('=#REF!'); expect(S.colName(27)).toBe('AB'); expect(S.colIndex('AB')).toBe(27); });
});
