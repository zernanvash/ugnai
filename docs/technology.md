# Technical proposals

The [avatar pipeline](avatar-rig.md) brings motion reconstruction forward
for feasibility testing. It can transfer a performance without predicting
its vocabulary label. Recognition and practice assessment remain separate.

[Index](README.md) · [Research](research.md) · [Governance](governance.md)

**Status** — The [architecture draft](architecture.md) narrows these candidates
for the first milestone. No stack or schema has been adopted.

| Area | Candidates |
| --- | --- |
| Accessible web client | Next.js, TypeScript, Tailwind CSS |
| API and persistence | FastAPI, SQLAlchemy, PostgreSQL |
| Identity | Auth.js or Supabase Auth |
| Video and hosting | Cloudflare R2, VPS or Cloudflare hosting |
| Camera and landmarks | MediaDevices, MediaPipe |
| Model experiments | Python and PyTorch |

The proposed data model separates vocabulary from sign entries. It also
needs versions, reviews, attribution, categories, roles, discussions,
reports, and permission records. See the [dictionary example](dictionary.md)
for behavior any schema must support.

## Two different learning questions

- **Recognition** asks which sign a sequence might represent. Static hand
  classification is a limited experiment. Temporal models such as LSTMs
  or TCNs could use normalized movement sequences.
- **Practice feedback** asks how a learner's movement compares with relevant
  references. Temporal alignment, joint angles, or dynamic time warping
  are candidates for investigation. Recognition alone cannot establish
  accurate performance.

Facial expression, body movement, orientation, and space may carry meaning.
Record model limitations and seek human review of suggestions. Respect
consent boundaries for both videos and derived data.
