export const extras={
  startup:'home',density:'normal',accent:'sky',font:'plex',rememberProviderKeys:false,
  showRecent:true,toolUnits:'auto',region:'auto',
  proMode:false,proSig:'auto',proSci:false,proSources:true,
  noteTab:4,noteFont:14,noteSpaces:false,noteIndent:true,noteWrap:false,noteEncoding:'UTF-8',noteEol:'Native',noteRestore:true,
  sheetCurrency:'$',sheetPlaces:2,sheetFormat:'gen',sheetAutosave:true,sheetGrid:true,sheetCalculation:'automatic',
  writerFont:'Default',writerAutosave:true,writerDelay:'0.5 seconds',writerPaper:'A4',writerSpelling:true,writerRuler:true,writerStart:true,
  photoNew:false,photoFormat:'png',photoQuality:85,photoCanvas:'default',photoHistory:50,photoDots:true,
  acctStart:'dashboard',acctDesign:'minimal',acctTerms:14,acctRecurring:true,acctWarnings:true,acctRail:false,acctCompact:false
};
export const writerFields={writerAutosave:'autosave',writerDelay:'delay',writerPaper:'defaultPaper',writerSpelling:'spelling',writerRuler:'ruler',writerStart:'start'} as const;
export const photoFields={
  photoFormat:['export','quickExportFormat'],photoQuality:['export','jpegQuality'],photoCanvas:['interface','canvasColor'],
  photoHistory:['performance','historyStates'],photoDots:['interface','showCanvasDots']
} as const;
export function readOwned(){
  const result:Record<string,unknown>={};
  const read=(k:string)=>{try{return JSON.parse(localStorage.getItem(k)||'{}')??{}}catch{return {}}};
  const w=read('cf-writer-preferences-v1'),p=read('photocraft.preferences'),note=read('settings');
  for(const [key,target] of Object.entries(writerFields))if(typeof w[target]===typeof extras[key as keyof typeof extras])result[key]=w[target];
  for(const [key,[group,name]] of Object.entries(photoFields))if(typeof p[group]?.[name]===typeof extras[key as keyof typeof extras])result[key]=p[group][name];
  if(note.tab_size&&typeof note.auto_indent==='boolean')Object.assign(result,{noteTab:note.tab_size,noteIndent:note.auto_indent,noteSpaces:note.use_spaces,noteFont:note.font_size,noteWrap:note.wrap});
  const auto=localStorage.getItem('cf-sheet-autosave');if(auto!==null)result.sheetAutosave=auto==='1';
  result.region=localStorage.getItem('dataprep:region')||'auto';
  return result;
}
export function applyOwned(key:string,v:unknown){
  function patch(name:string,edit:(o:Record<string,any>)=>void){
    const obj=JSON.parse(localStorage.getItem(name)||'{}');
    if(!obj||Array.isArray(obj)||typeof obj!=='object')throw Error('Cannot update '+name);
    edit(obj);localStorage.setItem(name,JSON.stringify(obj));
  }
  if(Object.hasOwn(writerFields,key))patch('cf-writer-preferences-v1',o=>o[writerFields[key as keyof typeof writerFields]]=v);
  if(Object.hasOwn(photoFields,key))patch('photocraft.preferences',o=>{
    const [group,field]=photoFields[key as keyof typeof photoFields];
    (o[group]??={})[field]=v;
    if(key==='photoQuality')o.export.webpQuality=v;
  });
  if(key==='region')v==='auto'?localStorage.removeItem('dataprep:region'):localStorage.setItem('dataprep:region',String(v));
  if(key==='sheetAutosave')localStorage.setItem('cf-sheet-autosave',v?'1':'0');
}
export function newer(latest:string,current:string){
  const parse=(s:string)=>{if(!/^v?\d+\.\d+\.\d+$/.test(s))throw Error('Invalid version');return s.replace(/^v/,'').split('.').map(Number)};
  const a=parse(latest),b=parse(current);
  for(let i=0;i<3;i++)if(a[i]!==b[i])return a[i]>b[i];
  return false;
}
