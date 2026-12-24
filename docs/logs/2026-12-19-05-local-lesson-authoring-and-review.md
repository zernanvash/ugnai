# Local lesson authoring and review

2026-12-19 · [All changes](README.md)

**Prior context** — [2026-12-19-03-curriculum-and-exercise-engine](2026-12-19-03-curriculum-and-exercise-engine.md)

## Goal and changes

The owner requested continued local development. Added apps/web/lib/studio.mjs, app/learn/studio/page.tsx and tests/studio.test.mjs. Connected approved preview copy through app/learn/page.tsx, lib/learning.mjs, LearnClient.tsx and app/styles.css. Updated the handout, workboard and setup notes.

## What worked

The development studio stores edits and decisions separately in ignored lesson-studio.sqlite. Authors edit existing curriculum titles, introductions and three context notes. Pending and rejected proposals leave the approved preview intact. Restoring an older version creates a proposal.

## What failed

The initial test lacked a studio module. Type checks caught missing field types. The first browser restoration check selected a hidden link. Scoping the locator to the expanded revision passed.

## Verification and next step

Chromium at 320 px exercised proposal, approval, request for corrections and restoration. The isolated production server returned 404 for the studio and blocked sample lessons. Both roles are simulations. Real access control and version-specific educator validation remain pending. The combined suite passed 30 tests with one PostgreSQL skip. TypeScript and an isolated production build passed.

## Follow-ups

[Related change](2026-12-19-06-account-progress-session-protection.md) | [Implementation handout](../learning-implementation.md)
- [2026-12-20-01-authenticated-local-lesson-review · Authenticated local lesson review](2026-12-20-01-authenticated-local-lesson-review.md)
