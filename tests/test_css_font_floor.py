"""CI check (msg-21, item 4): no font size under 11 px written in the site's own stylesheets. Every font-size and font
shorthand in the CSS (and the --font-size-like tokens) is read; a size in px under 11, or in rem under 0.6875 (11 px at
the 16 px root), fails. The rendered check (tests/ci/text_floor.test.js) holds visible text to 12 px on 17 pages; this
one also covers rules no page happens to show in CI. A size that only applies to text hidden from everyone (display
none) is still checked: write it at 11 px or more, or remove it.
Run: python3 -m pytest tests/test_css_font_floor.py"""
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FLOOR_PX = 11
SKIP = ("dist/", "tests/", "docs/", "tools/", "node_modules/", "model/")
# font-size: 10px / font: 600 10px/1 … / font:italic 700 9.5px Barlow / --fs-xs: 10px
DECL = re.compile(r"(font-size|font|--[\w-]*(?:font|fs|size|text)[\w-]*)\s*:\s*([^;}{]+)", re.I)
SIZE = re.compile(r"(?<![\w.#-])(\d+(?:\.\d+)?|\.\d+)(px|rem)\b")


def css_files():
    out = subprocess.run(["git", "ls-files", "*.css"], cwd=ROOT, capture_output=True, text=True).stdout.split()
    return [ROOT / f for f in out if not f.startswith(SKIP)]


def _strip(val):
    """The value without calc(...) and var(...) groups: lengths inside them are parts of a sum or a fallback, not sizes."""
    out, i = "", 0
    while i < len(val):
        m = re.match(r"(calc|var)\(", val[i:])
        if m:
            depth, j = 0, i + len(m.group(1))
            while j < len(val):
                depth += {"(": 1, ")": -1}.get(val[j], 0)
                j += 1
                if depth == 0:
                    break
            out, i = out + " ", j
        else:
            out, i = out + val[i], i + 1
    return out


def small_in(text):
    """[(line, declaration)] for every font size under the floor in a stylesheet."""
    text = re.sub(r"/\*.*?\*/", lambda m: "\n" * m.group(0).count("\n"), text, flags=re.S)
    out = []
    for m in DECL.finditer(text):
        prop, val = m.group(1).lower(), _strip(m.group(2))
        if prop == "font":   # the size is the token before an optional /line-height
            sizes = SIZE.findall(val.split("/")[0]) if "/" in val else SIZE.findall(val)
            sizes = sizes[-1:] if sizes else []
        elif prop == "font-size":
            sizes = SIZE.findall(val)
        else:
            if not re.search(r"font|fs", prop):
                continue
            sizes = SIZE.findall(val)
        for n, unit in sizes:
            px = float(n) * (16 if unit == "rem" else 1)
            if px < FLOOR_PX:
                out.append((text.count("\n", 0, m.start()) + 1, (m.group(1) + ":" + val).strip()[:90]))
                break
    return out


def test_the_check_reads_sizes():
    assert small_in(".a{font-size:10px}") and small_in(".a{font:600 9.5px/1 var(--f)}") and small_in(".a{font-size:.6rem}")
    assert small_in(".a{font-size:clamp(9px,2vw,14px)}")
    assert not small_in(".a{font-size:clamp(24px,calc((100cqi - 140px - var(--p,0px)) / 5),40px)}")
    assert not small_in(".a{font-size:11px}") and not small_in(".a{font:600 12px/14px x}") and not small_in(".a{font:12px/9px x}")
    assert not small_in(".a{letter-spacing:2px;line-height:8px;padding:4px}") and not small_in(".a{font-size:1rem}")


def test_no_font_size_under_11px_in_css():
    bad = [f"{p.relative_to(ROOT)}:{line}  {decl}" for p in css_files() for line, decl in small_in(p.read_text(errors="replace"))]
    assert not bad, f"{len(bad)} font sizes under {FLOOR_PX} px:\n  " + "\n  ".join(bad[:80])
