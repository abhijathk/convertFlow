import compounds from './compounds.json';
import { BY_SYMBOL } from './chem-data';
import { parseFormula } from './chem-core';
import type { Struct3 } from './chem-ocl';

// PubChem PUG REST property records and the first returned 3D conformer for each CID.
// Keep PubChem formula ordering alongside familiar laboratory notation.
export const directory = compounds.sort((a,b)=>a.name.localeCompare(b.name,'en'));
export type Compound = typeof directory[number];
export const pretty = (formula:string) => formula.replace(/\d/g,d=>'₀₁₂₃₄₅₆₇₈₉'[+d]);
export function composition(text:string) {
  try {
    const {atoms,charge}=parseFormula(text);
    return charge ? '' : JSON.stringify([...atoms].sort());
  } catch { return ''; }
}
const keys = new Map(directory.map(c=>[c.CID,composition(c.formula)]));
export function searchDirectory(input:string,category='') {
  const q=input.trim().normalize('NFKC'), key=composition(q);
  const pool=directory.filter(c=>!category||c.category===category);
  const exact=key && pool.filter(c=>keys.get(c.CID)===key);
  if(exact && exact.length) return exact;
  return pool.filter(c=>[c.name,c.alias,c.IUPACName,c.formula,c.MolecularFormula,c.InChIKey,String(c.CID)].join(' ').toLowerCase().includes(q.toLowerCase()));
}
export function structure(c:Compound):Struct3 {
  return {atoms:c.atoms.map(([symbol,x,y,z])=>({sym:String(symbol),z_no:BY_SYMBOL[symbol].z,x:+x,y:+y,z:+z})),bonds:c.bonds.map(([a,b,n])=>[a,b,n])};
}
export function centred(model:Struct3):Struct3 {
  const mean=(key:'x'|'y'|'z')=>model.atoms.reduce((s,a)=>s+a[key],0)/model.atoms.length;
  const x=mean('x'), y=mean('y'), z=mean('z');
  return {...model,atoms:model.atoms.map(a=>({...a,x:a.x-x,y:a.y-y,z:a.z-z}))};
}
