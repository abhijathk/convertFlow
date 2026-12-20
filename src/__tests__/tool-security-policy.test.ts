import { describe, expect, it } from 'vitest';
import { GROUPS } from '../lib/toolkit/registry';
import { TOOL_META } from '../lib/toolkit/meta.generated';
import { cleanLegacy, legacyKey, sensitive } from '../lib/toolkit/discovery';
import { CUSTOM_VIEWS } from '../components/toolkit/customViews';
import { category, groupFor, erase } from '../lib/workspace';

describe('tool privacy policy', () => {
  it.each(TOOL_META)('$id has a registered renderer and follows transfer and backup policy', meta => {
    const def = GROUPS[meta.group].find(t => t.id === meta.id)!;
    expect(def).toBeDefined();
    if (def.custom) expect(Object.hasOwn(CUSTOM_VIEWS,def.custom)).toBe(true);
    const hasSecret = def.options?.some(o => o.type === 'text' && /password|passphrase|secret|api key/i.test(o.label));
    if (meta.group === 'security' || hasSecret) expect(sensitive(meta.id)).toBe(true);
    expect(groupFor(legacyKey + meta.id)).toBeUndefined();
    expect(groupFor('dataprep:toolkit-playground:' + meta.id)).toBeUndefined();
  });
  it('clears old sensitive inputs and keeps unrelated records',()=>{
    localStorage.setItem('unrelated','other');
    const ids=TOOL_META.filter(m=>sensitive(m.id)).map(m=>legacyKey+m.id);
    for(const id of ids)localStorage.setItem(id,'test');
    cleanLegacy();
    for(const id of ids)expect(localStorage.getItem(id)).toBeNull();
    expect(localStorage.getItem('unrelated')).toEqual('other');
    localStorage.removeItem('unrelated');
  });
  it('includes helper pairing codes in credential cleanup and excludes them from backups',async()=>{
    for(const key of ['cf-helper-code','cf-provider-keys','dataprep:hf-token']){
      expect(category(key)).toEqual('Credentials');
      expect(groupFor(key)).toBeUndefined();
      localStorage.setItem(key,'test');
    }
    await erase(['Credentials']);
    expect(localStorage.getItem('cf-helper-code')).toBeNull();
  });
});

it('accepts only provider key fields from saved credentials',async()=>{
  const {get}=await import('svelte/store');
  localStorage.setItem('dataprep:appSettings',JSON.stringify({rememberProviderKeys:true,startup:'convert'}));
  localStorage.setItem('cf-provider-keys',JSON.stringify({openaiApiKey:'test-only', startup:'word',unrecognised:true}));
  const {appSettings,forgetKeys}=await import('../stores/appSettings');
  expect(get(appSettings).startup).toBe('convert');
  expect(get(appSettings).openaiApiKey).toBe('test-only');
  expect(get(appSettings)).not.toHaveProperty('unrecognised');
  expect(localStorage.getItem('dataprep:appSettings')).not.toContain('test-only');
  forgetKeys();
  expect(localStorage.getItem('cf-provider-keys')).toBeNull();
  localStorage.removeItem('dataprep:appSettings');
});

it('keeps the Hugging Face token out of localStorage and migrates old copies',async()=>{
  const {loadHfToken,saveHfToken,clearHfToken,HF_TOKEN_KEY}=await import('../lib/hf-hub');
  localStorage.setItem(HF_TOKEN_KEY,'hf_legacy');
  expect(loadHfToken()).toBe('hf_legacy');
  expect(localStorage.getItem(HF_TOKEN_KEY)).toBeNull();
  saveHfToken('hf_new',true);
  expect(localStorage.getItem(HF_TOKEN_KEY)).toBeNull();
  expect(sessionStorage.getItem(HF_TOKEN_KEY)).toBe('hf_new');
  saveHfToken('hf_new',false);
  expect(sessionStorage.getItem(HF_TOKEN_KEY)).toBeNull();
  saveHfToken('hf_x',true);clearHfToken();
  expect(loadHfToken()).toBe('');
  localStorage.setItem(HF_TOKEN_KEY,'hf_y');
  expect(JSON.stringify((await import('../lib/workspace')).buildWorkspace({[HF_TOKEN_KEY]:'hf_y'},'')).includes('hf_y')).toBe(false);
  localStorage.removeItem(HF_TOKEN_KEY);
});
