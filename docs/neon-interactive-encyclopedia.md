# Neon implementation handout | Interactive FSL encyclopedia

**24 December 2026.** Build a complete camera-free discovery and review loop for Filipino beginners of any age. A visitor should be able to find a category, open a concept, save it, try a short activity, and return to the same place. Preserve the illustrated Filipino neighborhood and the compact, search-first design.

## Start with the working product

Read [AGENTS.md](../AGENTS.md), [knowledge index](README.md), [design baseline](../DESIGN.md), [page boundaries](logs/2026-12-20-16-separate-explore-dictionary-entry-and-practice-pages.md), [avatar direction](avatars.md), [review and consent](governance.md), [account isolation](logs/2026-12-19-06-account-progress-session-protection.md) and [latest recognition work](logs/2026-12-23-02-prepare-independent-evaluation-and-simulated-live-recognition.md). Preserve existing changes and inspect the working tree before editing.

From the repository root on Windows with Node 24, start a linked implementation log. Follow AGENTS.md for each distinct change.

~~~powershell
git status --short
node docs/logs/new.mjs "Build encyclopedia discovery and review loop" --from 2026-12-24-01-assign-interactive-encyclopedia-sprint-to-neon
Set-Location apps/web
npm.cmd test
npm.cmd run dev:sqlite -- -p 3001
~~~

Reuse the server if already running. Use a separate local SQLite fixture database for QA. Do not read secrets, touch hosted data, deploy or push. Record the baseline screens, actual categories, concept counts and activity eligibility before changing them. The private animation inventory is separate from dictionary content.

## 1. Explore and find

- Keep / focused on search, the existing illustrated street and its accessible list alternative. Reuse [NeighborhoodExplorer](../apps/web/app/components/NeighborhoodExplorer.tsx) and [neighborhood mappings](../apps/web/lib/neighborhood.mjs). Preserve the six places and their identities. Make the selected place's categories obvious.
- Inspect coverage for Tao, Hayop, Pagkain, Bilang, Kulay and Pamilya. Map only categories supported by actual data. Document gaps without inventing translations or reclassifying food labels as animal signs.
- Keep /dictionary as the results page. Map, list and English or Filipino search must reach the same concept IDs. Preserve query, category, place, page, filters and return focus through detail navigation, refresh and browser history. Show a clear way to reset an empty search. Never duplicate dictionary entries for different demonstrations.

## 2. Open a word

- Refine [EntryDetail](../apps/web/app/components/EntryDetail.tsx) on /dictionary/[id]. Prioritize bilingual names, meaning, review status and one obvious action. Keep available usage examples, context, attribution and variant details accessible. Use supplied text and identify missing information honestly.
- Reuse existing playback and capability checks. Leave public browse-only entries usable without animation. Preserve the private Hello Habi pilot and existing practice eligibility. Keep camera access behind explicit consent on the existing practice page. Never publish lab clips or use synthetic recognition fixtures as teaching content.
- Add a keyboard-accessible Save toggle, a contextual return link and a next-word action for the current filtered set. Handle category boundaries, a single result, stale IDs and direct links. Keep lesson return links intact.

## 3. Save and revisit

- Provide a compact My words destination with Saved, Recent and Review. Use existing navigation and [learning progress](../apps/web/lib/learning.mjs) where available. Make the destination easy to find without adding another dashboard to the home page.
- For this prototype, store only minimal IDs, timestamps and activity state locally for new features. Label device-local storage, isolate guest and account state, and keep existing signed-in lesson progress intact. Never expose one account's history after a switch. No new hosted migration. Provide unsave and clear-history controls, deduplicate recents and handle disabled storage, deleted concepts and empty lists.
- Distinguish viewed, saved, recalled and due for review. A vocabulary quiz cannot certify signing mastery. Surface missed words for a retry without double-counting existing completions.

## 4. Play a short activity

- Offer a focused category or saved-word activity from the results and My words. Reuse the existing lesson and quiz logic. Keep the full learning platform secondary. Start with matching English and Filipino word pairs, then a short recall round with one question at a time. Provide click, tap and keyboard alternatives to dragging.
- Only use unambiguous, supported pairs. Avoid repeated distractors and accidental clues from duplicates or shared translations. For small pools, shorten the round or explain what is missing and offer a useful return path. Never pad a round with invented content.
- Add identify-the-sign only when an expert-validated demonstration has active recording, storage and publication permissions and is eligible for teaching. Recheck eligibility on access. If none qualify, keep vocabulary recall available and test the media branch with isolated test doubles. No unreviewed clips, raw uploads or private archive assets in public exercises.
- Give brief bilingual feedback, a retry for missed items and a return to the original category. Do not call the recognition worker, load MediaPipe or request a camera for these activities.

## 5. Visual and interaction standards

Follow DESIGN.md. Use the existing OKLCH tokens, type, spacing, icons and Habi design. Let illustrations identify places and actions. Keep pages short with one main task. Avoid oversized banners, repeated explanations, decorative panels and horizontal scrolling. Provide visible focus, readable contrast, 44px touch targets, reduced motion, lang attributes and screen-reader status messages. Preserve mobile browser navigation and make all controls usable without hover.

## Acceptance and handoff

1. Test concept identity across entry points, filter restoration beyond page one, save toggling, recent ordering, account switching, blocked storage, missing records, ambiguous labels, insufficient pools, revoked media eligibility, retries and completion idempotency.
2. In a real browser at 320px, tablet and desktop widths complete the loop from a place and from search. Refresh after saving, retry a missed item and return to the original results. Check keyboard-only navigation, reduced motion, empty content, zero overflow, console errors and camera/network requests. Compare screenshots with the approved baseline. Keep private screenshots local.
3. Verify that public browsing and games load no private motion, camera or recognition resources. Smoke-test existing Hello practice without granting camera permission, lesson deep links and production restrictions for private labs. Leave V3, segmentation, Habi rig, simulations and source media unchanged.
4. Run npm.cmd test, npm.cmd run check and npm.cmd run build. Protect active dev servers with an isolated build if needed. Record failures, retries and skipped checks. Update the linked log, its index, WORKBOARD.md and docs/README.md.
5. Return changed paths, local demo URLs, a short walkthrough, actual eligible counts, screenshots, tests and open content or educator-review gaps. Complete all independent work even if no media qualifies. Clearly separate prototype functionality from future publication decisions.
