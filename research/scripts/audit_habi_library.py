"""Phase 1: Complete source inventory and initial conversion manifest for Habi library.

Keeps FSL-105 (105 labels, 1,704 train clips; 426 test clips untouched/excluded)
and Transactional FSL (26 labels, 1,107 NumPy arrays) strictly distinct while
recording label overlaps and verified dictionary concept mappings from demo.sql.
"""

import csv
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ROOT.parent
DATASETS = ROOT / "datasets"
OUT_DIR = ROOT / "experiments" / "habi-library"
DEMO_SQL = REPO_ROOT / "apps" / "web" / "db" / "demo.sql"

# Explicit semantic exclusions documented in docs/dictionary-inventory.md:
# - FSL-105 LIGHT (COLOR) != light-glow (Liwanag) or light-weight (Magaan)
# - FSL-105 FISH/CHICKEN/SHRIMP/CRAB (FOOD) != animal signs
EXPLICIT_EXCLUSIONS = {
    "LIGHT": "Excluded from auto-mapping to light-glow (Liwanag) or light-weight (Magaan) because FSL-105 category is COLOR.",
    "FISH": "FSL-105 category is FOOD; do not conflate with animal concepts.",
    "CHICKEN": "FSL-105 category is FOOD; do not conflate with animal concepts.",
    "SHRIMP": "FSL-105 category is FOOD; do not conflate with animal concepts.",
    "CRAB": "FSL-105 category is FOOD; do not conflate with animal concepts.",
}


def normalize_key(text: str) -> str:
    cleaned = text.replace("’", "'").replace("‘", "'").strip().upper()
    cleaned = re.sub(r"[^A-Z0-9']+", " ", cleaned).strip()
    return cleaned


def parse_demo_sql_concepts():
    sql = DEMO_SQL.read_text(encoding="utf-8")
    # Match rows in INSERT INTO concept_versions(...) VALUES ('id', 1, 'English', 'Filipino', 'Def', 'Cat', ...)
    pattern = re.compile(
        r"\('([a-z0-9-]+)',\s*1,\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'sample'"
    )
    concepts = []
    by_norm_en = {}
    for cid, en, fil, definition, cat in pattern.findall(sql):
        row = {
            "conceptId": cid,
            "english": en,
            "filipino": fil,
            "definition": definition,
            "category": cat,
            "normalizedEnglish": normalize_key(en),
        }
        concepts.append(row)
        by_norm_en.setdefault(row["normalizedEnglish"], []).append(row)
    return concepts, by_norm_en


def load_fsl105():
    fsl_root = DATASETS / "fsl-105"
    with (fsl_root / "labels.csv").open(encoding="utf-8-sig", newline="") as f:
        labels = list(csv.DictReader(f))
    with (fsl_root / "train.csv").open(encoding="utf-8-sig", newline="") as f:
        train_rows = list(csv.DictReader(f))
    with (fsl_root / "test.csv").open(encoding="utf-8-sig", newline="") as f:
        test_rows = list(csv.DictReader(f))

    train_by_id = {}
    for r in train_rows:
        lid = str(r["id_label"]).strip()
        rel = r["vid_path"].replace("\\", "/").strip()
        train_by_id.setdefault(lid, []).append(rel)

    test_by_id = {}
    for r in test_rows:
        lid = str(r["id_label"]).strip()
        test_by_id[lid] = test_by_id.get(lid, 0) + 1

    entries = []
    for r in labels:
        lid = str(r["id"]).strip()
        raw_label = r["label"].strip()
        cat = r["category"].strip()
        candidates = sorted(train_by_id.get(lid, []))
        entries.append({
            "id": f"fsl-105:{lid}",
            "sourceDataset": "fsl-105",
            "sourceId": int(lid),
            "sourceLabel": raw_label,
            "normalizedLabel": normalize_key(raw_label),
            "category": cat,
            "trainCandidates": candidates,
            "heldOutTestCount": test_by_id.get(lid, 0),
        })
    return entries, len(train_rows), len(test_rows)


