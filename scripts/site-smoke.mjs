// Run with node scripts/site-smoke.mjs http://localhost:4321 against a local preview.
// Browser tests use a fresh temporary profile, simulated inputs and no remote sites.
import {spawn} from 'node:child_process'
import {readFileSync,mkdtempSync,rmSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
const base=new URL(process.argv[2]||'http://localhost:4321').origin
if(!['localhost','127.0.0.1'].includes(new URL(base).hostname))throw Error('Use a local preview.')
const profile=mkdtempSync(join(tmpdir(),'cf-smoke-'))
const exe=process.env.CHROME||['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync)
if(!exe)throw Error('Set CHROME to the browser executable.')
const chrome=spawn(exe,['--headless=new','--window-size=1440,900','--disable-background-networking','--enable-unsafe-swiftshader','--user-data-dir='+profile,'--remote-debugging-port=0','about:blank'])
const delay=n=>new Promise(r=>setTimeout(r,n))
const errors=[],failed=[]
try{
const url=await new Promise((resolve,reject)=>{chrome.on('error',reject);chrome.stderr.on('data',data=>{const m=String(data).match(/DevTools listening on ws:\/\/([^/]+)/);if(m)resolve('http://'+m[1])})})
const page=(await (await fetch(url+'/json')).json())[0]
const ws=new WebSocket(page.webSocketDebuggerUrl)
let id=0
const callbacks=new Map()
ws.onmessage=e=>{
  const m=JSON.parse(e.data)
  if(m.id){callbacks.get(m.id)?.(m.result);callbacks.delete(m.id)}
  if(m.method==='Page.javascriptDialogOpening')send('Page.handleJavaScriptDialog',{accept:false})
  if(process.env.SECURITY_CHECKS && m.method==='Log.entryAdded' && m.params.entry.level==='error')console.log('BROWSER',m.params.entry.text.slice(0,300))
  if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description?.slice(0,250)||m.params.exceptionDetails.text)
  if(m.method==='Network.responseReceived'&&m.params.response.url.startsWith(base)&&m.params.response.status>=400)errors.push(m.params.response.status+' '+m.params.response.url)
}
await once(ws,'open')
function send(method,params={}){return new Promise(r=>{callbacks.set(++id,r);ws.send(JSON.stringify({id,method,params}))})}
async function evaluate(expression){
 const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
 if(r?.exceptionDetails)throw Error(r.exceptionDetails.exception?.description)
 return r?.result?.value
}
for(const name of ['Runtime','Network','Page','Log'])await send(name+'.enable')
const wait=async(expr,ms=20000)=>{
 const end=Date.now()+ms
 while(Date.now()<end){if(await evaluate(expr))return;await delay(100)}
 throw Error('Timeout '+expr+' '+await evaluate('document.body.innerText.slice(0,160)'))
}
const exists=s=>'!!document.querySelector('+JSON.stringify(s)+')'
const ready=(s,ms)=>wait(exists(s),ms)
const click=async selector=>{await ready(selector);await evaluate('document.querySelector('+JSON.stringify(selector)+').click()');await delay(70)}
const type=async(s,text)=>{await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(s)});e.value=${JSON.stringify(text)};for(const k of ["input","change"])e.dispatchEvent(new Event(k,{bubbles:true}))})()`);await delay(90)}
const check=async(name,fn)=>{const t=Date.now();try{await fn();console.log('PASS',name,Date.now()-t)}catch(e){failed.push(name);console.log('FAIL',name,e.message?.slice(0,225))}}
const size=async width=>{await send('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width<600});await delay(160)}
const metrics=async name=>console.log('TIMING',name,await evaluate(`(()=>{
 const rs=performance.getEntriesByType('resource');
 return {observedAt:Math.round(performance.now()),paint:Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime||0),loaded:Math.round(performance.getEntriesByType('navigation')[0]?.loadEventEnd||0),resources:rs.length,kb:Math.round(rs.reduce((n,r)=>n+r.transferSize,0)/1024),largest:rs.sort((a,b)=>b.decodedBodySize-a.decodedBodySize).slice(0,6).map(r=>r.name.split('/').pop()+' '+Math.round(r.decodedBodySize/1024)),overflow:document.documentElement.scrollWidth-innerWidth,wide:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+100).slice(0,4).map(e=>[e.tagName,e.className?.baseVal||String(e.className),e.clientWidth])}
})()`))
async function visit(path){
 const old=await evaluate('performance.timeOrigin')
 await send('Page.navigate',{url:base+path})
 await wait('performance.timeOrigin!=='+old+'&&document.readyState==="complete"',75000)
}
const section=async key=>{await click('[data-section="'+key+'"]');await ready('#sw-'+key);if(await evaluate('document.querySelectorAll(".sw-content section").length')!==1)throw Error('Multiple sections rendered')}
const fit=async()=>{const over=await evaluate(`[...document.querySelectorAll('.sw-body,.sw-content,.sw-nav,section[id^=sw-]')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.id,e.clientWidth,e.scrollWidth])`);if(over.length)throw Error(JSON.stringify(over))}
await size(1440)
if(process.env.TOOL_SWEEP){
 const {sweep}=await import('./tool-sweep.mjs')
 await sweep({evaluate,visit,ready,wait,click,delay,send,errors,check})
}else{
if(!process.env.SETTINGS_ONLY){
 await check('home',async()=>{
   await visit('/');await ready('#showSearch');await metrics('home')
   if(await evaluate('document.querySelectorAll("#grid .tc").length!==12'))throw Error('Expected 12 initial tool cards')
   await wait('!document.querySelector("#cf-startup")')
   await evaluate(`(() => {
     const clipboardData = new DataTransfer();
     clipboardData.setData('text/plain', 'name,score\\nA,42');
     window.dispatchEvent(new ClipboardEvent('paste', {clipboardData}));
   })()`)
   await wait('!document.querySelector("#suggestions").hidden')
   await click('#dismiss');await click('#showSearch');await type('#q','pivot');await ready('#hits li');await click('#hideSearch')
   await click('[data-cat="data"]');await ready('#grid .tc[data-c=data]:not([hidden])');await click('#grid .tc:not([hidden]) .star');await ready('#strip [data-tool]')
   await click('[data-cat="all"]');await click('#showall')
   await wait('document.querySelectorAll("#grid .tc").length===Number(document.querySelector(".fchip[data-cat=all] span").textContent)')
   await click('[data-cat="data"]');await ready('#grid .star[aria-pressed=true]')
 })
 for(const path of ['/about/','/privacy/','/support/','/help/','/releases/','/compare/','/compare/fine-tuning-vs-rag/','/compare/lora-vs-full-finetune/','/compare/openai-vs-anthropic-fine-tuning/','/compare/openai-vs-llama-fine-tuning/','/compare/openai-vs-mistral-fine-tuning/','/design/home-a/','/design/home-b/','/design/home-c/']){
   await check(path,async()=>{await visit(path);if(!await evaluate('document.body.innerText.length>150'))throw Error('Page empty')})
 }
 await size(360);await visit('/');await metrics('mobile home');await size(1440)
}
await check('app',async()=>{
 await send('Network.clearBrowserCache')
 await send('Network.setBypassServiceWorker',{bypass:true})
 await visit('/app/')
 // Direct app launches may open Home once per session. Use its real Convert link.
 await wait('!!document.querySelector(".data-links [data-tab=convert],#panel-convert .empty-example-btn")',60000)
 if(await evaluate(exists('.data-links [data-tab=convert]')))await click('.data-links [data-tab=convert]')
 await ready('#panel-convert .empty-example-btn',60000)
 await metrics('app cold')
 if(process.env.PERF_CHECKS){
   const early=await evaluate(`performance.getEntriesByType('resource').map(r=>r.name.split('/').pop()).filter(n=>/^(codemirror|LegacyUtilityView|meta.generated|SpreadsheetView|monaco|ConvertStatsPanel)\\./i.test(n))`)
   if(early.length)throw Error('Unexpected startup downloads '+early.join(', '))
   await wait('getComputedStyle(document.querySelector(".convert-body")).display==="flex"')
 }
 await send('Network.setBypassServiceWorker',{bypass:false})
 await wait('!!document.querySelector(".settings-btn")&&!document.querySelector(".settings-btn").closest("astro-island[ssr]")')
 if(await evaluate('!!document.querySelector(".tab-panel iframe,.toolkit .list,.sheet .name,#vurl")'))throw Error('Unexpected background workspace')
})
if(process.env.SECURITY_CHECKS){
 await check('isolated runtime',async()=>{
   const {stripTypeScriptTypes}=await import('node:module')
   const source=stripTypeScriptTypes(readFileSync(new URL('../src/lib/toolkit/python-sandbox.ts',import.meta.url),'utf8')).replace('export function','function')
   const response=await evaluate(`(async()=>{
     ${source}
     const runner=pythonSandbox("self.onmessage=e=>postMessage({type:'reply',origin:self.origin,body:e.data})")
     try{
       return await new Promise(resolve=>{
         runner.port.onmessage=e=>{if(e.data.type!=='ready')resolve(e.data)}
         runner.postMessage('ping')
         setTimeout(()=>resolve({type:'timeout'}),10000)
       })
     }finally{runner.terminate()}
   })()`)
   if(response?.origin!=='null'||response.body!=='ping')throw Error(JSON.stringify(response))
 })
}
await check('settings navigation',async()=>{
 await click('.settings-btn');await ready('#settings-window',60000)
 const keys=await evaluate('[...document.querySelectorAll("[data-section]")].map(n=>n.dataset.section)')
 if(keys.length<15)throw Error('Missing sections '+keys)
 for(const k of keys){await section(k);await fit()}
 await section('advanced');await click('#sw-advanced input[type=checkbox]');await type('#sw-advanced input[type=number]','0')
 await wait('JSON.parse(localStorage.getItem("dataprep:appSettings")).presetAutoLockSeconds===0')
 await section('connections');await type('#sw-connections input[type=password]','SMOKE-MARKER')
 if(await evaluate('JSON.stringify(localStorage).includes("SMOKE-MARKER")'))throw Error('Credential persisted')
 await section('workspace');await click('#sw-workspace .row button');await ready('dialog[open] .cancel');await click('dialog[open] .cancel')
 await section('privacy');await click('#sw-privacy button.danger');await ready('dialog[open] .cancel')
 await wait('document.activeElement.classList.contains("cancel")')
 for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,code:'Escape',key:'Escape',windowsVirtualKeyCode:27})
 await wait('!document.querySelector("dialog[open]")')
 await section('appearance');await type('.sw-search input[type=search]','notepad');await ready('#sw-notepad')
 await type('.sw-search input[type=search]','')
 await section('sheet');await click('#sw-sheet .row input[type=checkbox]')
 await ready('#sw-sheet .sec-head button');await click('#sw-sheet .sec-head button');await click('dialog[open] .danger');await click('.sw-foot .link-btn')
 await section('accessibility');await type('#sw-accessibility select','lg')
 for(const width of [320,360,390]){
   await size(width);await ready('.sw .jump')
   for(const k of keys){await type('.jump',k);await ready('#sw-'+k);await fit()}
 }
 await size(1440)
})
await evaluate('document.querySelector(".sw-title button:last-child")?.click()')
if(!process.env.SETTINGS_ONLY){
 await check('convert example',async()=>{await click('.empty-example-btn');await wait('!!document.querySelector("#panel-convert .cm-content")?.textContent.trim()')})
 if(process.env.PERF_CHECKS){
   await check('lazy stats and saved dataset',async()=>{
     const stats='.data-actions .convert-action-btn:nth-child(2)'
     await click(stats);await ready('.stats-panel');await click(stats)
     await wait('!!JSON.parse(localStorage.getItem("dataprep:convert-state-v1")||"{}").editorContent')
     const before=await evaluate('document.querySelector("#panel-convert .cm-content").textContent.slice(0,30)')
     await visit('/app/')
     await wait('document.querySelector("#panel-convert .cm-content")?.textContent.startsWith('+JSON.stringify(before)+')')
     await click('.fav-trigger');await ready('.favmenu .fi');await click('.fav-trigger')
   })
 }
 for(const [k,s] of Object.entries({chunk:'.chunk-body',editor:'.editor-tab',tools:'.toolkit .list',sheet:'.sheet .name',word:'iframe',notepad:'iframe',video:'#vurl',photo:'iframe'})){
  await check(k,async()=>{
    await click('#tab-'+k);if(k==='sheet')await click('#panel-sheet .back');await ready('#panel-'+k+' '+s,50000)
    if(k==='tools'){
      await type('.toolkit .search input','pivot');await wait('document.querySelector(".toolkit .list button")?.innerText.toLowerCase().includes("csv studio")');await click('.toolkit .list button');await ready('.workflow input[type=file]')
      await evaluate(`(()=>{const t=new DataTransfer();t.items.add(new File(['a,b\\nx,1\\ny,2'],'demo.csv'));let e=document.querySelector('.workflow input[type=file]');e.files=t.files;e.dispatchEvent(new Event('change',{bubbles:true}))})()`)
      await click('.workflow .primary');await wait('document.querySelector(".workflow").innerText.includes("Grand total")')
    }
    if(k==='tools' && process.env.SECURITY_CHECKS){
      const selectTool=async query=>{
        await click('.toolkit .back')
        await ready('.toolkit .search input')
        await type('.toolkit .search input',query)
        await wait('document.querySelector(".toolkit .list button")?.innerText.toLowerCase().includes('+JSON.stringify(query)+')')
        await click('.toolkit .list button')
      }
      await check('playground console',async()=>{
        await selectTool('html / css / js')
        await click('.pg .tabs [role=tab]:nth-child(3)')
        await type('.pg textarea[aria-label=JavaScript]','console.log("preview ready")')
        await wait('document.querySelector(".pg .con pre")?.textContent==="preview ready"')
        if(await evaluate('document.querySelector(".pg iframe").sandbox.contains("allow-same-origin")'))throw Error('Unexpected playground permissions')
      })
      await check('local animation preview',async()=>{
        await selectTool('lottie')
        await ready('.toolkit .drop input[type=file]')
        await evaluate(`(()=>{const t=new DataTransfer();t.items.add(new File([JSON.stringify({v:'5.7.4',w:64,h:64,fr:24,ip:0,op:24,layers:[],assets:[]})],'sample.json'));const e=document.querySelector('.toolkit .drop input[type=file]');e.files=t.files;e.dispatchEvent(new Event('change',{bubbles:true}))})()`)
        await ready('.toolkit .host svg')
      })
    }
    if(k==='word')await wait('!!document.querySelector("#panel-word iframe").contentDocument?.querySelector(".tiptap")',60000)
    if(k==='notepad'||k==='photo')await wait(`(()=>{const d=document.querySelector('#panel-${k} iframe').contentDocument;return d?.readyState==='complete'&&!!d.querySelector('canvas')&&!d.querySelector('#loading,#photocraft_loading')})()`,120000)
  })
 }
 await check('return to sheet',async()=>{await click('#tab-sheet');await ready('#panel-sheet:not([hidden]) .sheet .name')})
 await check('warm app',async()=>{await visit('/app/');await ready('#panel-sheet .sheet .back');await metrics('app warm')})
 await check('standalone writer',async()=>{await visit('/writer/');await ready('.tiptap',60000)})
}
}
console.log('RESULT',JSON.stringify({failed,errors:[...new Set(errors)].slice(0,16)}))
if(errors.length||failed.length)process.exitCode=1
ws.close()
}finally{
 const done=once(chrome,'exit');chrome.kill();await done;
 rmSync(profile,{recursive:true,force:true,maxRetries:3})
}
