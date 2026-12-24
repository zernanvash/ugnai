# Simplify bilingual practice feedback

2026-12-21 · [All changes](README.md)

**Prior context** — [2026-12-21-05-fix-camera-preview-startup-in-practice](2026-12-21-05-fix-camera-preview-startup-in-practice.md)

## Goal and changes

Simplified Hello results in apps/web/app/components/PracticeStudio.tsx, app/styles.css and lib/motion/practiceCoach.ts. Show bilingual praise and three checks on success or one cue when needed. Keep experimental scope visible and measurements under How it was checked. Wave size alone does not trigger advice. Assessment thresholds are unchanged.

## What worked

At 320px, synthetic Chromium practice showed three checks for a wave and only an open-fingers cue for the closed hand. Retry and details worked. Browse signs returned to /dictionary and the stream was inactive.

## What failed

Startup delays interrupted the initial synthetic attempt. Repeated with controlled timing. A navigation load wait timed out once. A repeat confirmed the URL and stream state directly.

## Verification and next step

73 tests passed, Postgres skipped. TypeScript and isolated production build passed. Repeat on a physical webcam.

## Follow-ups

Keep Hello as the only practice sign pending review.
