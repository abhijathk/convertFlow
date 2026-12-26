// @vitest-environment node
import { describe,it,expect } from 'vitest';
import { createCompany,importBackup,exportBackup,blankInvoice } from '../lib/accounts/store';
import { changes,derive,seal,unseal } from '../lib/accounts/vault';

const sample = () => createCompany({name:'Demo',country:'AU'});
describe('Accounts recovery',()=>{
  it('supports earlier backup files and rejects bad versions and invalid rows',async()=>{
    const b = sample();
    const raw = JSON.parse(await exportBackup(b).text());
    expect(importBackup(JSON.stringify(raw)).company.id).toBe(b.company.id);
    expect(importBackup(JSON.stringify(b)).company.id).toBe(b.company.id);
    expect(()=>importBackup(JSON.stringify({...raw,version:12}))).toThrow();
    for (const patch of [{payments:null},{ledgers:[]},{invoices:[{}]},{items:[{id:'x',name:'a',rate:'bad'}]}]) {
      expect(()=>importBackup(JSON.stringify({...b,...patch}))).toThrow();
    }
  });
  it('distinguishes edits, voids and deletions',()=>{
    const b = sample(), inv = blankInvoice(b);
    b.invoices.push(inv);
    const copy = structuredClone(b);
    inv.reference = 'Updated';
    expect(changes(copy,b).join()).toContain('Edited');
    inv.status='void';
    expect(changes(copy,b).join()).toContain('Voided');
    b.invoices=[];
    expect(changes(copy,b).join()).toContain('Deleted');
  });
  it('authenticates encrypted files and rejects damage and incorrect passwords',async()=>{
    const key = await derive('test password');
    const encrypted = await seal(sample(),key);
    expect((await unseal(encrypted,key)).company.name).toBe('Demo');
    await expect(unseal(encrypted,await derive('other password',key.salt))).rejects.toThrow();
    await expect(unseal({...encrypted,cipher:encrypted.cipher.slice(4)},key)).rejects.toThrow();
  });
});
