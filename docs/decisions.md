# Decision log

[Index](README.md) · [Open questions](research.md)

The initial directions came from the owner on 2026-12-16. Later entries record their own dates.
They record project intent. Community endorsement remains undocumented.

## D01

**Use UGN.AI.** The name combines the Tagalog word *ugnay* with AI.
Retain FSL Commons only when identifying the [original brief](brief.md).

## D02

**Build around the community dictionary.** A concept can have multiple
demonstrations because usage varies by context and community. Support
direct submissions and preserve revisions. See [dictionary](dictionary.md).

## D03

**Reserve linguistic validation for qualified FSL experts.** Discovery
before review makes participation possible. Explicit status labels let
readers identify verified versions. See [governance](governance.md).

## D04

**Separate publication from training permission.** Contributors may allow
public viewing without agreeing to model training. Track each purpose separately.

## D05

**Start with the web.** A browser experience can serve desktop and mobile
users while avoiding simultaneous maintenance of native clients. The
[technology choices](technology.md) remain proposals.

## D06

**Keep original recordings private for the first avatar release.** The owner
wants a consistent public presentation that conceals the recorded face and
surroundings. Publish eligible animations only. A failed conversion cannot
fall back to raw footage. A future opt-in for sharing originals is deferred.
See [the contribution journey](avatars.md#contribution-journey).

## D07

**Design two original presenters with a shared rig specification.** The owner
chose one male and one female character. Reuse motion while checking fidelity
on each model. The [art direction, names and tools](avatar-rig.md) are proposals.

## D08

**Reserve personal avatar creation for a later phase.** The owner envisions
game-style onboarding where users choose and customize their own character.
Keep [profile identity and dictionary presentation](avatars.md#two-uses-for-a-character)
independent. This direction does not expand the current frontend assignment.

## D09

**Put the FSL dictionary and guided camera practice first.** On 2026-12-20 the owner chose Filipino beginners of all ages, including children, and a broad browsable collection with a smaller set of camera-enabled signs. A learner chooses a category and concept, watches an example and tries it on camera. Use the playful discovery of older educational Windows programs as inspiration. Preserve the course platform as under development. This supersedes the camera-free prototype priority in [the earlier handoff](logs/2026-12-18-31-prioritize-camera-free-learning.md).

See the [prototype plan](dictionary-practice.md). In follow-up answers the owner selected an illustrated Filipino neighborhood with equivalent list and search, live framing tips followed by a single movement tip, and a trial of the downloaded references with the existing Habi avatar without Blender. Specific signs, thresholds and reference permissions require further review. This is a product direction from the owner, with no claim of community validation.

## D10

**Ship the core Android pilot first.** On 1 January 2027 the owner selected an installable Android app for pilot testers, then Google Play. Keep dictionary discovery, Habi demonstrations and a small camera practice pilot together. Use flexible weekly checkpoints and postpone miscellaneous features. This advances the phone milestone beyond the web-first stage in D05 and retains the learner journey in D09.

The [release plan](development-plan.md) proposes a schedule and acceptance checks. The platform technology, vocabulary release set, hosting, approval dates and store launch remain open. This decision grants no data rights and records no community endorsement.

## D11

**2 January 2027. Public Android engineering updates.** The owner approved
publishing the synthetic engineering APK on GitHub. Use a distinct preview
package and signing identity. Offer verified upgrades on launch with
explicit download and Android installation approval. Checks disclose normal
request metadata to GitHub. Camera processing stays local. The offline debug
probe remains separate.

[Release evidence](logs/2027-01-02-14-deliver-verified-android-updates-through-github-releases.md) and the
[operator guide](../apps/android-probe/README.md#public-engineering-preview)
cover the channel. This approval excludes research assets, reviewed internal
clips, learner scoring and production or Play distribution. D10 pilot gates
remain in force.
