> Historical snapshot through 2026-12-31. Earlier assignments and priorities are inactive. See [current release plan](development-plan.md).

# UGN.AI development plan

[Knowledge index](README.md) · [Decisions](decisions.md) · [Research questions](research.md)

**Draft for review.** The first milestone is a web dictionary that a visitor
can search in English or Filipino. A learner should be able to find a meaning,
compare demonstrations, and tell which version an expert has reviewed.

## Current priority

The owner selected [dictionary discovery and guided camera practice](dictionary-practice.md) on 2026-12-20. Build and test that experience before extending courses. The actions below describe the earlier learning milestone.

## Earlier course milestone

The owner previously moved learning ahead of further tracking work. The local prototype groups Everyday Greetings, People Around Us and Daily Needs into the first of [eight proposed units](learning-implementation.md). This sequence and its usage notes are proposals for review with Deaf FSL educators.

A learner opens Learn, starts a beginner lesson, explores three related concepts, answers a short quiz and returns later to review missed items. Try everyday greetings if enough eligible material exists. Keep dictionary browsing available without an account.

- Show English and Filipino labels, meaning, usage context and a dictionary link. Include replayable demonstrations only when publication rights, fidelity and linguistic review allow. Keep controls clear of hands and faces.
- Use reviewed concepts and eligible clips for sign-to-meaning questions. Explain the answer in context. Accept legitimate variants and avoid ambiguous distractors. A text-only vocabulary check measures vocabulary recall only.
- If approved content is unavailable, exercise the full flow with clearly marked local test fixtures. Show an honest unavailable state to public users. Never promote research clips or simulated review labels into live lessons.
- Let guests try a lesson and explain where progress is stored. Scope signed-in progress to the learner. Resume after refresh, review missed items and prevent retries from double-counting completion. Respect existing hosted-change approval requirements.
- Verify a complete keyboard and 320 px walkthrough, empty and withdrawn content, all-correct and retry paths, and account isolation. No camera permissions or tracking model downloads on learning routes.

## First walkthrough

Start with a prototype using clearly labeled test content. Use two concepts
that share a search term. Give one concept two demonstrations with different
contexts and review labels. Use placeholder clips until publication rights
and attribution are documented. Keep simulated review labels out of public data.

Ask Deaf signers, FSL educators, and learners to try these tasks on a phone
and a desktop without coaching.

1. Find a meaning using either language and distinguish it from the other result.
2. Play both demonstrations, replay a movement, and explain how the contexts differ.
3. Identify which demonstration has been validated and who contributed each clip.
4. Try an unfamiliar search term and recover from an empty result.

Record where participants hesitate, what they expect, and which labels cause
confusion. Add anonymized findings to [research](research.md). Revise the
prototype before committing to navigation or variant terminology.

## Phase 1 · Functional dictionary

Work in the order below. Public browsing can be tested independently of
authentication. Accounts and profiles remain part of this milestone.

| Work item | Acceptance check |
| --- | --- |
| 1. Model the [dictionary](dictionary.md) and load test data | A fresh database can be populated reproducibly. Two meanings can share a label. Two demonstrations can reference one concept and retain independent metadata and review histories. |
| 2. Connect public search to concept pages | Both language labels find the same concept. A shared label returns distinct definitions. Category and tag filters can be combined and cleared. An empty result offers a way back to browsing. |
| 3. Add demonstration playback | Switching demonstrations updates video, region, context, credit, and text status together. An unavailable clip leaves the definition and other clips usable. |
| 4. Add accounts and profiles | A user can sign in, edit their own profile, and sign out. The API refuses edits to another profile. Visitors can still search and watch public clips. |
| 5. Check release readiness | Run the walkthrough with keyboard controls and on a small screen. Verify visible focus, readable status labels without color cues, and unobstructed video. Repeat failed tasks after fixes. |

Before a public pilot, verify each clip's publication permission and credit,
remove fixture data, and confirm who handles corrections and withdrawal requests.
Capture test results and remaining limitations with the pilot decision.

## Decisions needed before implementation

| When | Question | Evidence to record |
| --- | --- | --- |
| Before choosing the project layout | Does the [proposed stack](technology.md) fit team experience and hosting constraints? | Compare the cost of operating a separate API with the benefit of sharing it with future clients. Record the choice in the [decision log](decisions.md). |
| Before fixing the schema | Which distinctions belong to meanings, variants, and individual videos? | Walk through regional and contextual examples with signers. Check whether demonstrations need explicit variant groups. |
| Before integrating identity | Which authentication provider will manage accounts? | Compare sign-in, recovery, hosting, and how the API verifies identity. Keep expert authorization separate from registration. |
| Before accepting real media | Who can publish, withdraw, and review each version? | Agree on [governance](governance.md), including reviewer designation, storage permissions, retention, and visibility after withdrawal. |

## Later milestones

| Phase | Outcome | Evidence required to move forward |
| --- | --- | --- |
| 2 · Motion feasibility | Agree on a private pilot. Test hand, face, and body tracking without requiring a recognition model. | Demonstrate camera stop, permission denial, frame timing, capture limits, and what leaves the device. |
| 3 · Two presenters | Prepare reference sheets, rig the first character, then fit the second to the [shared contract](avatar-rig.md). | Replay the same test motion on both. Inspect fingers, contact, face, export compatibility and playback framing. |
| 4 · Community evaluation | Run the [private avatar pilot](avatar-pilot.md) with Deaf FSL co-designers and reviewers. | Record comprehension, fidelity, willingness to contribute and failure cases. Decide whether public use is justified. |
| 5 · Contribution and conversion | Support direct contributions, private recordings, comparison, retries, and versioned renders. | Test source isolation, consent withdrawal, failed conversion, and regeneration without overwriting earlier versions. |
| 6 · Review and publication | Implement linguistic and fidelity review, moderation, restoration and reporting before releasing public animations. | Demonstrate discovery before expert validation, expert-only decisions, per-rendition eligibility, and no raw fallback. |
| 7 · Recognition and learning | Explore recognition on consented examples and offer lessons, quizzes, progress and guided practice. | Evaluate on held-out signers. Report variant errors. Test practice feedback independently and provide a camera-free lesson. |
| 8 · Expansion | Explore personal avatar creation, mobile and offline support, and permissioned exports. | Validate customization constraints and withdrawal handling. Review any future raw publication option separately. |

Lessons using validated entries can proceed independently of model quality.
Camera feedback depends on evidence that it helps learners and respects
legitimate variation. Keep each milestone's scope open to community findings.
