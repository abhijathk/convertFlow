<script lang="ts">
  import {onDestroy} from 'svelte';
  import {profiles,simulate,receiveBinary} from '../../lib/toolkit/bus-lab';
  import {Framer,monitor,type SerialBrowser,type CaptureMode,type SerialOptions} from '../../lib/toolkit/bus-serial';
  import {shellState} from '../../stores/shellState';
  import {saveFile} from '../../lib/save-file';
  import {androidSerial,keepScreenOn} from '../../lib/android-serial';
  import {getPref} from '../../lib/app-prefs';
  let {initial='can'}:{initial?:string}=$props();
  const groups=[...new Set(profiles.map(p=>p.group))];
  // Web Serial in desktop browsers; in the Android app, its USB host bridge stands in for it.
  const serial=typeof navigator==='undefined'?undefined:((navigator as SerialBrowser).serial??androidSerial());
  const inApp=typeof window!=='undefined'&&!(navigator as SerialBrowser).serial&&!!serial;
  let key=$state(profiles.find(p=>p.key===initial)?.key??'can');
  const profile=$derived(profiles.find(p=>p.key===key)!);
  let drafts=$state<Record<string,string>>({}), classic=$state(false),interval=$state(500),repeat=$state(false),running=$state(false),pos=$state(0);
  const text=$derived(drafts[key]??profile.sample);
  function evaluate(raw:string){
    try{return {raw,value:simulate(key,raw,classic),error:''}}
    catch(e){return {raw,value:'',error:(e as Error).message}}
  }
  const lines=$derived(text.split(/\r?\n/).filter(l=>l.trim()));
  const frames=$derived(lines.slice(0,100).map(evaluate));
  const invalid=$derived(!frames.length||lines.length>100||frames.some(f=>!!f.error));
  type RecordRow={time:string;source:string;protocol:string;raw:string;value:string;error:string};
  let log=$state.raw<RecordRow[]>([]),buffer:RecordRow[]=[],total=$state(0),bytes=$state(0);
  let timer:ReturnType<typeof setTimeout>,flushTimer:ReturnType<typeof setTimeout>|undefined;
  function flush(){clearTimeout(flushTimer);flushTimer=undefined;log=[...buffer.reverse(),...log].slice(0,200);buffer=[]}
  function add(source:string,f:ReturnType<typeof evaluate>){
    total++;
    buffer.push({time:new Date().toISOString(),source,protocol:key,...f});
    if(buffer.length>=400)buffer=buffer.slice(-200);
    flushTimer??=setTimeout(flush,100);
  }
  function pause(){clearTimeout(timer);running=false}
  function step(){
    if(invalid){pause();return}
    add('SIM',frames[pos]);
    pos=(pos+1)%frames.length;
    if(!pos&&!repeat)pause();
    if(running)timer=setTimeout(step,interval);
  }
  function edit(value:string){pause();pos=0;drafts[key]=value}
  function choose(next:string){pause();pos=0;key=next}
  function save(){
    flush();
    const blob=new Blob([log.slice().reverse().map(row=>JSON.stringify(row)).join('\n')+'\n'],{type:'application/x-ndjson'});
    void saveFile('bus-trace.jsonl',blob)
  }
  let baud=$state(getPref('serialBaud',115200)),bits=$state<7|8>(8),parity=$state<SerialOptions['parity']>('none'),stops=$state<1|2>(1);
  let format=$state<CaptureMode>('hex'),size=$state(8),pending=$state(0),status=$state('Disconnected'),error=$state(''),active=$state(false);
  let controller:AbortController|undefined;
  function disconnect(){controller?.abort();pause()}
  $effect(()=>{if($shellState.activeTab!=='tools')disconnect()});
  onDestroy(()=>{disconnect();clearTimeout(flushTimer)});
  async function connect(){
    if(active||!serial)return;
    pause();error='';
    if(!Number.isInteger(baud)||baud<1||baud>12000000){error='Enter a whole baud rate from 1 to 12000000.';return}
    if(format==='slcan'&&!['can','j1939','n2k'].includes(key)){error='Use CAN, J1939 or NMEA 2000 with SLCAN.';return}
    if(format==='nmea'&&key!=='nmea'){error='Choose NMEA 0183 for this output format.';return}
    const job=controller=new AbortController();
    active=true;status=inApp?'Asking for USB permission…':'Choose a port…';if(getPref('keepAwake',true))keepScreenOn(true);
    try{
      const framer=new Framer(format,format==='raw'?size:1);
      const port=await serial.requestPort();
      if(job.signal.aborted)return;
      const info=port.getInfo?.();
      status='Opening…';bytes=0;pending=0;
      await monitor(port,{baudRate:baud,dataBits:bits,stopBits:stops,parity},job.signal,()=>{
        status='Receiving'+(info?.usbVendorId!=null?' · USB '+info.usbVendorId.toString(16).padStart(4,'0')+':'+info.usbProductId?.toString(16).padStart(4,'0'):'');
      },chunk=>{
        bytes+=chunk.length;
        framer.feed(chunk,(raw,problem)=>{
          if(problem){add('USB',{raw,error:problem,value:''});return}
          if(format!=='raw'){add('USB',evaluate(raw));return}
          try{add('USB',{...receiveBinary(key,raw),error:''})}
          catch(e){add('USB',{raw,error:(e as Error).message,value:''})}
        });
        pending=framer.remaining;
      });
      if(!job.signal.aborted)error='The receive stream ended. Check the adapter and reconnect.';
    }catch(e){if(!job.signal.aborted&&(e as Error).name!=='NotFoundError')error=(e as Error).message}
    finally{active=false;status='Disconnected';controller=undefined;keepScreenOn(false)}
  }
