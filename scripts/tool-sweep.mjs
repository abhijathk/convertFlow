// Exercise real sidebar selections using only a temporary local browser profile.
import {readFileSync} from 'node:fs'
export async function sweep({evaluate,visit,ready,wait,click,delay,send,errors,check}){
  const raw=readFileSync(new URL('../src/lib/toolkit/meta.generated.ts',import.meta.url),'utf8')
  const tools=JSON.parse(raw.slice(raw.indexOf('[{'),raw.lastIndexOf(']')+1))
  const subset=process.env.TOOL_IDS?.split(',')
  const target=tools.filter(t=>!subset||subset.includes(t.id)).sort((a,b)=>a.category.localeCompare(b.category))
  if(!target.length)throw Error('No tools selected')
  await send('Network.setBlockedURLs',{urls:['https://*','http://localhost:47321/*','http://127.0.0.1:47321/*']})
  await visit('/')
  await ready('.tabstrip [data-tab=tools]')
  await click('.tabstrip [data-tab=tools]')
  await ready('#panel-tools .side .all',90000)
  const listed=await evaluate('Number(document.querySelector("#panel-tools .side .all b").textContent)')
  if(listed!==tools.length)throw Error('Build and registry differ: '+listed+' vs '+tools.length)
  let n=0
  for(const t of target){
    await check('tool '+t.id,async()=>{
      const start=errors.length
      const name=JSON.stringify(t.name)
      const group='#sub-'+t.category
      if(!await evaluate('!!document.querySelector("'+group+'")'))await click('#panel-tools .side [aria-controls="sub-'+t.category+'"]')
      await ready(group+' .leaf')
      const picked=await evaluate(`(()=>{const b=[...document.querySelectorAll('${group} .leaf')].find(b=>b.textContent.trim()===${name});if(!b)return false;b.click();return true})()`)
      if(!picked)throw Error('Missing menu item '+t.name)
      await wait(`document.querySelector(".toolkit .crumb")?.textContent.endsWith(${name}) && !!document.querySelector(".toolkit section.tool,.toolkit .err[role=alert]")`,30000)
      await wait(`(()=>{const s=document.querySelector('.toolkit section.tool');return !s || [...s.children].some(c=>!['HEADER','NAV'].includes(c.tagName)&&c.getBoundingClientRect().height>0)})()`,12000)
      await delay(120)
      const result=await evaluate(`(()=>{const s=document.querySelector('.toolkit section.tool');const bad=document.querySelector('.toolkit .err[role=alert],.toolkit .tool [role=alert]');return {height:s?.clientHeight,controls:s?.querySelectorAll('button,input,textarea,select,canvas,iframe').length,warning:bad?.textContent.trim().slice(0,130)}})()`)
      if(!result.height||/could not be loaded|could not load|failed to fetch dynamically/i.test(result.warning||''))throw Error(JSON.stringify(result))
      if(result.warning)console.log('NOTICE',t.id,result.warning)
      if(errors.length>start)throw Error(errors.slice(start).join(' ').slice(0,160))
      n++
    })
  }
  console.log('TOOL TOTAL',n,'of',target.length)
}
