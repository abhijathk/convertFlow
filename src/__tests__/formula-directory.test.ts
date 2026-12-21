import { expect,it } from 'vitest';
import { directory, structure, searchDirectory, composition } from '../lib/toolkit/formula-directory';
import { molarMass } from '../lib/toolkit/chem-core';

it('matches formulas, names and isomers',()=>{
  expect(searchDirectory('C₂H₆O').map(c=>c.name)).toEqual(['Dimethyl Ether','Ethanol']);
  expect(searchDirectory('CH3CH2OH')).toEqual(searchDirectory('C2H6O'));
  expect(searchDirectory('baking soda')[0].formula).toBe('NaHCO3');
});
it('checks each PubChem composition, mass, coordinate set and bond index',()=>{
  expect(new Set(directory.map(c=>c.CID)).size).toBe(directory.length);
  for(const c of directory){
    const m=molarMass(c.formula);
    expect(composition(c.formula),c.name).toBe(composition(c.MolecularFormula));
    expect(Math.abs(m.mass-Number(c.MolecularWeight)),c.name).toBeLessThan(.1);
    if(c.category==='Ionic compounds'){expect(c.atoms).toHaveLength(0);continue}
    const {atoms,bonds}=structure(c);
    for(const atom of atoms){
      expect([atom.x,atom.y,atom.z].every(Number.isFinite)).toBe(true);
      m.atoms.set(atom.sym,(m.atoms.get(atom.sym)??0)-1);
    }
    expect([...m.atoms.values()].every(v=>v===0),c.name).toBe(true);
    for(const [a,b,order] of bonds){
      expect(atoms[a] && atoms[b]).toBeTruthy();
      expect(a).not.toBe(b);
      expect([1,2,3]).toContain(order);
    }
  }
});
