# Private sign dictionary and assessment pilot

2026-12-21 · [All changes](README.md)

**Prior context** — [2026-12-21-03-refine-habi-framing-contact-handshape-rest-and-review-workflow](2026-12-21-03-refine-habi-framing-contact-handshape-rest-and-review-workflow.md)

## Goal and changes

Owner approved parallel private dictionary integration and initial movement assessment. The [assignment](../neon-private-dictionary.md) was completed locally after the CLI failed to authenticate. Changes under apps/web include app/dictionary/page.tsx, app/lab/dictionary, app/components/HabiPlayer.tsx and PracticeStudio.tsx, lib/motion/measureHand.ts and practiceCoach.ts, tests/measure-hand.test.mjs and practice-coach.test.mjs. Updated the knowledge index, workboard and handoff.

## What worked

Development-only search lists 131 source entries separately. Twenty exact label matches reference 15 concepts. Only these get existing bilingual labels. Category translations are provisional UI text. The player loads one server-selected repaired demonstration. Hello links to the separate existing pilot.

Hello, thanks, one, two and three each have two archive references with a usable hand segment. Compare pre-rig wrist spans in shoulder widths and median PIP angles for reference inspection. Only the existing Hello pilot can show a local, optional wrist-span comparison after a clear attempt. Never infer a grade or linguistic accuracy. Landmark arrays are discarded after assessment.

## What failed

The Neon CLI could not access its credentials. The failed invocation was stopped. The initial browser back test timed out, so the detail return now uses a standard link. Whole-clip coverage missed short active sequences surrounded by rest. Reference measurements use the longest uninterrupted reliable segment of at least eight observations. The learner coach retains its stricter coverage gate and rejects unusable geometry, invalid timing, nonfinite confidence and sustained gaps.

## Verification and next step

npm test passed 73 with PostgreSQL skipped. TypeScript and isolated production build passed. Production checks returned 404 for private browse and detail, 403 for the gallery API, 200 for public dictionary without private labels. Chromium at 320px checked Kumusta search, both variants listed, one Habi playback initialization, reference measurements, restored search and number filtering. No physical webcam or human accuracy study. No hosted changes.

## Follow-ups

Review mappings, variants, rights and coaching criteria with qualified Deaf FSL educators before widening the pilot. Validate measurements with real signers and test live on a physical device.
- [2026-12-21-05-fix-camera-preview-startup-in-practice · Fix camera preview startup in practice](2026-12-21-05-fix-camera-preview-startup-in-practice.md)
- [2026-12-21-07-benchmark-five-sign-reference-matching-offline · Benchmark five sign reference matching offline](2026-12-21-07-benchmark-five-sign-reference-matching-offline.md)
