# UGN.AI research data

These are candidate sources. [Local intake checks](../docs/logs/2026-12-17-04-inspect-downloaded-fsl-datasets.md)
cover both user-provided archives. The references below identify publisher
records. Matching the exact archive version independently remains open.
Keep downloads and extracted files under the ignored directories below.
Keep generated motion and private previews in research/experiments and
research/visualizations. Do not commit source media or participant identifiers.

| Source and version | Credit | Local folder under research/datasets |
| --- | --- | --- |
| [Transactional Filipino Sign Language Dataset v2](https://doi.org/10.17632/jdyrr7cm4z.2) | Franz Columna and Angela Cardano, 2025 | transactional-fsl |
| [FSL-105 v2](https://doi.org/10.17632/48y2y99mb9.2) | Isaiah Jassen Tupal, 2023 | fsl-105 |

Local download SHA-256 fingerprints for reproducibility

- Transactional FSL — `99be19d3b71a703b6c5a82d0b25587134fe2ede37dfb160896b79c46fed61788`
- FSL-105 — `85c32f3e39dc3b0b0ed1a2bdd4dc1be4e3a21466272c4a0521325fc024c56b85`

Both records list [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
For each experiment record source version, archive checksum, transformations
and limitations. Carry attribution into derivatives. Follow [governance](../docs/governance.md)
for permissions, private review, training and publication.

From the repository root, run `python research/scripts/inspect_motion.py`
after extracting the transactional dataset. It summarizes arrays without
printing filenames or coordinates. Shape alone cannot establish landmark
order, handedness, frame rate, padding or suitability for animation.
