# UGN.AI knowledge index

[Git checkpoint workflow](git.md) covers first import, focused commits, push verification and reverts.

[Private encyclopedia demo](logs/2026-12-24-03-integrate-private-habi-encyclopedia-and-review-activities.md) - /lab/dictionary groups 131 animations into 117 concepts. Review and play are development only.

[Next for Neon | Interactive encyclopedia](neon-interactive-encyclopedia.md) - Explore, save, play and revisit words without a camera.

[Interactive FSL Encyclopedia (done locally)](logs/2026-12-24-02-build-encyclopedia-discovery-and-review-loop.md) — Camera-free `Explore -> Discover -> Watch -> Save -> Play -> Review` loop (`/`, `/dictionary`, `/dictionary/[id]`, `/my-words`, `/play`) verified across desktop, tablet, and 320px mobile (`99/100` tests, `0` camera/private-lab calls).

[Live recognition preparation (done locally)](logs/2026-12-23-02-prepare-independent-evaluation-and-simulated-live-recognition.md) · [Evaluation protocol & packet](v3-independent-evaluation.md) ([instructions](evaluation/participant-instructions.md) · [checklist](evaluation/facilitator-checklist.md) · [trial sheet](evaluation/trial-sheet.md)) — Simulated timed recognition pipeline & Studio mode verified offline (`0` camera calls); real webcam recognition remains disabled pending owner decisions, disjoint cohorts, and Deaf FSL educator review.

[Recognition Studio](logs/2026-12-22-07-build-synthetic-recognition-studio.md) - Open /lab/recognition in development for Full-clip and Simulated stream synthetic V3 scoring. No camera. Independent evaluation remains pending.

[V3 freeze, eval protocol & browser readiness](logs/2026-12-22-06-freeze-v3-recognition-baseline.md) · [Independent evaluation checklist](v3-independent-evaluation.md) — V3 frozen (`0/456` replay diff), eval CLI verified on synthetic dry-run (real holdout pending), Chrome Web Worker `14/14` parity verified offline.

[Neon assignment | Recognition V2](neon-recognition-v2.md) - Compare multiple references offline. Keep Hello practice unchanged.

[Hello feedback](logs/2026-12-21-06-simplify-bilingual-practice-feedback.md) keeps measurements optional. [Offline matching](logs/2026-12-21-07-benchmark-five-sign-reference-matching-offline.md) produced 121 false matches on 422 unrelated examples. [Sequence matching](logs/2026-12-21-08-compare-time-aligned-hand-sequences-offline.md) reduced this to 26 overall but regressed on Transactional FSL. Keep offline.

[Private dictionary and camera pilot](logs/2026-12-21-04-private-sign-dictionary-and-assessment-pilot.md) - Open http://127.0.0.1:3001/lab/dictionary in local development. Search Kumusta, compare source variants and use the separate Hello pilot for camera practice.

Completed [Habi animation refinement](neon-habi-refinement.md).

[Hydrogen assignment - Habi motion repair](hydrogen-habi-motion-repair.md) covers private gallery playback, tracking gaps and regression checks.

[Page navigation and checks](logs/2026-12-20-16-separate-explore-dictionary-entry-and-practice-pages.md) - Start at `/`, search Kumusta, open Hello from `/dictionary`, then try `/practice/hello` in local SQLite mode. Return to the sign and check that Back to results restores the search. Learn stays separate.

UGN.AI combines *ugnay* and AI. The project helps people find, document,
and learn Filipino Sign Language through community contributions and expert review.

[Development workboard](../WORKBOARD.md) | [Neon implementation handoff](neon-dictionary-handoff.md) for local development.

**Current priority** | [Browse FSL and try a sign on camera](dictionary-practice.md). [Owner decision D09](decisions.md#d09) sets the prototype scope. Hello has a private camera pilot. See the [UI review loop](handoff.md#local-ui-review-loop). The [course platform](learning-implementation.md) and [studio](handoff.md#account-studio) remain available for development.

**Current status** — Dictionary prototype and hosted database foundation.
The schoolboy has private animation trials and a browser export. Community review is pending.

| Where to look | What belongs there |
| --- | --- |
| [Change logs](logs/README.md) | What changed, prior context, failed attempts, evidence, and follow-ups |
| [Project brief](brief.md) | Purpose, audience, scope, and source of the initial guidance |
| [Signing avatars](avatars.md) | Start here for the private contribution flow, two presenters, review rules and future personal avatars |
| [Character and rig brief](avatar-rig.md) | Art references to create, shared motion contract, Blender pipeline and candidate records |
| [Avatar pilot](avatar-pilot.md) | FSL comprehension study, fidelity checks, privacy tests and release criteria |
| [Setup and handoff](handoff.md) | Running the prototype, verifying it, and configuring services |
| [Database diagram](schema.md) | Implemented tables, invariants, and limitations |
| [Development plan](development-plan.md) | First milestone, acceptance checks, and dependencies |
| [Dictionary](dictionary.md) | Shared terms, contribution flow, and examples |
| [Governance](governance.md) | Authority, review, consent, and data reuse |
| [Technical proposals](technology.md) | Candidate tools and assumptions to test |
| [Architecture draft](architecture.md) | Recommended stack, repository layout, data model, and access rules |
| [Decision log](decisions.md) | Settled directions and their rationale |
| [Research questions](research.md) | Unknowns, evidence needed, and leads |

## Keeping the notes useful

1. Capture a new question in Research with its source and the evidence needed.
2. Add findings to the relevant topic. Include a date, source, and limits.
   Keep sensitive participant details and recordings outside these notes.
3. When a decision is made, log who decided, why, and what it changes.
   Update the topic and link the decision. Mark older decisions superseded
   and link their replacements so readers can follow the history.
4. Link any new topic from this index. Keep each fact in one primary note.
   Check links and review the diff before sharing.
