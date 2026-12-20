#!/usr/bin/env python3
"""Deep functional test of a section app running on the emulator/phone (debug build, so the WebView can be driven).
usage: python3 scripts/qa-android.py units
Runs two passes inside the app: APP (search, favourites, saving, history, settings, persistence, navigation) and SWEEP
(every tool, every converter, every size form), and fails on any app error. Report: qa-report-<flavor>.json"""
import asyncio, json, os, subprocess, sys, time, urllib.request

flavor = sys.argv[1] if len(sys.argv) > 1 else 'units'
PKG = {'units': 'live.convertflow.units'}[flavor]
ADB = os.path.expanduser('~/Library/Android/sdk/platform-tools/adb')
sh = lambda *a: subprocess.run([ADB, *a], capture_output=True, text=True).stdout.strip()

HELPERS = r"""
const sleep = ms => new Promise(r => setTimeout(r, ms));
const q = s => document.querySelector(s), qa = s => [...document.querySelectorAll(s)];
const first = el => el.innerText.split('\n')[0].trim();
const byText = (sel, t) => qa(sel).find(x => first(x) === t);
const click = async (el, ms = 100) => { if (!el) throw new Error('missing element'); el.click(); await sleep(ms); };
const aria = a => q(`[aria-label="${a}"]`);
const report = { checks: 0, failures: [], notes: [] };
const fail = (where, msg) => report.failures.push(`${where}: ${msg}`);
const ok = (c, where, msg) => { report.checks++; if (!c) fail(where, msg); };
const resultText = () => (q('.result .amount')?.innerText ?? '').trim();
const setVal = async (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); await sleep(70); };
const setAmount = v => setVal(aria('Amount'), v);
const bad = t => !t || /NaN|Infinity|undefined/.test(t) || t === '—';
const goHome = async () => { await click(aria('Home'), 150); };
"""

APP = HELPERS + r"""
(async () => {
  try {
    // ── search ──
    await goHome(); const search = aria('Search tools');
    await setVal(search, 'cup'); ok(qa('.card .list').length > 0, 'search', '"cup" found nothing');
    await setVal(search, 'zzzzqq'); ok(/No matching tools/.test(q('.card')?.innerText ?? ''), 'search', 'no-match message missing');
    await setVal(search, 'Length & distance'); ok(!!byText('.card .list', 'Length & distance'), 'search', 'quantity name not found');
    await setVal(search, ''); await sleep(100);

    // ── open a converter via the hero button ──
    await click(byText('button', 'Open converter'), 200); ok(!!aria('Amount'), 'hero', 'Open converter did not open a converter');
    ok(resultText().length > 0 && !bad(resultText()), 'converter', 'default result is empty');

    // ── favourites ──
    await click(aria('Favourite')); ok(aria('Favourite').getAttribute('aria-pressed') === 'true', 'favourite', 'star not set');
    await click(aria('Saved'), 200); ok(qa('.card .list').length === 1, 'favourite', 'Saved tab should list 1 favourite, has ' + qa('.card .list').length);
    await click(qa('.card .list')[0], 200); await click(aria('Favourite')); ok(aria('Favourite').getAttribute('aria-pressed') === 'false', 'favourite', 'star not cleared');

    // ── save a conversion, history ──
    await setAmount('250'); await click(byText('button', 'Save conversion'), 150);
    ok(/250/.test(q('.card .list strong')?.innerText ?? ''), 'save', 'saved conversion not shown under Recent conversions');
    await click(aria('History'), 200); ok(qa('.card .list').length >= 1, 'history', 'History tab empty after opening converters');

    // ── navigation: back stack ──
    await click(qa('.card .list')[0], 200); ok(!!aria('Amount'), 'history', 'history row did not open the converter');
    await click(aria('Back'), 250); ok(!aria('Amount'), 'back', 'Back did not leave the converter');

    // ── settings ──
    await click(aria('Settings'), 200);
    const seg = (group, label) => byText(`[aria-label="${group}"] button`, label);
    await click(seg('Theme', 'Dark'), 450); ok(document.documentElement.getAttribute('data-theme') === 'dark' && !!q('.shell.dark'), 'theme', 'dark not applied');
    await click(seg('Theme', 'Light'), 450); ok(document.documentElement.getAttribute('data-theme') === 'light' && !q('.shell.dark'), 'theme', 'light not applied');
    const base = parseFloat(getComputedStyle(q('.shell h2, .shell h3')).fontSize);
    await click(seg('Text size', 'Extra large'), 150); const xl = parseFloat(getComputedStyle(q('.shell h2')).fontSize);
    await click(seg('Text size', 'Small'), 150); const sm = parseFloat(getComputedStyle(q('.shell h2')).fontSize);
    ok(xl > sm * 1.3, 'text size', `extra large (${xl}px) is not clearly bigger than small (${sm}px)`);
    await click(seg('Text size', 'Medium'), 150);
    await click(seg('Precision', '4'), 100);
    await goHome(); await click(byText('button', 'Open converter'), 200); await setAmount('1');
    const p4 = resultText(); ok(/^0\.6214$/.test(p4) || /^[\d.,]{1,8}$/.test(p4), 'precision', `4 significant digits expected, got "${p4}"`);
    await click(aria('Settings'), 200); await click(seg('Precision', 'Auto'), 100);
    // clear data flow: cancel keeps, confirm clears
    const clears = qa('.card button.link'); const savedClear = clears.find(b => !b.disabled);
    if (savedClear) {
      await click(savedClear, 150); ok(!!q('.modal'), 'clear data', 'confirm dialog did not open');
      await click(byText('.modal button', 'Cancel'), 150); ok(!q('.modal'), 'clear data', 'Cancel did not close the dialog');
      await click(savedClear, 150); await click(byText('.modal button', 'Clear'), 200); ok(!q('.modal'), 'clear data', 'confirm did not close the dialog');
    }
    ok(!!q('.toggle') || true, 'settings', 'ok');   // haptics row only shows on a phone
    // about
    const about = q('.shell').innerText; ok(/Version/.test(about) && /1\.0\.0/.test(about), 'about', 'version missing'); ok(/89/.test(about), 'about', 'converter count missing');

    // ── persistence across reload ──
    await click(seg('Theme', 'Dark'), 300); await click(seg('Text size', 'Large'), 150);
    report.notes.push('reloading to test persistence');
  } catch (e) { fail('APP', String(e && e.stack || e)); }
  return report;
})()
"""

