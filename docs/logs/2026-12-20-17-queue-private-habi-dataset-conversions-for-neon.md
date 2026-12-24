# Queue private Habi dataset conversions for Neon

2026-12-20 · [All changes](README.md)

**Prior context** — [2026-12-17-04-inspect-downloaded-fsl-datasets](2026-12-17-04-inspect-downloaded-fsl-datasets.md)

## Goal and changes

Owner requested all downloaded references on Habi. Added [Neon assignment](../neon-habi-library.md), WORKBOARD entry and research/scripts/habi_transactional.py. Private motion and queue files stay under ignored research/experiments/habi-library.

## What worked

Prepared 23 unreviewed tracks. Matched all 105 FSL-105 IDs to 1,704 existing train paths. Kept 426 test clips separate.

## What failed

Antigravity could not write CLI state or connect from this sandbox. Neon has not started. Three transactional labels lacked complete eligible hands. No video conversions yet.

## Verification and next step

Ran python research/scripts/habi_transactional.py. Used the skeleton loader from diagnose-forward-point.mjs and SchoolboyRetargeter.applyFrame to check finite world matrices for 1,725 frames. No visual or language review implied.

## Follow-ups

Launch Neon locally for video extraction and private playback review. Keep release and coaching gates unchanged.
- [2026-12-20-18-complete-habi-fsl-reference-library-pipeline-and-review-gallery · Complete Habi FSL reference library pipeline and review gallery](2026-12-20-18-complete-habi-fsl-reference-library-pipeline-and-review-gallery.md)
