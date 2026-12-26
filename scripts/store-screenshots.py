#!/usr/bin/env python3
"""Captures Play Store screenshots of an app running on the emulator/phone and drops them into the supplied phone frames.
usage: python3 scripts/store-screenshots.py units
Needs: adb, a debug build installed (WebView debugging), Pillow, websockets. Output: store-assets/<flavor>/out/phone-N.png"""
import asyncio, json, os, subprocess, sys, time, urllib.request
from PIL import Image, ImageDraw

flavor = sys.argv[1] if len(sys.argv) > 1 else 'units'
PKG = {'units': 'live.convertflow.units', 'business': 'live.convertflow.business', 'chemistry': 'live.convertflow.chemistry', 'hardware': 'live.convertflow.hardware', 'security': 'live.convertflow.security'}[flavor]
ADB = os.path.expanduser('~/Library/Android/sdk/platform-tools/adb')
DIR = f'store-assets/{flavor}'; RAW = f'{DIR}/raw'; OUT = f'{DIR}/out'
os.makedirs(RAW, exist_ok=True); os.makedirs(OUT, exist_ok=True)
sh = lambda *a, **k: subprocess.run([ADB, *a], capture_output=True, text=True, **k).stdout.strip()

def shot(name):
    with open(f'{RAW}/{name}.png', 'wb') as f: f.write(subprocess.run([ADB, 'exec-out', 'screencap', '-p'], capture_output=True).stdout)