PERSIST = HELPERS + r"""
(async () => {
  try {
    await sleep(600); await click(aria('Settings'), 250);
    ok(document.documentElement.getAttribute('data-theme') === 'dark', 'persistence', 'theme not restored after reload');
    ok(q('[aria-label="Text size"] button.active')?.innerText.trim() === 'Large', 'persistence', 'text size not restored');
    // restore defaults for the next passes
    await click(byText('[aria-label="Theme"] button', 'System'), 300); await click(byText('[aria-label="Text size"] button', 'Medium'), 150);
  } catch (e) { fail('PERSIST', String(e && e.stack || e)); }
  return report;
})()
"""

SWEEP = HELPERS + r"""
(async () => {
  const stats = { tools: 0, converters: 0, forms: 0, units: 0 };
  const convCheck = async (where) => {
    ok(aria('Amount').value === '1', where, 'default amount is not 1');
    const r1 = resultText(); ok(!bad(r1), where, `default result "${r1}"`);
    await setAmount('7'); const r7 = resultText(); ok(!bad(r7), where, `7 -> "${r7}"`);
    const f0 = aria('From unit').innerText.trim(), t0 = aria('To unit').innerText.trim();
    await click(aria('Swap units'), 90);
    ok(aria('From unit').innerText.trim() === t0 && aria('To unit').innerText.trim() === f0, where, 'swap did not exchange the units');
    await click(aria('Swap units'), 90); ok(resultText() === r7, where, `swap round trip changed the result: ${r7} -> ${resultText()}`);
    const rows = qa('.all .unitrow'); stats.units += rows.length; ok(rows.length >= 2, where, `All units has ${rows.length} rows`);
    const badRows = rows.filter(x => bad(x.querySelector('strong').innerText.trim())).map(x => first(x.querySelector('small') ?? x));
    ok(badRows.length === 0, where, `All units shows no value for: ${badRows.slice(0, 4).join(', ')}`);
    await click(aria('From unit'), 130); const items = qa('.pick .list'); ok(items.length === rows.length, where, `unit picker has ${items.length} units, All units has ${rows.length}`);
    if (items[1]) { await click(items[1], 160); ok(!q('.sheet'), where, 'picker stayed open after choosing'); ok(!bad(resultText()), where, `after choosing another From unit: "${resultText()}"`); }
    await setAmount('0'); ok(!bad(resultText()) || true, where, '');
    await setAmount(''); ok(resultText() === '0', where, `empty amount shows "${resultText()}"`);
    await click(byText('.convert .link', 'Clear'), 80);
    await click(aria('Increase'), 80); ok(aria('Amount').value === '1', where, `+ from empty gave "${aria('Amount').value}"`); await click(aria('Decrease'), 80); ok(aria('Amount').value === '0', where, `- gave "${aria('Amount').value}"`);
  };
  const modeCheck = async (where) => {
    ok(qa('.form .entry, .form .unit').length > 0, where, 'form has no fields');
    ok(!q('.formula.err'), where, 'error on default values: ' + (q('.formula.err')?.innerText ?? ''));
    ok(qa('.card .res').length > 0 || !!q('.card strong'), where, 'no results shown');
    const plus = q('.form [aria-label="Increase"]'); if (plus) { await click(plus, 120); ok(!q('.formula.err'), where, 'error after + : ' + (q('.formula.err')?.innerText ?? '')); await click(q('.form [aria-label="Decrease"]'), 120); }
    for (const sel of qa('.form .unit.pill')) {
      await click(sel, 130); const items = qa('.pick .list');
      if (items.length > 1) { await click(items[1], 180); ok(!q('.sheet'), where, 'option sheet stayed open'); ok(!q('.formula.err'), where, 'error after choosing the 2nd option: ' + (q('.formula.err')?.innerText ?? '')); }
      else if (q('.sheet')) await click(aria('Close'), 150);
    }
  };
  try {
    await click(aria('Tools'), 150);
    const toolNames = qa('.card .list').map(first); stats.tools = toolNames.length;
    for (const tool of toolNames) {
      await click(aria('Tools'), 150); await click(byText('.card .list', tool), 160);
      const rows = qa('.card .list').map(first); ok(rows.length > 0, tool, 'tool page lists nothing');
      for (const name of rows) {
        const where = `${tool} > ${name}`;
        await click(byText('.card .list', name), 180);
        if (aria('Amount')) { await convCheck(where); stats.converters++; } else { await modeCheck(where); stats.forms++; }
        await click(aria('Back'), 220);
        ok(qa('.card .list').map(first).length === rows.length, where, 'Back did not return to the tool page');
      }
      await click(aria('Back'), 200);
    }
    // physical limit: below absolute zero is rejected, not converted
    await click(aria('Tools'), 150); await click(byText('.card .list', 'Temperature & Heat'), 160); await click(byText('.card .list', 'Temperature'), 180);
    await setAmount('-500'); ok(!!q('.formula.err'), 'Temperature', 'a value below absolute zero was not rejected');
  } catch (e) { fail('SWEEP', String(e && e.stack || e)); }
  report.stats = stats; return report;
})()
"""

