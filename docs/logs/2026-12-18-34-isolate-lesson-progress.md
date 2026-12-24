# Isolate lesson progress

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-33-learning-progress-isolation-review](2026-12-18-33-learning-progress-isolation-review.md)

## Goal and changes

Moved schema setup out of [learning.mjs](../../apps/web/lib/learning.mjs) into [local setup](../../apps/web/scripts/setup.mjs). Updated [LearnClient](../../apps/web/app/learn/LearnClient.tsx), [page](../../apps/web/app/learn/page.tsx) and [tests](../../apps/web/tests/learning.test.mjs).

## What worked

Preview and guest storage have separate per-lesson keys. Requests are serialized for account saves. Failed account saves stay in memory. A failed load shows an unsaved session.

## What failed

The new no-DDL assertion failed against the old implementation. The previous shared browser key may contain account data and is left untouched and unread.

## Verification and next step

Regression passed. Playwright mocked successful account load, failed PUT, anonymous and unavailable loads. Guest data stayed separate and preview made zero progress API calls. No hosted changes or real account tests.

## Follow-ups
- [2026-12-18-35-learning-dashboard-and-scheduled-review · Learning dashboard and scheduled review](2026-12-18-35-learning-dashboard-and-scheduled-review.md)
- [2026-12-18-36-fixture-dictionary-round-trip · Fixture dictionary round trip](2026-12-18-36-fixture-dictionary-round-trip.md)
- [2026-12-19-02-prepare-private-learner-progress-migration · Prepare private learner progress migration](2026-12-19-02-prepare-private-learner-progress-migration.md)
- [2026-12-19-06-account-progress-session-protection · Account progress session protection](2026-12-19-06-account-progress-session-protection.md)
