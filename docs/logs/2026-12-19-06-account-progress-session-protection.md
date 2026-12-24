# Account progress session protection

2026-12-19 · [All changes](README.md)

**Prior context** — [2026-12-18-34-isolate-lesson-progress](2026-12-18-34-isolate-lesson-progress.md)

## Goal and changes

Protect learners from stale tab writes and account switches. Updated apps/web/app/api/learn/progress/route.ts, lib/learning.mjs, app/learn/LearnClient.tsx, tests/progress-session.test.mjs and the schema notes.

## What worked

GET and successful PUT return a tag scoped to the authenticated learner, lesson and last save. PUT requires that version. Conditional writes prevent two tabs from winning the same update. The client offers reload when a save conflicts.

## What failed

The initial route returned no version. PostgreSQL was unavailable and no hosted operations ran.

## Verification and next step

Temporary SQLite and mocked identity tests covered a switched cookie, a missing tag, parallel writes and reloading the latest progress. Verify two real accounts on a disposable PostgreSQL installation before release. The combined suite passed 30 tests with one PostgreSQL skip. TypeScript and an isolated production build passed.

## Follow-ups

[Related change](2026-12-19-07-course-dashboard-and-daily-practice.md) | [Implementation handout](../learning-implementation.md)