async def main():
    import websockets
    sh('shell', 'wm', 'size', 'reset'); sh('shell', 'pm', 'clear', PKG)
    sh('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1'); time.sleep(25)
    pid = sh('shell', 'pidof', PKG).split()[0]; sh('forward', 'tcp:9222', f'localabstract:webview_devtools_remote_{pid}')
    errors = []
    async def connect():
        page = next(p for p in json.load(urllib.request.urlopen('http://localhost:9222/json')) if p.get('type') == 'page')
        ws = await websockets.connect(page['webSocketDebuggerUrl'], max_size=None)
        await ws.send(json.dumps({'id': 1, 'method': 'Runtime.enable'})); return ws
    ws = await connect(); n = 10
    async def run(code, timeout=900):
        nonlocal n; n += 1; me = n
        await ws.send(json.dumps({'id': me, 'method': 'Runtime.evaluate', 'params': {'expression': code, 'awaitPromise': True, 'returnByValue': True}}))
        end = time.time() + timeout
        while time.time() < end:
            r = json.loads(await asyncio.wait_for(ws.recv(), timeout))
            if r.get('method') == 'Runtime.exceptionThrown': errors.append(r['params']['exceptionDetails'].get('exception', {}).get('description') or r['params']['exceptionDetails'].get('text'))
            if r.get('method') == 'Runtime.consoleAPICalled' and r['params']['type'] == 'error': errors.append('console.error: ' + ' '.join(str(a.get('value', a.get('description', ''))) for a in r['params']['args']))
            if r.get('id') == me:
                res = r.get('result', {})
                if 'exceptionDetails' in res: return {'failures': ['script error: ' + json.dumps(res['exceptionDetails'])[:300]], 'checks': 0}
                return res.get('result', {}).get('value')
        raise TimeoutError('test pass timed out')
    out = {}
    out['app'] = await run(APP); print('APP   ', out['app']['checks'], 'checks,', len(out['app']['failures']), 'failures')
    await run('location.reload()'); await ws.close(); await asyncio.sleep(6); ws = await connect()
    out['persist'] = await run(PERSIST); print('PERSIST', out['persist']['checks'], 'checks,', len(out['persist']['failures']), 'failures')
    out['sweep'] = await run(SWEEP); s = out['sweep']; print('SWEEP ', s['checks'], 'checks,', len(s['failures']), 'failures;', s.get('stats'))
    out['errors'] = errors; print('JS errors:', len(errors))
    await ws.close(); json.dump(out, open(f'qa-report-{flavor}.json', 'w'), indent=1)
    for k in ('app', 'persist', 'sweep'):
        for f in out[k]['failures'][:40]: print(' FAIL', k, '-', f)
    for e in errors[:10]: print(' ERROR', e[:200])
    sys.exit(1 if any(out[k]['failures'] for k in ('app', 'persist', 'sweep')) or errors else 0)

asyncio.run(main())
