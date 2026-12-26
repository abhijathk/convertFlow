<script lang="ts">
  // Address, tax number and contact fields that follow the chosen country: field names, order, state lists,
  // postcode examples and tax-number checks all change with it.
  import { COUNTRY_CHOICES } from '../../lib/toolkit/countries';
  import { addressFields, addressFormat, postcodeOk, REGION_CHOICES } from '../../lib/toolkit/address-format';
  import { IN_STATES, AU_STATES, US_STATES, validGstin, validAbn, validEin } from '../../lib/accounts/tax';

  interface Value { line1?: string; line2?: string; city?: string; region?: string; postcode?: string; country: string; taxId?: string; email?: string; phone?: string }
  let { value = $bindable(), onchange = () => {}, countryLocked = false, contact = true, taxHint = '' }: { value: Value; onchange?: () => void; countryLocked?: boolean; contact?: boolean; taxHint?: string } = $props();

  const fields = $derived(addressFields(value.country)), fmt = $derived(addressFormat(value.country));
  const regions = $derived(value.country === 'IN' ? IN_STATES.map(s => s.name) : value.country === 'AU' ? AU_STATES : value.country === 'US' ? US_STATES.map(s => s.code) : REGION_CHOICES[value.country] ?? []);
  const regionName = (r: string) => (value.country === 'US' ? `${US_STATES.find(s => s.code === r)?.name} (${r})` : r);
  const taxOk = $derived(!value.taxId?.trim() || (value.country === 'IN' ? validGstin(value.taxId) : value.country === 'AU' ? validAbn(value.taxId) : value.country === 'US' ? validEin(value.taxId) : true));
  const taxExample = $derived(({ IN: '27AAPFU0939F1ZV', AU: '51 824 753 556', US: '12-3456789', GB: 'GB123456789', NZ: '123-456-789' } as Record<string, string>)[value.country] ?? '');
  function countryChanged() { if (value.region && !(regions.length ? regions.includes(value.region) : true)) value.region = ''; onchange(); }
  const auto = (k: string) => (k === 'line1' ? 'address-line1' : k === 'line2' ? 'address-line2' : k === 'city' ? 'address-level2' : k === 'region' ? 'address-level1' : 'postal-code');
</script>

<div class="af">
  <label class="wide">Country
    <select bind:value={value.country} onchange={countryChanged} disabled={countryLocked}>{#each COUNTRY_CHOICES as c}<option value={c.value}>{c.label}</option>{/each}</select>
  </label>
  {#each fields as f (f.key + value.country)}
    {#if f.key === 'region' && regions.length}
      <label>{f.label}<select bind:value={value.region} {onchange}><option value="">Choose…</option>{#each regions as r}<option value={r}>{regionName(r)}</option>{/each}</select></label>
    {:else}
      <label class:wide={f.key === 'line1' || f.key === 'line2'}>{f.label}
        <input bind:value={value[f.key]} {onchange} placeholder={f.example ? `e.g. ${f.example}` : ''} autocomplete={auto(f.key) as never}
          inputmode={f.key === 'postcode' && /^\d/.test(f.example ?? '') ? 'numeric' : undefined} />
        {#if f.key === 'postcode' && !postcodeOk(value.country, value.postcode)}<small class="warn">Check the {f.label.toLowerCase()}{f.example ? ` (e.g. ${f.example})` : ''}.</small>{/if}
      </label>
    {/if}
  {/each}
  <label>{fmt.taxId}{taxHint ? ` ${taxHint}` : ''}
    <input bind:value={value.taxId} {onchange} autocapitalize="characters" placeholder={taxExample ? `e.g. ${taxExample}` : ''} />
    {#if !taxOk}<small class="warn">This does not look like a valid {fmt.taxId}.</small>{/if}
  </label>
  {#if contact}
    <label>Email<input type="email" bind:value={value.email} {onchange} autocomplete="email" /></label>
    <label>Phone<input type="tel" bind:value={value.phone} {onchange} autocomplete="tel" /></label>
  {/if}
</div>

<style>
  .af { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
  .wide { grid-column: 1 / -1; }
  label { display: grid; gap: 5px; font-size: 12px; color: var(--ink-dim); }
  input, select { font: inherit; font-size: 13px; color: var(--ink); background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-m, 8px); padding: 9px 10px; min-height: 40px; width: 100%; box-sizing: border-box; }
  input:focus-visible, select:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  .warn { color: #c98a1f; font-size: 12px; }
  @media (max-width: 860px) { .af { grid-template-columns: 1fr; } input, select { font-size: 16px; min-height: 44px; } }
</style>
