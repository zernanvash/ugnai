# Repair npm optional dependencies

2026-12-16 · [All changes](README.md)

**Prior context** — [2026-12-16-02-prototype](2026-12-16-02-prototype.md)

## Goal and changes

Both avatar dependency installs failed at npm deduplication of @next/swc-darwin-arm64.
The original offline [lockfile](../../apps/web/package-lock.json) had 30 optional
placeholders without versions.

## What worked

Restored seven compiler packages from npm registry metadata and removed 23
empty optional Sharp entries. Kept every pinned package and parent dependency
declaration. No application dependencies were removed.

## What failed

An isolated lock-only install reproduced Invalid Version before repair.
After repair the four runtime packages reached ENOTCACHED for immediate.
Registry access from the sandbox returned EACCES.

## Verification and next step

Isolated @types/three lock resolution passed. No versionless package entries
remain. Type checking passed and four tests passed with PostgreSQL skipped.
Run the requested installs online to download artifacts and complete optional
platform metadata. Verify with npm ls and npm run check.

## Follow-ups
- [2026-12-16-10-wsl-transfer · WSL transfer](2026-12-16-10-wsl-transfer.md)
- [2026-12-17-01-blender-bridge-and-neutral-rig-test · Blender bridge and neutral rig test](2026-12-17-01-blender-bridge-and-neutral-rig-test.md)
