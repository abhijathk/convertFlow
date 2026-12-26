#!/usr/bin/env python3
"""Turns the design pack's menu boards and commands.csv into MenuData.kt.

usage: make_menus.py <design pack folder>
"""
import csv, re, sys
from html.parser import HTMLParser
from pathlib import Path

pack = Path(sys.argv[1])
out = Path(__file__).parent.parent / "shared/src/commonMain/kotlin/app/brushflow/menu/MenuData.kt"
YELLOW = "background:#ffc53d"


class Board(HTMLParser):
    """Texts of a board with whether they are headings and whether their button is yellow."""

    def __init__(self):
        super().__init__()
        self.open, self.texts, self.skip = [], [], 0

    def handle_starttag(self, tag, attrs):
        if tag in ("svg", "style", "script", "helmet"):
            self.skip += 1
        elif not self.skip and tag not in ("meta", "link", "br", "input", "img"):
            self.open.append((tag, dict(attrs).get("style", "")))

    def handle_endtag(self, tag):
        if tag in ("svg", "style", "script", "helmet"):
            self.skip -= 1
        elif not self.skip and self.open and tag not in ("meta", "link", "br", "input", "img"):
            self.open.pop()

    def handle_data(self, text):
        if text.strip() and not self.skip:
            button = next((s for t, s in reversed(self.open) if t == "button"), None)
            heading = any(t == "h2" for t, _ in self.open)
            self.texts.append((text.strip().replace("\u200b", ""), heading, button))


rows = [r for r in csv.DictReader(open(pack / "commands.csv", newline=""))]
used = set()


def command(menu, section, name):
    hits = [i for i, r in enumerate(rows) if r["menu"].split(" > ")[0] == menu and r["name_on_the_boards"] == name and i not in used]
    if not hits:
        return ""
    last = lambda i: rows[i]["menu"].split(" > ")[-1]
    best = next((i for i in hits if last(i) == section), None)
    if best is None:
        best = min(hits, key=lambda i: rows[i]["menu"].count(">"))
    used.add(best)
    return rows[best]["engine_command"]


# Left out of brushFlow: generative AI.
LEFT_OUT = {"AI Fill", "AI Blend into Scene", "AI Integrations", "Agent"}
lines = []
for f in sorted((pack / "boards-html").glob("E8*.dc.html")):
    b = Board()
    b.feed(f.read_text())
    buttons = [(t, s) for t, h, s in b.texts if s and YELLOW in s and t != "Export"]
    menu = buttons[0][0]
    page = next((t for t, s in buttons[1:] if "border-radius:24px" in s), "")
    lines.append(f"= {menu}/{page}")
    section = None
    for text, heading, style in b.texts:
        if heading:
            section = text
            lines.append(f"# {text}")
        elif section is not None and style is not None and text not in LEFT_OUT:
            lines.append(f"{text}|{command(menu, section, text)}")

left = [r for i, r in enumerate(rows) if i not in used]
print(len(lines), "lines,", len(used), "commands placed")
for r in left:
    print("not on a board:", r["menu"], "|", r["name_on_the_boards"], "|", r["engine_command"])
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text('package app.brushflow.menu\n\n// Made by tools/make_menus.py. "= menu/page", "# heading", "name|engine command".\ninternal const val MENU_DATA = """\n' + "\n".join(lines) + '\n"""\n')
