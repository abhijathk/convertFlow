# Makes a Home banner's flat background transparent, so the banner sits on the app's own page colour in light and dark
# (docs/flow-app-standards.md). Edges keep their smooth blend: each pixel loses only as much of the background colour
# as it holds (GIMP's colour-to-alpha). Usage: python3 scripts/hero-transparent.py src/assets/flavor/<section>/hero*.png
import sys
import numpy as np
from PIL import Image

def to_alpha(path):
    im = np.asarray(Image.open(path).convert('RGBA')).astype(float) / 255
    rgb, a0 = im[..., :3], im[..., 3]
    bg = rgb[2, 2]  # the flat background, read from a corner
    # per channel, the smallest alpha that explains the pixel as foreground over the background
    d = np.where(rgb > bg, (rgb - bg) / np.maximum(1 - bg, 1e-6), np.where(rgb < bg, (bg - rgb) / np.maximum(bg, 1e-6), 0))
    a = d.max(axis=2)
    a = np.where(a < 0.02, 0, a)  # paper grain and compression noise go fully clear
    fg = np.where(a[..., None] > 0, (rgb - bg) / np.maximum(a[..., None], 1e-6) + bg, 0)
    out = np.dstack([np.clip(fg, 0, 1), a * a0])
    Image.fromarray((out * 255).round().astype(np.uint8)).save(path, optimize=True)
    print(f'{path}: background {tuple(int(x * 255) for x in bg)} made transparent')

for p in sys.argv[1:]:
    to_alpha(p)
