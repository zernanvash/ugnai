# UGN.AI | Android pilot workboard

**Updated 2 January 2027 · Remote testing on Android 14 emulator, physical comparison deferred**

[Release plan and weekly targets](docs/development-plan.md) · [Owner decision D10](docs/decisions.md#d10) · [Change history](docs/logs/README.md)

## Start here

The next deliverable is an installable Android test build. A tester should be able to find a sign, watch Habi, try one short camera exercise and retry. Google Play follows the pilot.

**Next task: A01.** Start by getting one real phone through the smallest complete technical demo. Run A02 alongside it because permissions and review may take longer than engineering. Leave games, cosmetic changes and new experiments parked.

**Remote checkpoint 0.4.0-dev** - [Dictionary navigation](docs/logs/2027-01-02-12-streamline-bilingual-dictionary-browsing.md), [600 Habi views](docs/logs/2027-01-02-13-verify-habi-rig-and-animation-framing-before-packaging.md) and [ten camera cycles](docs/logs/2027-01-02-11-profile-repeat-camera-sessions-on-the-synthetic-emulator.md) passed on the rig or emulator. Next remote checks are renderer recovery and longer memory sampling. Keep real-hand lag and first sign clearance open.

**Public engineering preview** - [Download latest APK](https://github.com/zernanvash/ugnai/releases/latest/download/UGNAI.apk). [Build 501](docs/logs/2027-01-02-14-deliver-verified-android-updates-through-github-releases.md) updated build 500 in place on Android 14. At the next physical checkpoint test one in-app upgrade on Infinix alongside tracking latency. D11 covers synthetic previews only.

## Queue

This is the only active task list. Ready means work can begin. Waiting names a dependency. Done requires linked evidence. One implementation item per developer at a time. The roles below are proposed responsibilities, not assignments to external people.

| ID | State | Lead | Task and evidence required |
| --- | --- | --- | --- |
| A01 | [Remote CPU emulator verified](docs/logs/2027-01-02-04-run-remote-android-checks-on-isolated-emulator.md) | Engineering | Compare Android delivery paths on one physical phone. Record an install, cold launch, one lookup, Habi playback and camera start/stop. Record failures and choose the path in the decision log. [Test plan](docs/development-plan.md#android-feasibility) |
| A02 | [Review pending](docs/logs/2027-01-01-03-assess-android-pilot-feasibility-and-hello-clearance.md) | Owner + reviewer liaison | Inventory pilot candidates, starting with Hello. Identify the source, permitted audience, license and signer permissions, attribution, variant and reviewers. Record only aggregate status and blockers here. |
| A03 | [Clean install and upgrade checked](docs/logs/2027-01-02-06-improve-dictionary-navigation-and-large-text-on-android.md), A01 pending | Engineering | Build a repeatable installable Android package. A clean install and upgrade both open the intended app with a visible build version and no development laptop dependency. |
| A04 | [Filtered navigation at 200% text](docs/logs/2027-01-02-06-improve-dictionary-navigation-and-large-text-on-android.md), A03 pending | Engineering | Ship the guest lookup flow inside the test build. Verify English and Filipino search, categories, distinct meanings, empty results, back navigation and connection loss. |
| A05 | [Hand inspection tested](docs/logs/2027-01-02-08-inspect-habi-hands-and-guard-per-word-playback.md), A02/A03 pending | Engineering + content | Load only permitted Habi assets. Test replay, slower playback, framing and unavailable states on a phone. Synthetic motion can test the player while A02 is open. |
| A06 | [Directional framing prompts tested](docs/logs/2027-01-02-10-clarify-accessible-framing-and-retry-guidance.md), sign exercise waiting for A05 | Engineering | Implement one opt-in, local camera exercise. Test grant, denial, retry, interruption and release on exit. Use synthetic input until the relevant human testing permissions are established. |
| A07 | Waiting for A02, A04, A05, A06 | Owner + engineering + reviewers | Complete the [pilot checklist](docs/development-plan.md#pilot-release-checklist) on the same build. Record the approval or hold decision before distribution. |
| A08 | Waiting for A07 approval | Owner + engineering | Run a limited tester pilot. Log blockers, fix and retest. Record a separate decision on Google Play preparation. |

## Weekly check-in

Review each Friday. Update the row, link the build or test log and move incomplete work forward explicitly. If a task is blocked, name who can unblock it and the next independent action. Do not mark a task done solely because its planned week ended.

| Review date | Evidence and outcome | Blocker or decision | Next action |
| --- | --- | --- | --- |
| 1 Jan 2027 | [Planning baseline](docs/logs/2027-01-01-02-prioritize-core-phone-release-and-consolidate-delivery-tracking.md) · [Android probe and camera evidence](docs/logs/2027-01-01-08-measure-offline-hand-tracking-on-android.md) | Android route undecided. Pilot content clearance pending. | A01 and A02 |
| 8 Jan 2027 | [Infinix tracking tests](docs/logs/2027-01-02-02-reduce-tracking-lag-and-clarify-android-performance-ui.md), [remote emulator](docs/logs/2027-01-02-04-run-remote-android-checks-on-isolated-emulator.md), [sample dictionary](docs/logs/2027-01-02-05-test-versioned-offline-dictionary-on-android-emulator.md), [large text and framing checks](docs/logs/2027-01-02-07-guide-a-private-camera-framing-check.md), [emulator regression](docs/logs/2027-01-02-09-automate-emulator-guest-and-habi-regression-checks.md), Chrome comparison pending | Record device, build, playback and camera results | Choose a route or schedule the smallest retest |

## Scope control

For a new request, identify the queue item it completes or the release blocker it removes. Otherwise add it to the [deferred list](docs/development-plan.md#deferred-work). The owner can explicitly change priorities. Record tradeoffs in [decisions](docs/decisions.md). Keep experiment details in logs.

[Archived web workboard](WORKBOARD-archive.md) · [Local setup](docs/handoff.md) · [Knowledge index](docs/README.md)
