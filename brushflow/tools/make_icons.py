"""Turn the design pack's SVG icons into Kotlin.

    python3 tools/make_icons.py <design pack>/tool-icons <node_modules>/lucide-static/icons

Tool icons come in three versions (on dark, on light, on the yellow of the tool in use) that differ only in colour.
The line icons are Lucide's (ISC licence).
"""
import math
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

OUT = Path(__file__).parent.parent / "shared/src/commonMain/kotlin/app/brushflow/icons"

LINES = """
arrow-down-to-line ellipsis arrow-left arrow-right align-justify bird blend bold box brush camera
carets-to-axis-dashed-horizontal case-lower case-upper check chevron-down chevron-left chevron-right chevron-up circle
clapperboard clipboard cloud copy corner-left-down crop download eighth-notes eraser eye eye-off file-type film fish
flower folder folder-open heart hexagon history image image-plus italic lasso layers-3 layout-grid leaf link list lock
maximize menu message-circle minimize minus moon more-horizontal paint-bucket paintbrush palette panels-top-left pause
pen-line pencil pin pipette play play-circle plus puzzle redo-2 repeat search settings share skip-back skip-forward slice triangle
sliders-horizontal spline star sticky-note strikethrough subscript sun superscript swatch-book text text-align-start text-align-center
text-align-end trash type underline undo-2 video waves-horizontal x lock-open scissors rotate-cw flip-horizontal-2
flip-vertical-2 square drama wand-sparkles grid-3x3 clock info shapes
""".split()

SVG = "{http://www.w3.org/2000/svg}"


def num(v):
    return f"{float(v):.4f}".rstrip("0").rstrip(".") or "0"


def path(el):
    a = {k: el.get(k) for k in el.keys()}
    f = lambda k, d=0.0: float(a.get(k, d))
    match el.tag.replace(SVG, ""):
        case "path":
            return a["d"]
        case "circle" | "ellipse":
            rx, ry = (f("r"), f("r")) if "r" in a else (f("rx"), f("ry"))
            x, y = f("cx"), f("cy")
            return f"M{num(x - rx)} {num(y)}a{num(rx)} {num(ry)} 0 1 0 {num(2 * rx)} 0a{num(rx)} {num(ry)} 0 1 0 {num(-2 * rx)} 0z"
        case "line":
            return f"M{num(f('x1'))} {num(f('y1'))}L{num(f('x2'))} {num(f('y2'))}"
        case "polyline" | "polygon" as t:
            p = re.findall(r"-?[\d.]+", a["points"])
            return "M" + "L".join(f"{x} {y}" for x, y in zip(p[::2], p[1::2])) + ("z" if t == "polygon" else "")
        case "rect":
            x, y, w, h = f("x"), f("y"), f("width"), f("height")
            r = min(float(a.get("rx", a.get("ry", 0))), w / 2, h / 2)
            if not r:
                return f"M{num(x)} {num(y)}h{num(w)}v{num(h)}h{num(-w)}z"
            c = lambda dx, dy: f"a{num(r)} {num(r)} 0 0 1 {num(dx)} {num(dy)}"
            return (f"M{num(x + r)} {num(y)}h{num(w - 2 * r)}{c(r, r)}v{num(h - 2 * r)}{c(-r, r)}"
                    f"h{num(2 * r - w)}{c(-r, -r)}v{num(2 * r - h)}{c(r, -r)}z")
        case t:
            raise ValueError(t)


def times(m, n):
    a, b, c, d, e, f = m
    g, h, i, j, k, l = n
    return (a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f)


def matrix(text):
    m = (1, 0, 0, 1, 0, 0)
    for name, args in re.findall(r"(\w+)\(([^)]*)\)", text or ""):
        v = [float(x) for x in re.split(r"[ ,]+", args.strip())]
        if name == "translate":
            n = (1, 0, 0, 1, v[0], v[1] if len(v) > 1 else 0)
        elif name == "scale":
            n = (v[0], 0, 0, v[-1], 0, 0)
        elif name == "rotate":
            c, s = math.cos(math.radians(v[0])), math.sin(math.radians(v[0]))
            n = (c, s, -s, c, 0, 0)
            if len(v) == 3:
                n = times(times((1, 0, 0, 1, v[1], v[2]), n), (1, 0, 0, 1, -v[1], -v[2]))
        elif name == "matrix":
            n = tuple(v)
        else:
            raise ValueError(name)
        m = times(m, n)
    return m


