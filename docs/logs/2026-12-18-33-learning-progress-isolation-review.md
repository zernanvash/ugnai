# Learning progress isolation review

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-32-build-camera-free-ugn-ai-learn-platform-with-beginner-lesson-qui](2026-12-18-32-build-camera-free-ugn-ai-learn-platform-with-beginner-lesson-qui.md)

## Goal and changes

Reviewed Lesson 1 and queued progress isolation on the [workboard](../../WORKBOARD.md). No runtime edits.

## What worked

All three tests passed with node --test apps/web/tests/learning.test.mjs. These cover local assembly, withdrawal, empty data and database progress isolation.

## What failed

Static review of [learning.mjs](../../apps/web/lib/learning.mjs) found that both progress reads and writes run CREATE TABLE IF NOT EXISTS via db.script, including the PostgreSQL path. An authenticated read can attempt a hosted schema change. No hosted action was run during this review.

[LearnClient](../../apps/web/app/learn/LearnClient.tsx) writes failed account saves to the shared guest key and falls back to guest reads on account fetch failure. Another guest on a shared browser could inherit progress. Fixture progress also needs separate storage. These are code findings, not observed user data exposure.

## Verification and next step

Test with a local database and simulated auth. Assert no DDL during requests, no account-to-guest leakage after failed saves, and no production progress requests for fixtures. Test sign-out, account switch, reload, dictionary round trip and retry. Keep hosted migrations subject to explicit owner approval.

## Follow-ups
- [2026-12-18-34-isolate-lesson-progress · Isolate lesson progress](2026-12-18-34-isolate-lesson-progress.md)
