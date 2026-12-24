# Avoid redundant paused Habi renders during animation rounds

2026-12-24 · [All changes](README.md)

**Prior context** — [2026-12-24-03-integrate-private-habi-encyclopedia-and-review-activities](2026-12-24-03-integrate-private-habi-encyclopedia-and-review-activities.md)

## Goal and changes

In apps/web/app/components/HabiPlayer.tsx avoid submitting unchanged paused WebGL frames. Mark the scene dirty on model load, resize and scrub. Preserve playback timing and rig.

## What worked

Playwright exercised play, pause and seek to the last frame. A five-item mobile match round completed after the change.

## What failed

The initial software WebGL run exceeded a 25 second click timeout. The player rendered every tick even when paused. Repeated QA with the rendering fix and longer test timeout. No isolated speedup claimed.

## Verification and next step

The application suite, TypeScript and production build passed. Test real hardware and additional devices when available.

## Follow-ups

Visual and linguistic verification of individual demonstrations remains separate.
- [2026-12-24-05-improve-habi-player-and-focused-replay · Improve Habi player and focused replay](2026-12-24-05-improve-habi-player-and-focused-replay.md)
