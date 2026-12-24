# WSL transfer

2026-12-16 · [All changes](README.md)

**Prior context** — [2026-12-16-09-repair-npm-optional-dependencies](2026-12-16-09-repair-npm-optional-dependencies.md)

## Goal and changes

Use [the transfer script](../../scripts/copy-to-wsl.sh) to preserve Git history
and the uncommitted app in ~/Code/UGNAI. Stop the Windows server first.

## What worked

The Git Bash fixture preserved a dummy environment file and untracked source,
excluded node_modules and rejected an existing destination.

## What failed

Wsl/E_ACCESSDENIED prevented the sandbox from starting WSL. The fixture
caught malformed tar arguments, fixed by using a Bash array.

## Verification and next step

Run the script under WSL, verify git status, Linux npm install and tests,
then open the Linux directory in the editor. Keep the Windows backup.

## Follow-ups
