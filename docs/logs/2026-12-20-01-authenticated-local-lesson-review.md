# Authenticated local lesson review

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-19-05-local-lesson-authoring-and-review](2026-12-19-05-local-lesson-authoring-and-review.md)

## Goal and changes

The owner asked to continue the learning platform. Implemented the local account review milestone from the [handout](../learning-implementation.md). Added shared identity verification in apps/web/lib/account-identity.mjs, local startup in scripts/dev-sqlite.mjs and package.json. Updated scripts/setup.mjs, lib/studio.mjs, tests/studio.test.mjs, app/learn and app/api/learn. Updated the knowledge index, workboard, schema and [setup instructions](../handoff.md#account-studio).

## What worked

An independent expert can decide the latest submitted revision. The account studio checks current roles and displayed vocabulary under a SQLite write transaction. Revocation and vocabulary changes withhold the approved copy. The learner page and lesson API agreed. Simulation records stayed separate.

## What failed

The initial test reproduced an unauthorized write. The isolated browser harness initially had a missing statement terminator. A mixed sample and unreviewed lesson correctly blocked editing but exposed a navigation loop. A lesson picker now lets reviewers move to an eligible lesson.

## Verification and next step

npm test passed 31 with the PostgreSQL integration skipped. TypeScript and the isolated production build passed. Chromium at 320 px exercised anonymous access, a separate writer and reviewer using a mock identity service, publication to the local lesson and API, and fixture separation. Repeated the simulated studio walkthrough. dev:sqlite started with an unusable PostgreSQL URL in the parent process. No hosted database changes. Verify real identities, expert governance and PostgreSQL separately.

## Follow-ups

[Account progress protections](2026-12-19-06-account-progress-session-protection.md)
