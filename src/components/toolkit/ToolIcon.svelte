<script lang="ts">
  import { iconFor } from '../../lib/toolkit/icons';
  interface Props { name?: string; category: string; size?: number }
  let { name, category, size = 18 }: Props = $props();
  const body = $derived(iconFor(name, category));
</script>

<svg class="ic" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{@html body}</svg>

<style>
  .ic { flex: none; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
</style>
