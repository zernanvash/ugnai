# UGN.AI | Android release plan

[Active workboard](../WORKBOARD.md#queue) · [D10](decisions.md#d10) · [Governance](governance.md) · [Earlier web plan](web-prototype-plan.md)

## Current priority

[Engineering preview updates](logs/2027-01-02-14-deliver-verified-android-updates-through-github-releases.md) are live under [D11](decisions.md#d11). The 8 January checkpoint includes checking the next signed upgrade on the Infinix. This channel is separate from A07 pilot approval.

On 1 January 2027 the owner chose an **installable Android app for pilot testers**, followed by Google Play. The pilot must include the bilingual dictionary, Habi and a small camera practice experience. Weekly checkpoints are flexible. The dates, technical approach, device coverage and initial Hello candidate below are planning proposals. No public launch date or community approval has been set.

**Success means a beginner can complete one whole learning attempt on a phone without developer help.** Record whether each tester could find a word, understand the demonstration, open or decline the camera, finish an attempt and retry. Record where help was needed. Measure accessibility and comprehension separately from recognition performance.

[A01 emulator evidence](logs/2027-01-01-08-measure-offline-hand-tracking-on-android.md) covers synthetic playback, front camera lifecycle and offline hand inference. The [first Infinix run](logs/2027-01-02-01-test-android-probe-on-infinix-x6731.md) confirmed hand detection. The [speed test](logs/2027-01-02-02-reduce-tracking-lag-and-clarify-android-performance-ui.md) confirmed release on Home and manual restart behavior. The 8 January checkpoint still needs repeated lifecycle checks, a same-phone Chrome comparison and A02 clearance review.

[Android 0.1.0-dev](logs/2027-01-02-05-test-versioned-offline-dictionary-on-android-emulator.md) exercises A03 packaging and A04 guest discovery early on an emulator. Phone verification, delivery choice, signing ownership and content approval remain open.

[Android 0.2.0-dev](logs/2027-01-02-07-guide-a-private-camera-framing-check.md) adds an optional framing check. [Clean install and large text](logs/2027-01-02-06-improve-dictionary-navigation-and-large-text-on-android.md) were exercised on Android 14 emulators. A06 still needs a permitted sign and reviewed guidance.

[0.3.0-dev](logs/2027-01-02-08-inspect-habi-hands-and-guard-per-word-playback.md) adds hand inspection, a gated loader with no released sign clips, [automated emulator checks](logs/2027-01-02-09-automate-emulator-guest-and-habi-regression-checks.md) and [framing prompts](logs/2027-01-02-10-clarify-accessible-framing-and-retry-guidance.md). Content clearance and physical comparison remain open.

## First walkthrough

1. Install and launch the pilot build. Browse without an account or camera prompt.
2. Find a category or search by English or Filipino. Check that the two meanings of Light remain distinguishable.
3. Open an eligible concept. Read the meaning, context, variant and review state. Watch Habi, slow down and replay. Entries without permitted demonstrations remain browsable.
4. Choose camera practice on an eligible sign. Read a short explanation first. Declining must return to a working reference.
5. Frame the hands, make one attempt, then see a single supported movement cue or an honest retry message. Stop the camera and retry or return to the same results. No percentage grade or claim of FSL correctness.

## Starting evidence

| Existing work | What remains to prove |
| --- | --- |
| [Web encyclopedia](logs/2026-12-24-02-build-encyclopedia-discovery-and-review-loop.md) with 53 fixture concepts | Android navigation, data source and a non-simulated pilot set. Fixture review badges cannot establish approval. |
| [Private library](logs/2026-12-24-03-integrate-private-habi-encyclopedia-and-review-activities.md) with 131 animations grouped into 117 concepts | Per-variant rights, source consent, animation fidelity, Deaf FSL educator review and clearance for the intended audience. The 53 and 117 are overlapping inventories. |
| [Habi inspection](logs/2026-12-24-07-build-smart-habi-inspection-and-section-replay.md) tested in a browser | Physical phone frame rate, thermal behavior, hand visibility and repeated playback. |
| [Hello movement coach](logs/2026-12-21-06-simplify-bilingual-practice-feedback.md) and [simulated recognition](logs/2026-12-23-02-prepare-independent-evaluation-and-simulated-live-recognition.md) | Camera lifecycle and cue reliability on real devices. The pilot can use guided practice for a known sign. V3 automatic sign identification remains separate and requires [independent evaluation](v3-independent-evaluation.md). |

For the 8 January checkpoint, [0.4.0-dev browsing](logs/2027-01-02-12-streamline-bilingual-dictionary-browsing.md) and [Habi projection checks](logs/2027-01-02-13-verify-habi-rig-and-animation-framing-before-packaging.md) are ready for phone review. A01 still needs hardware measurements. A02 still needs a cleared sign.

## Proposed weekly timeline

Week 1 starts after the 1 January planning checkpoint. Review the evidence each Friday in the [workboard](../WORKBOARD.md#weekly-check-in). Reforecast when a dependency slips. Week 6 is a decision point, not a promised launch.

| Friday | Focus | Demonstrate or decide |
| --- | --- | --- |
| 8 Jan | A01 and A02 · Feasibility | Show one Android device test, choose the delivery route and identify the first content candidate and review dependencies. |
| 15 Jan | A03 · Packaging | Install, cold-start and update a versioned internal build. Document signing ownership and repeatable build steps without storing keys. |
| 22 Jan | A04 · Discovery | Walk through bilingual lookup, categories, concept details and reliable return navigation on the phone. |
| 29 Jan | A05 · Habi | Play and replay an allowed animation at two speeds. Verify the unavailable and slow-network cases. Review content readiness again. |
| 5 Feb | A06 · Practice | Demonstrate one opt-in attempt, safe refusal, a retry and clean camera shutdown. Separate engineering tests from human review. |
| 12 Feb | A07 · Pilot decision | Review the complete build and release checklist. Approve limited distribution or name the remaining blockers and next review date. |
| After approval | A08 · Pilot and Google Play | Run the pilot, review findings and retest fixes. Schedule store preparation only after the owner accepts the evidence. |

## Android feasibility

The current client is in apps/web. First compare reusing the web client in an Android container against a dedicated Android client using the same API. Flutter is one candidate. Build only the smallest viable trial first. Avoid a second full implementation until the trial exposes a concrete blocker.

- Record device model, Android version, build identifier, runtime and test network. Keep personal device IDs and recordings private.
- Check the existing Next.js server routes, data access and cookies. Document which server functions must stay hosted. An APK cannot rely on the developer's localhost, private lab routes, packaged database credentials or an assumed static export.
- Use a permitted test asset and a safe test data source. Exercise one bilingual lookup, Habi rendering, background/resume, permission denial and camera release. Capture cold-start time, visible frame drops, inference latency, crashes and memory symptoms. Compare device behavior with the web baseline.
- Record the chosen path, reason, limitations, fallback and next task. If a physical device is unavailable, report emulator evidence separately and leave the physical check open. No hosting provider or deployment to ugnai.tech is assumed.

## Pilot release checklist

All items below are open. Record evidence and the decision in A07. A technical prototype may use clearly marked fixtures internally. Keep it separate from the tester release.

- [ ] A tester can install and update a signed, versioned Android build. Check the lowest intended device and another representative phone. Record the tested Android range, release owner and recovery build.
- [ ] The first walkthrough succeeds with real pilot content. Test readable text, screen reader labels, touch targets, muted use, larger type, loading, offline errors and back navigation.
- [ ] At least one end-to-end practice sign has audience-specific clearance. Verify variant meaning, attribution, animation fidelity and cue wording with qualified Deaf FSL reviewers. Replace or hold Hello if unsuitable. Keep unapproved variants out of the build and endpoints.
- [ ] Camera requests are explicit and video-only. Confirm local processing, no unexpected storage or transfer, and shutdown on stop, background, navigation and errors. Test poor framing, a stationary hand and a different motion. Unclear input must not earn a positive cue.
- [ ] Review [participant materials](evaluation/participant-instructions.md), facilitator responsibilities, retention, deletion, withdrawal and support contacts. Agree an age-appropriate participation plan before involving children. No automatic permission for model training.
- [ ] No private source recordings, archive files, lab tools, test approvals or secrets in the distributed build. Run relevant automated tests and device checks against the same release revision. Record defects, unresolved risks and owner approval.

For Google Play, recheck applicable publishing requirements at submission time. Prepare the signed release bundle, listing, screenshots, audience and privacy information, support path and rollback plan. Store publication is a separate owner decision.

## Deferred work

Keep existing features available where appropriate. Defer new games, rewards, cosmetic redesigns, avatar customization, Aya rollout, full course management, cross-device progress, contribution expansion, broad recognition, offline packs, iOS and dataset exports. Preserve the community dictionary mission and review history. Accessibility, privacy, correctness and release-blocking fixes remain in scope.