async def main():
    import websockets
    sh('shell', 'wm', 'size', '1080x1920')                       # frames show a 9:16 screen
    sh('shell', 'pm', 'clear', PKG); sh('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1'); time.sleep(25)
    pid = sh('shell', 'pidof', PKG).split()[0]
    sh('forward', 'tcp:9222', f'localabstract:webview_devtools_remote_{pid}')
    page = next(p for p in json.load(urllib.request.urlopen('http://localhost:9222/json')) if p.get('type') == 'page')
    ws = await websockets.connect(page['webSocketDebuggerUrl'], max_size=None); n = 0
    async def js(code):
        nonlocal n; n += 1; await ws.send(json.dumps({'id': n, 'method': 'Runtime.evaluate', 'params': {'expression': code, 'awaitPromise': True, 'returnByValue': True}}))
        while True:
            r = json.loads(await ws.recv())
            if r.get('id') == n: return r.get('result', {}).get('result', {}).get('value')
    click = lambda text, tag='button': js(f"""(()=>{{const b=[...document.querySelectorAll('{tag}')].find(x=>x.innerText.split('\\n')[0].trim()==={json.dumps(text)});if(b)b.click();return !!b}})()""")
    label = lambda aria: js(f"""(()=>{{const b=document.querySelector('[aria-label="{aria}"]');if(b)b.click();return !!b}})()""")
    typein = lambda aria, v: js(f"""(()=>{{const i=document.querySelector('[aria-label="{aria}"]');if(!i)return false;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,{json.dumps(v)});i.dispatchEvent(new Event('input',{{bubbles:true}}));return true}})()""")
    pause = lambda s=1.5: asyncio.sleep(s)

    # light theme (the frames are light), then reload so everything starts clean
    await js("localStorage.setItem('cf:flavor-%s:theme','\"light\"');location.reload()" % flavor); await pause(6)
    await ws.close(); page = next(p for p in json.load(urllib.request.urlopen('http://localhost:9222/json')) if p.get('type') == 'page')
    ws = await websockets.connect(page['webSocketDebuggerUrl'], max_size=None)

    if flavor == 'units':
        await label('Home'); await pause(2.5); shot('1')                                     # home
        await label('Tools'); await pause(2.5); shot('2')                                    # tools list
        # offline: a converter in airplane mode
        sh('shell', 'cmd', 'connectivity', 'airplane-mode', 'enable'); await pause(2)
        await click('Length, Area & Volume'); await pause(); await click('Length & distance'); await pause()
        await typein('Amount', '250'); await pause(); shot('3'); sh('shell', 'cmd', 'connectivity', 'airplane-mode', 'disable')
        # cooking
        await label('Home'); await pause(); await typein('Search tools', 'cooking'); await pause(); await click('Cooking measures'); await pause()
        await typein('Amount', '2'); await pause(); shot('4')
        # both ways: swap
        await label('Home'); await pause(); await typein('Search tools', 'length'); await pause(); await click('Length & distance'); await pause()
        await typein('Amount', '250'); await label('Swap units'); await pause(); shot('5')
        # share card
        await label('Swap units'); await pause(); await label('Share as a card'); await pause(3); shot('6')
    elif flavor == 'chemistry':
        # chemistryFlow: frames read "in your pocket", "balance equations", "118 elements", "molecules in 3D",
        # "solutions and pH", "answer shows its formula"
        first = lambda: js("(()=>{const b=document.querySelector('.content .card button.list');if(b)b.click();return !!b})()")
        async def tool(name, row=True):
            await label('Tools'); await pause(); await click(name); await pause(3)
            if row: await first(); await pause(2)
        await label('Home'); await pause(2.5); shot('1')
        await tool('Stoichiometry, Formulas & Nomenclature', False); await click('Balance an equation'); await pause(2); shot('2')
        await tool('Periodic Table of the Elements', False); shot('3')
        await tool('Molecule Studio', False); await pause(4); shot('4')
        await tool('Solutions, Dilutions & Lab Preparation'); shot('5')
        await tool('Acids, Bases, Titration & Gravimetry'); shot('6')
    elif flavor == 'hardware':
        # hardwareFlow: frames read "in your pocket", "Ohm's law to filter design", "pinouts and codes",
        # "batteries, power and solar", "CAN and serial bus simulators", "answer shows its formula"
        first = lambda: js("(()=>{const b=document.querySelector('.content .card button.list');if(b)b.click();return !!b})()")
        async def tool(name, row=True):
            await label('Tools'); await pause(); await click(name); await pause(3)
            if row: await first(); await pause(2)
        await label('Home'); await pause(2.5); shot('1')
        await tool('Circuits, Filters & Sensors'); shot('2')
        await tool('Hardware Reference Tables'); shot('3')
        await tool('Power, Batteries & Energy'); shot('4')
        await tool('Vehicle & Hardware Bus Simulators', False); await click('CAN'); await pause(3); shot('5')
        await tool('Components, Codes & Wiring'); shot('6')
    else:
        # businessFlow: frames read "money maths in a tap", "loans and mortgages", "tax and pay",
        # "margins and break-even", "works offline", "favourites and history"
        first = lambda: js("(()=>{const b=document.querySelector('.content .card button.list');if(b)b.click();return !!b})()")
        async def tool(name):
            await label('Tools'); await pause(); await click(name); await pause(2); await first(); await pause(2)
        await label('Home'); await pause(2.5); shot('1')
        await tool('Mortgage & Home Calculators'); shot('2')
        await tool('Income Tax, Paycheck, Marriage, Estate & Sales Tax'); shot('3')
        await tool('Margin, Break-even & Revenue'); shot('4')
        sh('shell', 'cmd', 'connectivity', 'airplane-mode', 'enable'); await pause(2)
        await tool('Debt, Credit Card, Student & Personal Loan Calculators'); shot('5'); sh('shell', 'cmd', 'connectivity', 'airplane-mode', 'disable')
        await label('Favourite'); await pause(); await label('History'); await pause(2); shot('6')
    await ws.close(); sh('shell', 'wm', 'size', 'reset')

    # drop each screenshot into its frame (screen area from Placement.txt)
    X, Y, W, H, R = 180, 487, 720, 1280, 65
    mask = Image.new('L', (W * 4, H * 4), 0); ImageDraw.Draw(mask).rounded_rectangle((0, 0, W * 4 - 1, H * 4 - 1), R * 4, fill=255); mask = mask.resize((W, H), Image.LANCZOS)
    for i in range(1, 7):
        frame = Image.open(f'{DIR}/phone-{i}.png').convert('RGB'); s = Image.open(f'{RAW}/{i}.png').convert('RGB').resize((W, H), Image.LANCZOS)
        frame.paste(s, (X, Y), mask); frame.save(f'{OUT}/phone-{i}.png')
    print('done:', ', '.join(f'{OUT}/phone-{i}.png' for i in range(1, 7)))

asyncio.run(main())
