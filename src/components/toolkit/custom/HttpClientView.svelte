<script lang="ts">
  let method = $state('GET'), url = $state('https://httpbin.org/get'), headers = $state('Accept: application/json'), body = $state(''), busy = $state(false), err = $state('');
  let res = $state<{ status: number; text: string; ok: boolean; ms: number; size: number; hdrs: [string, string][]; body: string; type: string } | null>(null), ctrl: AbortController | undefined;
  async function send() {
    err = ''; res = null;
    let u: URL; try { u = new URL(url.trim()); if (!/^https?:$/.test(u.protocol)) throw 0; } catch { err = 'Enter a full http(s) URL.'; return; }
    const h = new Headers(); for (const l of headers.split('\n')) { const i = l.indexOf(':'); if (i > 0) { try { h.set(l.slice(0, i).trim(), l.slice(i + 1).trim()); } catch { err = `Bad header: ${l}`; return; } } }
    ctrl?.abort(); ctrl = new AbortController(); const t0 = performance.now(); busy = true;
    try {
      const r = await fetch(u, { method, headers: h, body: ['GET', 'HEAD'].includes(method) || !body ? undefined : body, signal: ctrl.signal });
      const buf = await r.arrayBuffer(), text = new TextDecoder().decode(buf), type = r.headers.get('content-type') ?? '';
      let pretty = text; if (type.includes('json')) { try { pretty = JSON.stringify(JSON.parse(text), null, 2); } catch { /* keep raw */ } }
      res = { status: r.status, text: r.statusText, ok: r.ok, ms: Math.round(performance.now() - t0), size: buf.byteLength, hdrs: [...r.headers], body: pretty.length > 400000 ? pretty.slice(0, 400000) + '\n… truncated' : pretty, type };
    } catch (e) { err = (e as Error).name === 'AbortError' ? 'Cancelled.' : 'Request failed. Most often the server does not allow cross-origin requests (CORS), the URL is unreachable, or you are offline. Browsers do not reveal which.'; }
    finally { busy = false; }
  }
  const destination=$derived.by(()=>{try{return new URL(url).origin}catch{return 'a valid URL'}})
</script>
<p>Send request headers and body to {destination}. Check the destination before sending.</p>
<div class="h">
  <div class="line"><select bind:value={method} aria-label="Method">{#each ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as m}<option>{m}</option>{/each}</select><input type="url" bind:value={url} placeholder="https://api.example.com/items" aria-label="URL" onkeydown={e => e.key === 'Enter' && send()} /><button class="primary" onclick={send} disabled={busy}>{busy ? 'Sending…' : 'Send'}</button></div>
  <label>Headers (one per line)<textarea rows="3" bind:value={headers} spellcheck="false"></textarea></label>
  {#if !['GET', 'HEAD'].includes(method)}<label>Body<textarea rows="5" bind:value={body} spellcheck="false" placeholder={'{"key": "value"}'}></textarea></label>{/if}
  {#if err}<div class="error" role="alert">{err}</div>{/if}
  {#if res}
    <div class="st"><span class:ok={res.ok} class:bad={!res.ok}>{res.status} {res.text}</span><span>{res.ms} ms</span><span>{(res.size / 1024).toFixed(1)} KB</span><span>{res.type.split(';')[0] || '—'}</span></div>
    <details><summary>Response headers ({res.hdrs.length})</summary><pre>{res.hdrs.map(([k, v]) => `${k}: ${v}`).join('\n')}</pre></details>
    <pre class="body">{res.body || '(empty body)'}</pre>
  {/if}
  <p class="note">Requests go straight from your browser to the server — never through our servers — so CORS rules apply.</p>
</div>
<style>
  .h { display: flex; flex-direction: column; gap: 10px; } .line { display: flex; gap: 6px; } input, select, textarea { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: 13px var(--font-family-mono, ui-monospace, monospace); padding: 8px 10px; box-sizing: border-box; } input { flex: 1; min-width: 0; } textarea { width: 100%; resize: vertical; }
  label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted); } button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 7px 18px; cursor: pointer; } button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; } button:disabled { opacity: .6; }
  .st { display: flex; gap: 16px; font-size: 13px; color: var(--ink-dim); } .ok { color: var(--ok); font-weight: 700; } .bad { color: var(--err); font-weight: 700; } pre { margin: 0; padding: 10px; background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); font: 12px/1.5 var(--font-family-mono, monospace); overflow: auto; max-height: 420px; white-space: pre-wrap; word-break: break-word; color: var(--ink); } summary { cursor: pointer; font-size: 12px; color: var(--ink-dim); }
  .error { border: 1px solid color-mix(in srgb, var(--err) 40%, transparent); background: color-mix(in srgb, var(--err) 10%, transparent); border-radius: var(--r-s, 4px); padding: 8px 12px; font-size: 13px; } .note { margin: 0; font-size: 12px; color: var(--muted); }
</style>
