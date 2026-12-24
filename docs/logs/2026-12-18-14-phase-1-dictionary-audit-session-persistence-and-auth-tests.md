# Phase 1 dictionary audit, session persistence, and auth tests

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-11-neon-development-workboard](2026-12-18-11-neon-development-workboard.md) · [2026-12-16-05-auth](2026-12-16-05-auth.md)

## Goal and changes

Complete Workboard Task 3: audit all Phase 1 acceptance checks from [docs/development-plan.md](../development-plan.md) against `apps/web`, close remaining authentication/session persistence and input-key gaps, and verify bilingual search, concept separation, filters, playback fallback, keyboard/mobile flows, anonymous denial, and cross-user isolation.

Affected files:

- [apps/web/app/api/account/route.ts](../../apps/web/app/api/account/route.ts) — Added `HttpOnly; SameSite=Lax; Path=/` session cookie (`ugnai_access_token`) on sign-in and cookie clearing (`Max-Age=0`) on sign-out while preserving backward-compatible `Authorization: Bearer` handling.
- [apps/web/app/api/me/route.ts](../../apps/web/app/api/me/route.ts) — Resolved authenticated identity from either `Authorization: Bearer` header or `ugnai_access_token` HttpOnly cookie; kept strict 401 anonymous denial and 400 rejection of `role`/`id`/invalid `display_name`.
- [apps/web/app/account.tsx](../../apps/web/app/account.tsx) — Restored active cookie sessions on dialog open via `GET /api/me`, added explicit `key` and `autoComplete` attributes to eliminate React controlled/uncontrolled input warnings on sign-in/sign-out, and ensured sign-out revokes both token and cookie.
- [apps/web/tests/profile.test.mjs](../../apps/web/tests/profile.test.mjs) — Expanded tests to cover anonymous 401 denial, `profile_id` escalation rejection, cross-user isolation, HttpOnly cookie issuance on login, cookie-only `PATCH /api/me`, and cookie clearing on logout.

## What worked

- `npm.cmd run check` (`tsc --noEmit`): passed (`exit 0`).
- `npm.cmd test`: 4 passed, 1 skipped (`tests/postgres.test.mjs` skipped because `TEST_DATABASE_URL` is not configured in this local shell), 0 failed.
- 24-point headless Chromium CDP QA against `http://127.0.0.1:3001`: **24/24 passed** with **0 React console errors** across 375px, 768px, 1280px, 1440px, 200% zoom, reduced motion, bilingual disambiguation (`Light` -> `Liwanag` / `Magaan`), clip switching, empty/error/missing-media states, and Account flows.

## What failed

No failures observed. Hosted Supabase migrations and production writes were intentionally untouched per workboard restrictions.

## Verification and next step

- Verified all Phase 1 dictionary and account checks locally.
- Next: Workboard Task 4 — local contribution workflow domain logic, governance & fidelity/linguistic review separation, withdrawal cascade, and automated SQLite tests.

## Follow-ups
- [2026-12-18-15-local-contribution-workflow-and-dual-review-governance · Local contribution workflow and dual-review governance](2026-12-18-15-local-contribution-workflow-and-dual-review-governance.md)
- [2026-12-18-31-prioritize-camera-free-learning · Prioritize camera-free learning](2026-12-18-31-prioritize-camera-free-learning.md)
