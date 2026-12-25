#!/usr/bin/env python3
# Regenerates the chemistryFlow brand kit. usage: python3 scripts/brand-kit-chemistry.py <out-dir> <path to Nunito[wght].ttf>  (needs cairosvg and Pillow)
# Generates the chemistryFlow brand kit: launcher icon layers, Play icon, feature graphic, phone/tablet frames, hero banners, logo.
import math, os, sys, io
import cairosvg
from PIL import Image, ImageDraw, ImageFont

OUT = sys.argv[1]; FONT = sys.argv[2]
os.makedirs(OUT, exist_ok=True)
C = dict(cream='#f8f4ea', ink='#292d37', coral='#fd6356', brand='#a48ff0', soft='#d9d0fa', pale='#e6dffc',
         gold='#3cc6b4', white='#ffffff', dbg='#20242c', dcard='#2b303a', creamink='#f8f4ea')
NAME, TAG = 'chemistryFlow', 'Chemistry maths. Instantly. Offline.'

def pt(cx, cy, r, a):  # a: degrees clockwise from 12 o'clock
    t = math.radians(a - 90); return cx + r * math.cos(t), cy + r * math.sin(t)
def arc(cx, cy, r, a0, a1, col, w):
    x0, y0 = pt(cx, cy, r, a0); x1, y1 = pt(cx, cy, r, a1); big = 1 if (a1 - a0) % 360 > 180 else 0
    return f'<path d="M{x0:.1f} {y0:.1f}A{r} {r} 0 {big} 1 {x1:.1f} {y1:.1f}" fill="none" stroke="{col}" stroke-width="{w}" stroke-linecap="round"/>'

def mark(cx, cy, s, outer, seg, inner, glyph, disc=None):
    """The family mark: open outer ring with a pale segment, open inner ring, and the app's glyph (a flask). s = scale vs 1024 icon."""
    k = lambda v: v * s
    g = []
    if disc: g.append(f'<circle cx="{cx}" cy="{cy}" r="{k(372)}" fill="{disc}"/>')
    g.append(arc(cx, cy, k(290), 75, 360, outer, k(56)))
    g.append(arc(cx, cy, k(290), 0, 55, seg, k(56)))
    g.append(arc(cx, cy, k(210), 240, 195 + 360, inner, k(48)))
    sc = lambda x, y: f"{cx + k(x - 512):.1f} {cy + k(y - 512):.1f}"
    flask = f"M{sc(468, 378)}L{sc(556, 378)}M{sc(482, 378)}L{sc(482, 468)}L{sc(404, 606)}Q{sc(388, 642)} {sc(428, 642)}L{sc(596, 642)}Q{sc(636, 642)} {sc(620, 606)}L{sc(542, 468)}L{sc(542, 378)}"
    liquid = f"M{sc(438, 560)}L{sc(586, 560)}L{sc(612, 612)}Q{sc(616, 624)} {sc(600, 624)}L{sc(424, 624)}Q{sc(408, 624)} {sc(412, 612)}Z"
    g.append(f'<path d="{liquid}" fill="{inner}"/>')
    g.append(f'<path d="{flask}" fill="none" stroke="{glyph}" stroke-width="{k(40):.1f}" stroke-linecap="round" stroke-linejoin="round"/>')
    g.append(f'<circle cx="{cx + k(560 - 512):.1f}" cy="{cy + k(520 - 512):.1f}" r="{k(16):.1f}" fill="{glyph}"/><circle cx="{cx + k(494 - 512):.1f}" cy="{cy + k(500 - 512):.1f}" r="{k(11):.1f}" fill="{glyph}"/>')
    return ''.join(g)

def svg(w, h, body, bg=None):
    b = f'<rect width="{w}" height="{h}" fill="{bg}"/>' if bg else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><defs><radialGradient id="g" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="#b3a1f4"/><stop offset="1" stop-color="#937ce6"/></radialGradient></defs>{b}{body}</svg>'
def png(s, path, w=None, h=None):
    cairosvg.svg2png(bytestring=s.encode(), write_to=path, output_width=w, output_height=h)
def save_svg(s, path): open(path, 'w').write(s)

