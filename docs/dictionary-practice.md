# UGN.AI | Explore Filipino Sign Language

[Owner direction](decisions.md#d09) / [Workboard](../WORKBOARD.md) / [Change record](logs/2026-12-20-02-dictionary-first-camera-practice-plan.md)

## What we are testing

Can a first-time visitor find a sign, understand a demonstration and improve one observable part of their attempt without a teacher operating the app? Design for Filipino beginners of all ages, including children. The owner chose a large browsable collection and a small camera pilot on 2026-12-20. The locations, wording, pilot counts and engineering choices below are proposals.

## One visit

Imagine a learner opening the app, choosing the palengke and finding Tinapay / Bread. They watch Habi at full speed, slow down a tricky section and choose Try it if this demonstration supports practice. A framing guide helps them fit their upper body and hands in view. They try once, get a single cue, replay and try again. Back returns to the same market shelf. Bread is a browsing example. Its suitability for practice is unconfirmed.

| Screen | Primary action | Always available |
| --- | --- | --- |
| Neighborhood | Choose a labeled place | Search in Filipino or English, switch to list |
| Category shelf | Open a picture and word card | Filter to camera-ready entries, change category |
| Entry | Watch an approved rendition | Definition, usage, review status, credits, region, variants, replay, slow speed |
| Practice | Start a short attempt explicitly | Reference, visual countdown, stop, camera-free return |
| Result | Try the one suggested change | Replay the relevant segment, retry or return to browsing |

Keep a single illustrated scene with large hotspots, simple labels and Habi as a guide. Borrow the exploratory feel of desktop educational software. Avoid nested windows, tiny controls, sound-only instructions and compulsory intros. All actions must work by keyboard and touch. Provide visible focus, text cues alongside color, reduced motion, a usable narrow-screen list and no required audio. Keep hands, face and torso unobscured during playback.

| Proposed place | Category | Candidate content from local labels |
| --- | --- | --- |
| Bahay | Tao at Pamilya | Mother, father, parents |
| Palengke | Pagkain | Bread, egg, rice |
| Tindahan | Inumin | Milk, coffee, tea |
| Paaralan | Bilang at Kulay | One, two, blue |
| Plasa | Pagbati | Hello, thank you, good morning |
| Bakuran | Hayop | Separate examples needed. Food labels do not establish animal meanings. |

Give each concept one dictionary identity even when it appears in several places. Preserve regional and contextual alternatives. No account or course completion required. Keep the existing course and studio routes intact. Mark structured learning as Under development in navigation when the new home ships. Pause XP, administration and course expansion for this milestone.

## What an entry can offer

1. **Browse** shows text, attribution and review status. Community submissions stay discoverable. Never fabricate a sign or turn a fixture into teaching content.
2. **Watch** requires a permitted, reviewed animation of a specific demonstration revision. Provide playback without camera access. Withhold an unavailable rendition and explain why.
3. **Practice** additionally requires reviewed reference examples, measurable features, approved wording and successful tests for that variant. Recheck availability on entry and before feedback. A withdrawal or changed revision must disable stale practice. Show camera-ready status separately from linguistic validation.

## Habi without Blender

The [existing lab](../apps/web/app/lab/motion-capture/MotionCaptureLab.tsx) already loads local video, extracts MediaPipe frames, and drives the [existing Habi model](../apps/web/public/lab/UGNAI-Habi.glb) through [Three.js retargeting](../apps/web/lib/motion/retargetThree.ts). This establishes a private playback path. A reusable reviewed animation library and assessment engine still need implementation.

- Start privately with FSL-105 video because the existing extractor accepts video. Check [source records](../research/ATTRIBUTION.md) and [intake limitations](logs/2026-12-17-04-inspect-downloaded-fsl-datasets.md). Treat transactional arrays separately until landmarks, timing, mirroring and nonmanual information are understood. Never combine unrelated sources by filename alone.
- Shortlist Hello, Thank You, Yes and No for inspection because both collections have relevant examples. Pick one after checking visibility, signer diversity, context and reviewer input. No label establishes a correct reference by itself.
- Prepare once. Extract time-stamped hands, upper body and face. Flag missing landmarks, confirm handedness, trim idle frames and normalize. Keep original footage, landmarks and derived comparison templates private and outside the public site. Track source, permissions, credit, concept, variant, demonstration revision, rig version and review decisions.
- Render Habi in the existing browser scene. For the first public player, propose an approved pre-rendered animation with replay and speed control so visitors need no tracking model for browsing. Test export and playback separately. Preserve private motion for internal quality review only, subject to permissions.
- Compare source and rendition privately with Deaf FSL reviewers. Check handshape, orientation, location, motion, facial expression, timing and body cues. Reject or repair ambiguous renders. If the rig loses a meaningful cue, keep the word browse-only. Respect [avatar review](avatar-pilot.md) and [consent](governance.md), including separate permissions for redistribution and ML use.

## Practice and feedback contract

The selected sign and variant are known. Start by comparing that target, without a general classifier. Keep recognition and performance assessment separate. Habi demonstrates. Measure the learner from observed landmarks before avatar smoothing, inferred joints or IK can hide missing data.

1. Load the tracker only on explicit practice intent. Explain local processing and request video only. Provide a visual guide and a ready button. Avoid recording, uploading or retaining learner video or landmarks. Release tracks on exit, navigation and cancellation. Denial returns to the reference.
2. During framing show a single live cue such as "Ipasok sa frame ang mga kamay" / "Bring your hands into view." Confirm visibility of the required body parts for this sign. Use a visible countdown and a short, sign-specific window with retry.
3. Normalize position and scale to the torso. Start with reviewer-selected features such as hand location, direction or finger bend. Compare the observed sequence to several permitted examples. Test time alignment for different speeds while preserving meaningful repetitions, holds and direction. Keep display mirroring separate from anatomical handedness.
4. Return one of three outcomes. **Unclear capture** gives a framing retry without judgment. **Close on checked features** names the observed match. **Try one adjustment** names a single reliable difference, with replay. Example only, "Try starting a little higher." Never infer a precise correction from a generic similarity score. Unsupported cues, unfamiliar variants and ambiguous results should prompt a comparison or retry.
5. Keep comparison on-device only when distribution of any required derived data is authorized. Prefer compact reviewer-approved feature ranges over shipping individual motion traces. If permissions or reliability are unresolved, disable automatic assessment and offer side-by-side self-practice.

## Build order and evidence

| Order | Deliverable | Check before expanding |
| --- | --- | --- |
| 1 | Map locally available labels to existing concepts and list missing rights, review and animation assets | Every displayed badge has evidence. Count unique concepts and variants separately. |
| 2 | Build the illustrated neighborhood, list, search and one entry using the existing dictionary | The same entry opens from all three paths. Back preserves location. Keyboard, narrow-screen and denied-camera flows work. |
| 3 | Convert one permitted example to Habi privately, then verify playback and fidelity | Reviewers understand the intended sign without a revealing title. No private source goes into the public bundle. |
| 4 | Add live framing and one short attempt for that sign | Test missing hands, occlusion, poor light, stillness, left/right signing, slow attempts and camera shutdown. Unusable input never earns a movement verdict. |
| 5 | Validate one feedback rule, then consider 3 to 5 practice signs | Compare feedback with independent expert judgments on held-out signers. Include acceptable alternatives, near misses and unrelated movements. Track false corrections, false acceptance, abstentions and latency per sign. Agree thresholds with reviewers before enabling tips. |

**Most important test:** Can a beginner act on the cue and produce an improvement that an independent reviewer also sees? If that fails, improve the reference or cue before adding signs. Keep the rest of the dictionary usable while practice is experimental.

## Open decisions

Which category should lead the demo? Which examples have confirmed reuse permissions and reviewer availability? Which observable features are essential for the first selected variant? Resolve those with contributors and Deaf educators. The first milestone requires no hosted writes, new model training, replacement rig or Blender work.
