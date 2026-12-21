import {it, expect} from 'vitest';
import {TOOL_META,searchMeta} from '../lib/toolkit/meta';
import {loadToolDef} from '../lib/toolkit/loader';
import {defaultOpts,runTool} from '../lib/toolkit/run';
import {mathExtensions} from '../lib/toolkit/defs/mathlab';
import type {ToolOpts} from '../lib/toolkit/types';

it('finds the Math Lab category and opens the existing tool IDs',async()=>{
  const tools=searchMeta(TOOL_META,'Math Lab');
  expect(tools.map(t=>t.id)).toEqual(expect.arrayContaining(['math-lab','scientific-calculator','statistics-calculator','math-tools','geometry-calculators','latex-editor','math-worksheet-generator','distribution-charts']));
  expect(tools).toEqual(TOOL_META.filter(t=>t.category==='mathlab'));
  for(const tool of tools)expect((await loadToolDef(tool.id)).category).toBe('mathlab');
});
const calculate=(id:string,opts:ToolOpts)=>{
  const def=mathExtensions.find(t=>t.id===id)!;
  return runTool(def,'',{...defaultOpts(def),...opts});
};
it('handles crossed axes, zero vectors and incompatible dimensions',async()=>{
  expect((await calculate('vector-calculator',{a:'1 0 0',b:'0 1 0'})).text).toContain('(0, 0, 1)');
  expect((await calculate('vector-calculator',{a:'0,0'})).text).toContain('Undefined');
  await expect(calculate('vector-calculator',{a:'1,2,3'})).rejects.toThrow(/same number/);
});
it('sums arithmetic and alternating geometric progressions',async()=>{
  expect((await calculate('sequences-series',{first:1,step:1,count:10})).text).toMatch(/Sum of first 10 terms\s+55/);
  expect((await calculate('sequences-series',{kind:'Geometric',first:2,step:-1,count:4})).text).toMatch(/Sum of first 4 terms\s+0/);
  await expect(calculate('sequences-series',{count:1.5})).rejects.toThrow(/whole/);
});
