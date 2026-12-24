# Signing avatars for UGN.AI

[Playback transitions](logs/2026-12-21-01-ease-habi-playback-through-neutral-rest.md) add 0.45 seconds each way at normal speed. Scrubbing retains original source frame numbers.

[Habi v2 armature prototype](logs/2026-12-20-25-prototype-habi-elbow-volume-and-forearm-twist-rig.md) - Compare `/lab/sign-library?rig=v2` with the original gallery. The original remains the default.

[Index](README.md) · [Decisions](decisions.md#d06) · [Character and rig brief](avatar-rig.md) · [Pilot](avatar-pilot.md)

**Product direction recorded 2026-12-16.** The owner wants contributors to
demonstrate signs privately and learners to see an animated character perform
the movement. The first two characters will be male and female and share a
rig specification. These are product decisions. The implementation below is
a proposal awaiting prototyping and review with Deaf FSL users.

**Current testing scope (2026-12-18).** The owner selected the [supplied boy rig](logs/2026-12-18-06-boy-model-signing-rig.md) for primary motion tests. Aya is paused. A [second boy rig](logs/2026-12-18-07-low-poly-boy-comparison.md) is under comparison. The two-presenter direction remains a longer-term proposal.

The [schoolboy](presenters/neon-schoolboy.md) now has a five-finger rig, expression controls and private animation trials. See the [workboard](../WORKBOARD.md) for current testing.

**Today** the app plays two abstract sample clips. Separate private
[upper-body studies](logs/2026-12-17-07-upper-body-reconstruction.md) use
diagnostic mannequins and [early cartoon models](logs/2026-12-18-05-cartoon-presenter-blockout.md). No finished signing character, conversion service,
avatar selector, or approved FSL animation exists yet.
The [current database](schema.md) covers the dictionary foundation.

## What the learner should see

Imagine two contributors demonstrate the same meaning in different regional
contexts. A learner sees two demonstrations with their own context, credits,
and review labels. Playing either one on a different character changes the
presenter. It never creates a third regional variant or a new contributor.
Only offer a character when its rendition is eligible for that demonstration.

The goal is a consistent frame, clear hands and face, and control over public
exposure of the signer. A common character must preserve each contributor's
timing, handedness, expression, and use of space. Determine with the community
whether the result is clear enough to teach from.

## Contribution journey

| Step | What the contributor does | What UGN.AI does |
| --- | --- | --- |
| 1. Choose a meaning | Find an existing entry or add one directly. Describe region and context. | Keep the meaning and demonstration separate. No voting or request queue. |
| 2. Give permission | Review who may process, compare, store, and publish each asset. Choose a public credit. | Explain retention and withdrawal before capture. Keep training and research export optional. |
| 3. Record or upload | Capture a short performance with face, hands, and upper body visible. | Offer framing feedback and a private preview. Flag obscured fingers, clipping, or ambiguous camera mirroring. |
| 4. Convert | Follow progress or leave and return. | Track movement, map it to the rig, render, and check the result. Report failures in plain language. |
| 5. Compare privately | Replay source and animation in sync. Accept, retry, record again, or discard. | Keep both views private. Show where tracking was uncertain. Never publish a failed attempt. |
| 6. Contribute | Confirm the accurate rendition and attribution. | Check permission and fidelity eligibility. Keep linguistic review visible as a separate status. |
| 7. Revise or withdraw | Correct context, replace a performance, or withdraw permission. | Preserve version history within retention limits. Recheck every dependent rendition and stop serving ineligible outputs. |

**Failure example.** A hand disappears behind the other hand. The tracker
reverses the fingers. Keep the rendition private, show the affected interval,
and invite a new recording. If a previous eligible version exists, continue
showing it. Otherwise the definition can remain available without a video.
Never substitute the original recording, even temporarily.

## Two kinds of review

| Question | Review target | What changes when it fails |
| --- | --- | --- |
| Does this performance express the intended FSL meaning in its stated context? | Attributed demonstration revision, evaluated by a qualified FSL expert | Record the linguistic decision and feedback on that revision. Preserve legitimate variations. |
| Does this character faithfully reproduce that performance? | Exact generated animation, evaluated against its source by authorized reviewers | Withhold that rendition and identify the lost detail. A rendering defect says nothing about the signer's linguistic accuracy. |

Keep the [existing linguistic labels](governance.md) separate from conversion
progress and fidelity findings. A contributor's preview helps catch mistakes.
It cannot grant expert status. Neither a high tracking score nor a verified
source automatically validates a new output.

**Proposed publication rule.** During the pilot all comparisons remain
private. After a successful pilot, community entries can be discovered before
expert review. Their public player may show only a permitted rendition that
passes the agreed fidelity checks. Show the linguistic status beside the
clip. If only one of two characters passes, offer that one and explain why
the other is unavailable. Decide who can clear fidelity checks with Deaf
reviewers before opening contributions.

## Two uses for a character

| Personal avatar | Dictionary presenter |
| --- | --- |
| Represents a learner in their profile, onboarding, and possibly future achievements. | Performs one recorded demonstration for a learner. |
| Future choices could include base model, skin tone, hair, clothing, compatible accessories, name, and profile pose. | Requires a tested rig, an eligible rendition, unobstructed movement, and adequate visual contrast. |
| The user may change their appearance without changing contributions or credits. | A preference can select among available renditions. It cannot authorize an untested combination. |

**Future onboarding concept** — Create account → choose a starting character
→ customize → preview → save → begin learning. Offer a default and a way to
skip or revisit customization. Keep public browsing available without an
account. The two initial models do not determine a user's identity. Additional
models can follow the same compatibility tests.

**Deferred choices** include a contributor-controlled raw-video publication
option, interactive camera angles, a personal avatar performing dictionary
signs, and a customization catalog. Any raw-video option requires a new
publication decision and explicit, separate consent. Existing private
submissions must remain private by default.

## What each team needs next

- **Community and research** — Define the [pilot](avatar-pilot.md), consent
  language, acceptable output, and who evaluates each dimension.
- **Character art and Blender** — Review the [concept sheets](presenters/README.md) and test
  a shared skeleton on difficult movements before finishing either model.
- **Backend and motion processing** — Keep source access private, prototype
  one motion sequence on both characters, and record exactly how each output
  was produced. See the [pipeline](avatar-rig.md#conversion-pipeline).
- **Neon** — Follow the [frontend handoff](../DESIGN.md). Design the current
  player for readable movement. Future flows remain concept work until the
  supporting API and product scope are agreed.