# ── Launcher icon (adaptive layers + flat master) ──
fg = mark(512, 512, 1, C['cream'], C['pale'], C['gold'], C['ink'])
icon_dir = os.path.join(OUT, 'launcher'); os.makedirs(icon_dir, exist_ok=True)
save_svg(svg(1024, 1024, fg), f'{icon_dir}/foreground.svg'); png(svg(1024, 1024, fg), f'{icon_dir}/foreground.png')
png(svg(1024, 1024, '<rect width="1024" height="1024" fill="url(#g)"/>'), f'{icon_dir}/background.png')
mono = mark(512, 512, 1, '#fff', '#fff', '#fff', '#fff')
png(svg(1024, 1024, mono), f'{icon_dir}/monochrome.png')
# flat icon: full-bleed square (Play and launchers apply their own mask); the mark is drawn larger than in the adaptive foreground
master = svg(1024, 1024, '<rect width="1024" height="1024" fill="url(#g)"/>' + mark(512, 512, 1.06, C['cream'], C['pale'], C['gold'], C['ink']))
save_svg(master, f'{OUT}/icon-source.svg'); png(master, f'{icon_dir}/master.png')
png(master, f'{OUT}/play-icon.png', 512, 512)
logo = svg(1024, 1024, '<rect width="1024" height="1024" rx="230" fill="url(#g)"/>' + mark(512, 512, 1.06, C['cream'], C['pale'], C['gold'], C['ink']))
png(logo, f'{OUT}/logo.png', 128, 128); png(logo, f'{OUT}/logo-512.png', 512, 512)

# ── Spot illustrations (flat fills, 6 px ink outline, as in unitsFlow) ──
def beaker(x, y, s, r, ol, body):
    return f'<g transform="translate({x} {y}) rotate({r}) scale({s})"><path d="M-34 -20h68v62a10 10 0 0 1-10 10h-48a10 10 0 0 1-10-10Z" fill="{C["gold"]}"/><path d="M-40 -52h80M-34 -52v94a10 10 0 0 0 10 10h48a10 10 0 0 0 10-10v-94" fill="none" stroke="{ol}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M-34 -52h68v32h-68Z" fill="{body}"/><path d="M-40 -52h80M-34 -52v94a10 10 0 0 0 10 10h48a10 10 0 0 0 10-10v-94M18 -36h16M18 -22h10" fill="none" stroke="{ol}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></g>'
def atom(x, y, s, ol):
    e = lambda rot: f'<ellipse rx="52" ry="20" transform="rotate({rot})" fill="none" stroke="{ol}" stroke-width="6"/>'
    return f'<g transform="translate({x} {y}) scale({s})">{e(0)}{e(60)}{e(-60)}<circle r="11" fill="{C["coral"]}" stroke="{ol}" stroke-width="5"/></g>'
def tile(x, y, s, r, ol):
    return f'<g transform="translate({x} {y}) rotate({r}) scale({s})"><rect x="-40" y="-46" width="80" height="92" rx="12" fill="{C["brand"]}" stroke="{ol}" stroke-width="6"/><path d="M-22 -24h12M-22 10c0-16 8-24 22-24s22 8 22 24-8 24-22 24-22-8-22-24Z" fill="none" stroke="{ol}" stroke-width="6" stroke-linecap="round"/></g>'
def tube(x, y, s, r, ol, body):
    return f'<g transform="translate({x} {y}) rotate({r}) scale({s})"><path d="M-14 -10h28v40a14 14 0 0 1-28 0Z" fill="{C["coral"]}"/><path d="M-22 -54h44M-14 -54v84a14 14 0 0 0 28 0v-84" fill="none" stroke="{ol}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></g>'
def dot(x, y, r, c): return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}"/>'

def scene(cx, cy, s, dark=False):
    ol = C['creamink'] if dark else C['ink']; body = C['dcard'] if dark else C['white']
    disc = '#2b303a' if dark else C['white']
    k = lambda v: v * s
    m = mark(cx, cy, s * 0.42, C['brand'], C['soft'], C['gold'], C['creamink'] if dark else C['ink'], disc=disc)
    return ''.join([
        dot(cx - k(205), cy - k(55), k(16), C['soft']), dot(cx + k(170), cy - k(180), k(7), C['gold']), dot(cx + k(160), cy - k(42), k(8), C['brand']),
        dot(cx + k(130), cy + k(150), k(11), C['coral']),
        m,
        beaker(cx - k(118), cy - k(112), k(0.85), -10, ol, body),
        atom(cx + k(152), cy - k(112), k(0.85), ol),
        tube(cx - k(158), cy + k(88), k(0.9), 18, ol, body),
        tile(cx + k(168), cy + k(62), k(0.85), 10, ol),
    ])

