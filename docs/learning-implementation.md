# UGN.AI learning implementation handout

[Workboard](../WORKBOARD.md) | [Local setup](handoff.md) | [Previous walkthrough](logs/2026-12-19-01-beginner-learning-path-and-content-inventory.md)

## Local verification

The [curriculum](logs/2026-12-19-03-curriculum-and-exercise-engine.md) and [Dictionary fix](logs/2026-12-19-04-dictionary-lesson-links-beyond-page-one.md) passed local checks. From apps/web run `npm.cmd run dev -- -p 3001` and open [Alphabet Basics](http://127.0.0.1:3001/learn?fixture=1&lesson=alphabet). Try the unscored deck, then take the quiz. Miss the second translation, retry it and continue to Names and Spelling. The unit should show one completion after reload.

## Scope and release boundary

The owner requested implementation after the curriculum and exercise engine proposal. This local milestone gives Neon a working path to style. The curriculum is a draft for co-design with Deaf FSL educators. Text exercises measure vocabulary recall. Only reviewed animations may eventually teach signing. Keep capture, recognition and hosted writes paused.

## Build order and acceptance

1. Extend the catalog in apps/web/lib/learning.mjs. Keep the original three IDs and existing progress. Give each new unit two three-concept lessons. Verify unique IDs, complete preview data, distinct choices and a closed public gate for fixtures.
2. Extend the exercise engine with English to Filipino and Filipino to English choices alongside definitions and eligible demonstration questions. Hide the source language in choices. Add unscored flashcards. Verify answer keys, retries and separate lesson records.
3. Connect the unit selector, completion totals and next lesson in app/learn/LearnClient.tsx. Preserve the dictionary return link, shared daily goal and separate guest, preview and account storage. Check narrow screens, keyboard navigation, reload and unit transitions.
4. Run npm test, npm run check, npm run build and npm run learn:inventory from apps/web against isolated data. Record limitations in the [change log](logs/2026-12-19-03-curriculum-and-exercise-engine.md).

## Proposed path

| Unit | Practice topics |
| --- | --- |
| Everyday Life | Greetings, people, daily needs |
| Alphabet and Fingerspelling | Written alphabet terms and names only |
| Numbers and Time | Counting, parts of the day |
| Family and Relationships | Relatives, social connections |
| Colors and Objects | Colors, school supplies |
| Food and Drinks | Meals, drinks |
| Emotions and Expressions | Feelings, physical states |
| Everyday Conversations | Questions, courtesy |

## Neon handoff

Start at /learn?fixture=1. Use the catalog and lesson IDs for navigation. Keep native form controls, visible focus, bilingual language tags, status feedback and the preview warning. Keep the question and record shape stable across restyling. Never infer completion from a card reveal. Test from 320 px through desktop and retain reduced-motion support.

## Current local workflow

[Account review](handoff.md#account-studio) uses signed-in local profiles and an independent expert. The local learner page and lesson API use approved copy only while displayed vocabulary revisions and reviewer permissions still match. These decisions apply to lesson text only.

See the [studio walkthrough](handoff.md#lesson-studio). The development-only studio edits the 17 existing lessons. Both simulated roles share a local database. It cannot confer expert validation. The course overview prioritizes overdue cards, then unfinished lessons. Its personal milestones use ten XP per distinct completed lesson with no replay bonus. These are provisional display rules only.

Account saves now require the lesson version returned by the API. When a conflict appears, reload progress to discard unsaved local changes and recover the stored record. See [schema notes](schema.md#private-learner-progress).

## Follow-up milestones

- Review the proposed concepts, translations and contexts with Deaf educators. Require version-specific expert decisions, rights and presenter fidelity before adding animation-based fingerspelling or signed dialogue. Preserve regional alternatives.
- Verify [private progress SQL](schema.md#private-learner-progress) on disposable Supabase, test two accounts and request explicit approval before hosted operations.
- Before production authoring, port local review checks to PostgreSQL, review expert onboarding with educators and verify revocation with separate accounts. Require server-side answer checks before adding any competitive scoring or rewards. Revisit Habi separately with comprehension checks.
