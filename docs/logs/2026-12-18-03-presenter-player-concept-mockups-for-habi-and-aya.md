# Presenter player concept mockups for Habi and Aya

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-01-presenter-concepts-and-neon-handoff](2026-12-18-01-presenter-concepts-and-neon-handoff.md) · [2026-12-17-05-frontend-design-system-and-avatar-ready-dictionary-ui](2026-12-17-05-frontend-design-system-and-avatar-ready-dictionary-ui.md)

## Goal and changes

Complete Neon's design-review task in [docs/presenters/README.md](../presenters/README.md) using the Habi and Aya concept sheets as framing references while leaving the live player (`apps/web`), Blender assets, and data model untouched.

Affected files:

- [docs/presenters/player-mockups.html](../presenters/player-mockups.html) — Self-contained interactive, keyboard-accessible concept mockup demonstrating desktop (`1440px`) and smallest phone (`320px`) layouts, unobstructed full-frame signing, playback controls below the stage (seek, pause/play, replay, loop, speed), separate **Choose demonstration** and **Presenter** controls preserving demonstration + playback timestamp on switch, three eligibility states (two presenters, one presenter, no eligible animation), Warm Ivory vs. Slate backdrop comparison, and a private-only contributor comparison concept.
- [docs/presenters/player-review.md](../presenters/player-review.md) — Design review report documenting the smallest tested frame (`320px` CSS width), Warm Ivory vs. Slate contrast tradeoffs, and headroom/hand/face visibility recommendations for future Blender renders.
- `docs/presenters/mockups/*.png` — Clean cropped concept stills (`habi-slate-concept.png`, `aya-slate-concept.png`, `habi-ivory-concept.png`, `aya-ivory-concept.png`) and rendered desktop (`1440px`) and phone (`320px`) review screenshots across all states.

## What worked

- Headless Chromium verification confirmed zero horizontal overflow at `1440px` desktop and `320px` CSS phone width (`scrollWidth === clientWidth`) across both active and no-animation states.
- Switching **Presenter** between Habi and Aya preserved the active demonstration (`Sample A`), contributor credit, linguistic review badge, and playback position (`0:01.8 / 0:04.0`).
- Visual inspection caught a top-edge sheet title artifact in the initial warm-ivory turnaround crop; re-cropping below `y=42` and matching the exact studio backdrop swatches (`#36383C` slate and `#FAF0E0` warm ivory) produced clean comparison plates.

## What failed

No failures observed. Live `apps/web` runtime files and data models were intentionally left unchanged per [docs/presenters/README.md](../presenters/README.md).

## Verification and next step

- Automated headless Chromium CDP checks on [player-mockups.html](../presenters/player-mockups.html): 4/4 layout/state assertions passed (`1440px` overflow, `320px` active overflow, `320px` no-animation overflow, presenter switch preserving demo & playback timestamp).
- Visually inspected all 8 rendered PNG mockups via image review.
- Next steps: Review [player-review.md](../presenters/player-review.md) with Deaf FSL signers and educators; once Codex produces upper-body Blender renders for Habi and Aya, re-check headroom (~18–22% above crown), overhead hand reach, and backdrop contrast with real signing motion.

## Follow-ups
