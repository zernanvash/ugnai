# UGN.AI | Dictionary and Camera Practice Reference Inventory

[Owner direction](decisions.md#d09) · [Implementation plan](dictionary-practice.md) · [Source credits](../research/ATTRIBUTION.md)

Generated and verified locally with `node apps/web/scripts/dictionary-inventory.mjs` against `apps/web/db/demo.sql` and Git-ignored local archives under `research/datasets/`.

## Summary counts (kept distinct)

- **Unique dictionary concepts in local SQLite fixtures (`demo.sql`):** 53
- **Stored demonstration variants in `demo.sql`:** 2 (both on `hello`, synthetic abstract playback fixtures `sample-a.webm` and `sample-b.webm`)
- **Local FSL-105 labels:** 105 labels (2,130 video clips across train/test; 1,704 train clips queued, 426 test clips excluded; kept private under `research/datasets/fsl-105/`)
- **Local Transactional FSL labels:** 26 labels (1,107 NumPy arrays; kept private under `research/datasets/transactional-fsl/`)
- **Total source library entries converted for Habi:** 131 (105 FSL-105 + 26 Transactional FSL; 117 distinct normalized labels with 14 overlapping labels kept distinct; 88 Ready for visual review, 43 Needs adjustment, 0 Blocked)
- **Concepts with exact semantic match in local datasets:** 15 (14 in `dictionary-inventory.mjs` + `you-are-welcome` matched to FSL-105 `YOURE WELCOME`; `transactional-fsl:WELCOME` kept unmerged)
- **Publicly watchable Habi renditions:** 0 (all await rights confirmation, fidelity review, and Deaf FSL expert review)
- **Private pilot Habi preview + experimental camera practice:** 1 (`hello` — **Hello / Kumusta** in **Plasa / Pagbati**)
- **Private development review gallery:** `/lab/sign-library` (non-production local review only; lazy-loads from `research/experiments/habi-library/`)

## Illustrated neighborhood mapping

Each concept retains a single dictionary identity (`concept_id`) even when discovered through a neighborhood place, list view, or bilingual search.

| Place | Category (Fil / En) | Mapped concepts (`demo.sql`) | Public Watch | Private Pilot | Notes |
| --- | --- | ---: | ---: | ---: | --- |
| **Plasa** | Pagbati / Greetings & Courtesy | 9 | 0 | 1 (`hello`) | Pilot focus: **Hello / Kumusta** |
| **Bahay** | Tao at Pamilya / People & Family | 12 | 0 | 0 | Browse only |
| **Palengke** | Pagkain / Food & Meals | 5 | 0 | 0 | Browse only; `BREAD`, `EGG`, `RICE` exist in FSL-105 but are not yet in `demo.sql` |
| **Tindahan** | Inumin at Araw-araw / Drinks & Everyday | 11 | 0 | 0 | Browse only; `LIGHT` (COLOR) in FSL-105 is **not** matched to `light-glow` or `light-weight` |
| **Paaralan** | Bilang, Kulay at Paaralan / Numbers, Colors & School | 12 | 0 | 0 | Browse only |
| **Bakuran** | Damdamin at Hayop / Feelings & Backyard | 6 | 0 | 0 | Browse only. **Important:** `FISH`, `CHICKEN`, `SHRIMP`, `CRAB` in FSL-105 are `FOOD` labels and do **not** establish animal signs. Separate verified animal examples are required. |

## Matched concepts and capability evidence

| Concept ID | English / Filipino | Variants in DB | FSL-105 label (clips) | Transactional FSL arrays | Browse | Watch (Public / Private Pilot) | Practice (Public / Pilot) | Missing approvals |
| --- | --- | ---: | --- | ---: | --- | --- | --- | --- |
| `hello` | Hello / Kumusta | 2 (synthetic) | `HELLO` (20) | 49 | Yes | No / **Yes (Private Pilot)** | No / **Yes (Experimental Pilot)** | Confirm archive-to-DOI redistribution terms; Deaf FSL expert validation of demonstrated variant; independent animation fidelity check; held-out signer coach validation |
| `thanks` | Thank you / Salamat | 0 | `THANK YOU` (20) | 42 | Yes | No / No | No / No | Same as above; deferred until `hello` pilot is validated |
| `you-are-welcome` | You are welcome / Walang anuman | 0 | `YOURE WELCOME` (20) | 0 (`WELCOME` kept distinct) | Yes | No / No | No / No | Rights, fidelity review, Deaf FSL review (do not merge store `WELCOME`) |
| `morning` | Good morning / Magandang umaga | 0 | `GOOD MORNING` (20) | 0 | Yes | No / No | No / No | Rights, Habi conversion, fidelity review, Deaf FSL review |
| `one` | One / Isa | 0 | `ONE` (20) | 44 | Yes | No / No | No / No | Rights, Habi conversion, fidelity review, Deaf FSL review |
| `two` | Two / Dalawa | 0 | `TWO` (20) | 42 | Yes | No / No | No / No | Rights, Habi conversion, fidelity review, Deaf FSL review |
| `three` | Three / Tatlo | 0 | `THREE` (20) | 40 | Yes | No / No | No / No | Rights, Habi conversion, fidelity review, Deaf FSL review |
| `mother` | Mother / Ina | 0 | `MOTHER` (20) | 0 | Yes | No / No | No / No | Rights, Habi conversion, fidelity review, Deaf FSL review |
| `father` | Father / Ama | 0 | `FATHER` (20) | 0 | Yes | No / No | No / No | Rights, Habi conversion, fidelity review, Deaf FSL review |
| `milk` | Milk / Gatas | 0 | `MILK` (20) | 0 | Yes | No / No | No / No | Rights, Habi conversion, fidelity review, Deaf FSL review |
| `coffee` | Coffee / Kape | 0 | `COFFEE` (20) | 0 | Yes | No / No | No / No | Rights, Habi conversion, fidelity review, Deaf FSL review |
| `tea` | Tea / Tsaa | 0 | `TEA` (20) | 0 | Yes | No / No | No / No | Rights, Habi conversion, fidelity review, Deaf FSL review |
| `red` | Red / Pula | 0 | `RED` (20) | 0 | Yes | No / No | No / No | Rights, Habi conversion, fidelity review, Deaf FSL review |
| `blue` | Blue / Asul | 0 | `BLUE` (20) | 0 | Yes | No / No | No / No | Rights, Habi conversion, fidelity review, Deaf FSL review |
| `yellow` | Yellow / Dilaw | 0 | `YELLOW` (20) | 0 | Yes | No / No | No / No | Rights, Habi conversion, fidelity review, Deaf FSL review |

## Privacy and bundle boundary

- Raw dataset videos (`research/datasets/fsl-105/`) and NumPy arrays (`research/datasets/transactional-fsl/`) remain outside `apps/web/public/` and are Git-ignored.
- **Private Habi reference library (`research/experiments/habi-library/`):** Manifest (`manifest.json`), source inventory (`source-inventory.json`), QA benchmark (`qa-report.json`), and per-sign motion clips (`fsl-105/*.json`, `transactional-fsl-clips/*.json`, plus Codex's `transactional-fsl/*.json`) remain outside `apps/web/public/` and are served only on localhost in non-production mode via `/api/lab/sign-library` and `/api/lab/sign-library/clip`.
- **Prepared candidate mapping registry (`apps/web/lib/habiMappings.ts`):** Maps the 15 exact-matched `demo.sql` concepts to distinct dataset tracks with CC BY 4.0 attribution and `publicEnabled: false`. The remaining 38 `demo.sql` concepts lack dataset matches, and the remaining dataset labels (e.g., months, weekdays, family terms, survival phrases, transactional store terms, food/drink items) lack `demo.sql` entries and verified Filipino translations—no translations are fabricated.

## Future sign expansion shortlist (strictly disabled until validated)

Per [dictionary-practice.md](dictionary-practice.md), **Hello / Kumusta** (`hello`) remains the **only** enabled experimental camera practice sign until it passes held-out human-signer validation. The shortlist below prepares the next 3–5 candidate signs for educator review without enabling any unvalidated practice or public playback.

| Priority | Concept / Candidate | Neighborhood Place | Local Evidence (FSL-105 / Transactional / Private Pack) | Proposed Observable Features (For Reviewer Approval) | Current Status |
| --- | --- | --- | --- | --- | --- |
| 1 | `thanks` (Thank you / Salamat) | Plasa · Pagbati | 20 clips / 42 arrays / `THANK_YOU` (75f) | Hand starts near chin/mouth zone, continuous forward-downward arc away from face, open palm | **Disabled (Browse only)** |
| 2 | `one` (One / Isa) | Paaralan · Bilang | 20 clips / 44 arrays / None | Hand raised in neutral signing space, index finger extended, remaining fingers curled | **Disabled (Browse only)** |
| 3 | `two` (Two / Dalawa) | Paaralan · Bilang | 20 clips / 42 arrays / None | Hand raised in neutral signing space, index + middle fingers extended | **Disabled (Browse only)** |
| 4 | `three` (Three / Tatlo) | Paaralan · Bilang | 20 clips / 40 arrays / None | Hand raised in neutral signing space, 3 fingers extended (confirm regional FSL thumb/ring variant with Deaf educators) | **Disabled (Browse only)** |
| 5 | `morning` (Good morning / Magandang umaga) | Plasa · Pagbati | 20 clips / 0 arrays / None | Compound movement; requires temporal segmentation & nonmanual expression review before any coaching rule | **Disabled (Browse only)** |

### Additional dataset candidates not yet in `demo.sql`

- **Conversation / Survival (`Plasa`):** `YES` (20 FSL-105 clips + Transactional arrays + `YES` 75f private pack) and `NO` (20 FSL-105 clips + Transactional arrays + `NO` 75f private pack) — strong candidates once dictionary concepts are added and reviewed.
- **Market / Food (`Palengke`):** `BREAD`, `EGG`, and `RICE` (20 FSL-105 clips each under `FOOD`) — strong browsing/watch candidates once added to dictionary concepts.
- **Explicit exclusions (do not map):**
  - `FISH`, `CHICKEN`, `SHRIMP`, `CRAB` (FSL-105 `FOOD`) must **never** be mapped to **Bakuran / Hayop** (animal signs).
  - `LIGHT` (FSL-105 `COLOR`) must **never** be mapped to `light-glow` (*Liwanag*) or `light-weight` (*Magaan*).

### Expansion gate checklist (required before enabling any candidate)

1. `hello` pilot passes held-out human-signer evaluation (tracking false corrections, false acceptance, abstention rates, and beginner improvement verified by an independent reviewer).
2. Archive-to-DOI redistribution rights and attribution terms are confirmed for the candidate's source recordings.
3. Habi animation rendition passes independent fidelity review against the private source without losing essential handshape, location, orientation, motion, or nonmanual cues.
4. Qualified Deaf FSL expert validates the exact demonstrated variant and approves the bilingual coaching wording and observable feature tolerances.

