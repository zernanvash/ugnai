# Private local browser playback viewer

2026-12-18 · [All changes](README.md)

**Prior context** — [2026-12-18-11-neon-development-workboard](2026-12-18-11-neon-development-workboard.md) · [2026-12-18-10-schoolboy-facial-rig-glb-export-and-video-previews](2026-12-18-10-schoolboy-facial-rig-glb-export-and-video-previews.md)

## Goal and changes

Complete Workboard Task 1: build an isolated, local-only browser viewer (`/lab/private-playback`) that decodes `UGNAI-Schoolboy.glb` and the two Blender MP4 previews (`schoolboy_thank_you.mp4`, `schoolboy_hello.mp4`) strictly from device-selected files without copying trial assets into any public directory or sending files over the network.

Affected files:

- [apps/web/app/lab/private-playback/page.tsx](../../apps/web/app/lab/private-playback/page.tsx) — Isolated Next.js route (unlinked from public dictionary `/`).
- [apps/web/app/lab/private-playback/PrivatePlaybackViewer.tsx](../../apps/web/app/lab/private-playback/PrivatePlaybackViewer.tsx) — Local `<input type="file">` loaders (`File.arrayBuffer()` + `URL.createObjectURL`), explicit signing action selection (`Schoolboy - THANK YOU then HELLO`), exact 24 fps timing alignment (`glbTime = frame / 24`, `mp4Time = (frame - clipStart) / 24` verified from GLB accessor `[0.041667s .. 6.25s]`), strict clip-window clamping (`THANK_YOU` 1–75, `HELLO` 76–150 — never crosses cut), Play/Pause, Replay, Speed (`0.25×–1.25×`), `-1f/+1f` stepping, keyboard shortcuts (`Space`, `R`, `ArrowLeft`, `ArrowRight`), camera presets (`Front`, `3/4 Profile`, `Upper / Face Close`), and collapsible synthetic facial shape-key sliders.
- [apps/web/app/lab/private-playback/viewer.css](../../apps/web/app/lab/private-playback/viewer.css) — Responsive styles tested at `1440px` and `320px`.
- [tools/blender/schoolboy_facial_and_export.py](../../tools/blender/schoolboy_facial_and_export.py) — Applied the `Mirror` modifier on `Hair` before GLB export after side-by-side inspection caught half-hair missing in WebGL, then re-exported `UGNAI-Schoolboy.glb` (`606 KB`).

## What worked

- Automated headless Chromium CDP suite passed **11/11 checks**: zero network uploads/fetches for trial assets, explicit signing action auto-selected, frame-exact GLB-to-MP4 sync at frames 20 and 95, strict cut boundary clamping at frames 1, 75, and 76, keyboard `ArrowRight` stepping, missing-file empty state, and zero horizontal overflow at `1440px` and `320px`.
- Side-by-side visual comparison (`output/blender/schoolboy/viewer-qa/desktop-1440-frame20-thank-you.png`, `desktop-1440-frame95-hello.png`, `mobile-320-frame95-hello.png`) confirmed full hair, matching poses, finger visibility, and face position.

## What failed

- **Missing right half of hair in initial GLB**: Visual side-by-side comparison caught that `Hair` still had an unapplied `Mirror` modifier during glTF export. Fixed by applying `Mirror` on `Hair` in `schoolboy_facial_and_export.py` and re-exporting `UGNAI-Schoolboy.glb`.
- **Object URL premature revocation**: Selecting a second MP4 triggered the `useEffect([mp4Urls])` cleanup and revoked the first MP4's blob URL. Fixed by storing URLs in a ref and revoking only on unmount.
- **Blender vs WebGL shading note**: Three.js standard shading is slightly warmer/flatter than Cycles diffuse bounce lighting; lighting intensities were tuned to match daylight legibility closely while keeping output clearly labeled private and unverified.

## Verification and next step

- `npm.cmd run check` (`tsc --noEmit`): passed (`exit 0`).
- Automated CDP QA on `/lab/private-playback`: 11/11 passed.
- Next: Workboard Task 2 — quantitative motion quality audit (jitter, wrist flips, thumb contacts, elbow/shoulder stability, and synthetic expression playback verification) across all 150 frames.

## Follow-ups
- [2026-12-18-13-schoolboy-motion-quality-audit-and-refinements · Schoolboy motion quality audit and refinements](2026-12-18-13-schoolboy-motion-quality-audit-and-refinements.md)
- [2026-12-18-17-shared-mediapipe-motion-core-and-zero-blender-reconstruction-lab · Shared MediaPipe motion core and zero-Blender reconstruction lab](2026-12-18-17-shared-mediapipe-motion-core-and-zero-blender-reconstruction-lab.md)
