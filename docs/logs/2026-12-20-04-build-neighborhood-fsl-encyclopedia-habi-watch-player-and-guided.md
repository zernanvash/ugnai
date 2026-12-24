# Build neighborhood FSL encyclopedia, Habi watch player, and guided webcam practice

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-20-03-neon-dictionary-practice-implementation-handoff](2026-12-20-03-neon-dictionary-practice-implementation-handoff.md)

## Goal and changes

Implemented the end-to-end interactive Filipino Sign Language encyclopedia and guided camera practice pilot for **Hello / Kumusta** in **Plasa / Pagbati**, following [D09](../decisions.md#d09), [dictionary-practice.md](../dictionary-practice.md), [neon-dictionary-handoff.md](../neon-dictionary-handoff.md), and [DESIGN.md](../../DESIGN.md):

1. **Reference Inventory ([dictionary-inventory.md](../dictionary-inventory.md), [neighborhood.mjs](../../apps/web/lib/neighborhood.mjs), [dictionary-inventory.mjs](../../apps/web/scripts/dictionary-inventory.mjs)):**
   - Mapped 53 unique fixture concepts and 2 demonstration variants against local FSL-105 (105 labels) and Transactional FSL (26 labels) archives without moving private media into `apps/web/public/`.
   - Recorded 14 exact semantic matches, kept `FISH`/`CHICKEN`/`SHRIMP`/`CRAB` (FSL-105 `FOOD`) out of animal signs, and gated `hello` as **Private Pilot Preview + Experimental Camera Pilot** while keeping all other entries browse-only pending rights, fidelity, and Deaf FSL expert review.

2. **Illustrated Neighborhood Explorer & Dictionary Integration ([NeighborhoodExplorer.tsx](../../apps/web/app/components/NeighborhoodExplorer.tsx), [dictionary.tsx](../../apps/web/app/dictionary.tsx), [dictionary.mjs](../../apps/web/lib/dictionary.mjs), [route.ts](../../apps/web/app/api/concepts/route.ts), [styles.css](../../apps/web/app/styles.css)):**
   - Added an original illustrated Filipino barangay map with 6 labeled places (**Plasa**, **Bahay**, **Palengke**, **Tindahan**, **Paaralan**, **Bakuran**), equivalent accessible **List** view, **Camera pilot only** filter, and Habi guide strip.
   - Preserved existing dictionary entry links, pagination, return state, review status badges, and `/learn` route (now labeled **Under development** in header navigation). No sign-in or camera required to browse.

3. **Habi 3D Watch Player & Private Pilot API ([HabiPlayer.tsx](../../apps/web/app/components/HabiPlayer.tsx), [route.ts](../../apps/web/app/api/pilot/preview/[conceptId]/route.ts), [EntryDetail.tsx](../../apps/web/app/components/EntryDetail.tsx)):**
   - Reused existing `UGNAI-Habi.glb` and `SchoolboyRetargeter` (zero Blender work) with Play/Pause, Replay, `0.5×`/`0.75×`/`1×` speed, Loop, and frame scrubbing.
   - Served the 75-frame local private pilot clip for `hello` from Git-ignored `research/experiments/schoolboy-7signs-smooth.json` only in non-production preview mode (returns `403` in production and `404` for browse-only entries).

4. **Guided Webcam Practice & Pre-IK Motion Coach ([PracticeStudio.tsx](../../apps/web/app/components/PracticeStudio.tsx), [practiceCoach.ts](../../apps/web/lib/motion/practiceCoach.ts)):**
   - Lazy-loads `SharedMotionExtractor` only after explicit user consent; requests `video` only (`audio: false`), never records/uploads footage or landmarks, and releases all `MediaStream` tracks on Stop, Close, navigation, or unmount.
   - Evaluates observed pre-IK torso-normalized landmarks symmetrically across left/right hands and slow/fast speeds; distinguishes **Unclear capture** (missing hands, occlusion, low light, stillness — zero movement verdict), **Try one adjustment** (single bilingual cue), and **Close on checked features** without percentage scores or linguistic validation claims. Includes a toggle to disable automatic coaching for side-by-side self-practice.

## What worked

- `node apps/web/scripts/dictionary-inventory.mjs` confirmed 53 unique concepts, 2 demonstration variants, and 14 exact semantic dataset matches.
- `npm.cmd run check` (`tsc --noEmit`) passed with 0 errors.
- `npm.cmd test` passed **36/36** local tests (1 Postgres test skipped without `TEST_DATABASE_URL`), including 5 new tests in [practice-coach.test.mjs](../../apps/web/tests/practice-coach.test.mjs).
- `npm.cmd run build` (`next build --webpack`) succeeded (`exit 0`).
- Automated Chromium CDP QA against `http://127.0.0.1:3001` (`dev:sqlite`) passed all checks: HTTP routes (`/`, `/learn`, `/api/concepts`, `/api/pilot/preview/hello`, `/api/pilot/preview/water`), 1440px desktop & 320px narrow layouts with zero horizontal overflow, `prefers-reduced-motion: reduce`, zero `/mediapipe/` requests during browsing/watching, identical `Hello / Kumusta` entry from Map, List, and Search, and clean denied-camera fallback returning to reference with 0 unhandled JS errors.

## What failed

- Initial `tsc --noEmit` caught `SharedMotionExtractor` method names (`close()` instead of `dispose()` and `init(config)` instead of constructor args); fixed immediately in `PracticeStudio.tsx`.
- Live physical webcam human-signer testing and independent Deaf FSL educator/fidelity review could not be performed automatically in headless Chromium; automated tests cover synthetic pre-IK sequences and denied-camera flows.

## Verification and next step

- Demo URL (local SQLite): `http://127.0.0.1:3001` (`npm.cmd run dev:sqlite -- -p 3001` from `apps/web`).
- **Remaining decisions & blockers before public release or expanding beyond `hello`:**
  1. Confirm archive-to-DOI redistribution rights and attribution for FSL-105 / Transactional FSL pilot sources.
  2. Conduct Deaf FSL expert linguistic validation and independent Habi animation fidelity review for `hello` (and decide whether to use FSL-105 video conversion or original contributor capture).
  3. Validate `hello-wave-v1` coaching cues and thresholds on held-out human signers (tracking false corrections, false acceptance, abstentions, and beginner improvement) before enabling public assessment or adding 3–5 more signs.

## Follow-ups
- [2026-12-20-05-hello-coach-and-camera-lifecycle-review · Hello coach and camera lifecycle review](2026-12-20-05-hello-coach-and-camera-lifecycle-review.md)
- [2026-12-20-10-minimal-oklch-dictionary-design · Minimal OKLCH dictionary design](2026-12-20-10-minimal-oklch-dictionary-design.md)
