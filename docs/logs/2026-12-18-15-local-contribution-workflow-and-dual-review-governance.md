# Local contribution workflow and dual-review governance

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-11-neon-development-workboard](2026-12-18-11-neon-development-workboard.md) · [2026-12-18-14-phase-1-dictionary-audit-session-persistence-and-auth-tests](2026-12-18-14-phase-1-dictionary-audit-session-persistence-and-auth-tests.md)

## Goal and changes

Complete Workboard Task 4: implement local contribution, consent, private preview, revision history, and dual-review governance (rendition fidelity vs. expert linguistic validation) following [docs/governance.md](../governance.md) and [docs/avatars.md](../avatars.md) on local fixtures without touching hosted Supabase.

Affected files:

- [apps/web/db/002_contributions.sql](../../apps/web/db/002_contributions.sql) — Local schema extension adding `renditions` (linking `demo_versions`, `presenter_id`, `rig_version`, `source_media_id`, `rendition_media_id`, and `fidelity_status`) and `fidelity_reviews` (kept strictly separate from linguistic `reviews`).
- [apps/web/lib/contributions.mjs](../../apps/web/lib/contributions.mjs) — Domain operations for direct entry creation (`createEntry`), multiple regional demonstrations (`addDemonstration`), non-destructive edit proposals (`proposeConceptEdit`, `proposeDemoEdit`), restricted private source-to-animation preview (`getPrivatePreview`), technical fidelity review (`recordFidelityReview`), expert-only linguistic validation (`recordLinguisticReview`), strict public rendition playback gate (`resolvePublicRenditionPlayback` — zero raw source fallback), purpose-scoped consent withdrawal (`withdrawPermission`), and revision history (`getRevisionHistory`).
- [apps/web/tests/contributions.test.mjs](../../apps/web/tests/contributions.test.mjs) — Isolated in-memory SQLite test suite verifying anonymous denial, direct creation (no voting/request queue), multiple regional demonstrations, separate permissions (publication never grants training), private preview authorization, fidelity vs. linguistic separation, zero raw source fallback, expert-only `Expert Validated` enforcement, preservation of last verified revision during edits, and dependent playback revocation on withdrawal.

## What worked

- `npm.cmd run check` (`tsc --noEmit`): passed (`exit 0`).
- `npm.cmd test`: **7 passed, 1 skipped** (`tests/postgres.test.mjs` skipped without `TEST_DATABASE_URL`), **0 failed** (`exit 0`).
- `npm.cmd run build` (`next build --webpack`): compiled and built all routes (`/` and `/lab/private-playback` cleanly separated, `exit 0`).

## What failed

No failures observed. Hosted Supabase migrations remain untouched pending explicit owner approval.

## Verification and next step

- Verified all 4 Workboard queue tasks locally with zero regressions.
- Proposed next owner-gated decisions: review `apps/web/db/002_contributions.sql` before any hosted Supabase migration, confirm `Final_SchoolBoy.blend` asset rights, and schedule private Deaf FSL comprehension & fidelity review using `schoolboy_thank_you.mp4`, `schoolboy_hello.mp4`, `facial_expression_sheet.png`, and `/lab/private-playback`.

## Follow-ups
