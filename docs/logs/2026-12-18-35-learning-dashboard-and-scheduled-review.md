# Learning dashboard and scheduled review

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-34-isolate-lesson-progress](2026-12-18-34-isolate-lesson-progress.md)

## Goal and changes

Added [practice scheduling](../../apps/web/lib/practice.mjs), [local storage schema](../../apps/web/db/003_learning.sql), [learning persistence](../../apps/web/lib/learning.mjs), [dashboard](../../apps/web/app/learn/LearnClient.tsx), [styles](../../apps/web/app/styles.css) and [tests](../../apps/web/tests/learning.test.mjs). Updated workboard and handoff.

## What worked

One round per Manila day counts toward the streak. Misses are due now. Successful due reviews progress through 1, 3, 7 and 14 days. Early repeats do not accelerate the schedule. Partial reviews leave the best full quiz score intact.

## What failed

The account button overflowed 320 px. Wrapped the header and restored the current navigation label. A keyboard probe initially focused a nested span. Targeting the actual button verified Enter activation.

## Verification and next step

Local setup passed twice on isolated SQLite. Browser checks passed at 320 and 1440 px including wrong answer, retry, reload and simulated next-day due review. Type check and isolated production build passed. 22 tests passed and one PostgreSQL integration test skipped. Only Lesson 1 has preview content.

## Follow-ups
- [2026-12-19-01-beginner-learning-path-and-content-inventory · Beginner learning path and content inventory](2026-12-19-01-beginner-learning-path-and-content-inventory.md)
- [2026-12-19-07-course-dashboard-and-daily-practice · Course dashboard and daily practice](2026-12-19-07-course-dashboard-and-daily-practice.md)