def load_transactional():
    tx_root = DATASETS / "transactional-fsl"
    codex_manifest_path = OUT_DIR / "transactional-fsl" / "_manifest.json"
    codex_manifest = (
        json.loads(codex_manifest_path.read_text(encoding="utf-8"))
        if codex_manifest_path.exists()
        else {}
    )
    entries = []
    total_arrays = 0
    for folder in sorted(tx_root.iterdir()):
        if not folder.is_dir():
            continue
        files = sorted(f.name for f in folder.glob("*.npy"))
        if not files:
            continue
        total_arrays += len(files)
        label = folder.name
        entries.append({
            "id": f"transactional-fsl:{label}",
            "sourceDataset": "transactional-fsl",
            "sourceId": label,
            "sourceLabel": label,
            "normalizedLabel": normalize_key(label.replace("_", " ")),
            "category": "TRANSACTIONAL",
            "candidates": [f"{label}/{name}" for name in files],
            "codexStatus": codex_manifest.get(label),
        })
    return entries, total_arrays


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    concepts, by_norm_en = parse_demo_sql_concepts()
    fsl_entries, fsl_train_total, fsl_test_total = load_fsl105()
    tx_entries, tx_total_arrays = load_transactional()

    fsl_norm_set = {e["normalizedLabel"] for e in fsl_entries}
    tx_norm_set = {e["normalizedLabel"] for e in tx_entries}
    overlap_norms = sorted(fsl_norm_set & tx_norm_set)
    distinct_norms = sorted(fsl_norm_set | tx_norm_set)

    def map_dictionary(norm_label: str, source_cat: str):
        if norm_label in EXPLICIT_EXCLUSIONS and (
            norm_label != "LIGHT" or source_cat == "COLOR"
        ):
            return {
                "matchedConceptIds": [],
                "status": "excluded",
                "note": EXPLICIT_EXCLUSIONS[norm_label],
            }
        # Handle slight apostrophe variations (YOURE WELCOME vs YOU ARE WELCOME)
        lookup = "YOU ARE WELCOME" if norm_label == "YOURE WELCOME" else norm_label
        lookup = "IM FINE" if lookup == "IM FINE" else lookup
        matches = by_norm_en.get(lookup, [])
        if len(matches) == 1:
            return {
                "matchedConceptIds": [matches[0]["conceptId"]],
                "status": "exact_match",
                "english": matches[0]["english"],
                "filipino": matches[0]["filipino"],
                "note": "Exact English label match in demo.sql (requires linguistic & fidelity review before linking).",
            }
        if len(matches) > 1:
            return {
                "matchedConceptIds": [],
                "status": "ambiguous",
                "note": f"Multiple demo.sql concepts share English label '{lookup}': {[m['conceptId'] for m in matches]}",
            }
        return {
            "matchedConceptIds": [],
            "status": "missing_in_dictionary",
            "note": "No matching concept in apps/web/db/demo.sql yet.",
        }

    manifest_path = OUT_DIR / "manifest.json"
    existing_manifest = {}
    if manifest_path.exists():
        raw_existing = json.loads(manifest_path.read_text(encoding="utf-8"))
        for item in raw_existing.get("entries", []):
            existing_manifest[item["id"]] = item

    entries = []
    for e in tx_entries:
        prev = existing_manifest.get(e["id"], {})
        norm = e["normalizedLabel"]
        dict_map = map_dictionary(norm, e["category"])
        entries.append({
            "id": e["id"],
            "sourceDataset": "transactional-fsl",
            "sourceLabel": e["sourceLabel"],
            "normalizedLabel": norm,
            "category": e["category"],
            "overlappingDatasets": ["fsl-105"] if norm in fsl_norm_set else [],
            "dictionaryMapping": dict_map,
            "candidateSamples": e["candidates"],
            "candidateCount": len(e["candidates"]),
            "selectedSample": prev.get("selectedSample"),
            "alternateSamples": prev.get("alternateSamples", []),
            "conversionStatus": prev.get("conversionStatus", "pending"),
            "trackingQuality": prev.get("trackingQuality"),
            "animationQuality": prev.get("animationQuality"),
            "qaClassification": prev.get("qaClassification", "Pending"),
            "manualReviewStatus": prev.get("manualReviewStatus", "unreviewed"),
            "manualReviewNotes": prev.get("manualReviewNotes", ""),
            "failureReason": prev.get("failureReason"),
            "outputLocation": prev.get("outputLocation"),
        })

    for e in fsl_entries:
        prev = existing_manifest.get(e["id"], {})
        norm = e["normalizedLabel"]
        dict_map = map_dictionary(norm, e["category"])
        entries.append({
            "id": e["id"],
            "sourceDataset": "fsl-105",
            "sourceId": e["sourceId"],
            "sourceLabel": e["sourceLabel"],
            "normalizedLabel": norm,
            "category": e["category"],
            "overlappingDatasets": ["transactional-fsl"] if norm in tx_norm_set else [],
            "dictionaryMapping": dict_map,
            "candidateSamples": e["trainCandidates"],
            "candidateCount": len(e["trainCandidates"]),
            "heldOutTestCount": e["heldOutTestCount"],
            "selectedSample": prev.get("selectedSample"),
            "alternateSamples": prev.get("alternateSamples", []),
            "conversionStatus": prev.get("conversionStatus", "pending"),
            "trackingQuality": prev.get("trackingQuality"),
            "animationQuality": prev.get("animationQuality"),
            "qaClassification": prev.get("qaClassification", "Pending"),
            "manualReviewStatus": prev.get("manualReviewStatus", "unreviewed"),
            "manualReviewNotes": prev.get("manualReviewNotes", ""),
            "failureReason": prev.get("failureReason"),
            "outputLocation": prev.get("outputLocation"),
        })

    # Compute missing dictionary mappings
    matched_demo_ids = sorted({
        cid
        for ent in entries
        for cid in ent["dictionaryMapping"]["matchedConceptIds"]
    })
    unmatched_demo_concepts = [
        {"conceptId": c["conceptId"], "english": c["english"], "filipino": c["filipino"], "category": c["category"]}
        for c in concepts
        if c["conceptId"] not in matched_demo_ids
    ]

    inventory = {
        "generatedAt": "2026-12-20",
        "sources": {
            "fsl-105": {
                "labels": len(fsl_entries),
                "trainClips": fsl_train_total,
                "heldOutTestClipsExcluded": fsl_test_total,
                "categories": sorted({e["category"] for e in fsl_entries}),
            },
            "transactional-fsl": {
                "labels": len(tx_entries),
                "arrays": tx_total_arrays,
            },
        },
        "totalSourceEntries": len(entries),
        "distinctNormalizedLabels": len(distinct_norms),
        "overlappingNormalizedLabels": overlap_norms,
        "dictionaryAudit": {
            "demoSqlConceptCount": len(concepts),
            "matchedConceptIds": matched_demo_ids,
            "unmatchedDemoConcepts": unmatched_demo_concepts,
            "explicitExclusions": EXPLICIT_EXCLUSIONS,
        },
    }

    (OUT_DIR / "source-inventory.json").write_text(
        json.dumps(inventory, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    manifest_payload = {
        "version": "habi-library-manifest-v1",
        "summary": {
            "totalSourceEntries": len(entries),
            "fsl105Entries": len(fsl_entries),
            "transactionalEntries": len(tx_entries),
            "distinctNormalizedLabels": len(distinct_norms),
            "overlappingLabelsCount": len(overlap_norms),
        },
        "entries": entries,
    }
    manifest_path.write_text(
        json.dumps(manifest_payload, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(json.dumps(inventory["sources"], indent=2))
    print("Distinct normalized labels:", len(distinct_norms), "Overlap:", len(overlap_norms))
    print("Demo.sql matched concept IDs:", len(matched_demo_ids), matched_demo_ids)


if __name__ == "__main__":
    main()
