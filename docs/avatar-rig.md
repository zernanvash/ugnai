# Character art, shared rig, and motion pipeline

[Product direction](avatars.md) · [Pilot tests](avatar-pilot.md) · [Current schema](schema.md)

**Design brief, not an implemented asset specification.** Two original
characters sharing one animation rig specification are confirmed. Names,
appearance, file formats, toolchain, and the technical details below are
proposals. Resolve them through the first prototype.

**Current testing scope (2026-12-18).** The owner selected the [supplied boy rig](logs/2026-12-18-06-boy-model-signing-rig.md) for primary motion tests. Aya is paused. The two-presenter direction remains a longer-term proposal.

## Character sheets

[Habi and Aya concept sheets and Neon handoff](presenters/README.md)

Aim for two approachable Filipino young adults in the same cartoon style.
Test flat cel shading and outlines on the shared 3D rig. Check that outlines
leave narrow gaps between fingers visible at phone size. Use natural hand proportions and readable facial features.
Invite Filipino Deaf artists and signers to critique the designs and names.

| Direction | Male character | Female character |
| --- | --- | --- |
| Working name | Habi | Aya |
| Expression study | Warm, confident | Friendly, expressive |
| Hair study | Short textured black hair | Tied-back black hair |
| Wardrobe study | Plain forest-green shirt | Plain deep-teal shirt |

For each character, prepare front, side, back, and three-quarter views at a
common scale. Include a full-body A-pose, a close upper-body playback crop,
palms and backs of both hands, a thumb-opposition study, neutral face, raised
and lowered brows, gaze changes, and mouth shapes. Compare both characters
under the same lighting, camera, and background. Show the palette and garment
silhouette. Keep any UGN.AI mark subtle and away from the signing area.

Test a warm light background and a darker alternative. Check hand contrast
against both clothes and face across skin tones. Avoid sleeves covering wrists,
gloves, dangling accessories, hair hiding brows, or exaggerated head and hand
sizes. Allow broader profile styling where no signing is shown.

## Shared rig v1 proposal

The [first hand study](logs/2026-12-17-01-blender-bridge-and-neutral-rig-test.md)
checks a shared action on two scaled test rigs. A [private two-sample replay](logs/2026-12-17-06-hello-and-thank-you-motion-transfer.md)
now tests recorded hand coordinates. Full character modeling, extraction
from video, contact accuracy and FSL evaluation remain open.

The **rig** is the skeleton and controls that move the character. **Retargeting**
maps a captured performance onto that rig. Each model can have its own mesh,
skin weights, and corrective shapes. Both must interpret the same movement
consistently.

| Area | Common contract | Test on both characters |
| --- | --- | --- |
| Rest pose and space | One A-pose, documented axes, scale, origin, left/right convention, bone hierarchy, names, and local rotations | Overlay skeletons, raise one hand, then verify the export preserves the intended side. |
| Arms and torso | Spine, chest, neck, head, clavicles, upper arms, forearms, wrists and shoulder motion | Turn the torso, cross arms, and lift a hand toward the forehead without collapsing the shoulder. |
| Hands | Five individually articulated digits per hand, independent joint bends, finger spread, thumb opposition and wrist rotation | Compare fingertips, palm orientation, finger gaps and hand-to-hand contact frame by frame. |
| Face | Shared named controls for brows, eyelids, gaze, lips, jaw and cheeks. Preserve asymmetry where supported. | Animate gaze, mouth and brows independently and in sync with a hand movement. |
| Contact and timing | Per-model reach calibration, consistent timestamps, explicit contact targets and holds | Test fingertip-to-chin contact and a two-hand hold. Flag gaps, penetration, or timing drift. |
| Export | Versioned rig manifest, supported controls and model version. Test GLB interchange. | Reload in Blender and a browser viewer. Check missing tracks, scale, handedness, and facial motion. |

Identical bone names alone cannot preserve contact across different proportions.
Prefer matching functional proportions initially. Build an automated compatibility
check for missing bones, parent mismatches, invalid transforms, and absent face
channels. Pair it with human inspection of contacts and meaning. Start with
neutral test motions, clearly labeled as technical exercises.

## Conversion pipeline

