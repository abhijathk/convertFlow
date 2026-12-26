// Start Astro dev on port 4392 or set ACCOUNTS_URL. No existing browser profile is used.
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawn} from 'node:child_process'
import {mkdtempSync} from 'node:fs'
const chrome=spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--window-size=1440,900','--disable-background-networking','--user-data-dir='+mkdtempSync(join(tmpdir(),'cf-accounts-')),'--remote-debugging-port=0','about:blank'])
const url=await new Promise(resolve=>chrome.stderr.on('data',data=>{const m=String(data).match(/DevTools listening on ws:\/\/([^/]+)/);if(m)resolve('http://'+m[1])}))
const page=(await (await fetch(url+'/json')).json())[0]
const ws=new WebSocket(page.webSocketDebuggerUrl)
let id=0;const callbacks=new Map()
ws.onmessage=e=>{const m=JSON.parse(e.data);callbacks.get(m.id)?.(m.result)}
await new Promise(r=>ws.onopen=r)
function send(method,params={}){return new Promise(r=>{callbacks.set(++id,r);ws.send(JSON.stringify({id,method,params}))})}
const evaluate=async expression=>(await send('Runtime.evaluate',{expression,returnByValue:true})).result.value
const delay=ms=>new Promise(r=>setTimeout(r,ms))
const assert=(ok,msg)=>{if(!ok)throw Error(msg)}
const run=async expression=>{
 const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true})
 if(r.exceptionDetails)throw Error(r.exceptionDetails.exception.description)
 return r.result.value
}
async function until(test){
 for(let i=0;i<400;i++){if(await evaluate(test))return;await delay(300)}
 throw Error(test+' '+await evaluate('document.body.innerText.slice(-400)'))
}
try{
await send('Emulation.setTouchEmulationEnabled',{enabled:true})
const resize=width=>send('Emulation.setDeviceMetricsOverride',{width,height:760,deviceScaleFactor:1,mobile:true})
await resize(320)
await send('Page.navigate',{url:(process.env.ACCOUNTS_URL || 'http://127.0.0.1:4392')+'/app/?tab=accounts'})
await until("!!document.querySelector('.acc .setup input')")
await run(`(async()=>{
 const V=await import('/src/lib/accounts/vault.ts'), S=await import('/src/lib/accounts/store.ts')
 const b=S.createCompany({country:'AU',name:'Test'})
 localStorage.setItem('cf-accounts:v1',JSON.stringify(b))
 await S.migrateLegacy()
 const entry=(await V.directory())[0]
 if(localStorage.getItem('cf-accounts:v1')||entry.id!==b.company.id)throw Error('Migration failed')
 const first={entry,payload:await V.read(entry)}
 const results=await Promise.allSettled([1,2].map(n=>V.write(first.entry,first.payload,{...b,company:{...b.company,name:'Change '+n}},'Edited')))
 if(results.filter(x=>x.status==='fulfilled').length!==1)throw Error('Lost update')
 const current=(await V.directory())[0]
 if((await V.read(current,undefined,1)).books.company.name!=='Test')throw Error('Missing snapshot')
 const key=await V.derive('sample password'), packet=await V.seal(JSON.parse(await S.exportBackup(b).text()),key)
 S.importBackup(JSON.stringify(await V.unseal(packet,key)))
 const wrong=await V.derive('wrong password',key.salt)
 if(await V.unseal(packet,wrong).then(()=>true,()=>false))throw Error('Bad unlock')
 let head=current, prior=await V.read(head)
 for(let i=0;i<7;i++){
   const save=await V.write(head,prior,b,'Revision '+i)
   head=save.entry;prior=save.payload
 }
 if(head.versions.length!==6 || prior.audit.length!==9)throw Error('Retention')
 await V.erase(head)
})()`)
console.log('Conflict, recovery, encryption passed')
const fill=(selector,value)=>run(`(()=>{const el=document.querySelector('${selector}');el.value='${value}';el.dispatchEvent(new Event('input',{bubbles:true}))})()`)
const click=selector=>run("document.querySelector("+JSON.stringify(selector)+").click()")
await fill('.setup input','Mobile Books')
await click('.setup button[type=submit]')
await until("!!document.querySelector('.acc .mtop')")
await delay(600)
await click('.acc .mtop button')

await run("[...document.querySelectorAll('.acc button.item')].find(b=>b.textContent.includes('Company')).click()")
await until("!!document.querySelector('.acc input[autocomplete=new-password]')")
for(const width of [320,390,768]){
 await resize(width); await delay(200)
 const sizes=await evaluate("[document.documentElement.scrollWidth,document.querySelector('.acc').scrollWidth,document.querySelector('.acc section').scrollWidth]")
 console.log(width,sizes);assert(sizes.every(s=>s<=width),'Mobile overflow')
}
await run(`(async()=>{
 const V=await import('/src/lib/accounts/vault.ts'), S=await import('/src/lib/accounts/store.ts')
 const {books}=await V.read((await V.directory())[0])
 books.company.name='Restored demo'
 const files=new DataTransfer()
 files.items.add(new File([S.exportBackup(books)],'demo.json',{type:'application/json'}))
 const input=document.querySelector('.acc input[accept*=json]')
 input.files=files.files
 input.dispatchEvent(new Event('change',{bubbles:true}))
})()`)
await until("!!document.querySelector('.askb')")
await click('.askb button:last-child')
await until("document.querySelector('.mtop b').textContent==='Restored demo' && document.querySelector('.toast')?.textContent==='Backup restored.'")
await click('.acc .mtop button')
await run("[...document.querySelectorAll('.acc button.item')].find(b=>b.textContent.includes('Company')).click()")
await until("[...document.querySelectorAll('.acc button')].some(b=>b.textContent.startsWith('Recover '))")
await run("[...document.querySelectorAll('.acc button')].find(b=>b.textContent.startsWith('Recover ')).click()")
await until("!!document.querySelector('.askb')")
await click('.askb button:last-child')
await until("document.querySelector('.mtop b').textContent==='Mobile Books'")
console.log('Restore and recovery passed')
await run("document.querySelectorAll('.acc input[autocomplete=new-password]').forEach(el=>{el.value='example password';el.dispatchEvent(new Event('input',{bubbles:true}))})")
await run("document.querySelector('.acc input[autocomplete=new-password]').form.requestSubmit()")
await until("!!document.querySelector('.askb')")
await click('.askb button:last-child')
await until("document.querySelector('.acc').innerText.includes('Lock company')")
await run("[...document.querySelectorAll('.acc button')].find(b=>b.textContent==='Lock company').click()")
await until("!!document.querySelector('.setup input[type=password]')")
await fill('.setup input','example password')
await click('.setup button')
await until("!!document.querySelector('.acc .mtop')")
console.log('Mobile lock and unlock passed')
}finally{ws.close();chrome.kill()}
