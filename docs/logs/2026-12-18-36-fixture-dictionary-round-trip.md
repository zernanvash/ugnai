# Fixture dictionary round trip

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-34-isolate-lesson-progress](2026-12-18-34-isolate-lesson-progress.md)

## Goal and changes

Shared the [preview database](../../apps/web/lib/preview.mjs) across the lesson and dictionary pages, dictionary and EntryDetail clients, concept list and detail APIs, and demonstration playback. Preview selection requires development mode and the explicit query flag.

## What worked

The preview now resolves the selected greeting independently of hosted data. Back to Lesson retains the preview flag.

## What failed

The original route lost the preview query and could read a different dictionary. The first isolated database setup probe had shell quoting issues and was rerun using local SQLite.

## Verification and next step

Playwright opened Thank you from the second step, checked the entry heading, returned to step two and finished the quiz. No hosted content was used.

## Follow-ups
- [2026-12-19-04-dictionary-lesson-links-beyond-page-one · Dictionary lesson links beyond page one](2026-12-19-04-dictionary-lesson-links-beyond-page-one.md)
