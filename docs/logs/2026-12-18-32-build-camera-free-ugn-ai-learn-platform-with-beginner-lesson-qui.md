# Build camera-free UGN.AI Learn platform with beginner lesson, quiz, progress, and review

- **ID**: `2026-12-18-32-build-camera-free-ugn-ai-learn-platform-with-beginner-lesson-qui`
- **From**: [2026-12-17-05-frontend-design-system-and-avatar-ready-dictionary-ui](2026-12-17-05-frontend-design-system-and-avatar-ready-dictionary-ui.md)
- **Date**: 2026-12-18
- **Status**: Complete

## Goal

Shift UGN.AI development to the camera-free learning platform per `WORKBOARD.md` and `docs/development-plan.md#current-priority`, pausing all avatar, tracking, and AI recognition work while keeping existing `/lab/*` routes and dictionary functionality completely intact.

## Changes

- **Learning Schema & Domain Module**:
  - `apps/web/db/003_learning.sql`: Added `learner_progress` table (SQLite & PostgreSQL compatible, scoped strictly by `learner_id` + `lesson_id`, with idempotent `completions_count` capped at `1` so retries/reviews never double-count completion).
  - `apps/web/lib/learning.mjs`:
    - `buildBeginnerLesson(db)` assembles Beginner Lesson 1 (**Everyday Greetings · Mga Pagbati**) from existing dictionary concepts (`hello`, `thanks`, `morning`).
    - Enforces strict teaching eligibility (`isClipEligibleForTeaching`): only `Expert Validated` demonstrations with active non-withdrawn `record`/`store`/`publish` permissions are used in scored `sign-to-meaning` questions. Unreviewed (`Community Submitted`, `Under Review`) or withdrawn clips are excluded.
    - Concepts without validated clips gracefully run as clearly labeled `vocabulary-recall` (text-only) checks, avoiding ambiguous shared-label distractors (`Light`).
    - Clearly flags `fixtureMode: true` when `demo.sql` fixtures are present, and returns an honest `available: false` state on empty databases.
    - `getLearnerProgress` & `saveLearnerProgress` persist step/phase/explored/missed items and enforce idempotent completion + strict per-account isolation.
- **Learning API Routes**:
  - `apps/web/app/api/learn/route.ts`: `GET /api/learn` serving the live assembled beginner lesson (`Cache-Control: no-store`).
  - `apps/web/app/api/learn/progress/route.ts`: `GET` & `PUT /api/learn/progress` authenticating via the existing `ugnai_access_token` cookie / Bearer token pattern (`401` anonymous, `400` on invalid or spoofed `learnerId` payloads, `Cache-Control: no-store`).
- **Camera-Free Learn UI & Dictionary Integration**:
  - `apps/web/app/learn/page.tsx` & `apps/web/app/learn/LearnClient.tsx`:
    - Complete flow: **Lesson Overview** (`Start` / `Continue` / `Review missed items` / `Review lesson`) → **Explore** (3 concepts with English & Filipino `lang="fil"`, usage context, eligible replayable `SignPlayer`, and **Open in Dictionary** deep link) → **Interactive Quiz** (`Sign-to-Meaning` vs `Vocabulary Recall` badges, accessible radio options, immediate contextual feedback) → **Summary & Retry Missed Items** → **Personalized Review**.
    - Transparent storage notice (Guest `localStorage` vs. Signed-in account sync) and automatic reload on account sign-in/sign-out/switch.
    - Honest unavailable state on empty production DBs, plus a dev-only (`NODE_ENV !== 'production'`) `?fixture=1` preview link so local testing works even when `.env.local` points at an empty hosted DB.
    - Zero camera permissions, zero MediaPipe imports, zero Three.js downloads on `/learn`.
  - `apps/web/app/dictionary.tsx`: Added **Learn** primary navigation link alongside **Dictionary**, plus `?entry=<id>&from=learn` support so learners visiting the Dictionary from a lesson keep their place and get a **← Back to Lesson** return link.
  - `apps/web/app/styles.css`: Styled all Learn panels, step tabs, 44×44px+ buttons, quiz options, accessible feedback banners, and 320px responsive layout following `DESIGN.md` tokens (`#F7F8F3`, `#FFFFFF`, `#163C34`, `#006B54`, `#E0F4E9`, Georgia headings, `3px` high-contrast focus ring).
- **Automated Tests**:
  - `apps/web/tests/learning.test.mjs`: Verifies 3-concept assembly, exclusion of unreviewed clips, unambiguous distractors, permission-withdrawal downgrade, empty-DB unavailable state, reload persistence, idempotent completion (no double-counting on retry), account isolation, and `401` anonymous rejection on `/api/learn/progress`.

## Content Gaps Documented

- Hosted Supabase dictionary currently has `0` published concepts (`available: false` shown honestly on `/learn`).
- In local `demo.sql` fixtures, only `hello` has a simulated `Expert Validated` clip (`clip-a`); `thanks` and `morning` have no validated demonstrations yet and run as text-only vocabulary recall checks. Real Deaf-community-validated FSL recordings and educator review are required before public launch.

## Verification

- `npm.cmd run check` (`tsc --noEmit`): passed (`exit 0`).
- `npm.cmd test`: **21/21 passed**, 0 failed (1 skipped: `postgres.test.mjs`).
- `npm.cmd run build` (`next build --webpack`): passed (`exit 0`).
- Live HTTP smoke check on `127.0.0.1:3001`: `/learn` (`200`, honest empty state, zero MediaPipe/camera), `/learn?fixture=1` (`200`, full fixture lesson + Development fixture banner, zero MediaPipe), `/api/learn/progress` (`401` anonymous), `/` (`200`, Learn nav link present).
- [2026-12-18-33-learning-progress-isolation-review · Learning progress isolation review](2026-12-18-33-learning-progress-isolation-review.md)
