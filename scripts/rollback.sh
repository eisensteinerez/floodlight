#!/usr/bin/env bash
# Go back to an earlier version of Floodlight:   scripts/rollback.sh v1.<n>
#
# Makes a branch rollback/v1.<n> from the latest main with ONE new commit that puts every file of the site back exactly
# as it was at that tag (files added since are removed), opens a pull request, and merges it once its checks pass.
# Main's history is never rewritten and nothing is force-pushed: the rollback is a normal commit you can undo by
# rolling forward again (scripts/rollback.sh with a later version).
# Kept from today's main, so the history stays complete: CHANGELOG.md, docs/releases/, changes/.
# The merge becomes a new version (v1.<n+1>...) whose changelog entry says what it rolled back to.
#
# Needs git and the GitHub CLI (gh) signed in with write access. Run from anywhere inside the repository.
# Options: --no-merge  open the pull request but leave the merge to you.
#          --dry-run   make the branch and commit locally and show the change; push nothing.
# Faster for a bad deploy: Render dashboard > floodlight > Events > pick the last good deploy > "Rollback". That swaps
# the running site in about a minute but leaves main as it is, so the next merge deploys main again; follow it with
# this script to make the rollback stick.
set -euo pipefail
TO="${1:-}"; shift || true
MERGE=1; DRY=0
for a in "$@"; do case "$a" in --no-merge) MERGE=0 ;; --dry-run) DRY=1 ;; *) echo "unknown option $a" >&2; exit 2 ;; esac; done
[[ "$TO" =~ ^v1\.[0-9]+$ ]] || { echo "usage: scripts/rollback.sh v1.<n> [--no-merge] [--dry-run]" >&2; exit 2; }
cd "$(git rev-parse --show-toplevel)"
[ -z "$(git status --porcelain)" ] || { echo "Your working copy has uncommitted changes; commit or stash them first." >&2; exit 1; }
REMOTE="${ROLLBACK_REMOTE:-origin}"
git fetch -q "$REMOTE" main --tags
git rev-parse -q --verify "refs/tags/$TO" >/dev/null || { echo "There is no tag $TO. Versions: $(git tag -l 'v1.*' --sort=-v:refname | head -10 | tr '\n' ' ')" >&2; exit 1; }
BR="rollback/$TO"
git checkout -q -B "$BR" "$REMOTE/main"
# the whole tree as it was at the tag: changed files restored, files added since removed
git read-tree -u --reset "$TO"
# the history of changes stays as it is today
for keep in CHANGELOG.md docs/releases changes; do
  if git cat-file -e "$REMOTE/main:$keep" 2>/dev/null; then git checkout -q "$REMOTE/main" -- "$keep"; fi
done
NOTE="changes/rollback-$TO.md"
mkdir -p changes
printf 'Rolled the site back to %s, the version from %s. Everything that changed after it is undone; the changelog keeps the full history.\n' \
  "$TO" "$(git log -1 --format=%cs "$TO")" > "$NOTE"
git add -A
if git diff --cached --quiet; then echo "main already matches $TO; nothing to roll back."; exit 0; fi
git commit -q -m "Roll back to $TO" -m "Restores every file as it was at $TO (CHANGELOG.md, docs/releases and changes/ keep today's history). Made by scripts/rollback.sh."
# the check: apart from the kept history files, the tree is now exactly the tag's
if [ -n "$(git diff --name-only "$TO" HEAD -- . ':!CHANGELOG.md' ':!docs/releases' ':!changes')" ]; then echo "The rollback commit does not match $TO; stopping." >&2; exit 1; fi
git --no-pager diff --stat "$REMOTE/main" HEAD | tail -5
if [ "$DRY" = 1 ]; then echo "Dry run: branch $BR is ready locally; nothing was pushed."; exit 0; fi
git push -q -u "$REMOTE" "$BR"
URL=$(gh pr create --base main --head "$BR" --title "Roll back to $TO" --body "Puts the site back exactly as it was at $TO. Made by \`scripts/rollback.sh $TO\`; main's history is kept (this is one new commit).")
echo "Pull request: $URL"
if [ "$MERGE" = 1 ]; then
  # merge once the checks pass (CI: .github/workflows/ci.yml); give GitHub a moment to start them
  sleep 20
  gh pr checks "$URL" --watch --fail-fast || { echo "Checks failed; the pull request is left open: $URL" >&2; exit 1; }
  gh pr merge "$URL" --merge
  echo "Merged. Render deploys main in a few minutes; the release workflow gives it the next version number."
fi
