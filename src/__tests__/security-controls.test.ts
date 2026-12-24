// @vitest-environment node
import { it, describe, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import JSZip from 'jszip';
import { onRequestPost } from '../../functions/api/subscribe';
import { zipEntries, zipRead } from '../lib/toolkit/zip-read';

afterEach(() => vi.unstubAllGlobals());
describe('subscription privacy', () => {
  const site='https://example.test';
  const email='test@example.test';
  function submit(body: unknown, headers: Record<string,string>={}, env={}) {
    const request=new Request(site+'/api/subscribe',{method:'POST',headers:{
      'Content-Type':'application/json', Origin:site, ...headers
    },body:JSON.stringify(body)});
    return onRequestPost({request,env});
  }
  it('requires same-site JSON and enforces the body and field limits',async()=>{
    expect((await submit({email},{Origin:'https://other.test'})).status).toBe(403);
    expect((await submit({email},{'Content-Type':'text/plain'})).status).toBe(415);
    expect((await submit({email:'a'.repeat(4096)})).status).toBe(413);
    expect((await submit({email:123})).status).toBe(422);
    expect((await submit(null)).status).toBe(422);
    expect((await submit({email})).status).toBe(503);
  });
  it('handles provider errors privately and acknowledges actual success',async()=>{
    const send=vi.fn().mockResolvedValueOnce(new Response('private',{status:500})).mockResolvedValueOnce(new Response());
    vi.stubGlobal('fetch',send);
    const env={CONVERTKIT_API_KEY:'dummy',CONVERTKIT_FORM_ID:'1'};
    const failed=await submit({email},{},env);
    expect(failed.status).toBe(502);
    expect(await failed.text()).not.toContain('private');
    const ok=await submit({email},{},env);
    expect(ok.headers.get('cache-control')).toBe('no-store');
    expect(await ok.json()).toEqual({ok:true});
    expect(send.mock.calls[0][1].redirect).toBe('error');
  });
});
describe('offline cache policy',()=>{
  function worker() {
    const handlers:Record<string,Function>={};
    const put=vi.fn(), match=vi.fn(), fetch=vi.fn();
    runInNewContext(readFileSync('public/sw.js','utf8'),{URL,fetch,caches:{open:async()=>({put,match})},
      self:{location:{origin:'https://example.test'},addEventListener:(key:string,fn:Function)=>handlers[key]=fn}});
    async function read(path:string,extra={}) {
      const tasks:Promise<unknown>[]=[];
      handlers.fetch({request:{url:'https://example.test'+path,headers:new Headers(),method:'GET',...extra},
        waitUntil:(p:Promise<unknown>)=>tasks.push(p),respondWith:(p:Promise<unknown>)=>tasks.push(p)});
      return Promise.all(tasks);
    }
    return {put,match,read,fetch};
  }
  it('leaves API requests, credential headers and arbitrary queries to the browser',async()=>{
    const w=worker();
    await w.read('/api/subscribe');
    await w.read('/data/sample.json',{headers:new Headers({authorization:'test'})});
    await w.read('/data/sample.json?custom=1');
    expect(w.match).not.toHaveBeenCalled();
    expect(w.fetch).not.toHaveBeenCalled();
  });
  it('respects response privacy and keeps public bundle caching',async()=>{
    const w=worker();
    for(const policy of ['private','no-store','no-cache','public']){
      w.fetch.mockResolvedValue({status:200,type:'basic',headers:new Headers({'cache-control':policy}),clone:()=>({})});
      await w.read('/_astro/app.js');
    }
    expect(w.put).toHaveBeenCalledTimes(1);
    await w.read('/app/?settings',{mode:'navigate'});
    expect(w.put).toHaveBeenCalledTimes(1);
    w.match.mockResolvedValue('cached');
    expect(await w.read('/_astro/app.js')).toContain('cached');
    expect(w.fetch).toHaveBeenCalledTimes(5);
  });
});
it('checks actual and declared ZIP output sizes',async()=>{
  const zip=new JSZip();
  zip.file('sample.txt','sample');
  const bytes=await zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
  const [entry]=zipEntries(bytes);
  expect(new TextDecoder().decode(await zipRead(bytes,entry))).toBe('sample');
  await expect(zipRead(bytes,{...entry,size:3})).rejects.toThrow(/declared size/);
  await expect(zipRead(bytes,{...entry,size:140000000})).rejects.toThrow(/128 MiB/);
});
it('sends pairing credentials only to the configured helper without redirects or cookies',async()=>{
  const { status, HELPER_URL }=await import('../lib/helper-client');
  const send=vi.fn().mockResolvedValue(Response.json({paired:true}));
  vi.stubGlobal('fetch',send);
  expect((await status('test-only')).state).toBe('ready');
  expect(send).toHaveBeenCalledWith(HELPER_URL+'/ping',expect.objectContaining({
    redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'
  }));
});
it('applies explicit restrictions to embedded content and forms',()=>{
  const text=readFileSync('public/_headers','utf8');
  for(const item of ["Cross-Origin-Resource-Policy: same-origin","frame-src 'self';","frame-ancestors 'self'","base-uri 'none'","object-src 'none'","form-action 'self'","Referrer-Policy: no-referrer"])
    expect(text).toContain(item);
});
it('sends transport and isolation headers and a strict policy on static pages',()=>{
  const text=readFileSync('public/_headers','utf8');
  for(const item of ['Strict-Transport-Security: max-age=63072000','Cross-Origin-Opener-Policy: same-origin-allow-popups','X-Content-Type-Options: nosniff'])
    expect(text).toContain(item);
  expect(text).not.toContain('unpkg.com');
  for(const page of ['about','privacy','help','releases','compare','support']) {
    const block=new RegExp(`^/${page}\\n  ! Content-Security-Policy\\n  Content-Security-Policy: (.+)$`,'m').exec(text);
    expect(block,page).not.toBeNull();
    const csp=block![1];
    expect(csp).not.toMatch(/unsafe-eval|blob:|cdn\.jsdelivr|cdnjs/);
    expect(csp).toContain("object-src 'none'");
  }
});
