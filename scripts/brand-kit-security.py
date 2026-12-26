#!/usr/bin/env python3
# Regenerates the securityFlow brand kit. usage: python3 scripts/brand-kit-security.py <out-dir> <path to Nunito[wght].ttf>  (needs cairosvg and Pillow)
# Generates the securityFlow brand kit: launcher icon layers, Play icon, feature graphic, phone/tablet frames, hero banners, logo.
import math, os, sys, io
import cairosvg
from PIL import Image, ImageDraw, ImageFont

OUT = sys.argv[1]; FONT = sys.argv[2]
os.makedirs(OUT, exist_ok=True)
C = dict(cream='#f8f4ea', ink='#292d37', coral='#fd6356', brand='#e2557a', soft='#f8c4d2', pale='#fde0e8',
         gold='#2f6f73', white='#ffffff', dbg='#20242c', dcard='#2b303a', creamink='#f8f4ea')
NAME, TAG = 'securityFlow', 'Passwords, 2FA and encryption. Offline.'

def pt(cx, cy, r, a):  # a: degrees clockwise from 12 o'clock
    t = math.radians(a - 90); return cx + r * math.cos(t), cy + r * math.sin(t)
def arc(cx, cy, r, a0, a1, col, w):
    x0, y0 = pt(cx, cy, r, a0); x1, y1 = pt(cx, cy, r, a1); big = 1 if (a1 - a0) % 360 > 180 else 0
    return f'<path d="M{x0:.1f} {y0:.1f}A{r} {r} 0 {big} 1 {x1:.1f} {y1:.1f}" fill="none" stroke="{col}" stroke-width="{w}" stroke-linecap="round"/>'

def mark(cx, cy, s, outer, seg, inner, glyph, disc=None):
    """The family mark: open outer ring with a pale segment, open inner ring, and the app's glyph (a shield with a keyhole). s = scale vs 1024 icon."""
    k = lambda v: v * s
    g = []
    if disc: g.append(f'<circle cx="{cx}" cy="{cy}" r="{k(372)}" fill="{disc}"/>')
    g.append(arc(cx, cy, k(290), 75, 360, outer, k(56)))
    g.append(arc(cx, cy, k(290), 0, 55, seg, k(56)))
    g.append(arc(cx, cy, k(210), 240, 195 + 360, inner, k(48)))
    sc = lambda x, y: f"{cx + k(x - 512):.1f} {cy + k(y - 512):.1f}"
    shield = f"M{sc(512, 392)}L{sc(612, 432)}L{sc(612, 512)}C{sc(612, 572)} {sc(572, 614)} {sc(512, 640)}C{sc(452, 614)} {sc(412, 572)} {sc(412, 512)}L{sc(412, 432)}Z"
    g.append(f'<path d="{shield}" fill="{inner}" stroke="{glyph}" stroke-width="{k(34):.1f}" stroke-linejoin="round"/>')
    g.append(f'<circle cx="{cx:.1f}" cy="{cy + k(-6):.1f}" r="{k(26):.1f}" fill="{glyph}"/>')
    g.append(f'<path d="M{sc(512, 506)}L{sc(512, 566)}" stroke="{glyph}" stroke-width="{k(28):.1f}" stroke-linecap="round"/>')
    return ''.join(g)

def svg(w, h, body, bg=None):
    b = f'<rect width="{w}" height="{h}" fill="{bg}"/>' if bg else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><defs><radialGradient id="g" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="#f07f9c"/><stop offset="1" stop-color="#d9456c"/></radialGradient></defs>{b}{body}</svg>'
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
def padlock(x, y, s, r, ol, body):
    return f'<g transform="translate({x} {y}) rotate({r}) scale({s})"><path d="M-26 -8v-18a26 26 0 0 1 52 0v18" fill="none" stroke="{ol}" stroke-width="8" stroke-linecap="round"/><rect x="-42" y="-10" width="84" height="66" rx="14" fill="{C["soft"]}" stroke="{ol}" stroke-width="6"/><circle cy="16" r="8" fill="{ol}"/><path d="M0 18v16" stroke="{ol}" stroke-width="7" stroke-linecap="round"/></g>'
def key(x, y, s, r, ol, body):
    return f'<g transform="translate({x} {y}) rotate({r}) scale({s})"><circle cx="-38" cy="0" r="24" fill="{body}" stroke="{ol}" stroke-width="6"/><circle cx="-38" cy="0" r="8" fill="{C["gold"]}"/><path d="M-14 0h70M40 0v18M54 0v12" fill="none" stroke="{ol}" stroke-width="7" stroke-linecap="round"/></g>'
def phone(x, y, s, r, ol, body):
    return f'<g transform="translate({x} {y}) rotate({r}) scale({s})"><rect x="-36" y="-58" width="72" height="116" rx="14" fill="{body}" stroke="{ol}" stroke-width="6"/><rect x="-24" y="-24" width="48" height="26" rx="6" fill="{C["pale"]}"/><path d="M-16 -11h6M-3 -11h6M10 -11h6" stroke="{C["coral"]}" stroke-width="6" stroke-linecap="round"/><path d="M-10 42h20" stroke="{ol}" stroke-width="5" stroke-linecap="round"/></g>'
def field(x, y, s, r, ol, body):
    dots = ''.join(f'<circle cx="{-30 + i * 20}" cy="0" r="6" fill="{ol}"/>' for i in range(4))
    return f'<g transform="translate({x} {y}) rotate({r}) scale({s})"><rect x="-54" y="-24" width="108" height="48" rx="14" fill="{body}" stroke="{ol}" stroke-width="6"/>{dots}<path d="M44 -12v24" stroke="{C["coral"]}" stroke-width="5" stroke-linecap="round"/></g>'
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
        padlock(cx - k(150), cy - k(110), k(0.8), -12, ol, body),
        key(cx + k(150), cy - k(130), k(0.8), 20, ol, body),
        phone(cx - k(168), cy + k(92), k(0.8), -8, ol, body),
        field(cx + k(160), cy + k(96), k(0.85), 6, ol, body),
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
HEADS = ['Security tools in\nyour pocket', 'Strong passwords\nin a tap', '2FA codes,\noffline', 'Encrypt any file\nwith a password', 'Keys, PGP and\nSSH, made here', 'Nothing leaves\nyour phone']
fr = os.path.join(OUT, 'frames'); os.makedirs(fr, exist_ok=True)
for i, h in enumerate(HEADS, 1):
    body = (f'<circle cx="540" cy="1260" r="640" fill="{C["soft"]}"/><circle cx="942" cy="585" r="86" fill="{C["gold"]}"/>'
            f'<rect x="156" y="464" width="768" height="1326" rx="92" fill="{C["ink"]}"/><rect x="180" y="487" width="720" height="1280" rx="65" fill="#fff"/>')
    im = to_im(svg(1080, 1920, body, C['cream'])); text_c(im, h, 105, 98)
    im.convert('RGB').save(f'{fr}/phone-{i}.png')
# Tablet frame 2560×1600 (screen x380 y360 1800×1125 r50)
tb = (f'<circle cx="1280" cy="1360" r="1030" fill="{C["soft"]}"/><circle cx="2195" cy="415" r="135" fill="{C["gold"]}"/>'
      f'<rect x="338" y="318" width="1884" height="1209" rx="92" fill="{C["ink"]}"/><rect x="380" y="360" width="1800" height="1125" rx="50" fill="#fff"/>')
im = to_im(svg(2560, 1600, tb, C['cream'])); text_c(im, 'Security tools, on any screen.', 95, 128); im.convert('RGB').save(f'{fr}/tablet.png')
print('ok')
