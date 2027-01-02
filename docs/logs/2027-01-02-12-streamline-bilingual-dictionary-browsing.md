# Streamline bilingual dictionary browsing

2027-01-02 · [All changes](README.md)

**Prior context** — [2027-01-02-06-improve-dictionary-navigation-and-large-text-on-android](2027-01-02-06-improve-dictionary-navigation-and-large-text-on-android.md)

## Goal and changes

Make the guest list easier to scan. [Dictionary](../../apps/android-probe/dictionary.js) now ranks both languages by exact match, prefix and substring, retaining fixture order for ties. [Layout](../../apps/android-probe/index.html) pairs translations with a compact category and hides redundant category labels when filtered. Back scrolls to the selected row if needed. The manifest identifies build 4 as 0.4.0-dev.

## What worked

The emulator showed Light / Liwanag and Light / Magaan as separate rows. Next reached the weight definition. Back from practice through Habi and detail restored the two results.

## What failed

The new ordering test originally returned a weaker match first. Ranking fixed it. Occasional null accessibility snapshots needed retries.

## Verification and next step

Run node --test apps/android-probe/dictionary.test.mjs (six passed) and python apps/android-probe/emulator-smoke.py after installation on Test at 390x844. Repeat with TalkBack on a phone before pilot review.

## Follow-ups
