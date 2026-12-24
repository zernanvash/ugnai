# UGN.AI Frontend Design System & Avatar-Ready Concepts

This document records the implemented frontend design tokens, component patterns, accessibility decisions, and future avatar-ready design concepts for `apps/web`. It follows [DESIGN.md](../DESIGN.md), [avatars.md](avatars.md), and [avatar-rig.md](avatar-rig.md).

## 1. Visual Direction

UGN.AI is designed as a **quiet, trustworthy Filipino reference library** where bilingual terms, definitions, and signing movement carry the page.

- **No visual clutter around signing**: No decorative gradients behind the signer, no overlaid badges on top of video, and no nested card-inside-card noise.
- **High-contrast legibility**: All ordinary text targets >= 4.5:1 contrast; essential control boundaries target >= 3:1 contrast.
- **Restrained motion**: Short state transitions (`120ms–160ms`), zero autoplay, and full `prefers-reduced-motion: reduce` support.

## 2. Design Tokens (`apps/web/app/styles.css`)

| Category | Token | Value | Role |
| --- | --- | --- | --- |
| Surface | `--canvas` | `#F7F8F3` | Warm off-white page background |
| Surface | `--surface` | `#FFFFFF` | Primary reading and panel surface |
| Surface | `--surface-subtle` | `#F1F4EE` | Quiet secondary container (metadata, empty media) |
| Ink | `--ink` | `#163C34` | Primary forest-green ink |
| Ink | `--muted` | `#526B63` | Secondary text, helper copy, definitions |
| Action | `--action` | `#006B54` | Primary forest-green action fill & active indicator |
| Action | `--action-hover` | `#005744` | Primary action hover |
| Selection | `--selection` | `#E0F4E9` | Selected result row & active pill tint |
| Border | `--divider` | `#D9E1DA` | Decorative dividers and panel borders |
| Border | `--control-border` | `#6E877F` | Interactive control borders (>= 3:1 against `#FFFFFF`) |
| Focus | `--focus` | `#B45309` | High-contrast 3px focus ring (distinct from green selection) |
| Stage | `--stage-bg` | `#132622` | Calm, neutral dark stage for signing playback |
| Typography | `--font-display` | `Georgia, "Times New Roman", serif` | Page title (`36–52px`) and concept headings (`28–38px`) |
| Typography | `--font-sans` | `"Segoe UI", Arial, sans-serif` | Body (`16px/1.5`), UI controls, metadata (`14px/1.5`) |
| Spacing | `--space-1`..`--space-12` | `4, 8, 12, 16, 24, 32, 48px` | 4px base rhythm |
| Radius | `--radius-control` / `--radius-panel` | `12px` / `16px` | Inputs/buttons vs. panels/dialogs |

### Review Status Badges

Exact API status strings are rendered with both a distinct icon and high-contrast text (never color alone):

- **Expert Validated**: `#DEF4E7` bg, `#0F5132` ink, `#2E8B57` border
- **Under Review**: `#E4EFFA` bg, `#1B4370` ink, `#4A7EB5` border
- **Community Submitted**: `#FAF2D8` bg, `#5E4600` ink, `#C29B27` border
- **Needs Correction**: `#FDECE2` bg, `#7D330A` ink, `#CC6B2C` border
- **Rejected**: `#FCE6E8` bg, `#841B26` ink, `#C74A57` border

## 3. Reusable Component Patterns

- **Skip link** (`.skip-link`): Visually hidden until focused; jumps directly to `#search-vocabulary`.
- **Navigation header** (`.site-header`): UGN.AI linked mark, current `Dictionary` indicator, and `Account` dialog trigger when authentication is configured.
- **Bilingual search & filters** (`.filters`): Prominent search input (`Search in English or Filipino`), clear button, Category and Tag selects, and removable active filter chips.
- **Result rows** (`.row`): English + Filipino (`lang="fil"`), concise definition, demonstration count, visible left accent bar + tinted surface for selection, distinct from the amber focus ring.
- **SignPlayer** (`apps/web/app/components/SignPlayer.tsx`): Full-frame `object-fit: contain` stage with unobstructed signing area; keyboard-accessible toolbar directly below the stage for **Play/Pause**, **Replay**, **Step -1 frame / +1 frame**, **Playback speed** (`0.5×`, `0.75×`, `1×`, `1.25×`), and **Loop**.
- **Account dialog** (`apps/web/app/account.tsx` styled via `styles.css`): Preserves the existing in-memory session contract while providing clear labels, primary vs. secondary action hierarchy, accessible status feedback, and focus return to the trigger button.

## 4. Documented Future Concepts (Not Exposed in Live UI)

Per [DESIGN.md](../DESIGN.md) and [avatars.md](avatars.md), the following capabilities are **design concepts only** and are intentionally excluded from the live interface until backend APIs, consent enforcement, and rigged character assets exist:

1. **Presenter Selection (Habi & Aya)**:
   - Keep **Choose demonstration** (regional/contextual performance by a contributor) strictly separate from **Choose presenter** (eligible animated rendition on Habi or Aya).
   - Switching presenters updates only the rendered character while preserving contributor credit, region, context, and linguistic review status.
   - Only eligible, fidelity-cleared renditions may be offered; if only one presenter passed fidelity review, show that presenter and explain why the other is unavailable.
2. **Private Contribution & Source-to-Animation Comparison**:
   - Multi-step flow: Choose meaning -> Separate informed consent checkboxes (recording, storage, publication, optional ML) -> Private capture/upload with upper-body framing guidance -> Processing status (asynchronous, resumable) -> Synchronized private side-by-side comparison (clearly labeled **Private original** vs. **Public preview**) with uncertain-tracking interval markers, Retry, Record again, and Discard actions.
   - Never expose raw recordings, source thumbnails, or unreviewed fallback clips on public pages.
3. **Profile Character Onboarding & Customization**:
   - Skippable onboarding after account creation: Choose starting character -> Customize profile appearance -> Preview -> Save.
   - Public dictionary browsing remains available without an account. Personal avatar appearance never overrides dictionary presenter eligibility.
4. **Interactive Learning & Practice**:
   - Separate sign recognition from performance assessment; keep AI feedback clearly advisory and provide camera-free learning paths.
