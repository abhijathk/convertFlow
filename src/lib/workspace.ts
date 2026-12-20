import {settingsDefaults} from './settings-schema';
import {DEFS} from './settings-registry';
import {applyOwned,photoFields,writerFields} from './settings-extra';
export const WORKSPACE_APP='convertflow-workspace', WORKSPACE_VERSION=1;
export const groups=['Preferences','Data','Word Editor','Sheet Editor','Notepad','Tools','History'] as const;
export type Group=typeof groups[number];
export interface WorkspaceFile{app:string;version:number;exportedAt:string;keyCount:number;data:Record<string,string>}
export interface ImportResult{restored:number;skipped:number}
const APP='dataprep:appSettings';
const WRITER='cf-writer-documents';
const portable:Record<string,Group>={
  [APP]:'Preferences','dataprep-theme':'Preferences','dataprep:region':'Preferences','dataprep:toolkit-pins':'Preferences',
  'dataprep:convert-state-v1':'Data','dataprep:convert-prep-v1':'Data','dataprep:chunk-state-v1':'Data','dataprep-editor-state-v1':'Data',
  [WRITER]:'Word Editor','cf-sheet-v1':'Sheet Editor',docs:'Notepad',session:'Notepad',
  'cf-whiteboard-v1':'Tools','cf-slides-v1':'Tools','dataprep:labnotebook':'Tools',
  'dataprep:toolkit-recent':'History','dataprep:sci-history':'History'
};
export function groupFor(k:string){
  if(Object.hasOwn(portable,k))return portable[k];
  if(/^dataprep:toolkit-doc:[a-z0-9-]+$/i.test(k))return 'Tools';
  return undefined;
}
const object=(x:any)=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function assert(ok:unknown,k:string):asserts ok{if(!ok)throw Error('Invalid workspace record · '+k)}
function sanitise(k:string,raw:string){
  if(k==='dataprep-theme'){assert(['light','dark'].includes(raw),k);return raw}
  if(k==='dataprep:region'){assert(/^[A-Z]{2}$/.test(raw),k);return raw}
  const v=JSON.parse(raw);
  if(k===APP){
    assert(object(v),k);
    const clean:Record<string,unknown>={};
    for(const [field,initial] of Object.entries(settingsDefaults)){
      if(!Object.hasOwn(v,field)||/ApiKey|rememberProviderKeys|localLlmEndpoint|^desktop|telemetryEnabled/.test(field))continue;
      const value=v[field],def=DEFS.find(d=>d.key===field);
      assert(typeof value===typeof initial&&value!==null&&!Array.isArray(value),field);
      if(def?.options?.length)assert(def.options.some(o=>o.value===value),field);
      if(typeof initial==='number')assert(Number.isInteger(value)&&value>=(def?.min??0)&&value<=(def?.max??1e7),field);
      if(typeof initial==='object'){
        for(const [provider,x] of Object.entries(value)){
          assert(/^[a-z0-9 ._-]{1,80}$/i.test(provider)&&!['__proto__','constructor','prototype'].includes(provider),field);
          assert(field==='defaultTemplateByProvider'?['qa','context-answer','instruct'].includes(String(x)):Number.isInteger(x)&&Number(x)>=64&&Number(x)<=200000,field);
        }
      }
      clean[field]=value;
    }
    return JSON.stringify(clean);
  }
  if(k===WRITER){
    assert(object(v)&&Array.isArray(v.drafts)&&Array.isArray(v.versions),k);
    assert(v.drafts.every((d:any)=>typeof d?.id==='string'&&typeof d.title==='string'&&d.body?.type==='doc'&&Number.isInteger(d.revision)),k);
    assert(new Set(v.drafts.map((d:any)=>d.id)).size===v.drafts.length,k);
    assert(v.versions.every((d:any)=>typeof d?.source==='string'&&d.body?.type==='doc'),k);
    assert(v.drafts.length+v.versions.length>0,k);
  }else if(k==='cf-sheet-v1'){
    assert(object(v)&&Number.isInteger(v.rows)&&v.rows>0&&v.rows<=1100000&&Number.isInteger(v.cols)&&v.cols>0&&v.cols<=702,k);
    for(const name of ['raw','fmt'])assert(Array.isArray(v[name])&&v[name].every((pair:any)=>Array.isArray(pair)&&pair.length===2&&/^\d+,\d+$/.test(pair[0])&&(name==='raw'?typeof pair[1]==='string':object(pair[1]))),k);
  }else if(k==='docs')assert(Array.isArray(v)&&v.length&&v.every((d:any)=>typeof d?.text==='string'&&typeof d.title==='string'&&Number.isInteger(d.id)),k);
  else if(k==='session')assert(Array.isArray(v)&&v.length===3&&v.every((x:any)=>Number.isSafeInteger(x)&&x>=0),k);
  else if(k==='dataprep-editor-state-v1')assert(Array.isArray(v?.openFiles)&&v.openFiles.every((f:any)=>typeof f?.name==='string'&&typeof f.content==='string'&&typeof f.id==='string'),k);
  else if(k==='dataprep:chunk-state-v1')assert(object(v)&&Array.isArray(v.chunks)&&typeof v.sourceText==='string',k);
  else if(k==='dataprep:toolkit-recent'||k==='dataprep:toolkit-pins')assert(Array.isArray(v)&&v.every(x=>typeof x==='string'&&/^[a-z0-9-]+$/i.test(x)),k);
  else assert(object(v)||Array.isArray(v)&&groupFor(k)!=='Data',k);
  return raw;
}
export function buildWorkspace(entries:Record<string,string>,exportedAt:string):WorkspaceFile{
  const data:Record<string,string>={};
  for(const [k,v] of Object.entries(entries)){
    if(!groupFor(k)||typeof v!=='string')continue;
    if(k==='session'&&!entries.docs)continue;
    const clean=sanitise(k,v);
    if(k===APP&&clean==='{}')continue;
    data[k]=clean;
  }
  return {app:WORKSPACE_APP,version:WORKSPACE_VERSION,exportedAt,keyCount:Object.keys(data).length,data};
}
export function parseWorkspace(json:string){
  if(json.length>128*1024*1024)throw Error('Workspace exceeds 128 MB.');
  let wf;
  try{wf=JSON.parse(json)}catch{throw Error('Not a valid JSON file.')}
  if(wf?.app!==WORKSPACE_APP)throw Error('This is not a convertFlow workspace file.');
  if(wf.version>WORKSPACE_VERSION)throw Error('Workspace requires a newer version.');
  assert(wf.version===WORKSPACE_VERSION&&object(wf.data),'file format');
  for(const [k,v] of Object.entries(wf.data))if(groupFor(k))assert(typeof v==='string',k);
  const result=buildWorkspace(wf.data,typeof wf.exportedAt==='string'?wf.exportedAt:'');
  assert(result.keyCount>0,'no supported records');
  return result;
}
function entries(selected:readonly Group[]=groups){
  const data:Record<string,string>={};
  for(const k of Object.keys(portable).concat(Object.keys(localStorage))){
    const g=groupFor(k);
    if(!g||!selected.includes(g)||k===WRITER)continue;
    const raw=localStorage.getItem(k);
    if(raw!==null)data[k]=raw;
  }
  return data;
}
export function exportWorkspaceJson(date:string){return JSON.stringify(buildWorkspace(entries(),date),null,2)}
function snapshot(keys:string[]){
  return new Map([...new Set(keys)].map(k=>[k,localStorage.getItem(k)]));
}
function rollback(old:Map<string,string|null>){
  for(const [k,v] of old)if(v!==localStorage.getItem(k))localStorage.removeItem(k);
  for(const [k,v] of old)if(v!==null&&localStorage.getItem(k)!==v)localStorage.setItem(k,v);
}
function applyLocal(wf:WorkspaceFile){
  const writes={...wf.data};delete writes[WRITER];
  const old=snapshot([...Object.keys(writes),'cf-writer-preferences-v1','photocraft.preferences','cf-sheet-autosave','dataprep:region']);
  try{
    if(writes[APP]){
      const imported=JSON.parse(writes[APP]);
      for(const [key,value] of Object.entries(imported))applyOwned(key,value);
      writes[APP]=JSON.stringify({...JSON.parse(old.get(APP)||'{}'),...imported});
    }
    for(const [k,v] of Object.entries(writes)){
      localStorage.setItem(k,v);
      if(localStorage.getItem(k)!==v)throw Error('Could not verify '+k);
    }
    return ()=>rollback(old);
  }catch(e){rollback(old);throw e}
}
export function importWorkspaceJson(json:string):ImportResult{
  const wf=parseWorkspace(json);
  if(wf.data[WRITER])throw Error('Use the complete workspace importer for Writer data.');
  applyLocal(wf);return {restored:wf.keyCount,skipped:0};
}
function database(name:string,version:number){
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const r=indexedDB.open(name,version);
    r.onupgradeneeded=()=>{
      const db=r.result;
      if(name==='cf-restore')db.createObjectStore('history');
      else{
        if(!db.objectStoreNames.contains('drafts'))db.createObjectStore('drafts',{keyPath:'id'}).createIndex('updated','updated');
        if(!db.objectStoreNames.contains('versions'))db.createObjectStore('versions',{autoIncrement:true}).createIndex('source','source');
      }
    };
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Close other editor tabs and try again.'));
  });
}
async function transaction<T>(history:boolean,write:boolean,operation:(tx:IDBTransaction)=>()=>T){
  const db=await database(history?'cf-restore':'convertflow-writer',history?1:2);
  try{return await new Promise<T>((resolve,reject)=>{
    const tx=db.transaction(history?['history']:['drafts','versions'],write?'readwrite':'readonly');
    tx.onabort=()=>reject(tx.error??Error('Storage transaction failed.'));
    try{const result=operation(tx);tx.oncomplete=()=>resolve(result())}catch(e){tx.abort();reject(e)}
  })}finally{db.close()}
}
async function readWriter(){
  return transaction(false,false,tx=>{
    const drafts=tx.objectStore('drafts').getAll(),versions=tx.objectStore('versions').getAll();
    return ()=>({drafts:drafts.result,versions:versions.result});
  });
}
async function writeWriter(value:{drafts:unknown[];versions:unknown[]}){
  await transaction(false,true,tx=>{
    for(const k of ['drafts','versions'] as const){
      const store=tx.objectStore(k);store.clear();for(const row of value[k])store.add(row);
    }
    return ()=>true;
  });
}
export async function backup(selected:readonly Group[]){
  const data=entries(selected);
  if(selected.includes('Word Editor')){
    const writer=await readWriter();
    if(writer.drafts.length||writer.versions.length)data[WRITER]=JSON.stringify(writer);
  }
  return buildWorkspace(data,new Date().toISOString());
}
export function recovery(json?:string){
  return transaction(true,json!==undefined,tx=>{
    const store=tx.objectStore('history');
    if(json!==undefined)json?store.put(json,'last'):store.delete('last');
    const r=store.get('last');return ()=>r.result as string|undefined;
  });
}
export async function restore(json:string){
  const wf=parseWorkspace(json);
  const before=await backup(groups);
  if(before.keyCount)await recovery(JSON.stringify(before));
  const undo=applyLocal(wf);
  try{if(wf.data[WRITER])await writeWriter(JSON.parse(wf.data[WRITER]))}catch(e){undo();throw e}
}
export function describe(wf:WorkspaceFile){
  return [...new Set(Object.keys(wf.data).map(groupFor))].join(', ');
}
export function category(k:string){
  if(['cf-provider-keys','dataprep:hf-token','cf-helper-code'].includes(k))return 'Credentials';
  if(['cf-writer-preferences-v1','photocraft.preferences','cf-sheet-autosave','dataprep:settingsWindow','dataprep-active-tab'].includes(k))return 'Preferences';
  if(k==='settings'||k==='docs'||k==='session'){
    try{const v=JSON.parse(localStorage.getItem('settings')||'{}');if(typeof v.tab_size!=='number'||typeof v.auto_indent!=='boolean')return undefined}catch{return undefined}
    return k==='settings'?'Preferences':'Notepad';
  }
  if(groupFor(k))return groupFor(k);
  if(/^dataprep:toolkit-(v1:|playground:|doc:)|^physlab:/.test(k))return 'Tools';
  if(k.startsWith('dataprep'))return 'Other ConvertFlow data';
  return undefined;
}
export const cleanupGroups=[...groups,'Credentials','Temporary transfers','Model caches','Recovery copy','Other ConvertFlow data'];
const temporary=(k:string)=>k.startsWith('dataprep')||['cf-mode','cf-action','cf-import'].includes(k);
const model=(k:string)=>/^(transformers-cache|transformers\.js|cf-models|tesseract\.js)/i.test(k);
export async function usage(){
  const stats=new Map<string,number>();
  function add(group:string|undefined,size:number){if(group)stats.set(group,(stats.get(group)??0)+size)}
  for(const k of Object.keys(localStorage))add(category(k),new Blob([localStorage.getItem(k)??'']).size);
  for(const k of Object.keys(sessionStorage))if(temporary(k))add('Temporary transfers',new Blob([sessionStorage.getItem(k)??'']).size);
  const writer=await readWriter();
  if(writer.drafts.length||writer.versions.length)add('Word Editor',new Blob([JSON.stringify(writer)]).size);
  const previous=await recovery();if(previous)add('Recovery copy',new Blob([previous]).size);
  const models=typeof caches==='undefined'?[]:(await caches.keys()).filter(model);
  const estimate=await navigator.storage?.estimate?.();
  return {stats,models,estimate,documents:writer.drafts.length,versions:writer.versions.length};
}
export async function erase(selected:string[]){
  const local=Object.keys(localStorage).filter(k=>selected.includes(category(k)??''));
  if(selected.includes('Word Editor'))await writeWriter({drafts:[],versions:[]});
  if(selected.includes('Recovery copy'))await recovery('');
  if(selected.includes('Model caches')&&typeof caches!=='undefined'){
    for(const k of (await caches.keys()).filter(model))if(!await caches.delete(k))throw Error('Cache removal failed · '+k);
  }
  if(selected.includes('Temporary transfers'))for(const k of Object.keys(sessionStorage))if(temporary(k))sessionStorage.removeItem(k);
  for(const k of local)if(!['settings','session','docs'].includes(k))localStorage.removeItem(k);
  for(const k of ['docs','session','settings'])if(local.includes(k))localStorage.removeItem(k);
  if(local.some(k=>localStorage.getItem(k)!==null))throw Error('Some records could not be removed.');
}
