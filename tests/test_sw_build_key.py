"""Every release busts the service worker's cache (Main queue, Dec 9, item 3). The cache name in dist/sw.js comes from
the build key. It was made only from the bundle file names, so a release that changed only the page (index.html), the
service worker itself or the offline page kept the old key: the browser saw the same sw.js, no new worker installed,
and open tabs never got "New version ready". Now the key also covers those files.
Run: python3 -m pytest -q tests/test_sw_build_key.py   (needs npm install, like tools/build.mjs)"""
import json
import os
import re
import shutil
import subprocess
import tempfile

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)


def _key(root):
    sw = open(os.path.join(root, "dist", "sw.js")).read()
    return json.loads(re.search(r"const BUILD = (\{.*?\});", sw).group(1))["build"]


@pytest.mark.skipif(not os.path.isdir(os.path.join(ROOT, "node_modules", "esbuild")) or not shutil.which("node"), reason="needs npm install")
@pytest.mark.parametrize("name,edit", [
    ("index.html", lambda s: s.replace("</body>", "<!-- a page-only change -->\n</body>", 1)),
    ("sw.js", lambda s: s + "\n// a service-worker-only change\n"),
    ("offline.html", lambda s: s.replace("</body>", "<!-- an offline-page change -->\n</body>", 1)),
])
def test_a_release_that_changes_only_one_file_still_gets_a_new_cache_name(name, edit):
    files = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split()
    with tempfile.TemporaryDirectory() as tmp:
        for f in files:
            if f.startswith("dist/") or not os.path.isfile(os.path.join(ROOT, f)):
                continue
            os.makedirs(os.path.dirname(os.path.join(tmp, f)) or tmp, exist_ok=True)
            shutil.copy2(os.path.join(ROOT, f), os.path.join(tmp, f))
        os.symlink(os.path.join(ROOT, "node_modules"), os.path.join(tmp, "node_modules"))
        subprocess.run(["node", "tools/build.mjs"], cwd=tmp, capture_output=True, check=True)
        before = _key(tmp)
        p = os.path.join(tmp, name)
        s = open(p).read()
        t = edit(s)
        assert t != s, f"the edit did not change {name}"
        open(p, "w").write(t)
        subprocess.run(["node", "tools/build.mjs"], cwd=tmp, capture_output=True, check=True)
        assert _key(tmp) != before, f"changing only {name} kept the cache name fl-app-{before}"
