# Hand off V3 freeze and browser readiness to Neon

2026-12-22 · [All changes](README.md)

**Prior context** — [2026-12-22-04-evaluate-offline-recognition-v3](2026-12-22-04-evaluate-offline-recognition-v3.md)

## Goal and changes

Prepared [Neon's V3 readiness assignment](../neon-v3-readiness.md) and updated WORKBOARD.md, docs/README.md and the log index.

## What worked

Checked V3 options and identified the Node crypto import in the worker dependency chain. Split synthetic browser testing from real holdout evaluation.

## What failed

Signer separation remains unverified. No implementation or runtime testing in this documentation handoff.

## Verification and next step

Checked handout links and the reported source totals. Neon should reproduce V3 before changing code.

## Follow-ups

Review the independent evaluation protocol and consent evidence before real scoring.
- [2026-12-22-06-freeze-v3-recognition-baseline · Freeze V3 recognition baseline](2026-12-22-06-freeze-v3-recognition-baseline.md)
