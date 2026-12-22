<script lang="ts">
  import { showChoices, type Choice } from '../lib/choice-menu';
  let {label, items, value, onchange}: {
    label:string; items:readonly Choice[]; value:string; onchange:(next:string)=>void
  } = $props();
  const current = $derived(items.find(item=>item.value===value) ?? items[0]);
  function open(trigger:HTMLButtonElement) {
    showChoices(trigger,items,value,onchange);
  }
</script>
<button type="button" class="cf-choice" aria-haspopup="listbox" aria-expanded="false"
  aria-label="{label} · {current?.label ?? ''}" disabled={!items.length}
  onclick={e=>open(e.currentTarget)}
  onkeydown={e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();open(e.currentTarget)}}}>
  {#if current?.swatch}<i class="accent-dot" data-swatch={current.swatch} aria-hidden="true"></i>{/if}
  <span>{current?.label}</span>
</button>
