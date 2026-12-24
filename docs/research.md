# Research questions

[Index](README.md) · [Brief](brief.md) · [Decision log](decisions.md)

These questions arise from the initial handout and avatar discussion.
The [avatar pilot](avatar-pilot.md) proposes a comparison of source performances
and two character renditions. No pilot findings are recorded yet.

| Open question | Evidence needed |
| --- | --- |
| How should regional and contextual variants be named and grouped? | Examples reviewed with Deaf signers from different communities and FSL educators |
| What makes search, video playback, and contributions accessible? | Observed tasks and feedback from intended users across devices |
| Who qualifies reviewers and resolves disagreements? | Community governance discussions and documented review criteria |
| Which versions remain visible after correction, rejection, or withdrawal? | Moderation scenarios reviewed alongside consent and retention rules |
| What permissions cover landmarks, research exports, and later withdrawal? | Contributor consultation and a review of licensing, privacy, and applicable law |
| What would distinguish UGN.AI from existing work? | Dated comparison of real workflows and documented unmet needs |
| How can feedback account for legitimate signing differences? | Expert assessments of multiple references and evaluation across signers |

## Open FSL datasets

Reviewed publisher records on 2026-12-17. The [local archive audit](logs/2026-12-17-04-inspect-downloaded-fsl-datasets.md)
found 1,107 arrays of shape 75 × 225. Use observed dimensions for processing.
The table below describes publisher claims.

| Source | Published contents | First experiment |
| --- | --- | --- |
| [FSL-105 v2](https://data.mendeley.com/datasets/48y2y99mb9/2), Isaiah Jassen Tupal, De La Salle University | 2,130 four-second videos, 105 signs, 640×360, labels and split CSVs | Compare a source clip with tracking and both rigs. Check finger visibility at this resolution. |
| [Transactional Filipino Sign Language v2](https://data.mendeley.com/datasets/jdyrr7cm4z/2), Franz Columna and Angela Cardano, Mapúa University | 1,065 MediaPipe Holistic coordinate samples in NumPy format across 26 classes | Inspect landmark order, retained channels, coordinate conventions and timing. Identify padding to 100 frames and distinguish flipped or scaled samples before replay. |

Both records specify [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Credit the creators, link the dataset version and license, and describe changes.
Check participant permissions under [project governance](governance.md) before
training or public release. The datasets are independent. No source-to-motion
pairing or expert review of rendered output has been established.

## Leads from the handout

Investigate [mag-FSL](https://www.magfsl.org/), [MCCID FSL SignLab](https://signlab.mccid.edu.ph/),
and Benilde's Center for Education Advancement of the Deaf and FSL Signbank
before claiming novelty. Review Republic Act No. 11106 and applicable privacy
requirements with qualified guidance. These are leads, not verified findings.

For each finding, record the question, date, source, observation, limits,
and any resulting decision. Avoid identifying participants in these notes.