</script>
<div class="lab">
  <nav aria-label="Bus protocols">
    {#each groups as group}
      <div class="row"><strong>{group}</strong>
        {#each profiles.filter(p=>p.group===group) as p}
          <button aria-pressed={key===p.key} disabled={active} onclick={()=>choose(p.key)}>{p.name}</button>
        {/each}
      </div>
    {/each}
  </nav>
  <div class="bar"><b>{profile.name} · Simulation</b><button onclick={()=>edit(profile.sample)}>Reset example</button></div>
  <p>{profile.hint} One frame per line, up to 100. Values are hexadecimal unless marked ASCII.</p>
  <textarea aria-label="Editable frames" rows="4" spellcheck="false" maxlength="205000" value={text} oninput={e=>edit(e.currentTarget.value)}></textarea>
  {#if key==='lin'}<label><input type="checkbox" disabled={active} bind:checked={classic} onchange={()=>edit(text)}/> Classic checksum</label>{/if}
  <div class="preview">
    {#if !lines.length||lines.length>100}<p role="alert">Enter 1–100 frames.</p>{/if}
    {#each frames as frame,i}<div class:bad={!!frame.error}>{i+1} · {frame.error||frame.value}</div>{/each}
  </div>
  <div class="row">
    <label>Interval (ms) <input type="number" min="50" max="60000" disabled={running} bind:value={interval}/></label>
    <label><input type="checkbox" bind:checked={repeat}/> Loop</label>
    <button disabled={invalid||running} onclick={step}>Step</button>
    <button class="primary" disabled={!running&&(invalid||!Number.isInteger(interval)||interval<50||interval>60000)} onclick={()=>{if(running)pause();else{running=true;step()}}}>{running?'Pause':'Run simulation'}</button>
  </div>
  <section>
    <div class="bar"><b>USB serial · Receive only</b><span role="status">{status}</span></div>
    {#if inApp}<p>Plug a USB serial adapter that is already streaming data into the phone with a USB OTG cable, then tap Connect USB and allow access. CAN needs a compatible bus adapter (for example SLCAN). No setup commands or simulated frames are sent. Disconnect before changing protocol.</p>
    {:else}<p>Choose a USB serial adapter already streaming data. CAN needs a compatible bus adapter. No setup commands or simulated frames are sent. Disconnect before changing protocol.</p>{/if}
    {#if !serial}<p class="bad">Web Serial unavailable. Use desktop Chrome or Edge on HTTPS or localhost, or the hardwareFlow Android app with a USB OTG cable. Offline simulation is still available.</p>{/if}
    <fieldset disabled={active}>
      <label>Baud <input type="number" min="1" max="12000000" bind:value={baud}/></label>
      <label>Data bits <select bind:value={bits}><option value={7}>7</option><option value={8}>8</option></select></label>
      <label>Parity <select bind:value={parity}><option>none</option><option>even</option><option>odd</option></select></label>
      <label>Stop bits <select bind:value={stops}><option value={1}>1</option><option value={2}>2</option></select></label>
      <label>Adapter output <select bind:value={format}><option value="hex">Text lines · editor format</option><option value="raw">Binary · fixed records</option><option value="slcan">SLCAN · t/T frames</option><option value="nmea">NMEA 0183 sentences</option></select></label>
      {#if format==='raw'}<label>Bytes per record <input type="number" min="1" max="256" bind:value={size}/></label>{/if}
    </fieldset>
    {#if format==='raw'}<p>Records start at the first received byte. For framed buses, copy a record to the editor and supply any missing header or ID. Modbus RTU expects a complete record including CRC. Other raw records may lack framing.</p>{/if}
    <div class="row">
      <button disabled={!serial} onclick={()=>active?disconnect():connect()}>{active?'Disconnect':'Connect USB'}</button>
      <span>{bytes} bytes received · {pending} pending</span>
    </div>
    {#if error}<p role="alert" class="bad">{error}</p>{/if}
  </section>
  <div class="bar"><b>Trace · {total} records</b><div class="row"><button disabled={!total} onclick={save}>Export last 200</button><button onclick={()=>{flush();log=[];total=0}}>Clear trace</button></div></div>
  {#if !log.length}<p>Run a simulation or connect a streaming adapter. Select Edit on any record to load a copy into the simulator.</p>{/if}
  <div class="trace">
    {#each log as row}
      <div class="record"><span>{row.time.slice(11,23)} UTC · {row.source} · {profiles.find(p=>p.key===row.protocol)?.name}</span>
        <div><b>{row.raw}</b><div class:bad={!!row.error}>{row.error||row.value}</div></div>
        <button disabled={active&&key!==row.protocol} onclick={()=>{choose(row.protocol);edit(row.raw)}}>Edit</button>
      </div>
    {/each}
  </div>
</div>
<style>
  .lab,nav,section{display:grid;gap:10px;grid-template-columns:minmax(0,1fr)}
  .lab{font-size:13px;gap:14px;min-width:0;overflow-wrap:anywhere}
  .lab :is(label,select,input,.row,fieldset,section,nav){min-width:0}
  nav,section,.preview{background:var(--surface);border:1px solid var(--border);border-radius: var(--r-m, 6px);padding:12px}
  .row,.bar,fieldset,label{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .bar{justify-content:space-between}
  strong{width:85px;font-size:12px;font-weight:500;color:var(--ink-dim)}
  button,select,input,textarea{background:var(--bg);border:1px solid var(--border);border-radius: var(--r-s, 4px);padding:6px 9px;color:var(--ink);font:inherit;max-width:100%;box-sizing:border-box}
  fieldset{padding:0;border:0;min-width:0}
  textarea{resize:vertical;width:100%;line-height:1.6}
  button{cursor:pointer}
  button:disabled{opacity:.55;cursor:default}
  button:hover{border-color:var(--accent)}
  button[aria-pressed=true],button.primary{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
  p,span{color:var(--ink-dim);line-height:1.55;margin:0}
  .bad{color:var(--err)}
  .preview,.trace{overflow:auto;max-height:260px;overflow-wrap:anywhere;line-height:1.7}
  .record{display:grid;grid-template-columns:235px minmax(0,1fr) auto;gap:12px;padding:8px 0;border-bottom:1px solid var(--border);align-items:center}
  @media(max-width:680px){strong{width:100%}.record{grid-template-columns:minmax(0,1fr)}.record button{justify-self:start}}
</style>
