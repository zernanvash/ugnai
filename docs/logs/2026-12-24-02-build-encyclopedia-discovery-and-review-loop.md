# Build encyclopedia discovery and review loop

2026-12-24 · [All changes](README.md)

**Prior context** — [2026-12-24-01-assign-interactive-encyclopedia-sprint-to-neon](2026-12-24-01-assign-interactive-encyclopedia-sprint-to-neon.md)

## Goal and changes

Implemented the complete camera-free Interactive FSL Encyclopedia loop (`Explore -> Discover -> Watch -> Save -> Play -> Review`) following [DESIGN.md](../../DESIGN.md) and [docs/neon-interactive-encyclopedia.md](../neon-interactive-encyclopedia.md), while preserving Habi, frozen V3 recognition, Hello camera practice, original datasets, and private lab restrictions.

### Baseline inventory recorded (local SQLite `demo.sql`)
- **Total concepts:** `53` across `17` categories (no duplicate entries per demonstration).
- **Neighborhood place counts:** Plasa `9`, Bahay `12`, Palengke `5`, Tindahan `11` (includes ambiguous `Light / Liwanag` & `Light / Magaan`), Paaralan `12`, Bakuran `6` (`0` animal signs—honestly noted as pending verified FSL examples).
- **Identify-the-sign eligible clips:** `1` simulated fixture clip (`clip-a` on `hello`, `Expert Validated` with active `record`, `store`, `publish` permissions); `52` concepts run as text-only vocabulary recall.

### Code changes
- **Encyclopedia store & activity engine:** Added `apps/web/lib/encyclopedia.mjs` and `apps/web/lib/encyclopedia.d.mts` — device-local `My words` state (`ugnai_my_words_v1:<scope>`) isolating guest and signed-in accounts, deduplicating recents, handling blocked storage and deleted concepts, distinguishing `Viewed` / `Saved` / `Recalled` / `Due for review`, enforcing idempotent round completions, preventing ambiguous label collisions (`Light`/`Light`), rejecting `< 2`-word pools without inventing content, and rechecking strict `Expert Validated` + 3-permission eligibility for Identify-the-sign.
- **Database helpers & navigation:** Extended `apps/web/lib/dictionary.mjs` (`placeCounts`, `adjacentInFilteredSet`, `listConceptsWithEligibleClips`) and `apps/web/app/navigation.ts` (`from=my-words`).
- **Explore, Dictionary & Sign detail:** Updated `apps/web/app/components/SiteHeader.tsx` (added `My words` nav item), `apps/web/app/page.tsx` and `NeighborhoodExplorer.tsx` (real place word counts in List view + `My words` action), `apps/web/app/dictionary/page.tsx` (inline category pills for selected places, honest Bakuran animal-signs note, and `Play <place/category> round` CTA), `apps/web/app/components/EntryDetail.tsx`, `SaveWordButton.tsx`, `useMyWords.ts`, and `apps/web/app/dictionary/[id]/page.tsx` (keyboard-accessible Save toggle, automatic Recent tracking, and contextual `Previous / Word N of M / Next` stepper preserving filters and return paths).
- **My words & Play:** Added `apps/web/app/my-words/{page.tsx,MyWordsClient.tsx}` (Saved, Recent, Review tabs, unsave, clear history, practice saved/due CTAs) and `apps/web/app/play/{page.tsx,PlayClient.tsx}` (Step 1: Bilingual Matching with click/tap/keyboard selection; Step 2: Short Recall / Identify-the-sign; Step 3: Summary & missed-word retry without double-counting).
- **Styles & QA:** Appended minimal OKLCH styles to `apps/web/app/styles.css` (44px touch targets, reduced motion, 320px/768px/1280px responsive rules) and added `apps/web/tests/encyclopedia.test.mjs` and `apps/web/scripts/qa-encyclopedia.mjs`.

## What worked

- **Unit & regression suite (`npm.cmd test`):** `99` pass, `0` fail, `1` Postgres skip (`100` total), including all 4 encyclopedia tests verifying place counts, concept identity, adjacent boundary stepping, guest/account storage isolation, blocked storage fallback, `Light`/`Light` disambiguation, `< 2`-word pool refusal, revoked permission exclusion on recheck, and retry idempotency.
- **Chrome CDP end-to-end QA (`qa-encyclopedia.mjs`):** `9/9` checks passed across `1280×800`, `768×900`, and `320×700` with `prefers-reduced-motion: reduce`, `0` horizontal overflow, `0` camera calls, `0` external requests, `0` MediaPipe/recognitionWorker/private-lab requests on public routes, `0` console/page errors, plus visual inspection of 7 local screenshots under `research/experiments/encyclopedia-qa/`.
- **TypeScript, production build & V3 freeze:** `npm.cmd run check` (`tsc --noEmit`), `npm.cmd run build` (`next build --webpack`), and `node scripts/verify-v3-freeze.mjs` (`0/456` mismatches) all passed.

## What failed

1. **TypeScript `.d.ts` vs `.d.mts` for `.mjs` module:** Initial `encyclopedia.d.ts` was ignored by `tsc` for `encyclopedia.mjs`, causing 11 `never[]`/`{}` inference errors. Fixed by renaming to `apps/web/lib/encyclopedia.d.mts`.
2. **Pre-hydration Save click & `/api/me` wait:** On cold `/dictionary/hello`, clicking `Save word` before React hydrated (while `useMyWords` waited on `/api/me`) dropped the click. Fixed by loading guest state synchronously from `localStorage` on mount before optional `/api/me` scope check and disabling `SaveWordButton` until hydrated (`data-hydrated="true"`).
3. **QA script timing & CSS uppercase text:** Fixed `text-transform: uppercase` eyebrow checks in `qa-encyclopedia.mjs` to case-insensitive regexes and added async ticks between matching pair clicks so React 19 state updates commit between left and right clicks.

## Verification and next step

From `apps/web`:
- `npm.cmd run check` — PASS (`exit 0`)
- `npm.cmd test` — PASS (`99` pass, `0` fail, `1` Postgres skip)
- `node scripts/qa-encyclopedia.mjs` — PASS (`9/9` Chrome CDP checks + 7 screenshots)
- `npm.cmd run build` — PASS (`exit 0`)
- `node scripts/verify-v3-freeze.mjs` — PASS (`0/456` mismatches)

### Remaining content & educator-review gaps
- `52` of `53` fixture concepts lack validated demonstrations (only simulated `clip-a` on `hello` qualifies in dev/fixture mode); real Deaf-community-validated FSL demonstrations and redistribution rights are needed before public Identify-the-sign playback.
- `Bakuran` currently covers `Feelings` and `Physical States` only; verified animal signs are not yet in the dictionary.
- Device-local `My words` storage is prototype-only; cross-device sync remains future scope pending owner approval.

## Follow-ups
- Keep recognition development and private lab routes separate; obtain Deaf FSL educator review on neighborhood groupings, wording, and future validated clips.
- [2026-12-24-03-integrate-private-habi-encyclopedia-and-review-activities · Integrate private Habi encyclopedia and review activities](2026-12-24-03-integrate-private-habi-encyclopedia-and-review-activities.md)
