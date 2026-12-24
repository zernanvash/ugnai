# Curriculum and exercise engine

2026-12-19 · [All changes](README.md)

**Prior context** — [2026-12-19-01-beginner-learning-path-and-content-inventory](2026-12-19-01-beginner-learning-path-and-content-inventory.md)

## Goal and changes

The owner requested a handout and implementation of the curriculum and exercise engine. The [handout](../learning-implementation.md) records the proposed content and next milestones. Updated apps/web/lib/learning.mjs, db/demo.sql, app/learn/LearnClient.tsx, app/styles.css, tests/learning.test.mjs, tests/dictionary.test.mjs, the workboard, setup, plan and knowledge index.

## What worked

Eight units contain 17 lessons and 51 distinct vocabulary items. New units support translation in both directions alongside definitions. Flashcards never save a score. Unit completion uses local lesson counts while the daily goal spans units.

## What failed

The initial catalog test found one unit. Larger fixtures also exposed a [dictionary pagination bug](2026-12-19-04-dictionary-lesson-links-beyond-page-one.md). The first browser script interacted with a previous page during navigation. Waiting for the target heading resolved that race.

## Verification and next step

npm test passed 27 with PostgreSQL skipped. npm run check and an isolated npm run build passed. npm run learn:inventory returned zero fixture-free lessons. Chromium at 320 px passed the original unit, keyboard card reveal, translation choices, incorrect answer retry, progress reload and dictionary return without account requests. Review the curriculum with Deaf educators before publication.

## Follow-ups

[Dictionary link fix](2026-12-19-04-dictionary-lesson-links-beyond-page-one.md)
- [2026-12-19-05-local-lesson-authoring-and-review · Local lesson authoring and review](2026-12-19-05-local-lesson-authoring-and-review.md)
