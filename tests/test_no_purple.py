"""CI check (msg-19, item 3): no purple anywhere (standing rule). Every colour value in the site's own stylesheets, its
HTML pages and the style text its scripts write (color, background, fill, stroke, border, shadow, gradients) is read as
a colour; one whose hue is violet to magenta (255-315 degrees) with real saturation fails, as do the purple colour names.
Pink (hue above 315), blue (below 255), and near-greys and near-blacks are not purple. Team colours that arrive as data
from ESPN are not in these files and are not checked.
Run: python3 -m pytest tests/test_no_purple.py"""
import colorsys
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HUE = (255, 315)
NAMED = {"purple", "violet", "magenta", "fuchsia", "orchid", "plum", "indigo", "lavender", "mediumpurple", "darkviolet",
         "blueviolet", "rebeccapurple", "thistle", "darkmagenta", "mediumorchid", "darkorchid", "mediumslateblue", "slateblue",
         "darkslateblue"}
SKIP = ("dist/", "tests/", "docs/", "tools/", "node_modules/", "model/")
COLOUR = re.compile(r"#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)"
                    r"|hsla?\(\s*(-?[\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%")
PROP = re.compile(r"(?:color|background|fill|stroke|border|shadow|outline|gradient|--[\w-]+)[\w-]*\s*:\s*([^;\"'`}{]+)", re.I)


def is_purple(r, g, b):
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    return HUE[0] <= h * 360 <= HUE[1] and s >= .25 and .12 <= l <= .92


def purple_in(text):
    """The purple colour values in a stretch of CSS: [(value, why)]."""
    out = []
    for m in COLOUR.finditer(text):
        if m.group(1):
            x = m.group(1)
            x = "".join(c * 2 for c in x[:3]) if len(x) in (3, 4) else x[:6]
            rgb = tuple(int(x[i:i + 2], 16) for i in (0, 2, 4))
            if is_purple(*rgb):
                out.append((m.group(0), "hue %d" % round(colorsys.rgb_to_hls(*(v / 255 for v in rgb))[0] * 360)))
        elif m.group(2):
            rgb = tuple(min(255, int(m.group(i))) for i in (2, 3, 4))
            if is_purple(*rgb):
                out.append((m.group(0), "rgb"))
        else:
            h, s, l = float(m.group(5)) % 360, float(m.group(6)), float(m.group(7))
            if HUE[0] <= h <= HUE[1] and s >= 25 and 12 <= l <= 92:
                out.append((m.group(0), "hsl"))
    for w in re.findall(r"(?<![\w#.-])([a-z]+)(?![\w-])", text):
        if w in NAMED:
            out.append((w, "named"))
    return out


def files(pattern):
    names = subprocess.check_output(["git", "ls-files", pattern], cwd=ROOT).decode().split()
    return [n for n in names if not n.startswith(SKIP)]


def strip_comments(s):
    return re.sub(r"/\*.*?\*/", " ", s, flags=re.S)


def test_the_rule_reads_colours_right():
    assert purple_in("color:#7c3aed") and purple_in("background:rgb(147, 51, 234)") and purple_in("fill:hsl(275 80% 55%)")
    assert purple_in("border-color:rebeccapurple") and purple_in("--x:#a855f7")
    for ok in ("color:#F9A8D4", "color:#3B82F6", "color:#1A1A1F", "color:#E5B53A", "background:rgba(255,255,255,.06)", "color:#5EEAD4"):
        assert not purple_in(ok), ok


def test_no_purple_in_stylesheets_or_pages():
    bad = []
    for f in files("*.css") + files("*.html"):
        s = strip_comments((ROOT / f).read_text(errors="ignore"))
        if f.endswith(".html"):   # the CSS in a page: its <style> blocks and style="" attributes
            s = "\n".join(a or b for a, b in re.findall(r"<style[^>]*>(.*?)</style>|style=\"([^\"]*)\"", s, flags=re.S | re.I))
        for i, line in enumerate(s.splitlines(), 1):
            for v, why in purple_in(line):
                bad.append(f"{f}:{i} {v} ({why})")
    assert not bad, "purple colour values (no purple anywhere):\n" + "\n".join(bad[:40])


def test_no_purple_in_styles_written_by_scripts():
    bad = []
    for f in files("*.js"):
        s = (ROOT / f).read_text(errors="ignore")
        for m in PROP.finditer(s):
            for v, why in purple_in(m.group(1)):
                if why != "named" or re.search(r":\s*" + v + r"\b", m.group(0)):
                    bad.append(f"{f}:{s.count(chr(10), 0, m.start()) + 1} {m.group(0).strip()[:60]} ({why})")
    assert not bad, "purple colour values written by scripts (no purple anywhere):\n" + "\n".join(bad[:40])
