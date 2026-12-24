# Frontend design system and avatar-ready dictionary UI

2026-12-17 · [All changes](README.md)

**Prior context** — [2026-12-16-06-frontend](2026-12-16-06-frontend.md)

## Goal and changes

Align the UGN.AI dictionary web interface with [DESIGN.md](../../DESIGN.md), [avatars.md](../avatars.md), and [avatar-rig.md](../avatar-rig.md) while respecting backend ownership boundaries (`apps/web/app/api/*`, `apps/web/app/account.tsx`, `apps/web/lib/*`, `apps/web/db/*`, and environment files untouched).

Affected files:

- [apps/web/app/styles.css](../../apps/web/app/styles.css) — Rebuilt the CSS custom-property token system to match the quiet reference-library palette (`#F7F8F3` canvas, `#FFFFFF` surface, `#163C34` ink, `#526B63` secondary text, `#006B54` action, `#E0F4E9` selection, `#D9E1DA` divider, `#B45309` high-contrast focus ring), Georgia display headings + Segoe UI body typography, 4px spacing scale, custom accessible select styling, skeleton loading placeholders, unobstructed dark signing stage (`#132622`), refined account dialog styling, and `prefers-reduced-motion` support.
- [apps/web/app/components/ReviewBadge.tsx](../../apps/web/app/components/ReviewBadge.tsx) — Extracted reusable high-contrast linguistic review status badge pairing distinct icons with exact API status labels.
- [apps/web/app/components/SignPlayer.tsx](../../apps/web/app/components/SignPlayer.tsx) — Built an avatar-ready, unobstructed sign video player preserving full upper-body framing (`object-fit: contain`), region + context demonstration switching (stopping the prior clip on switch), keyboard-accessible playback toolbar outside the video frame (Play/Pause, Replay, `-1 frame` / `+1 frame` stepping, Loop toggle, and `0.5× / 0.75× / 1× / 1.25×` speed controls), error recovery, and structured clip metadata.
- [apps/web/app/components/EntryDetail.tsx](../../apps/web/app/components/EntryDetail.tsx) — Extracted entry detail panel with mobile `All results` navigation, heading focus management, skeleton loading state, 404/error recovery, bilingual heading (`lang="fil"`), and `SignPlayer`.
- [apps/web/app/dictionary.tsx](../../apps/web/app/dictionary.tsx) — Added skip-to-search link, refined responsive header and primary nav, removable active filter chips, initial loading skeletons, focus restoration when closing the Account dialog, and preserved debounced bilingual search with stale-request cancellation.
- [docs/frontend-design-system.md](../frontend-design-system.md) — Documented design tokens, component patterns, and future avatar/contribution/onboarding concepts (kept out of the live UI per `DESIGN.md`).

## What worked

- All 24 automated headless Chromium CDP checks passed across 375px, 768px, 1280px, 1440px, and 200% zoom (`720px` CSS width at 2× DPR) with zero horizontal overflow.
- Visual inspection of desktop, tablet, mobile, empty-DB, and account-dialog screenshots caught and guided fixes for playback toolbar wrapping on desktop/mobile, mobile `Dictionary` nav label visibility at 375px, and `<select>` chevron spacing.
- `tsc --noEmit`, `node --test tests/*.test.mjs`, and `next build --webpack` all exited with status 0.

## What failed

- The first automated browser pass had timing-dependent failures before Next.js finished initial dev compilation; switching from fixed sleeps to DOM-readiness polling resolved them cleanly.
- Automated testing of the Account dialog (`apps/web/app/account.tsx`, owned by Codex) surfaced a React console warning (`uncontrolled input to controlled` and back) when toggling between signed-out email input and signed-in display-name input because the two `<input>` elements share a slot without distinct `key` props. Left `account.tsx` unmodified per ownership boundaries and recorded this for Codex.
- PostgreSQL integration test (`tests/postgres.test.mjs`) was skipped as expected because `TEST_DATABASE_URL` is not configured in this local shell.

## Verification and next step

- `npm.cmd run check` (`tsc --noEmit`): passed (`exit 0`).
- `npm.cmd test` (`node --test tests/*.test.mjs`): 4 passed, 1 skipped (`postgres.test.mjs`), 0 failed (`exit 0`).
- `npm.cmd run build` (`next build --webpack`): compiled and built all routes cleanly (`exit 0`).
- Automated headless Chromium CDP suite against `http://127.0.0.1:3001` with intercepted API fixtures and mocks: 24/24 passed (1440px, 1280px, 768px, 375px list & detail, 200% zoom, reduced motion, `Hello`/`Kumusta` clip switching & status update, `0.5×` speed, `Light` disambiguation of `Liwanag` vs `Magaan`, unmatched search, empty DB, failed API, missing media, long Filipino phrase wrapping, mobile focus management & touch targets, and Account sign-in/profile/sign-out/focus-return flows).
- Next steps for backend/community: add a reliable data-source/sample flag to conditionally display the prototype sample banner, add `key` props to inputs in `apps/web/app/account.tsx`, and validate terminology, playback speed defaults, and framing with Deaf FSL signers and educators.

## Follow-ups
- [2026-12-18-03-presenter-player-concept-mockups-for-habi-and-aya · Presenter player concept mockups for Habi and Aya](2026-12-18-03-presenter-player-concept-mockups-for-habi-and-aya.md)
- [2026-12-18-32-build-camera-free-ugn-ai-learn-platform-with-beginner-lesson-qui · Build camera-free UGN.AI Learn platform with beginner lesson, quiz, progress, and review](2026-12-18-32-build-camera-free-ugn-ai-learn-platform-with-beginner-lesson-qui.md)
