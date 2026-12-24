# Set up repeatable Git checkpoints and remote verification

2026-12-24 · [All changes](README.md)

**Prior context** — New topic

## Goal and changes

The owner requested regular Git checkpoints and remote synchronization. Added [the workflow](../git.md), scripts/checkpoint.mjs and instructions in AGENTS.md. Updated .gitignore, docs/README.md and this log index. The initial groups cover repository setup, web and CI, tooling, and documentation.

## What worked

An isolated clone based on 4919002 committed the project and synced to a disposable local bare repository. The test copy substituted the local remote for the GitHub URL. Git tracked all 368 intended files. Raw working models, scratch Blender files, secrets, local databases, private archives and generated research outputs remain excluded.

## What failed

This session could not write the original .git/index.lock or reach GitHub over HTTPS. The isolated test does not establish remote GitHub sync. No force pushes or resets were performed.

## Verification and next step

The original checkout requires the one-time initial command in docs/git.md from a terminal with Git write access and GitHub connectivity. Verify the resulting branch hash. The isolated backup is a separate history with the same files.

## Follow-ups

Use focused explicit-file checkpoints with tests and log entries for future work. A failed network push can be retried without recreating a commit.
- [2026-12-24-08-make-git-sync-automatic-at-task-completion · Make Git sync automatic at task completion](2026-12-24-08-make-git-sync-automatic-at-task-completion.md)
