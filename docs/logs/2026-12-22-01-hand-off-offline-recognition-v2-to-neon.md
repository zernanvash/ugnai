# Hand off offline recognition V2 to Neon

2026-12-22 · [All changes](README.md)

**Prior context** — [2026-12-21-08-compare-time-aligned-hand-sequences-offline](2026-12-21-08-compare-time-aligned-hand-sequences-offline.md)

## Goal and changes

Prepared the [Neon V2 assignment](../neon-recognition-v2.md) at the owner's request. Linked it from WORKBOARD.md and docs/README.md and updated the log index.

## What worked

Separated historical reproduction from paired multi-reference evaluation. Specified duplicate exclusion, error reporting and a decision rule.

## What failed

No implementation attempted in this documentation task. The earlier Transactional Two confusion remains unresolved.

## Verification and next step

Checked local handout links and prior benchmark counts. Neon should reproduce both existing modes before implementing --multi.

## Follow-ups

Keep camera and publication decisions separate from this offline experiment.
- [2026-12-22-02-evaluate-multi-reference-recognition · Evaluate multi-reference recognition](2026-12-22-02-evaluate-multi-reference-recognition.md)
