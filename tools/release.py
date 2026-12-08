#!/usr/bin/env python3
"""Floodlight releases: every merge to main becomes version v1.<n> (run by .github/workflows/release.yml).

    python3 tools/release.py            make the release commit and tag locally; print the notes file's path
    python3 tools/release.py --dry-run  say what the next release would be, change nothing

What one release does, in the checked-out repository (main):
  1. Makes sure the baseline tag v1.0 exists (on the commit in .github/release-baseline: main before versioning).
  2. Finds the newest v1.<n> tag. If main has nothing new since it, stops ("nothing to release").
  3. Lists the pull requests merged since that tag (from the merge commits' "Merge pull request #N" titles).
  4. Writes the CHANGELOG.md entry (newest first) from the notes in changes/*.md, or from the PR titles when a PR left
     no note; moves the screenshots in docs/releases/next/ to docs/releases/v1.<n>/; writes version.json (the badge in
     the footer and /healthz read it).
  5. Commits "Release v1.<n>", tags it, and writes the GitHub Release notes to .git/RELEASE_NOTES.md (not committed).
Pushing the commit and the tag and creating the GitHub Release is left to the workflow.
"""
import datetime
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys

ROOT = pathlib.Path(os.environ.get("RELEASE_ROOT") or pathlib.Path(__file__).resolve().parent.parent)
REPO_URL = os.environ.get("RELEASE_REPO_URL", "https://github.com/eisensteinerez/floodlight")
TAG = re.compile(r"^v1\.(\d+)$")
HEADER = "# Changelog\n\nWhat changed on Floodlight, newest first. Each version is a tag on main; `scripts/rollback.sh v1.<n>` goes back to one.\n"


# who the release commit and tags are from (a CI runner has no git identity of its own)
WHO = {"GIT_AUTHOR_NAME": "Floodlight release", "GIT_AUTHOR_EMAIL": "actions@users.noreply.github.com",
       "GIT_COMMITTER_NAME": "Floodlight release", "GIT_COMMITTER_EMAIL": "actions@users.noreply.github.com"}


def git(*args, check=True):
    r = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, env={**os.environ, **WHO})
    if check and r.returncode:
        raise SystemExit(f"git {' '.join(args)} failed: {r.stderr.strip()}")
    return r.stdout.strip()


def tags():
    out = {}
    for t in git("tag", "--list", "v1.*").split():
        m = TAG.match(t)
        if m:
            out[int(m.group(1))] = t
    return out


def ensure_baseline(dry):
    """v1.0: main as it was before versioning started, so there is always a known-good version to go back to."""
    if 0 in tags():
        return False
    sha = (ROOT / ".github" / "release-baseline").read_text().split()[0]
    if not dry:
        git("tag", "-a", "v1.0", sha, "-m", "v1.0: the known-good baseline (main before versioning)")
    return True


def merged_prs(since):
    """Pull requests merged since a tag, oldest first: (number, title)."""
    log = git("log", "--first-parent", "--format=%s%x1f%b%x1e", f"{since}..HEAD")
    prs, seen = [], set()
    for rec in log.split("\x1e"):
        if not rec.strip():
            continue
        subj, _, body = rec.strip().partition("\x1f")
        m = re.match(r"Merge pull request #(\d+)(?::\s*(.*)|\s+from\s+\S+)?", subj) or re.search(r"\(#(\d+)\)$", subj)
        if not m:
            continue
        n = int(m.group(1))
        if n in seen:
            continue
        seen.add(n)
        title = (m.group(2) if m.re.groups >= 2 and m.group(2) else "") or (body.strip().splitlines() or [""])[0] or re.sub(r"\s*\(#\d+\)$", "", subj)
        prs.append((n, title.strip()))
    return list(reversed(prs))