INHERITED = ("fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "stroke-dashoffset")


def style(el):
    own = dict(p.split(":", 1) for p in el.get("style", "").split(";") if ":" in p)
    return {k: own.get(k, el.get(k)) for k in INHERITED if own.get(k, el.get(k)) is not None}


def marks(file):
    root = ET.parse(file).getroot()
    out = []

    def walk(el, look, m, alpha):
        look = look | style(el)
        m = times(m, matrix(el.get("transform")))
        alpha *= float(el.get("opacity", 1))
        if el.tag in (SVG + "g", SVG + "svg"):
            for child in el:
                walk(child, look, m, alpha)
        else:
            out.append((path(el), look, m, alpha))

    walk(root, {}, (1, 0, 0, 1, 0, 0), 1.0)
    return root.get("color"), out


def colour(value, body):
    if value in (None, "none"):
        return None
    return "body" if value in ("currentColor", body) else value.lstrip("#")


def ink(values):
    if values[0] is None:
        return None
    if all(v == "body" for v in values):
        return "Body"
    full = [f"0xFF{v.upper()}" if v != "body" else "0" for v in values]
    return f"Ink({', '.join(full)})"


def mark(versions):
    """One shape, given as its (body colour, mark) on dark, light and yellow."""
    d, look, m, alpha = versions[0][1]
    fill = ink([colour(v[1][1].get("fill"), v[0]) for v in versions])
    stroke = ink([colour(v[1][1].get("stroke"), v[0]) for v in versions])
    args = [f'"{d}"']
    if fill:
        args.append(f"fill = {fill}")
    if stroke:
        args.append(f"stroke = {stroke}")
        args.append(f"width = {num(look.get('stroke-width', 1))}f")
        if look.get("stroke-linecap") == "round":
            args.append("round = true")
        dash = look.get("stroke-dasharray")
        if dash and dash != "none":
            args.append(f"dash = floatArrayOf({', '.join(num(x) + 'f' for x in re.split(r'[ ,]+', dash.strip()))})")
    if alpha != 1:
        args.append(f"alpha = {num(alpha)}f")
    if m != (1, 0, 0, 1, 0, 0):
        args.append(f"matrix = floatArrayOf({', '.join(num(x) + 'f' for x in m)})")
    return f"Mark({', '.join(args)})"


def camel(name):
    words = re.sub(r"([a-z])([A-Z])", r"\1-\2", name).split("-")
    joined = "".join(w[:1].upper() + w[1:] for w in words)
    return "Grid2d" if joined == "2dGrid" else joined


def write(name, comment, entries):
    body = "\n".join(f"    val {n} = Icon({', '.join(m)})" for n, m in entries)
    (OUT / f"{name}.kt").write_text(
        f"package app.brushflow.icons\n\n// Written by tools/make_icons.py.\n\n/** {comment} */\nobject {name} {{\n{body}\n}}\n")


def main(tools, lucide):
    OUT.mkdir(parents=True, exist_ok=True)
    entries = []
    for dark in sorted(Path(tools).glob("*-dark.svg")):
        stem = dark.name.removesuffix("-dark.svg")
        light, active = (dark.with_name(f"{stem}-{k}.svg") for k in ("light", "active"))
        versions = [marks(dark), marks(light), marks(active if active.exists() else light)]
        shapes = zip(*[[(body, m) for m in ms] for body, ms in versions], strict=True)
        entries.append((camel(stem), [mark(v) for v in shapes]))
    write("ToolIcons", "The two-tone tool icons, one wheel colour each.", entries)

    entries = []
    for name in LINES:
        body, ms = marks(Path(lucide) / f"{name}.svg")
        entries.append((camel(name), [mark([(body, m)] * 3) for m in ms]))
    write("Lines", "Line icons from Lucide, ISC licence.", entries)


main(*sys.argv[1:])