# Hero banners for the in-app home card (1200×500, art on the right, centred cover crop)
png(svg(1200, 500, scene(835, 250, 1.0)), f'{OUT}/hero.png')  # transparent: the banner sits on the app's page colour
png(svg(1200, 500, scene(835, 250, 1.0, dark=True)), f'{OUT}/hero-dark.png')

# ── Text helpers (PIL, Nunito) ──
def font(px, wt='Bold'):
    f = ImageFont.truetype(FONT, px)
    try: f.set_variation_by_name(wt)
    except Exception: pass
    return f
def text_c(im, txt, y, px, col=C['ink'], wt='ExtraBold', cx=None):
    d = ImageDraw.Draw(im); f = font(px, wt)
    while px > 40 and max(d.textlength(l, font=f) for l in txt.split('\n')) > im.width * 0.86: px -= 2; f = font(px, wt)  # keep a margin each side
    for i, line in enumerate(txt.split('\n')):
        w = d.textlength(line, font=f); x = (cx if cx is not None else im.width / 2) - w / 2
        d.text((x, y + i * px * 1.18), line, font=f, fill=col)
def to_im(s): return Image.open(io.BytesIO(cairosvg.svg2png(bytestring=s.encode()))).convert('RGBA')

# ── Feature graphic 1024×500 ──
fea = to_im(svg(1024, 500, scene(770, 250, 0.98), C['cream'])); fea.alpha_composite(Image.open(f'{OUT}/logo-512.png').convert('RGBA').resize((80, 80), Image.LANCZOS), (50, 186))
d = ImageDraw.Draw(fea); d.text((148, 190), NAME, font=font(58, 'ExtraBold'), fill=C['ink']); d.text((52, 285), TAG, font=font(27, 'Medium'), fill=C['ink'])
fea.convert('RGB').save(f'{OUT}/feature.png')

# ── Social card 1200×630 ──
soc = to_im(svg(1200, 630, scene(870, 315, 1.15), C['cream'])); soc.alpha_composite(Image.open(f'{OUT}/logo-512.png').convert('RGBA').resize((96, 96), Image.LANCZOS), (70, 230))
d = ImageDraw.Draw(soc); d.text((186, 236), NAME, font=font(68, 'ExtraBold'), fill=C['ink']); d.text((72, 350), TAG, font=font(31, 'Medium'), fill=C['ink'])
soc.convert('RGB').save(f'{OUT}/social.png')

# ── Phone frames 1080×1920 (screen x180 y487 720×1280 r65, as in UnitsFlow's Placement.txt) ──
HEADS = ['Chemistry in\nyour pocket', 'Balance equations\nin seconds', 'All 118 elements\nat a tap', 'Molecules\nin 3D', 'Solutions and pH,\nworked out', 'Every answer\nshows its formula']
fr = os.path.join(OUT, 'frames'); os.makedirs(fr, exist_ok=True)
for i, h in enumerate(HEADS, 1):
    body = (f'<circle cx="540" cy="1260" r="640" fill="{C["soft"]}"/><circle cx="942" cy="585" r="86" fill="{C["gold"]}"/>'
            f'<rect x="156" y="464" width="768" height="1326" rx="92" fill="{C["ink"]}"/><rect x="180" y="487" width="720" height="1280" rx="65" fill="#fff"/>')
    im = to_im(svg(1080, 1920, body, C['cream'])); text_c(im, h, 105, 98)
    im.convert('RGB').save(f'{fr}/phone-{i}.png')
# Tablet frame 2560×1600 (screen x380 y360 1800×1125 r50)
tb = (f'<circle cx="1280" cy="1360" r="1030" fill="{C["soft"]}"/><circle cx="2195" cy="415" r="135" fill="{C["gold"]}"/>'
      f'<rect x="338" y="318" width="1884" height="1209" rx="92" fill="{C["ink"]}"/><rect x="380" y="360" width="1800" height="1125" rx="50" fill="#fff"/>')
im = to_im(svg(2560, 1600, tb, C['cream'])); text_c(im, 'Chemistry, on any screen.', 95, 128); im.convert('RGB').save(f'{fr}/tablet.png')
print('ok')