def read_notes():
    """changes/<anything>.md: one note per pull request, written for people, not developers.
    The first line may be "PR: 97, 98"; the rest is the 2-4 line summary."""
    notes = []
    d = ROOT / "changes"
    for f in sorted(d.glob("*.md")) if d.is_dir() else []:
        if f.name.lower() == "readme.md":
            continue
        text = f.read_text().strip()
        prs = []
        m = re.match(r"(?i)prs?:\s*([#\d,\s]+)\n", text + "\n")
        if m:
            prs = [int(x) for x in re.findall(r"\d+", m.group(1))]
            text = text[m.end():].strip()
        notes.append({"file": f, "prs": prs, "text": text})
    return notes


def entry(version, date, prs, notes, shots):
    lines = [f"## {version} · {date:%-d %B %Y}", ""]
    covered = {n for x in notes for n in x["prs"]}
    for x in notes:
        lines += [x["text"], ""]
    rest = [(n, t) for n, t in prs if n not in covered]
    if rest and not notes:
        lines += ["What changed: " + "; ".join(t for _, t in rest) + ".", ""]
    elif rest:
        lines += ["Also: " + "; ".join(t for _, t in rest) + ".", ""]
    if not notes and not rest:
        lines += ["Small fixes behind the scenes.", ""]
    if prs:
        lines += ["Pull requests: " + ", ".join(f"[#{n}]({REPO_URL}/pull/{n})" for n, _ in prs), ""]
    if shots:
        before = [s for s in shots if "before" in s.name]
        after = [s for s in shots if s not in before]
        link = lambda s: f"[{s.name}](docs/releases/{version}/{s.name})"
        if before:
            lines += ["Before: " + ", ".join(map(link, before)), ""]
        if after:
            lines += ["After: " + ", ".join(map(link, after)), ""]
    return "\n".join(lines)


def release(dry=False, today=None):
    today = today or datetime.date.today()
    made_base = ensure_baseline(dry)
    have = tags()
    if not have and dry:   # the baseline is not tagged yet: count from its commit
        have = {0: (ROOT / ".github" / "release-baseline").read_text().split()[0]}
    last_n = max(have)
    last = have[last_n]
    if git("rev-list", "-n1", last) == git("rev-parse", "HEAD") or not git("rev-list", f"{last}..HEAD"):
        print(f"nothing to release: main is {last}" + (" (baseline tagged just now)" if made_base else ""))
        return None
    version = f"v1.{last_n + 1}"
    prs = merged_prs(last)
    notes = read_notes()
    nxt = ROOT / "docs" / "releases" / "next"
    shots = sorted(p for p in nxt.iterdir() if p.is_file() and p.name != ".gitkeep") if nxt.is_dir() else []
    text = entry(version, today, prs, notes, shots)
    if dry:
        print(f"next release: {version} (after {last})\n\n{text}")
        return version
    # the shots move under the version's own folder; the notes are used up
    if shots:
        dest = ROOT / "docs" / "releases" / version
        dest.mkdir(parents=True, exist_ok=True)
        for s in shots:
            git("mv", str(s.relative_to(ROOT)), str((dest / s.name).relative_to(ROOT)))
    for x in notes:
        git("rm", "-q", str(x["file"].relative_to(ROOT)))
    log = ROOT / "CHANGELOG.md"
    old = log.read_text() if log.exists() else HEADER
    body = old[len(HEADER):] if old.startswith(HEADER) else old.split("\n", 1)[1] if old.startswith("# Changelog") else old
    log.write_text(HEADER + "\n" + text + "\n" + body.lstrip("\n"))
    (ROOT / "version.json").write_text(json.dumps({"version": version, "date": today.isoformat(), "prs": [n for n, _ in prs]}) + "\n")
    git("add", "CHANGELOG.md", "version.json")
    git("commit", "-q", "-m", f"Release {version}\n\n" + "\n".join(f"#{n} {t}" for n, t in prs))
    git("tag", "-a", version, "-m", f"Floodlight {version}")
    (ROOT / ".git" / "RELEASE_NOTES.md").write_text(text.split("\n", 2)[2] if text.count("\n") > 1 else text)
    print(version)
    return version


if __name__ == "__main__":
    release(dry="--dry-run" in sys.argv)
