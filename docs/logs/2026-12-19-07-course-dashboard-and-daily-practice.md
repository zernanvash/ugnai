# Course dashboard and daily practice

2026-12-19 · [All changes](README.md)

**Prior context** — [2026-12-18-35-learning-dashboard-and-scheduled-review](2026-12-18-35-learning-dashboard-and-scheduled-review.md)

## Goal and changes

Extend daily practice across units. Updated apps/web/lib/practice.mjs, app/learn/LearnClient.tsx, app/styles.css and tests/learning.test.mjs. Linked the local handoff and workboard.

## What worked

The course overview counts unique eligible completions, excludes withheld content and recommends the oldest due lesson before unfinished work. Personal XP is derived from completed lessons at ten each. It has no competitive or certification use.

## What failed

The initial test lacked a course summary export. No further failures in the milestone walkthrough.

## Verification and next step

Chromium completed three lessons at 320 px, reloaded, opened milestones showing 30 XP and advanced the clock one day. Nine words were due and the recommended link led to the first lesson. Verify point values and copy with learners. The combined suite passed 30 tests with one PostgreSQL skip. TypeScript and an isolated production build passed.

## Follow-ups

[Related change](2026-12-19-05-local-lesson-authoring-and-review.md) | [Implementation handout](../learning-implementation.md)
