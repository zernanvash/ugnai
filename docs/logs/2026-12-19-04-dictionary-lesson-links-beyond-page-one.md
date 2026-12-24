# Dictionary lesson links beyond page one

2026-12-19 · [All changes](README.md)

**Prior context** — [2026-12-18-36-fixture-dictionary-round-trip](2026-12-18-36-fixture-dictionary-round-trip.md)

## Goal and changes

In apps/web/app/dictionary.tsx preserve the selected ID when the search page does not contain it. EntryDetail already fetches individual concepts independently.

## What worked

The Surname heading loaded from Names and Spelling at 320 px. Back to Lesson restored concept two without an account request.

## What failed

The initial Chromium walkthrough timed out on Surname. The dictionary replaced off-page selections with a first-page fallback.

## Verification and next step

Repeated the browser exercise successfully. Type check and isolated production build passed. Keep the Surname round trip in future smoke checks.

## Follow-ups

[Curriculum](2026-12-19-03-curriculum-and-exercise-engine.md)
