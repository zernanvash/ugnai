# Beginner learning path and content inventory

2026-12-19 · [All changes](README.md)

**Prior context** — [2026-12-18-35-learning-dashboard-and-scheduled-review](2026-12-18-35-learning-dashboard-and-scheduled-review.md)

## Goal and changes

The owner asked to continue the learning platform while tracking is paused. Expanded the proposed beginner unit across apps/web/lib/learning.mjs, lib/practice.mjs, app/learn, app/api/learn, app/dictionary.tsx, app/styles.css and db/demo.sql. Added scripts/learning-inventory.mjs, its package command and dictionary and learning tests. Updated the knowledge index, development plan, handoff and workboard.

## What worked

Three separate quizzes cover nine concepts. One daily goal and streak span all three. The unit map reports due reviews per lesson. The latest review of the displayed revision must come from an expert for live vocabulary. Simulated clips stay in development.

## What failed

The initial lesson tests exposed missing multi-lesson support. Early TypeScript checks caught mismatched progress types. Both passed after updates. The sample inventory has zero eligible public lessons. It cannot establish hosted readiness.

## Verification and next step

npm test passed 26 with one PostgreSQL skip. npm run check and an isolated production build passed. Chromium completed all nine questions at 320 px without horizontal overflow, returned from Friend to concept two, retained unit completion on reload and opened review with Enter at desktop width. No preview account requests occurred. Unknown lessons returned 404 and anonymous progress returned 401. Run npm run learn:inventory and arrange content review with Deaf educators.

## Follow-ups

[Private progress migration](2026-12-19-02-prepare-private-learner-progress-migration.md)
- [2026-12-19-03-curriculum-and-exercise-engine · Curriculum and exercise engine](2026-12-19-03-curriculum-and-exercise-engine.md)
