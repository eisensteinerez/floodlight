# Change notes

One file per pull request, read by `tools/release.py` when the merge becomes a version (see "Versions and going back"
in the README). Name it after the change, e.g. `changes/stale-copy.md`:

```
PR: 98
The site now always opens on the newest version. When an update lands while it is open, a small "New version ready"
notice offers a Refresh.
```

Two to four lines, about what people see, in plain words. Screenshots go in `docs/releases/next/` with `before` or
`after` in the file name. The release turns the notes into the CHANGELOG.md entry and removes them.
