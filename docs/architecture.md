# UGN.AI architecture proposal

For the proposed avatar release, follow the [motion pipeline](avatar-rig.md#conversion-pipeline)
and [access boundaries](governance.md#avatar-release-boundaries). Public playback
must resolve an eligible generated rendition. Private source recordings must
never be passed to the public player. The schema below predates that extension.

[Index](README.md) · [Development plan](development-plan.md) · [Technology candidates](technology.md)

**Draft for Phase 1.** The working [prototype](handoff.md) uses the single
Next.js alternative below. See the [implemented schema](schema.md) for
differences from the proposed design. Assume a small team maintaining one web client.
The first technical test should exercise bilingual search, independent
demonstrations, and permission-aware playback in one working example.

## Recommended stack

| Concern | Recommendation | Tradeoff |
| --- | --- | --- |
| Web | Next.js with TypeScript and Tailwind CSS | One responsive interface. Test video controls on phones and with a keyboard. |
| Application API | FastAPI with SQLAlchemy and Alembic | A separate Python service adds deployment and contract testing work. It gives future clients a shared API and keeps review and media rules in one place. |
| Data | PostgreSQL | Start with relational queries. Measure bilingual search quality before adding a search service. |
| Identity | Supabase Auth | Delegate sign-in and recovery. This adds a hosted dependency. Compare Auth.js if the team needs to operate identity within the web app. |
| Video | Private Cloudflare R2 storage | Separate large files from metadata. Test playback, seeking, and withdrawal behavior before accepting recordings. |

The simpler alternative is a Next.js application with server routes and
PostgreSQL. Choose it if the team cannot operate two runtimes or has no
near-term use for a separate API. Future ML experiments alone do not require
a Python web service. Confirm team capacity, hosting costs, and identity
provider constraints before recording a choice in the [decision log](decisions.md).

## Proposed repository layout

```text
docs/                  Project knowledge and decisions
apps/web/              Next.js routes, UI, API client, and browser tests
apps/api/app/          FastAPI routes, domain rules, and database models
apps/api/migrations/   Alembic migrations
apps/api/tests/        API and database integration tests
```

Only apps/web is implemented. Reserve apps/api for a future split if justified.
Keep training code, native apps, and background services out of Phase 1.
Use one public origin with /api routed to FastAPI. The web client reads
dictionary data through the API. Only the API accesses application tables.

## Data model

Use stable IDs for concepts and demonstrations. Keep the content that readers
see in version rows so an edit cannot silently change a verified record.

| Relation | Key fields and rules |
| --- | --- |
| profiles | id, unique identity issuer and subject pair, display name. Keep sign-in details out of public credits. |
| user_roles | profile ID and role, unique as a pair. Assign elevated roles through a separate administrative operation. |
| concepts | id, creator ID, displayed version ID. One row per meaning. |
| concept_versions | id, concept ID, revision number, English and Filipino labels, definition, category ID, editor ID, summary, timestamp. Labels can repeat across meanings. |
| categories, tags, concept_version_tags | Named categories and tags. Link each tag to a specific concept version so restoration includes tags. |
| demonstrations | id, concept ID, contributor ID, displayed version ID. A concept can have many demonstrations. |
| demonstration_versions | id, demonstration ID, revision number, media ID, region, community, usage context, credit, editor ID, summary, timestamp. |
| media | id, unique private object key, availability state. Replacement footage receives a new ID. |
| permissions | media ID, grantor reference, purpose, terms reference, granted time, withdrawal time. Keep supporting documents private. |
| reviews | Exactly one concept version ID or demonstration version ID, reviewer ID, decision, feedback, timestamp. Preserve prior decisions. |

Enforce unique revision numbers within each parent. A composite foreign key
must keep each displayed version attached to its own parent. Create the parent,
first revision, and display pointer in one transaction. Leave the pointer
empty when no version can be shown. Start with region and context per video.
Introduce explicit variant groups only if [community research](research.md)
shows a need to group demonstrations.

### Example of a proposed edit

Concept C has demonstrations A and B. A1 is validated and B1 is community
submitted. Editing A creates A2. The public page still shows A1 and B1,
with separate labels. A qualified expert can validate A2 and advance A's
display pointer in the same transaction. A competing edit must recheck the
displayed version before promotion. Restoration creates another revision
and preserves history. Never copy an expert decision onto a new revision.

Review status belongs to the exact version. Keep visibility and permission
checks independent of that status. The [governance note](governance.md)
lists the review labels. Visibility after rejection or correction remains open.

## Phase 1 API and access

| Request | Expected behavior |
| --- | --- |
| GET /api/concepts?q=…&category=…&tag=… | Search displayed English and Filipino labels, apply filters, and return paginated meanings with definitions. Keep separate meanings distinct. |
| GET /api/concepts/{id} | Return the displayed definition and eligible demonstrations with context, attribution, and per-version status. |
| GET /api/demonstrations/{id}/playback | Recheck the displayed version and permissions, then issue a short-lived playback URL. Never expose storage credentials. |
| GET /api/me | Return the signed-in user's profile. |
| PATCH /api/me | Update allowed profile fields such as display name. Derive ownership from the authenticated identity. Reject role or identity changes. |

Visitors can use all three read routes without an account. For account
requests, the API verifies the provider token's signature, issuer, audience,
and expiration before resolving the profile. Read elevated roles from the
application database. Registration grants no expert privileges.

Check recording, storage, and publication permissions for the exact media
before release. Deny playback when permission is missing or withdrawn.
Stop issuing URLs on withdrawal. An existing URL may remain usable until
expiry, so agree on an acceptable delay and test caching before the pilot.
If immediate revocation is required, revisit delivery before launch.
Training and research export require their own explicit permissions.

## First implementation checks

Use synthetic records and placeholder clips only. Run these checks before
expanding into contributions or AI.

1. Apply migrations to an empty database. Load two meanings with a shared
   label and two videos for one meaning. Confirm both language searches and
   the category and tag filters return the expected IDs.
2. Verify that assigning another demonstration's version fails. Add a pending
   edit and confirm the public response still shows the verified version.
3. Withdraw publication permission for one clip. Confirm its playback route
   stops issuing URLs while the other clip remains playable. Verify that
   publication alone never makes media eligible for training.
4. Confirm anonymous browsing, denied anonymous profile updates, and successful
   edits to one's own display name. Reject attempts to change roles.
5. Run the [first walkthrough](development-plan.md#first-walkthrough) with
   community participants and document what needs revision.
