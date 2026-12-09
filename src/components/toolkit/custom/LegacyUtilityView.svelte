<script lang="ts">
  import type { ToolDef } from '../../../lib/toolkit/types';
  import { TOOLS } from '../../../lib/utilities/registry';
  import UtilityToolPanel from '../../UtilityToolPanel.svelte';

  let { def }: { def: ToolDef } = $props();
  const meta = $derived(TOOLS.find(t => t.id === def.id));
</script>

{#if meta}
  <div class="legacy"><UtilityToolPanel {meta} /></div>
{/if}

<style>
  /* The panel brings its own heading and padding; the Tools page already provides the frame. */
  .legacy { margin: -20px -24px; }
  @media (max-width: 500px) { .legacy { margin: -16px; } }
</style>
