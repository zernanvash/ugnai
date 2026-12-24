# Local setup and owner handoff

[Private dictionary and camera pilot](logs/2026-12-21-04-private-sign-dictionary-and-assessment-pilot.md) - Open http://127.0.0.1:3001/lab/dictionary in local development. Search Kumusta, compare source variants and use the separate Hello pilot for camera practice.

[Page navigation and checks](logs/2026-12-20-16-separate-explore-dictionary-entry-and-practice-pages.md) - Start at `/`, search Kumusta, open Hello from `/dictionary`, then try `/practice/hello` in local SQLite mode. Return to the sign and check that Back to results restores the search. Learn stays separate.

[Knowledge index](README.md) · [Schema](schema.md) · [Development plan](development-plan.md)

## Local UI review loop

Open a separate PowerShell terminal in apps/web. Run `agy login` if needed and `agy agents` to see available agents. To select Neon set `$env:AGY_AGENT` to its actual CLI identifier. Otherwise the CLI uses its default agent. No permissions bypass is requested.

Run `npm.cmd run ui:loop` for up to three editing rounds, or `npm.cmd run ui:loop -- --until-pass` for continuing review. Each round asks Antigravity for a read-only UI review, sends one finding to an edit session and checks TypeScript and tests. Each call may use quota. The command stops on PASS, a repeated finding, a blocked agent or failed check. Ctrl+C stops the foreground command. No scheduler, background restart, commit or deploy is installed.

The command shares your checkout. Avoid concurrent edits. Review the diff and visually verify the local app before sign-off. The automated tests do not certify appearance. See [DESIGN.md](../DESIGN.md).

## Account studio

From apps/web run `npm.cmd run dev:sqlite -- -p 3001`. Stop any other dev server using that port first. This initializes local ugnai.sqlite with sample vocabulary, profiles, progress and lesson tables. The process overrides DATABASE_URL without editing environment files. The app still uses the configured Supabase Auth service for sign-in. Use the existing account flow on [Learn](http://127.0.0.1:3001/learn) and save a local profile.

Open [account studio](http://127.0.0.1:3001/learn/studio?workspace=account). A registered profile can propose lesson copy. A different signed-in profile with an existing expert assignment in local user_roles can review. The sample reviewer is fictional. Expert assignment remains an owner governance decision. No user can grant themselves the role through this page.

Approve a proposal and check the same lesson on /learn without fixture=1. If displayed vocabulary revisions change, submit a new proposal. If the approving reviewer loses the expert role, their approval stops supplying copy. The lesson still has to pass dictionary eligibility. The explicit fixture preview remains separate. Use the simulation below if you have no independent reviewer.

## Lesson studio

From apps/web run `npm.cmd run dev -- -p 3001` and open [the studio](http://127.0.0.1:3001/learn/studio). No hosted setup is needed for the studio. Use fictional text only. Everyone on the development server shares the same local simulation and can use both roles. The ignored lesson-studio.sqlite file persists revisions across restarts. Separate preview vocabulary remains in memory.

1. Choose a lesson, change the introduction and enter an edit summary. Submit for review.
2. Inspect the old and proposed text. Enter feedback and approve for preview or request corrections.
3. Follow Back to learner preview. Only approved revisions replace the default text. Open a previous revision to restore its copy as a new proposal.

## Learning preview

With the dev server running, open /learn?fixture=1 for eight simulated units and 17 lessons. Choose Browse all units or append &lesson=alphabet for flashcards and translation practice. For an off-page dictionary check, open Names and Spelling, then Surname, and return to concept two. Append &lesson=people or &lesson=daily-needs to start at another lesson. Each lesson tracks its own cards and quiz results. All units share one streak. Do not run database setup against hosted credentials. The explicit preview uses in-memory content and separate per-browser progress. The older shared progress key is ignored because it can contain account saves.

The daily goal is one completed round in Manila time. A correct answer schedules review after one day, then three, seven and fourteen days. Missed items return immediately. This measures recall in the lesson. It does not establish signing proficiency.

SQLite setup creates learner_progress and upgrades existing local tables with practice_json. Hosted account persistence requires a separately approved migration and access controls. No schema changes run from lesson requests. See [progress checks](schema.md#private-learner-progress).

From apps/web run `npm.cmd run learn:inventory` to list all 51 synthetic lesson concepts and their displayed demonstrations, active permissions, review and presenter fidelity. A dash means no matching record. This report uses only in-memory sample data. Live lessons require three distinct reviewed concepts per lesson and currently offer vocabulary recall only. Real animation playback still needs separate consent, attribution, fidelity and linguistic checks.

## Run the preview

Use Node.js 24 and npm from the repository root in PowerShell.

```powershell
Set-Location apps/web
npm.cmd install
npm.cmd run db:setup
npm.cmd run dev
```

Open http://127.0.0.1:3000. No cloud accounts are needed. If dependencies
are already installed, skip npm install. Stop a running server before reinstalling
packages or building. The SQLite file stays in apps/web and is ignored by Git.
The setup script can be rerun without duplicating the examples.

Search for **Kumusta** to play the two abstract samples. Search **Light** to
compare meanings. All review labels, credits and permissions are test records.

## Verify

For the migrated Supabase project run `npm.cmd run check:live` from apps/web.
This checks direct PostgreSQL search, profile column access, and the email
provider without writing rows. Zero dictionary results are valid. Do not run
db:setup or the fixture smoke test against the hosted project.

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run check
npm.cmd start -- -p 3210
```

From another terminal in apps/web run `npm.cmd run smoke`. This checks the
fixture API, including anonymous access and byte ranges. The PostgreSQL test
runs only with TEST_DATABASE_URL in the shell. It creates and removes a unique
schema on a dedicated test database. CI supplies a temporary database.

## Owner setup before a connected pilot

1. **Online installation.** The first lockfile came from an offline Windows
   cache. Check the online install and CI on the target platform. If Next.js
   fills missing platform packages, review and retain the lockfile update.
2. **PostgreSQL.** For the migrated project, keep DATABASE_URL in apps/web/.env.local
   and use `npm.cmd run check:live`. Only on a separate disposable
   development database use `npm.cmd run db:setup -- --fixtures` to add samples.
   Use an ordinary private PostgreSQL database, or restrict direct access to
   all application tables before using a database exposed through a data API.
3. **Accounts.** For optional authentication, enable email/password sign-in
   in a Supabase development project and configure its confirmation URL.
   Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY to .env.local. Restart Next.js.
   Test signup, confirmation, sign-in, editing a display name, and sign-out.
   The prototype keeps access tokens in memory. Reloading or expiration requires
   sign-in again. Recovery and persistent sessions are pending. Keep credentials
   and private contributor information out of Git and chat.
4. **Publication.** Review the [governance questions](research.md) with Deaf
   co-designers and FSL educators. Obtain separate permissions and review
   withdrawal behavior before replacing samples. Real video storage, R2 delivery,
   contributions and review tools are pending. Do not deploy the sample site as
   an authoritative dictionary.
5. **Repository.** Review `git status --short` from the root. Include the
   documentation, app, sample clips, ignore rules, and CI workflow in a commit
   when ready. Verify the checks on GitHub after pushing.

## Implementation choices

One Next.js application serves UI and API routes. Plain CSS handles the small
responsive interface. Node's SQLite adapter enables offline testing. The pg
adapter uses the same SQL for PostgreSQL. FastAPI, SQLAlchemy, Alembic and
Tailwind remain proposals. The local setup does not require Python or Docker.
The playback endpoint serves only the two local sample keys.
