<script lang="ts">
  import ToolIcon from './ToolIcon.svelte';
  import { CATEGORY_LABELS, type ToolCategory } from '../../lib/toolkit/types';
  import { SECTIONS } from '../../lib/toolkit/sections';

  interface Props { cat: ToolCategory; count: number }
  let { cat, count }: Props = $props();
  const info = $derived(SECTIONS[cat]);
</script>

<header class="banner" style="--a:{info.accent}">
  <div class="copy">
    <p class="eyebrow"><span class="chip"><ToolIcon category={cat} size={14} /></span>{CATEGORY_LABELS[cat]}<span class="sep" aria-hidden="true">/</span>{count} tool{count === 1 ? '' : 's'}</p>
    <h1>{info.tagline}</h1>
    <p class="blurb">{info.blurb}</p>
  </div>

  <div class="art" aria-hidden="true">
    <svg viewBox="0 0 300 168" fill="none" stroke-linecap="round" stroke-linejoin="round">
      {#if cat === 'llm'}
        <rect x="26" y="28" width="248" height="112" rx="10" class="card" />
        <rect x="44" y="46" width="70" height="8" rx="4" class="s2" /><rect x="44" y="64" width="190" height="14" rx="4" class="s1" /><rect x="44" y="64" width="128" height="14" rx="4" class="a" />
        <rect x="44" y="86" width="190" height="14" rx="4" class="s1" /><rect x="44" y="86" width="84" height="14" rx="4" class="a3" /><rect x="44" y="108" width="190" height="14" rx="4" class="s1" /><rect x="44" y="108" width="156" height="14" rx="4" class="a2" />
        <circle cx="252" cy="52" r="12" class="a" /><path d="M247 52h10M252 47v10" class="w" />
      {:else if cat === 'dataprep'}
        <rect x="24" y="26" width="170" height="116" rx="8" class="card" /><path d="M24 52h170M24 80h170M24 108h170M80 26v116" class="line" />
        <rect x="32" y="34" width="40" height="10" rx="3" class="a" /><rect x="88" y="34" width="60" height="10" rx="3" class="s2" /><rect x="32" y="62" width="30" height="8" rx="3" class="s2" /><rect x="88" y="62" width="80" height="8" rx="3" class="s1" /><rect x="32" y="90" width="38" height="8" rx="3" class="s2" /><rect x="88" y="90" width="52" height="8" rx="3" class="s1" /><rect x="32" y="118" width="26" height="8" rx="3" class="s2" /><rect x="88" y="118" width="68" height="8" rx="3" class="s1" />
        <path d="M206 84h34" class="a-line" /><path d="M232 74l10 10-10 10" class="a-line" /><circle cx="266" cy="84" r="20" class="a" /><path d="M257 84l7 7 12-14" class="w" />
      {:else if cat === 'text'}
        <rect x="26" y="24" width="248" height="120" rx="10" class="card" />
        <rect x="44" y="44" width="150" height="8" rx="4" class="s2" /><rect x="44" y="62" width="196" height="8" rx="4" class="s1" /><rect x="102" y="60" width="64" height="12" rx="3" class="a2" /><rect x="44" y="80" width="170" height="8" rx="4" class="s1" /><rect x="44" y="98" width="206" height="8" rx="4" class="s1" /><rect x="44" y="116" width="96" height="8" rx="4" class="s1" /><path d="M146 112v16" class="a-line" />
      {:else if cat === 'data'}
        <rect x="24" y="26" width="154" height="116" rx="8" class="card" /><path d="M24 50h154M24 76h154M24 102h154M70 26v116M124 26v116" class="line" /><rect x="30" y="32" width="34" height="12" rx="3" class="a" />
        <rect x="196" y="100" width="18" height="32" rx="3" class="a3" /><rect x="222" y="76" width="18" height="56" rx="3" class="a2" /><rect x="248" y="46" width="18" height="86" rx="3" class="a" /><path d="M192 140h80" class="line" />
      {:else if cat === 'developer'}
        <rect x="24" y="24" width="252" height="122" rx="10" class="card" /><path d="M24 48h252" class="line" /><circle cx="42" cy="36" r="4" class="s2" /><circle cx="56" cy="36" r="4" class="s2" /><circle cx="70" cy="36" r="4" class="s2" />
        <path d="M46 68l-14 12 14 12" class="a-line" /><path d="M254 68l14 12-14 12" class="a-line" /><rect x="64" y="64" width="62" height="7" rx="3" class="a2" /><rect x="134" y="64" width="40" height="7" rx="3" class="s2" /><rect x="76" y="82" width="90" height="7" rx="3" class="s1" /><rect x="76" y="100" width="54" height="7" rx="3" class="s1" /><rect x="138" y="100" width="70" height="7" rx="3" class="a3" /><rect x="64" y="118" width="30" height="7" rx="3" class="s2" />
      {:else if cat === 'utilities'}
        <rect x="86" y="14" width="128" height="142" rx="12" class="card" /><rect x="98" y="26" width="104" height="30" rx="6" class="a3" /><rect x="152" y="36" width="42" height="9" rx="4" class="a" />
        {#each [0, 1, 2] as r}{#each [0, 1, 2] as k}<rect x={100 + k * 36} y={68 + r * 28} width="28" height="20" rx="5" class={r === 2 && k === 2 ? 'a' : 's1'} />{/each}{/each}
      {:else if cat === 'units'}
        <rect x="26" y="30" width="248" height="38" rx="8" class="card" />{#each Array.from({ length: 21 }) as _, i}<path d={`M${40 + i * 11} 30v${i % 5 === 0 ? 18 : 10}`} class="line" />{/each}
        <rect x="26" y="92" width="112" height="44" rx="10" class="a3" /><rect x="162" y="92" width="112" height="44" rx="10" class="a" /><rect x="42" y="108" width="52" height="7" rx="3" class="a" /><rect x="178" y="108" width="52" height="7" rx="3" class="w-fill" />
        <path d="M144 106h12M152 101l5 5-5 5M156 124h-12M148 119l-5 5 5 5" class="a-line" />
      {:else if cat === 'print'}
        <rect x="40" y="18" width="120" height="136" rx="6" class="card" />{#each Array.from({ length: 11 }) as _, i}<path d={`M52 ${34 + i * 11}h96`} class="line" />{/each}<path d="M64 26v120" class="a-line" />
        <circle cx="222" cy="82" r="52" class="card" />{#each [0, 1, 2, 3, 4, 5] as k}<path d={`M222 82L${222 + 52 * Math.cos((k * Math.PI) / 3)} ${82 + 52 * Math.sin((k * Math.PI) / 3)}`} class="line" />{/each}<path d="M222 82L274 82A52 52 0 0 1 248 127Z" class="a" /><path d="M222 82L196 127A52 52 0 0 1 170 82Z" class="a3" /><circle cx="222" cy="82" r="7" class="w-fill" /><path d="M222 22l-7 -12h14z" class="a" />
      {:else if cat === 'making'}
        <path d="M110 40l60-24 60 24v74l-60 26-60-26z" class="card" /><path d="M110 40l60 26 60-26M170 66v74" class="line" /><path d="M170 66l60-26v74l-60 26z" class="a3" /><path d="M110 40l60 26v74l-60-26z" class="a2" />
        {#each [0, 1, 2, 3, 4] as k}<path d={`M40 ${150 - k * 9}h52`} class={k === 4 ? 'a-line' : 'line'} />{/each}<rect x="50" y="20" width="32" height="20" rx="3" class="a" /><path d="M66 40v52" class="a-line" />
      {:else if cat === 'security'}
        <path d="M150 20l66 24v44c0 36-26 56-66 68-40-12-66-32-66-68V44z" class="card" /><path d="M150 36l50 18v34c0 28-20 44-50 54-30-10-50-26-50-54V54z" class="a3" />
        <rect x="132" y="82" width="36" height="30" rx="6" class="a" /><path d="M138 82v-8a12 12 0 0124 0v8" class="a-line" /><circle cx="150" cy="96" r="4" class="w-fill" />
      {:else if cat === 'business'}
        <rect x="70" y="16" width="160" height="138" rx="8" class="card" /><rect x="86" y="32" width="46" height="9" rx="4" class="a" /><rect x="86" y="50" width="70" height="6" rx="3" class="s2" />
        <path d="M86 72h128M86 90h128M86 108h128" class="line" /><rect x="86" y="76" width="64" height="6" rx="3" class="s1" /><rect x="86" y="94" width="48" height="6" rx="3" class="s1" /><rect x="162" y="124" width="52" height="16" rx="4" class="a2" /><rect x="170" y="129" width="36" height="6" rx="3" class="w-fill" />
      {:else if cat === 'files'}
        <path d="M34 48h66l14 14h86a8 8 0 018 8v66a8 8 0 01-8 8H34a8 8 0 01-8-8V56a8 8 0 018-8z" class="card" /><path d="M26 74h196" class="line" />
        <rect x="204" y="38" width="62" height="78" rx="6" class="a3" /><path d="M254 38v14h12" class="line" /><rect x="214" y="62" width="40" height="6" rx="3" class="a" /><rect x="214" y="76" width="30" height="6" rx="3" class="a2" /><rect x="214" y="90" width="36" height="6" rx="3" class="a2" />
        <rect x="44" y="88" width="90" height="7" rx="3" class="s2" /><rect x="44" y="104" width="64" height="7" rx="3" class="s1" /><rect x="44" y="120" width="104" height="7" rx="3" class="s1" />
      {:else if cat === 'design'}
        <circle cx="88" cy="84" r="46" class="a" /><circle cx="140" cy="62" r="34" class="a2" /><circle cx="150" cy="112" r="30" class="a3" />
        <rect x="190" y="40" width="82" height="96" rx="10" class="card" /><rect x="198" y="48" width="66" height="42" rx="6" class="a2" /><rect x="198" y="98" width="42" height="7" rx="3" class="s2" /><rect x="198" y="112" width="58" height="7" rx="3" class="s1" />
      {:else if cat === 'pdf'}
        <rect x="64" y="30" width="108" height="124" rx="8" class="card s-dim" /><path d="M80 24h66l30 30v94a8 8 0 01-8 8H80a8 8 0 01-8-8V32a8 8 0 018-8z" class="card" /><path d="M146 24v30h30" class="line" />
        <rect x="88" y="70" width="70" height="7" rx="3" class="s2" /><rect x="88" y="86" width="82" height="7" rx="3" class="s1" /><rect x="88" y="102" width="60" height="7" rx="3" class="s1" /><rect x="188" y="104" width="62" height="30" rx="6" class="a" /><path d="M204 119h30" class="w" />
      {:else if cat === 'images'}
        <rect x="30" y="22" width="240" height="124" rx="10" class="card" /><circle cx="214" cy="58" r="14" class="a2" /><path d="M30 130l62-52 44 36 34-26 100 40v18a10 10 0 01-10 10H40a10 10 0 01-10-10z" class="a3" /><path d="M30 130l62-52 44 36 34-26" class="a-line" />
      {:else if cat === 'media'}
        <rect x="24" y="30" width="252" height="108" rx="10" class="card" />
        {#each [14, 28, 44, 30, 56, 38, 22, 50, 34, 18, 40, 26, 12] as h, i}<rect x={44 + i * 16} y={84 - h / 2} width="8" height={h} rx="4" class={i > 7 ? 's2' : 'a'} />{/each}
        <circle cx="150" cy="122" r="0" />
      {:else if cat === 'hardware'}
        <rect x="96" y="36" width="108" height="98" rx="10" class="card" /><rect x="122" y="60" width="56" height="50" rx="6" class="a3" /><rect x="138" y="76" width="24" height="18" rx="3" class="a" />
        {#each [0, 1, 2, 3] as i}<path d={`M${112 + i * 26} 36v-18M${112 + i * 26} 134v18`} class="a-line" />{/each}{#each [0, 1, 2] as i}<path d={`M96 ${58 + i * 28}h-26M204 ${58 + i * 28}h26`} class="a-line" />{/each}
      {:else if cat === 'chemistry'}
        <path d="M128 22h44M138 22v46L96 138a10 10 0 009 15h90a10 10 0 009-15l-42-70V22" class="card" /><path d="M112 112h76l16 28a8 8 0 01-7 12H103a8 8 0 01-7-12z" class="a3" /><circle cx="142" cy="128" r="6" class="a" /><circle cx="164" cy="120" r="4" class="a2" /><circle cx="178" cy="134" r="5" class="a" /><circle cx="230" cy="48" r="12" class="a2" /><circle cx="256" cy="72" r="8" class="a" /><path d="M238 56l12 10" class="a-line" />
      {:else if cat === 'physics'}
        <path d="M40 30h120" class="a-line" /><path d="M100 30 70 118" class="a-line" /><circle cx="66" cy="128" r="14" class="a" /><path d="M100 30 130 112" class="a-line" /><circle cx="137" cy="124" r="11" class="a2" /><ellipse cx="226" cy="90" rx="46" ry="22" class="card" /><circle cx="226" cy="90" r="8" class="a3" /><circle cx="262" cy="80" r="5" class="a" /><path d="M24 150c20-30 30 30 50 0s30 30 50 0" class="a-line" />
      {:else if cat === 'mathlab'}
        <rect x="30" y="28" width="150" height="110" rx="12" class="card" /><path d="M46 118c20-60 34-60 50 0s32 60 50-20" class="a-line" /><circle cx="236" cy="58" r="30" class="card" /><circle cx="236" cy="58" r="16" class="a3" /><circle cx="236" cy="58" r="5" class="a" /><path d="M200 120h72M200 134h50" class="a-line" />
      {:else}
        <rect x="30" y="26" width="170" height="84" rx="14" class="card" /><path d="M64 110l-8 22 28-14" class="card" /><rect x="50" y="46" width="110" height="8" rx="4" class="s2" /><rect x="50" y="64" width="130" height="8" rx="4" class="s1" /><rect x="50" y="82" width="70" height="8" rx="4" class="s1" />
        <rect x="170" y="86" width="100" height="58" rx="12" class="a" /><path d="M192 106h56M192 120h38" class="w" />
      {/if}
    </svg>
  </div>
</header>

<style>
  .banner { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 28px; align-items: center; margin: 0 0 28px; padding: 28px 32px; border: 1px solid var(--border); border-radius: 12px; background: linear-gradient(115deg, color-mix(in srgb, var(--a) 13%, var(--surface)) 0%, var(--surface) 64%); }
  .eyebrow { display: flex; align-items: center; gap: 8px; margin: 0 0 10px; font-size: 12px; font-weight: 600; letter-spacing: .02em; color: var(--ink-dim); }
  .chip { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 6px; background: color-mix(in srgb, var(--a) 18%, var(--bg)); color: color-mix(in srgb, var(--a) 85%, var(--ink)); }
  .sep { color: var(--muted); font-weight: 400; }
  h1 { margin: 0; font-size: 26px; line-height: 1.15; font-weight: 650; letter-spacing: -.01em; color: var(--ink); }
  .blurb { margin: 12px 0 0; max-width: 560px; font-size: 14px; line-height: 1.6; color: var(--ink-dim); }
  .art { justify-self: end; width: 300px; height: 168px; border-radius: 10px; background: color-mix(in srgb, var(--a) 7%, var(--bg)); border: 1px solid color-mix(in srgb, var(--a) 22%, var(--border)); overflow: hidden; }
  .art svg { width: 100%; height: 100%; display: block; stroke-width: 1.6; }
  /* artwork palette: accent tints on neutral surfaces */
  .art :global(.card) { fill: var(--surface); stroke: color-mix(in srgb, var(--a) 28%, var(--border)); }
  .art :global(.s-dim) { opacity: .55; }
  .art :global(.line) { stroke: color-mix(in srgb, var(--ink) 12%, transparent); fill: none; }
  .art :global(.s1) { fill: color-mix(in srgb, var(--ink) 10%, transparent); stroke: none; } .art :global(.s2) { fill: color-mix(in srgb, var(--ink) 22%, transparent); stroke: none; }
  .art :global(.a) { fill: var(--a); stroke: none; } .art :global(.a2) { fill: color-mix(in srgb, var(--a) 55%, transparent); stroke: none; } .art :global(.a3) { fill: color-mix(in srgb, var(--a) 24%, transparent); stroke: none; }
  .art :global(.a-line) { stroke: var(--a); fill: none; stroke-width: 3; } .art :global(.w) { stroke: #fff; stroke-width: 3; fill: none; } .art :global(.w-fill) { fill: #fff; stroke: none; }
  @media (max-width: 960px) { .banner { grid-template-columns: minmax(0, 1fr); padding: 22px 20px; } .art { display: none; } h1 { font-size: 22px; } }
</style>
