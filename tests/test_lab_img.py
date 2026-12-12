"""/api/lab/img: player photos and crests through this server, at the size the page draws them (ESPN's headshots are
1040 px PNGs of about 300 KB; the Lab draws them in a box of 128 px or less), kept in memory under a byte budget.
Run: python3 -m pytest tests/test_lab_img.py"""
import io
import os
import sys
import urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, os.path.join(HERE, "perf"))
import lab  # noqa: E402
import lab_player_latency as LP  # noqa: E402


def test_the_player_answer_carries_a_small_face(monkeypatch):
    f, keep = LP.install(0.01)
    LP.cold()
    try:
        st, d = lab.handle("player", {"sport": "nba", "name": "Desmond Bane"}, signed_in=True)
    finally:
        LP.uninstall(keep)
        LP.cold()
    assert st == 200 and d["thumb"].endswith("&w=256") and "&w=" not in d["photo"]


# ---------- pictures ----------
def test_pictures_come_in_a_few_widths_from_espns_resizer(monkeypatch):
    got = []

    def get(u):
        got.append(u)
        return "image/png", b"x" * 10
    monkeypatch.setattr(lab, "_img_get", get)
    lab._imgs.clear()
    lab._img_bytes[0] = 0
    u = "https://a.espncdn.com/i/headshots/nba/players/full/3915195.png"
    assert lab.img_url(u, 200).endswith("&w=256") and lab.img_url(u) == "/api/lab/img?u=" + lab.urllib.parse.quote(u, safe="")
    st, ct, data = lab.img(u, "200")
    assert st == 200 and "combiner/i?img=/i/headshots/nba/players/full/3915195.png&w=256&h=187" in got[0]
    lab.img(u, "256")
    assert len(got) == 1   # kept, one copy per width
    lab.img(u)
    assert got[-1] == u   # no width: the original


def test_a_failed_resize_falls_back_to_the_original(monkeypatch):
    def get(u):
        if "combiner" in u:
            raise urllib.error.HTTPError(u, 404, "nope", {}, io.BytesIO(b""))
        return "image/png", b"full"
    monkeypatch.setattr(lab, "_img_get", get)
    lab._imgs.clear()
    st, ct, data = lab.img("https://a.espncdn.com/i/headshots/nfl/players/full/4362628.png", 128)
    assert st == 200 and data == b"full"


def test_pictures_kept_stay_under_the_byte_budget(monkeypatch):
    monkeypatch.setattr(lab, "_img_get", lambda u: ("image/png", b"x" * 1000))
    monkeypatch.setattr(lab, "IMG_KEEP_BYTES", 5000)
    lab._imgs.clear()
    lab._img_bytes[0] = 0
    for i in range(12):
        lab.img(f"https://a.espncdn.com/i/teamlogos/nba/500/t{i}.png")
    assert len(lab._imgs) == 5 and lab._img_bytes[0] == 5000
