# UGN.AI · Frontend handoff for Antigravity Neon

**[Owner-approved dictionary baseline](docs/logs/2026-12-20-12-approved-dictionary-ui-baseline.md)** (2026-12-20). Preserve the compact illustrated barangay, search-first layout and OKLCH palette during defect fixes.

For current ownership and priorities follow the [workboard](WORKBOARD.md). Neon also covers the backend role in the earlier design assignment below.

## Avatar direction for future screens

Read the [avatar product brief](docs/avatars.md) and [character art direction](docs/avatar-rig.md)
before designing the player. The owner selected two original presenters,
one male and one female, with the same rig specification. The working names
Habi and Aya are provisional. The existing app still serves abstract samples.

- **Current assignment** — Keep the player usable with existing API data.
  Reserve the full signer's frame. Place credit, simulated status, playback
  controls and any future presenter controls where they cannot obscure motion.
  Do not add a selector, fabricated signs, or simulated processing to the live UI.
- **Future dictionary** — Separate “Choose demonstration” (region and context)
  from “Choose presenter” (eligible render of the same performance). Keep
  contributor credit visible when the presenter changes. Never show a raw
  recording, thumbnail or fallback on a public page.
- **Future contribution flow** — Sketch a private, synchronized comparison
  with clear labels for original and public preview, retry and discard.
  The contributor must know which version viewers will see.
- **Future onboarding** — Explore picking and customizing a profile character.
  Keep onboarding skippable and public search available. A personal appearance
  preference cannot make an unreviewed character rendition eligible.

**Assignment** — Design and implement the existing dictionary and account
experience. Keep search, sign playback, and review information easy to use on
a phone. Deliver working components in the current Next.js app. This document
is the shared design reference. Its visual direction is a starting point for
review with Deaf signers, FSL educators, and learners.

## Product and audience

UGN.AI combines the Tagalog word *ugnay* with AI. The planned domain is
`ugnai.tech`. Use **UGN.AI** in the interface. FSL Commons was an early name.
The product is a community-built Filipino Sign Language (FSL) dictionary.
Anyone can browse without signing in. A learner may know an English or
Filipino word, need to disambiguate its meaning, and want to compare how
people sign it in different contexts.

One meaning can have several demonstrations. Differences in region, community,
or signing style can be valid. A qualified expert reviews a specific version.
Keep the credit, region, context, and review label attached to the selected
clip. Never infer accuracy from popularity, an AI score, or another clip's
review. Avoid wording such as “the correct sign” or “best version”.

Read [AGENTS.md](AGENTS.md), the [knowledge index](docs/README.md),
[dictionary model](docs/dictionary.md), and [governance](docs/governance.md).
The [development plan](docs/development-plan.md) describes later work.
Keep this pass focused on features that work today. Leave out camera practice,
lessons, voting, word requests, upload flows, admin screens, and inactive links.

## Working in parallel

Check the [change history](docs/logs/README.md) for related work. Create
a linked log for each frontend change following [AGENTS.md](AGENTS.md).
Include screens tested, regressions, and remaining backend dependencies.

The working directory is `C:\Users\HP\Desktop\Code\UGNAI`. The app lives
under `apps/web`. At handoff the app is present in the working directory but
untracked by Git. A worktree created from the current HEAD would omit it.
Check `git status --short -uall` before editing. Use the existing checkout
with the boundaries below until a shared commit contains the app. Only then
use a separate frontend worktree if useful. Leave existing changes intact.

| Area | Ownership |
| --- | --- |
| [dictionary.tsx](apps/web/app/dictionary.tsx), [styles.css](apps/web/app/styles.css) | Neon owns presentation, responsive behavior, and accessible interactions. Extract small UI components here as needed. |
| [account.tsx](apps/web/app/account.tsx) | Style through CSS first. Coordinate any JSX changes with the backend owner because this file also handles sessions. |
| [layout.tsx](apps/web/app/layout.tsx), [page.tsx](apps/web/app/page.tsx) | Preserve metadata, server queries, and the props passed to Dictionary. Coordinate shared edits first. |
| API routes, lib, db, supabase, tests, scripts, workflow files and dependency manifests | Backend owner. Report missing data or contract changes in your handoff. |

