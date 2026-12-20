<script lang="ts">
  import {parseSubtitles,toVtt,toSrt} from '../../lib/toolkit/subtitle-core';
  let {source}:{source:string}=$props();
  let text=$state(''),video=$state<File>(),time=$state(0),url=$state('');
  $effect(()=>{text=source});
  $effect(()=>{
    if(!video)return;
    const u=URL.createObjectURL(video);url=u;
    return ()=>URL.revokeObjectURL(u);
  });
  const parsed=$derived.by(()=>{
    try{
      const cues=parseSubtitles(text);
      if(!cues.length||cues.some(c=>c.end<=c.start))throw Error('Provide timed SRT or WebVTT captions with positive durations.');
      return {cues,error:''};
    }catch(e){return {cues:[],error:(e as Error).message}}
  });
  function save(vtt:boolean){
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([vtt?toVtt(parsed.cues):toSrt(parsed.cues)]));a.download=vtt?'captions.vtt':'captions.srt';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  }
</script>
<div class="row">
  <label>Video <input type="file" accept="video/*" onchange={e=>video=e.currentTarget.files?.[0]}/></label>
  <label>Captions <input type="file" accept=".srt,.vtt" onchange={async e=>text=await e.currentTarget.files?.[0]?.text()??''}/></label>
</div>
{#if url}
  <!-- svelte-ignore a11y_media_has_caption (captions are edited live below) -->
  <video controls src={url} bind:currentTime={time} style="width:100%;max-height:40vh"></video>
  <p style="white-space:pre-wrap;text-align:center;min-height:2em">{parsed.cues.filter(c=>c.start<=time&&c.end>time).map(c=>c.text).join('\n')}</p>
{/if}
<textarea aria-label="Edit subtitles" bind:value={text} rows="9"></textarea>
{#if parsed.error}<p role="alert">{parsed.error}</p>{:else}<div class="row"><button onclick={()=>save(false)}>Download SRT</button><button onclick={()=>save(true)}>Download WebVTT</button></div>{/if}
