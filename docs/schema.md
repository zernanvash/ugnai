# Dictionary database

## Supabase rollout

The [test cleanup](../apps/web/supabase/migrations/20261216065331_remove_ugnai_test_todos.sql)
runs before the dictionary migration. Verify removal through migration history
and the table list. From apps/web, run `node --env-file=.env.local scripts/check-supabase.mjs`
to check public reads of displayed vocabulary and tags. Empty results are expected initially.

The [approved dictionary migration](../apps/web/supabase/migrations/20261216065340_ugnai_dictionary.sql)
created ten tables. On 2026-12-16 the project owner confirmed public API reads.
Read-only inspection of project svguvpcrtmeyrttgzblv confirmed both migrations,
removal of todos, 13 validated foreign keys, and RLS on all ten tables.
This check did not exercise the separate Next.js DATABASE_URL connection.
Public clients can read displayed vocabulary fields and associated tags.
Profile changes and media access still go through Next.js. The server must
check permissions on every request because table owners can bypass RLS.
Review writes must derive the reviewer ID from authenticated identity.
The trigger checks that this profile holds the expert role for validation.
Use reviewed migrations for hosted setup. Never run the local fixture script
against production.

[Knowledge index](README.md) · [SQL schema](../apps/web/db/001.sql) · [Architecture proposal](architecture.md)

The prototype uses a shared SQL schema for local SQLite and PostgreSQL.
The numbered script creates a fresh schema. Replaying it does not upgrade
existing columns. Use a new numbered migration for future changes.

```mermaid
erDiagram
    profiles ||--o{ user_roles : has
    profiles ||--o{ concept_versions : edits
    concepts ||--|{ concept_versions : records
    concept_versions ||--o{ tags : carries
    concepts ||--o{ demonstrations : groups
    profiles ||--o{ demonstrations : contributes
    demonstrations ||--|{ demo_versions : records
    profiles ||--o{ demo_versions : edits
    media ||--o{ demo_versions : supplies
    media ||--o{ permissions : requires
    profiles ||--o{ reviews : writes
    concept_versions o|--o{ reviews : receives
    demo_versions o|--o{ reviews : receives
```

- A revision belongs to a stable parent. A partial unique index permits at
  most one displayed revision per parent. Set the old flag to zero and the
  new flag to one in one transaction. Display flags alone confer no validation.
- Each review targets exactly one version. The latest decision supplies the
  clip label. The sample reviewer and all decisions are synthetic. Expert
  assignment, review writes, and moderation are outside the current API.
- Each clip must have active record, store, and publish permissions to appear
  in results or play. A withdrawal prevents future requests. Downloaded bytes
  cannot be recalled. No training or export access is implemented.
- Labels need not be unique. Category is a text value on the concept revision.
  Tags are keyed by concept, revision, and tag. Region and context belong to
  each clip revision. Variant grouping is still an open research question.
- The prototype stores a provider-qualified ID for profiles. Only display names
  are sent as public credits. Finalize credit history and consent record retention
  before accepting real contributions.

## Private learner progress

The [pending migration](../apps/web/supabase/migrations/20261219085632_private_learner_progress.sql) keys each record by authenticated learner and lesson. Only the trusted server should access the table. Browser roles have no grants or policies. The API derives the learner from the session.

On a disposable local Supabase database, apply the migration as the database owner and execute the [rollback check](../apps/web/supabase/tests/learner_progress.sql) with SQL errors set to stop execution. Verify both client roles lack privileges, row security is enabled and owner writes succeed. Test two accounts through the API before requesting approval for a hosted change.

GET /api/learn/progress?lessonId=people returns an ETag for the authenticated learner and selected lesson, even before the first save. Send that exact value in If-Match on PUT. Replace it with each successful response tag. Missing tags return 428. A mismatched version or account returns 412. Reload before making a new decision. The tag guards writes to a single lesson. It does not authorize requests or reconcile concurrent edits across lessons.

## Local lesson review

The [account studio](handoff.md#account-studio) stores lesson_edits and lesson_decisions in the same SQLite file as profiles and user_roles. The server verifies the Supabase identity and resolves the local profile. Each edit records its author and ordered concept revision identifiers. Approval requires a different current expert and matching displayed revisions. A SQLite write transaction protects the checks and decision. The explicit simulation uses a separate file and cannot authorize account edits. No hosted migration has been applied.
