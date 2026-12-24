# UGN.AI

UGN.AI combines the Tagalog word *ugnay* with AI. It is a community-built
Filipino Sign Language (FSL) dictionary and learning platform. FSL Commons
was the working name. The intended repository is https://github.com/zernanvash/ugnai.git.

## Project knowledge

Start at [the knowledge index](docs/README.md). Follow its links for the
relevant topic. Keep decisions, proposals, and open questions distinct.
Update the relevant note when project knowledge changes. Record the source
of decisions and never infer community endorsement from a project proposal.

## Change history

Read the relevant [change logs](docs/logs/README.md) before editing. For each
distinct change, experiment, or failed attempt, create one entry with
`node docs/logs/new.mjs "Short title" --from prior-log-id` from the repo root.
Use the closest related entry, not just the newest. Omit --from for a new topic.
Finish the entry before handoff with affected files, what worked, what failed,
checks and remaining work. Include documentation and configuration changes.
Group retries for the same goal together. Log maintenance belongs in the same
entry. Never record secrets, account data, or private recordings.

## Version control

The owner requests a checkpoint and remote sync for each completed change.
Check the active branch, origin and existing staged work first. Keep commits
focused and independently reversible. Include related tests and log updates.
Review the diff and run relevant checks before committing. Stage explicit
paths for the task. Never mix unrelated pending edits into the commit.
Keep credentials, local databases, private recordings and research datasets
out of Git. Push the current branch to origin normally and compare its remote
commit ID with local HEAD. Never force-push or discard existing work.
Report the commit ID, checks and verified sync state. If blocked, report the
exact failure and preserve the work. See [checkpoint workflow](docs/git.md).

## Development priorities

Read [the avatar direction](docs/avatars.md) before changing capture, playback,
review, or character design. The first planned public demonstrations are
animations only. Keep originals private. Two presenters share a rig and need
separate fidelity checks. Personal avatar customization is future scope.

The current prototype lives in apps/web. Use Node 24. Run npm run db:setup
before first use, npm test for data checks, npm run build and npm run check
for the application. See [handoff](docs/handoff.md) for smoke tests and setup.

Build the accessible web dictionary first. Involve Deaf community members
and FSL educators in design, governance, and validation from the beginning.

1. Start with accounts, profiles, English and Filipino search, definitions,
   video demonstrations, categories, and tags.
2. Prototype motion transfer on both characters and evaluate comprehension
   with Deaf FSL users before scaling avatar contributions.
3. Add private capture, editing, regional variants, review and moderation.
   Evaluate recognition separately before adding practice feedback.
4. Defer native mobile clients, offline support, and dataset exports until later.

The proposed stack is Next.js, TypeScript, Tailwind CSS, FastAPI, SQLAlchemy,
PostgreSQL, and Cloudflare R2. Authentication remains open. Treat these as
proposals and check the actual repository before choosing dependencies or commands.

## Dictionary and review

- Keep vocabulary concepts separate from video demonstrations. Support many
  demonstrations per concept, each with attribution, region, context, and review
  status. A different signing style or regional variant can be valid.
- Visitors can browse. Registered users can create missing entries directly,
  contribute videos, suggest corrections, and report problems. Do not add a
  word-request queue or voting system.
- Make community submissions discoverable before validation. Clearly distinguish
  Community Submitted, Under Review, Expert Validated, Needs Correction, and
  Rejected. Only qualified FSL experts can grant linguistic validation.
- Keep the last verified version available during review. Record authors, edit
  summaries, changes, and review decisions for concepts and demonstrations.
  Support comparison and restoration without erasing history.

## Consent and AI

- Record informed consent for recording, storage, publication, and ML use
  separately. Public visibility never grants training permission. Check consent,
  licensing, attribution, privacy, and retention before reuse or export.
- Start with MediaPipe hand tracking and normalized sequences. Account for face,
  body, orientation, and spatial movement. Explore static classification before
  temporal models with PyTorch.
- Separate sign recognition from performance assessment. A prediction cannot
  establish correct execution. Keep AI suggestions subject to human review.

## Coding practice

Favor caution for consequential changes. Use judgment for trivial tasks.

1. **Think before coding.** State assumptions, explain tradeoffs, and identify
   simpler options. If several interpretations matter, present them and ask
   before proceeding. Push back when warranted.
2. **Keep it simple.** Write the smallest solution that meets the request.
   Avoid speculative features, single-use abstractions, unnecessary configuration,
   and handling impossible cases.
3. **Keep changes focused.** Match existing style. Leave unrelated code, comments,
   and formatting alone. Remove only dead code created by your changes. Mention
   unrelated dead code separately. Check each changed line against the request.
4. **Verify outcomes.** For multi-step work, share a short plan with a check for
   each step. Test invalid inputs for validation changes, reproduce bugs with
   failing tests before fixing them, and run tests before and after refactors.
   Iterate until verified and disclose blocked checks.
