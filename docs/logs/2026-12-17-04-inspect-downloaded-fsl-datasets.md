# Inspect downloaded FSL datasets

2026-12-17 · [All changes](README.md)

**Prior context** — [2026-12-17-03-fsl-dataset-intake](2026-12-17-03-fsl-dataset-intake.md)

## Goal and changes

Extracted both downloads into Git-ignored research directories, preserving
source ZIPs. Recorded [fingerprints and credits](../../research/ATTRIBUTION.md).

## What worked

All 1,107 NumPy arrays were distinct, finite float64 arrays in 26 classes.
FSL-105 had 105 labels, 1,704 train and 426 test paths. All paths matched,
without repeats or label mismatches. All first frames decoded at 640 × 360
with nominal 60 fps. Full playback and signer independence were not tested.

## What failed

The downloaded arrays are 75 × 225, unlike the listing's 100 frames and
1,065 samples. No all-zero rows. Under a candidate XYZ layout of 33 pose
points and two 21-point hands, 18,105 rows had neither hand block populated,
51,917 had one and 13,003 had both. Zero blocks do not prove tracking failure.
Median XY distances from point 33 to pose points 15 and 16 were 0.0199 and
0.6864. For point 54 they were 0.3217 and 0.0274. This supports the wrist
hypothesis but cannot establish anatomical handedness after mirroring.
Write “No failures observed” if applicable.

## Verification and next step

Ran inspect_motion.py and [audit_fsl.py](../../research/scripts/audit_fsl.py)
with NumPy and OpenCV. Each of HELLO, THANK_YOU, PLEASE, YES and NO has a
sample with at least one populated hand block throughout. Confirm axis order,
finger indexing, augmentation and timing before retargeting. The two datasets
are independent. Do not apply the MOV frame rate to the arrays.

## Follow-ups
- [2026-12-17-06-hello-and-thank-you-motion-transfer · Hello and Thank You motion transfer](2026-12-17-06-hello-and-thank-you-motion-transfer.md)
- [2026-12-20-17-queue-private-habi-dataset-conversions-for-neon · Queue private Habi dataset conversions for Neon](2026-12-20-17-queue-private-habi-dataset-conversions-for-neon.md)
