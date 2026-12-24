# Fix camera preview startup in practice

2026-12-21 · [All changes](README.md)

**Prior context** — [2026-12-21-04-private-sign-dictionary-and-assessment-pilot](2026-12-21-04-private-sign-dictionary-and-assessment-pilot.md)

## Goal and changes

Owner reported a missing camera preview. In apps/web/app/components/PracticeStudio.tsx attach the consented stream after React mounts the video. Keep one stream across practice phases. Guard playback with the session token, stop and allow retry on failure, timeout or device loss. Return to consent on page hide and dispose only on unmount.

## What worked

Playwright Chromium with a simulated video device and real local MediaPipe models showed a 640 pixel wide preview, updated framing feedback and inactive tracks after Turn off camera. Simulated permission denial showed recovery instructions and Return to reference worked.

## What failed

Before the fix the models loaded and the stream was active but videoWidth remained zero. A one-shot animation callback could miss the video element when React had not yet committed it. Browser playback errors were also ignored.

## Verification and next step

Run the SQLite server and open /practice/hello using Chromium with --use-fake-device-for-media-stream and --use-fake-ui-for-media-stream. Select Allow camera, check videoWidth > 0 and that the waiting message changes, then stop and verify the captured tracks have ended. Repeat with permission denied. npm run check passed. npm test passed 73 with PostgreSQL skipped. Physical webcam access was not tested.

## Follow-ups

Check browser and OS permission settings on the target device if startup still fails.
- [2026-12-21-06-simplify-bilingual-practice-feedback · Simplify bilingual practice feedback](2026-12-21-06-simplify-bilingual-practice-feedback.md)