Use the existing Next.js App Router, React, TypeScript, plain CSS and
`lucide-react`. Keep secrets and server modules out of client components.
Never open, copy, or commit environment files. No database setup, migrations,
hosted writes, production account creation, or deployment for this design task.

## Visual system

Aim for a quiet reference library. Let bilingual words, definitions, and the
signer's movement carry the page. Keep the linked mark and give search the
strongest visual emphasis. Use space and headings to group content. Avoid
decorative gradients behind the signer, oversized promotional sections,
invented usage numbers, and repeating cards inside cards.

| Element | Proposed rule |
| --- | --- |
| Color | OKLCH canvas `98.4% .006 162`, ink `26% .043 177`, action `44% .091 170`, selection `94% .042 166`. Use the shared CSS properties. Reserve coral, mango, blue and violet for landmarks and small details. |
| Type | Segoe UI Variable, Segoe UI, system-ui, sans-serif. One compact page heading at 21 to 30px. Body 16px, secondary text 13 to 14px. Wrap Filipino labels. |
| Explore | Lead with bilingual search, then a compact illustrated street. Keep landmarks above their names. Six across on desktop, three across on phones. Preserve list access, sample notices, private pilot status and Habi framing. Separate results with thin rules. Avoid repeated cards and explanatory banners. |
| Layout | Max content width 1120px. Gutters 16px on phones and 24–32px on larger screens. Use a 4px spacing scale with 8, 12, 16, 24, 32 and 48px steps. |
| Controls | Target at least 44×44px. Use 12px corners for inputs and buttons, 16px for panels. Use a solid green primary action and quieter text or outlined secondary actions. |
| Focus and selection | Show a high-contrast 3px focus ring with an offset. Selected results use a tinted surface, a visible marker and a programmatic state. Keep focus distinguishable from selection. |
| Motion | Keep feedback brief. Honor reduced motion. No automatic video playback or animated distractions around signing. |

Keep shared values in CSS custom properties. Use explicit text for errors,
status and icon-only control names. Check contrast against the actual background.
Target 4.5:1 for ordinary text and 3:1 for essential control boundaries.

## Screen behavior

### 1. Find a meaning

- Use the shared Explore, Dictionary, Learn and Account header. Keep the active destination visible on phones.
- Explore leads with search and a compact neighborhood map or equivalent list. A search or place opens Dictionary.
- Dictionary lists up to 12 bilingual results per page in three, two or one column. Keep filters inline and collapsible. Reset pagination on edits and keep filters in the URL.
- Give each sign its own page with meaning, demonstration and an eligible practice action. Preserve the originating result, Explore or lesson return path.
- Practice uses its own page and requires explicit camera permission. Keep a clear route back to the same sign.
  Start testing the transition near 760px and adjust for content fit.

### 2. Watch and compare

Show the meaning, category and definition, then the available demonstrations.
Make the active demonstration unmistakable. Switching clips updates the video,
context, region, contributor and review status together. Stop the old clip.
Keep play, pause, replay, seek, and fullscreen controls usable by keyboard.
Use the entire frame with `object-fit: contain`. Preserve the face, hands and
torso at every aspect ratio. Keep badges and captions outside the signing area.
Give the video an accessible name and show context as readable text.

Display the exact status returned by the API. The vocabulary is **Community
Submitted**, **Under Review**, **Expert Validated**, **Needs Correction**, and
**Rejected**. Use text with an optional icon. A verified clip never gives the
entire entry a verified badge. Leave publication decisions to the backend.

### 3. Account

