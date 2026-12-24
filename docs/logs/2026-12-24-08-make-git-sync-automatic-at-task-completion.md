# Make Git sync automatic at task completion

2026-12-24 · [All changes](README.md)

**Prior context** — [2026-12-24-06-set-up-repeatable-git-checkpoints-and-remote-verification](2026-12-24-06-set-up-repeatable-git-checkpoints-and-remote-verification.md)

## Goal and changes

The owner requested automatic Git handling in AGENTS.md. Added a task completion procedure for Codex and Neon with explicit-path commits, remote verification and retry instructions. Updated docs/git.md, the linked prior entry and log index.

## What worked

Checked the documented invocation and retry mode against scripts/checkpoint.mjs. No background service or file watcher is required.

## What failed

The current sandbox cannot reach GitHub or write the primary Git index. Instructions alone cannot grant those permissions.

## Verification and next step

Check the script syntax, documentation links and changed paths. Use the normal checkpoint command from a writable, connected session if blocked here.

## Follow-ups

Keep the pending Habi player work separate from this documentation checkpoint.
