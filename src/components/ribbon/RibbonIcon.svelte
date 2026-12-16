<script lang="ts">
  import type { IconNode } from 'lucide';
  let { node, size = 18 }: { node: IconNode; size?: number } = $props();
  const parts = $derived(((node as unknown as unknown[])[2] ?? []) as [string, Record<string, string>][]);
</script>

<svg class="ri" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{#each parts as [tag, attrs]}<svelte:element this={tag} {...attrs} />{/each}</svg>

<style>
  .ri { flex: none; display: block; }
</style>