Preserve sign-in, registration, email confirmation feedback, profile display
name editing and sign-out. The current session is held in memory. Coordinate
with the backend owner before promising persistent login or password recovery.
Keep labels visible and make the primary action unambiguous. The dialog needs
a name, initial focus, keyboard containment, Escape to close, and focus return.
Show submission progress and readable errors. Never display raw provider errors.

### 4. Empty and failure states

| State | What the person should see or do |
| --- | --- |
| Empty hosted dictionary | “No entries have been published yet.” Keep a useful heading and avoid an empty detail panel or misleading reset action. |
| Search has no matches | “No matches for ‘…’.” Offer clear search or reset filters. |
| Loading | Announce progress politely. Keep the search field usable and avoid stale details paired with new results. |
| Search or detail request fails | Say what failed and offer a retry that preserves the query. |
| No demonstration | Keep the definition and show “No demonstration available yet.” |
| Clip fails | Preserve the entry and other clip choices. Offer retry. |
| Auth unavailable | Public browsing still works. Hide unavailable account actions. |

## Data contract at handoff

Use the existing routes. Confirm any changes with the backend owner before
editing integration code. All paths below are relative to the app origin.

| Input | Response or behavior |
| --- | --- |
| Dictionary props | `categories: string[]`, `tags: string[]`, `auth: boolean`. Empty lists are valid. |
| `GET /api/concepts?q=&category=&tag=&page=1` | Array of up to 24 entries. Fields are id, english, filipino, definition, category and clips. The clip count can be a number or numeric string. No total count is provided. |
| `GET /api/concepts/{id}` | Same entry fields with clips replaced by an array of objects containing id, region, context, credit and status. Handle 404 and empty arrays. |
| `GET /api/demonstrations/{id}/playback` | Use as the video source. Encode IDs. Playback currently supports the two abstract sample clips only. |
| `POST /api/account`, `GET /api/me`, `PATCH /api/me` | Reuse existing account handlers. Display names are limited to 60 characters. Never send role or identity fields. |

The connected database may have zero dictionary entries. The local SQLite
fixtures include eight meanings. Their two abstract videos and all review
labels are simulated. Keep a visible sample disclaimer wherever fixtures are
shown. No reliable data-source flag currently exists. Ask the backend owner
for one before introducing conditional sample labeling. Never add fake FSL,
invent regional attributions, or silently substitute fixtures for live data.

## Run and verify

Use Node 24. From the repo root in PowerShell, check the existing preview at
[localhost:3001](http://localhost:3001) first. If it is already running, reuse
it. Otherwise, with dependencies installed, run the following.

```powershell
Set-Location apps/web
npm.cmd run dev -- -p 3001
```

For fixture-only scenarios, intercept the read requests in an isolated browser
test using [the sample definitions](apps/web/db/demo.sql). Keep mocks out of
the shipped UI. Use a disposable local test session for account interactions.
From apps/web run `npm.cmd run check` and `npm.cmd test`. Run
`npm.cmd run build` in an isolated checkout or when the shared dev server
is idle. Do not interrupt another person's running server.

### Acceptance checklist

- [ ] At 375px, 768px and 1440px, search, filters, dialog and playback fit
      without horizontal scrolling. Check keyboard navigation and 200% zoom.
- [ ] With fixtures, **Light** distinguishes **Liwanag** from **Magaan**.
      **Kumusta** opens **Hello**. Switch between both clips and confirm that
      the simulated review status changes with the selection.
- [ ] Test empty data, unmatched search, slow loading, rejected requests,
      missing media, repeated searches, and returning to results on a phone.
- [ ] Check signed-out, pending confirmation, signed-in and signed-out-again
      views with mocks. Verify the account dialog works without a mouse.
- [ ] Return desktop and mobile screenshots with no personal information,
      a changed-file list, checks run, known gaps and any API requests for
      the backend owner. Identify design assumptions for community review.
