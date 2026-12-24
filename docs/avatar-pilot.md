# Signing avatar feasibility pilot

[Avatar direction](avatars.md) · [Rig tests](avatar-rig.md) · [Governance](governance.md)

**Proposed study.** No participants have been enrolled and no results or
community approval are recorded. Decide with Deaf FSL co-designers whether
this approach is suitable for a teaching dictionary before scaling production.

## Questions

1. Can viewers understand the intended FSL meaning from each character as
   reliably as from the corresponding human performance?
2. Which features are lost in capture, retargeting, or rendering? Does one
   character introduce errors that the other avoids?
3. Do contributors feel more comfortable sharing a rendered performance?
   What privacy risks or representation concerns remain?
4. Can the workflow produce reviewable output at a practical cost on the
   devices and connections learners actually use?

## Protocol

1. **Agree on scope.** Invite Deaf FSL signers, educators, and qualified
   reviewers to choose 10–20 signs for a small exploratory trial with several
   consenting signers. Include one- and two-handed movements, crossings,
   contact, similar handshapes, palm turns, gaze, facial grammar, and torso
   shifts. Include contextual or regional differences where the group can
   evaluate them fairly. This sample cannot establish coverage of all FSL.
2. **Calibrate without personal data.** Run the same neutral articulation
   exercises on both characters. Fix obvious rig and framing defects first.
3. **Capture privately.** Confirm permission for recording, processing,
   reviewer access, and storage before each session. Explain withdrawal.
   Use coded study IDs. Keep identifying records and clips out of this repo.
4. **Prepare matched examples.** For each authorized source, produce both
   character renditions from one motion sequence. Record the model, rig,
   pipeline and camera versions. Include failed conversions in the counts.
5. **Test comprehension.** Present originals only to authorized evaluators.
   Hide labels and translations during interpretation. Vary order and use
   different viewer groups or separate sessions to reduce recall. Ask for
   the meaning in a preferred language or signed response. Predefine acceptable
   interpretations with FSL reviewers, including regional alternatives.
6. **Diagnose fidelity.** In a separate pass, compare synchronized footage.
   Mark the time, affected articulator, and whether an error changes meaning.
   Classify the cause as capture, tracking, retargeting, rendering, or uncertain.
7. **Collect experience feedback.** Test pause, replay, and slower playback
   on a phone and desktop. Ask contributors about willingness to share and
   what they believe is retained. Ask viewers where a human demonstration
   would be preferable. Record disagreements alongside consensus.

## Scorecard and release decision

| Measure | How to report it |
| --- | --- |
| Comprehension | Accepted interpretations divided by attempts for source, character A and character B separately. Show denominators and examples of ambiguity. |
| Fidelity | Count meaning-changing and cosmetic defects separately by handshape, orientation, location, movement, contact, timing, face, gaze, and body. |
| Robustness | Report failed conversions, retakes, reviewer disagreements and performance across signers and devices. |
| Experience | Summarize clarity, naturalness, trust, comfort, and willingness to contribute. Avoid claiming an increase without comparison evidence. |
| Operations | Record processing time, review effort, output size, cost per usable rendition, and playback failures. |
| Privacy | Test unauthorized access, withdrawal during processing, withdrawal after delivery, and cleanup of previews and cached derivatives. |

Agree on acceptance thresholds with participating reviewers **before**
scoring. Record them with the study scope and rationale. A known unresolved
meaning-changing error blocks that rendition even when aggregate scores
look good. Report results per character and movement type. If the source
itself is ambiguous, resolve that separately from animation quality.

At the end, recommend one of three outcomes with supporting evidence.

- Proceed to a limited pilot for tested signs and characters only.
- Repair specific failure modes and repeat the affected comparisons.
- Pause avatar publication and keep dictionary entries usable without video.
  Reconsider public human footage only through a separate consent decision.

## Research framing

Possible working title — *UGN.AI: Evaluating Shared-Rig Signing Avatars for
a Community-Driven Filipino Sign Language Dictionary*. Treat privacy,
comprehensibility, participation, and research novelty as questions to
investigate. Training a classifier is a later, independently consented study.

Reading leads from the design discussion include
[TESDA's FSL competency material](https://tesda.gov.ph/Downloadables/CS/MCC-Applying%20Filipino-Sign-Language-of-the-Deaf-Basic-Level-Level%20III.pdf#page=21),
[attitudes toward signing avatars](https://pubmed.ncbi.nlm.nih.gov/35222173/),
[sign video anonymization](https://aclanthology.org/2022.signlang-1.32/), and
[motion anonymization and semantic preservation](https://aclanthology.org/2026.signlang-1.10/).
Review these alongside [local initiatives](research.md#leads-from-the-handout).
Evidence from other signed languages cannot establish FSL comprehension.
