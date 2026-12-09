import { describe, it, expect } from 'vitest';
import { ELEMENTS, BY_SYMBOL, configFor, subshells } from '../lib/toolkit/chem-data';

describe('periodic table data', () => {
  it('has 118 consecutive elements with unique symbols', () => { expect(ELEMENTS.length).toBe(118); ELEMENTS.forEach((e, i) => expect(e.z).toBe(i + 1)); expect(new Set(ELEMENTS.map(e => e.sym)).size).toBe(118); });
  it('standard atomic weights', () => { const m = (s: string) => BY_SYMBOL[s].mass; expect(m('H')).toBe(1.008); expect(m('C')).toBe(12.011); expect(m('O')).toBe(15.999); expect(m('Na')).toBe(22.99); expect(m('Cl')).toBe(35.45); expect(m('Fe')).toBe(55.845); expect(m('Au')).toBe(196.97); expect(m('U')).toBe(238.03); });
  it('groups, periods, blocks and categories', () => {
    const g = (s: string) => BY_SYMBOL[s]; expect(g('H').group).toBe(1); expect(g('He').group).toBe(18); expect(g('Li').group).toBe(1); expect(g('Be').group).toBe(2); expect(g('B').group).toBe(13); expect(g('Ne').group).toBe(18); expect(g('Al').group).toBe(13); expect(g('Cl').group).toBe(17); expect(g('Sc').group).toBe(3); expect(g('Zn').group).toBe(12); expect(g('Ga').group).toBe(13); expect(g('Kr').group).toBe(18); expect(g('Y').group).toBe(3); expect(g('Cd').group).toBe(12); expect(g('Cs').group).toBe(1); expect(g('Hf').group).toBe(4); expect(g('Hg').group).toBe(12); expect(g('Rn').group).toBe(18); expect(g('Rf').group).toBe(4); expect(g('Og').group).toBe(18); expect(g('La').group).toBeNull(); expect(g('Lu').group).toBeNull();
    expect(g('Fe').period).toBe(4); expect(g('Au').period).toBe(6); expect(g('Og').period).toBe(7); expect(g('Fe').block).toBe('d'); expect(g('Na').block).toBe('s'); expect(g('Cl').block).toBe('p'); expect(g('U').block).toBe('f');
    expect(g('Na').category).toBe('alkali metal'); expect(g('Ca').category).toBe('alkaline earth metal'); expect(g('Cl').category).toBe('halogen'); expect(g('Ar').category).toBe('noble gas'); expect(g('Si').category).toBe('metalloid'); expect(g('Fe').category).toBe('transition metal'); expect(g('Pb').category).toBe('post-transition metal'); expect(g('C').category).toBe('nonmetal'); expect(g('Ce').category).toBe('lanthanide'); expect(g('U').category).toBe('actinide');
  });
  it('electron configurations including exceptions', () => {
    expect(configFor(1).full).toBe('1s¹'); expect(configFor(8).full).toBe('1s² 2s² 2p⁴'); expect(configFor(26).short).toBe('[Ar] 3d⁶ 4s²'); expect(configFor(24).short).toBe('[Ar] 3d⁵ 4s¹'); expect(configFor(29).short).toBe('[Ar] 3d¹⁰ 4s¹'); expect(configFor(47).short).toBe('[Kr] 4d¹⁰ 5s¹'); expect(configFor(17).short).toBe('[Ne] 3s² 3p⁵'); expect(configFor(79).short).toBe('[Xe] 4f¹⁴ 5d¹⁰ 6s¹'); expect(configFor(2).short).toBe('1s²'); expect(configFor(18).short).toBe('[Ne] 3s² 3p⁶');
    for (const e of ELEMENTS) expect(subshells(e.z).reduce((a, b) => a + b[1], 0), e.sym).toBe(e.z);
  });
});
