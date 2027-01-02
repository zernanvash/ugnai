# Assess Android pilot feasibility and Hello clearance

2027-01-01 · [All changes](README.md)

**Prior context** — [2027-01-01-02-prioritize-core-phone-release-and-consolidate-delivery-tracking](2027-01-01-02-prioritize-core-phone-release-and-consolidate-delivery-tracking.md)

## Goal and changes

Started A01 and A02 on the [workboard](../../WORKBOARD.md). Evaluated the [Android plan](../development-plan.md#android-feasibility) against the current implementation. No runtime or deployment changes.

## What worked

**Proposed first trial**. Compare Android Chrome with a minimal installable Android WebView shell against the same controlled HTTPS test origin. Reuse the existing React player and practice components so the two runs isolate container differences. Restrict navigation and camera permission to the test origin, require an explicit gesture and Android permission, deny audio and release tracks on background. A dedicated native renderer and capture pipeline would need separate rig and landmark parity tests. Reconsider that cost if WebView fails playback or camera lifecycle checks.

Keep Next.js server rendering, contentDatabase queries, account cookies and consent checks on the server. The dictionary pages query data at request time and the pilot preview API reads private files and returns 403 in production. A static copy would lose these dependencies. Use a synthetic movement and fixture word for device engineering until clearance. Keep the production block intact.

**Hello / Kumusta clearance**. apps/web/lib/neighborhood.mjs identifies Transactional FSL v2, HELLO, credited to Franz Columna and Angela Cardano (2025), labeled CC BY 4.0 in the app. This attribution is provisional. Only private local research is currently enabled. External tester distribution remains on hold. Owner to match the exact source take to archive terms, signer permissions for derivative distribution and required credit. Record the regional variant if known. A qualified Deaf FSL educator must review the variant and an independent reviewer must compare Habi against the original. Reviewers and variant remain unconfirmed. The synthetic database fixtures cannot establish clearance. Keep V3 disconnected.

## What failed

ADB listed no physical phone. The installed API 34 Pixel profile timed out on a pending snapshot operation in read-only mode. A fresh isolated profile located the x86_64 image but exited before ADB registration. No locks removed or host virtualization settings changed. No device performance claims or packaging decision.

## Verification and next step

Node 24.13.0 passed all 22 tests in encyclopedia.test.mjs, deterministic-playback.test.mjs and practice-coach.test.mjs. These cover logic only. Connect an authorized Android phone and run the paired test below before closing A01.

## Follow-ups

Record phone model, Android and runtime versions, build and network. For each runtime time cold launch, search Kumusta and Hello, replay and slow Habi, deny then grant camera, stop, background, resume and retry. Check camera indicator, frame drops, inference latency, crashes and memory pressure. Leave any unmeasured field open. Record the delivery decision after comparing both runs.
- [2027-01-01-04-build-isolated-android-device-probe · Build isolated Android device probe](2027-01-01-04-build-isolated-android-device-probe.md)
- [2027-01-02-08-inspect-habi-hands-and-guard-per-word-playback · Inspect Habi hands and guard per-word playback](2027-01-02-08-inspect-habi-hands-and-guard-per-word-playback.md)
