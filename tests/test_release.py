"""Versions and rollback (tools/release.py, scripts/rollback.sh), on throwaway git repositories."""
import datetime
import importlib.util
import json
import os
import pathlib
import subprocess
import sys

import pytest

HERE = pathlib.Path(__file__).resolve().parent.parent


def sh(cwd, *args, env=None):
    who = {"GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@example.invalid", "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@example.invalid"}
    r = subprocess.run(args, cwd=cwd, capture_output=True, text=True, env={**os.environ, **who, **(env or {})})
    assert r.returncode == 0, f"{args}: {r.stdout}\n{r.stderr}"
    return r.stdout.strip()


def git(cwd, *args):
    return sh(cwd, "git", "-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "init.defaultBranch=main", *args)


def merge_pr(repo, n, title, files):
    git(repo, "checkout", "-q", "-b", f"pr{n}")
    for name, text in files.items():
        p = repo / name
        p.parent.mkdir(parents=True, exist_ok=True)
        if text is None:
            git(repo, "rm", "-q", name)
            continue
        p.write_text(text)
        git(repo, "add", name)
    git(repo, "commit", "-q", "-m", f"work for {n}")
    git(repo, "checkout", "-q", "main")
    git(repo, "merge", "-q", "--no-ff", f"pr{n}", "-m", f"Merge pull request #{n}: {title}")


def load_release(repo):
    os.environ["RELEASE_ROOT"] = str(repo)
    spec = importlib.util.spec_from_file_location(f"release_{id(repo)}", HERE / "tools" / "release.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


@pytest.fixture
def repo(tmp_path):
    r = tmp_path / "site"
    r.mkdir()
    git(r, "init", "-q")
    (r / "index.html").write_text("v0\n")
    (r / "app.js").write_text("old\n")
    git(r, "add", ".")
    git(r, "commit", "-q", "-m", "start")
    base = git(r, "rev-parse", "HEAD")
    (r / ".github").mkdir()
    (r / ".github" / "release-baseline").write_text(base + "\n")
    git(r, "add", ".")
    git(r, "commit", "-q", "-m", "baseline file")
    git(r, "tag", "-d", "v1.0") if "v1.0" in git(r, "tag") else None
    yield r, base
    os.environ.pop("RELEASE_ROOT", None)


def test_first_release_tags_baseline_and_next_version(repo):
    r, base = repo
    merge_pr(r, 97, "Hotfix: wide-screen layout", {"app.js": "new\n"})
    merge_pr(r, 98, "Stale copy fix", {"changes/stale.md": "PR: 98\nThe site now always opens on the newest version.\n",
                                       "docs/releases/next/home-before-1280.png": "b", "docs/releases/next/home-after-1280.png": "a"})
    rel = load_release(r)
    v = rel.release(today=datetime.date(2026, 12, 8))
    assert v == "v1.1"
    assert git(r, "rev-list", "-n1", "v1.0") == base                       # the baseline is main before versioning
    assert git(r, "rev-list", "-n1", "v1.1") == git(r, "rev-parse", "HEAD")
    log = (r / "CHANGELOG.md").read_text()
    assert "## v1.1 · 8 December 2026" in log
    assert "The site now always opens on the newest version." in log      # the PR's own plain-words note
    assert "Also: Hotfix: wide-screen layout." in log                        # a PR with no note: its title
    assert "[#97](" in log and "[#98](" in log
    assert "Before: [home-before-1280.png](docs/releases/v1.1/home-before-1280.png)" in log
    assert (r / "docs/releases/v1.1/home-after-1280.png").exists() and not (r / "changes/stale.md").exists()
    assert json.loads((r / "version.json").read_text()) == {"version": "v1.1", "date": "2026-12-08", "prs": [97, 98]}
    assert git(r, "log", "-1", "--format=%s") == "Release v1.1"
    # nothing new: no second release
    assert rel.release() is None
    # the next merge: v1.2, newest first
    merge_pr(r, 99, "Image proxy", {"img.py": "x\n"})
    assert rel.release(today=datetime.date(2026, 12, 9)) == "v1.2"
    log = (r / "CHANGELOG.md").read_text()
    assert log.index("## v1.2") < log.index("## v1.1")
    assert "What changed: Image proxy." in log


def test_dry_run_changes_nothing(repo):
    r, _ = repo
    merge_pr(r, 97, "Hotfix", {"app.js": "new\n"})
    head = git(r, "rev-parse", "HEAD")
    assert load_release(r).release(dry=True) == "v1.1"
    assert git(r, "rev-parse", "HEAD") == head and git(r, "tag") == ""


def test_rollback_restores_the_tree_exactly(repo, tmp_path):
    r, base = repo
    remote = tmp_path / "remote.git"
    sh(tmp_path, "git", "init", "-q", "--bare", "-b", "main", str(remote))
    git(r, "remote", "add", "origin", str(remote))
    rel = load_release(r)
    merge_pr(r, 97, "A", {"app.js": "v1.1\n"})
    rel.release(today=datetime.date(2026, 12, 8))
    merge_pr(r, 98, "B", {"app.js": "v1.2\n", "added.js": "new file\n", "index.html": None})
    rel.release(today=datetime.date(2026, 12, 8))
    git(r, "push", "-q", "origin", "main", "--tags")
    main_before = git(r, "rev-parse", "HEAD")
    out = sh(r, "bash", str(HERE / "scripts" / "rollback.sh"), "v1.1", "--dry-run")
    assert "Dry run" in out
    assert git(r, "rev-parse", "--abbrev-ref", "HEAD") == "rollback/v1.1"
    assert git(r, "rev-parse", "HEAD~1") == main_before                      # one new commit on top of main: no rewrite
    assert (r / "app.js").read_text() == "v1.1\n"                            # changed file restored
    assert not (r / "added.js").exists()                                     # file added later removed
    assert (r / "index.html").read_text() == "v0\n"                          # deleted file back
    assert "## v1.2" in (r / "CHANGELOG.md").read_text()                     # history kept
    assert json.loads((r / "version.json").read_text())["version"] == "v1.1"
    assert (r / "changes/rollback-v1.1.md").exists()
    assert git(r, "diff", "--name-only", "v1.1", "HEAD", "--", ".", ":!CHANGELOG.md", ":!docs/releases", ":!changes") == ""
    assert git(r, "ls-remote", "--heads", "origin", "rollback/v1.1") == ""   # dry run pushed nothing
    # the next release after the rollback says so
    git(r, "checkout", "-q", "main")
    git(r, "merge", "-q", "--no-ff", "rollback/v1.1", "-m", "Merge pull request #100: Roll back to v1.1")
    assert rel.release(today=datetime.date(2026, 12, 9)) == "v1.3"
    assert "Rolled the site back to v1.1" in (r / "CHANGELOG.md").read_text()


def test_rollback_refuses_unknown_version(repo):
    r, _ = repo
    p = subprocess.run(["bash", str(HERE / "scripts" / "rollback.sh"), "v9"], cwd=r, capture_output=True, text=True)
    assert p.returncode == 2 and "usage" in p.stderr
