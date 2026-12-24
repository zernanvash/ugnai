# Prepare private learner progress migration

2026-12-19 · [All changes](README.md)

**Prior context** — [2026-12-18-34-isolate-lesson-progress](2026-12-18-34-isolate-lesson-progress.md)

## Goal and changes

Prepared [the server-only progress migration](../../apps/web/supabase/migrations/20261219085632_private_learner_progress.sql) and [rollback check](../../apps/web/supabase/tests/learner_progress.sql). Updated schema notes, handoff and workboard. No hosted operations.

## What worked

The cached CLI created the migration locally. It mirrors the local progress columns, enables row security and revokes client access. The SQL check examines privileges and exercises owner writes inside a transaction.

## What failed

The default CLI cache and profile were unavailable. A workspace cache allowed migration creation. No local PostgreSQL engine was available and the sandbox denied a PGlite download.

## Verification and next step

SQLite account isolation tests passed and the local anonymous endpoint returned 401. PostgreSQL runtime checks remain pending. Run the migration and rollback check on local Supabase, then review the hosted dry run with the owner before any deployment.

## Follow-ups

[Unit walkthrough](2026-12-19-01-beginner-learning-path-and-content-inventory.md)