```text
Private recording + permitted purposes
    → timed hand, face, gaze, and body observations
    → normalized motion with uncertainty and contact markers
    → retarget to each compatible character
    → render separate previews
    → private comparison and fidelity review
    → eligible public animation + credit + linguistic status
```

1. **Capture.** Record frame times, orientation and whether the preview was
   mirrored. Establish handedness explicitly. Exclude background audio from
   public output. Keep original pixels and identifying metadata out of previews
   intended for public use.
2. **Extract.** Prototype MediaPipe hand, pose and face tracking with Python,
   OpenCV and NumPy. Retain confidence and missing-frame information. Explore
   browser extraction later to reduce transfer of identifiable recordings.
3. **Normalize.** Map movement relative to the signer while preserving
   meaningful direction, relative position, speed, holds and facial timing.
   Compare before and after smoothing. Mark ambiguous depth and overlaps
   instead of silently inventing missing movement.
4. **Retarget.** Map one motion sequence to both rigs. Use joint limits and
   contact controls to check reach. Inspect one failed frame on both models
   to distinguish a tracking error from a rig-specific error.
5. **Render.** Prototype with Blender and Python. BlenderMCP can help author
   assets when available. A worker could later run Blender headlessly and
   encode MP4 or WebM through FFmpeg. Keep each job retryable and validate
   current permission again before releasing its output.
6. **Deliver.** Prefer a fixed, tested camera and rendered video for the first
   trial. Keep hands, face and torso in frame. Reuse the web video player.
   Investigate Three.js or React Three Fiber and GLB or VRM for later
   interactive playback. A view unseen by the original camera may expose
   uncertain depth. Evaluate each additional angle before offering it.

Motion reconstruction can reproduce an unfamiliar regional sign without
assigning a word label. Recognition predicts a possible meaning. Learner
assessment evaluates performance. Test these capabilities separately.

## Alternatives and tradeoffs

| Approach | Benefit | Main question to test |
| --- | --- | --- |
| 2D puppet | Smaller initial art pipeline | Can it represent depth, palm turns and occlusion accurately? |
| Stylized 3D with shared rig | Explicit controls, reusable motion, two presenters | Can a single camera and two rigs preserve the same meaning? |
| Generative video | Potential visual flexibility | How would reviewers detect invented fingers or changed timing? Keep outside the first teaching trial. |
| Pre-rendered clips | Consistent playback on modest phones | What are the render time, storage cost and re-review burden per character? |
| Interactive client rendering | Viewer control and possible reuse of small motion files | Can devices sustain playback, and can motion distribution respect consent? |

## Proposed data boundaries

Keep concept → demonstration → revision as the dictionary backbone.
The example below describes relationships only. It creates no SQL tables.

```text
demonstration revision
  └─ private source recording
       └─ normalized motion sequence
            ├─ job + model A + rig version → rendition A → fidelity reviews
            └─ job + model B + rig version → rendition B → fidelity reviews
```

| Candidate records | Information to preserve if needed |
| --- | --- |
| source_recordings, motion_sequences | Source revision, private storage references, permission scope, processing version, capture conventions, confidence and retention deadline |
| avatar_rigs, avatar_models | Rig contract version, model version, calibration, asset license and compatibility results |
| animation_jobs, generated_animations | Input IDs, processing and renderer versions, camera preset, output reference, job state and failure reason |
| animation_reviews | Exact rendition, reviewer, fidelity outcome, problem intervals and feedback |
| user_avatars, avatar_customizations, avatar_items | Future profile selections and allowed combinations, independent of contribution ownership |

Reuse [existing records](schema.md) where they fit. The current permissions
model does not independently represent transformation consent, private reviewer
access, and publication of derived animations. Resolve these gaps before real
uploads. Keep raw sources outside public playback paths. Consider separate
private storage for sources and derived motion, with controlled delivery of
eligible renders. Cloudflare R2 is a candidate.

Changing a model, rig, or motion creates a new rendition for review. Keep the
prior eligible output available while checking its replacement, unless rights
have been withdrawn. Never silently carry over a fidelity decision. Store only
what the contributor has authorized retaining. Reproducibility cannot override
a deletion commitment.
