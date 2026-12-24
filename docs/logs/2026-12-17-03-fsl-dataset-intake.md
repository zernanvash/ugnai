# FSL dataset intake

2026-12-17 · [All changes](README.md)

**Prior context** — [2026-12-17-02-fsl-dataset-research](2026-12-17-02-fsl-dataset-research.md)

## Goal and changes

Prepare [source credits](../../research/ATTRIBUTION.md), ignored data directories
and a [NumPy inspector](../../research/scripts/inspect_motion.py) for avatar trials.

## What worked

NumPy 2.4.2 accepted a synthetic finite array and rejected corrupt, nonfinite
and object samples. The empty folder check also passed.

## What failed

Both Mendeley requests failed on port 443 in the sandbox. No real data inspected.

## Verification and next step

Git check-ignore confirmed both input folders and both output folders.
Obtain authorized samples and verify the coordinate mapping before replay.

## Follow-ups
- [2026-12-17-04-inspect-downloaded-fsl-datasets · Inspect downloaded FSL datasets](2026-12-17-04-inspect-downloaded-fsl-datasets.md)
