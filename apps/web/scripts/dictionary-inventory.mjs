import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { connect } from "../lib/db.mjs";
import { NEIGHBORHOOD_PLACES, PILOT_ENTRIES, conceptMatchesPlace } from "../lib/neighborhood.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..", "..");

function parseFsl105Labels() {
  const labelsPath = path.join(repoRoot, "research", "datasets", "fsl-105", "labels.csv");
  if (!fs.existsSync(labelsPath)) return new Map();
  const lines = fs.readFileSync(labelsPath, "utf8").trim().split(/\r?\n/).slice(1);
  const map = new Map();
  for (const line of lines) {
    const [id, label, category] = line.split(",").map((s) => s.trim());
    if (!label) continue;
    map.set(label.toUpperCase(), { id: Number(id), label, category });
  }
  return map;
}

function parseFsl105Counts() {
  const counts = new Map();
  for (const split of ["train.csv", "test.csv"]) {
    const p = path.join(repoRoot, "research", "datasets", "fsl-105", split);
    if (!fs.existsSync(p)) continue;
    const lines = fs.readFileSync(p, "utf8").trim().split(/\r?\n/).slice(1);
    for (const line of lines) {
      const cols = line.split(",");
      const label = (cols[2] || "").trim().toUpperCase();
      if (!label) continue;
      counts.set(label, (counts.get(label) || 0) + 1);
    }
  }
  return counts;
}

function parseTransactionalCounts() {
  const dir = path.join(repoRoot, "research", "datasets", "transactional-fsl");
  const counts = new Map();
  if (!fs.existsSync(dir)) return counts;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const files = fs.readdirSync(path.join(dir, entry.name)).filter((f) => f.endsWith(".npy"));
    counts.set(entry.name.toUpperCase(), files.length);
  }
  return counts;
}

function normalizeLabel(english) {
  return english.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
}

async function main() {
  const dbPath = path.join(repoRoot, "apps", "web", "db", ".inventory-check.sqlite");
  if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
  process.env.SQLITE_PATH = dbPath;
  process.env.DATABASE_URL = "";

  const db = connect("", dbPath);
  const schema = fs.readFileSync(path.join(repoRoot, "apps", "web", "db", "001.sql"), "utf8");
  const demo = fs.readFileSync(path.join(repoRoot, "apps", "web", "db", "demo.sql"), "utf8");
  await db.script(schema);
  await db.script(demo);

  const concepts = await db.query(
    `SELECT concept_id AS id, english, filipino, category, definition,
      (SELECT count(*) FROM demonstrations d JOIN demo_versions v ON d.id=v.demo_id WHERE v.displayed=1 AND d.concept_id=c.concept_id) AS variants
     FROM concept_versions c WHERE displayed=1 ORDER BY english, concept_id`,
  );

  const fsl105Labels = parseFsl105Labels();
  const fsl105Counts = parseFsl105Counts();
  const txCounts = parseTransactionalCounts();

  const summary = {
    uniqueConcepts: concepts.length,
    totalDemonstrationVariants: concepts.reduce((acc, c) => acc + Number(c.variants || 0), 0),
    fsl105LabelCount: fsl105Labels.size,
    transactionalLabelCount: txCounts.size,
    places: [],
    matchedConcepts: [],
  };

  for (const place of NEIGHBORHOOD_PLACES) {
    const placeConcepts = concepts.filter((c) => conceptMatchesPlace(c, place.id));
    summary.places.push({
      id: place.id,
      nameFil: place.nameFil,
      categoryFil: place.categoryFil,
      conceptCount: placeConcepts.length,
      pilotCount: placeConcepts.filter((c) => Boolean(PILOT_ENTRIES[c.id])).length,
    });
  }

  for (const c of concepts) {
    const keySpace = normalizeLabel(c.english);
    const keyUnder = keySpace.replace(/\s+/g, "_");
    // Exact semantic match only; explicitly avoid food-as-animal conflation or ambiguous "LIGHT" (color vs glow/weight)
    const fslMatch =
      c.id === "light-glow" || c.id === "light-weight"
        ? null
        : fsl105Labels.get(keySpace) || null;
    const txCount = txCounts.get(keyUnder) || 0;
    const pilot = PILOT_ENTRIES[c.id] || null;
    if (fslMatch || txCount > 0 || pilot) {
      summary.matchedConcepts.push({
        id: c.id,
        english: c.english,
        filipino: c.filipino,
        category: c.category,
        variants: Number(c.variants || 0),
        fsl105Label: fslMatch ? `${fslMatch.label} (${fslMatch.category})` : null,
        fsl105Clips: fslMatch ? fsl105Counts.get(fslMatch.label.toUpperCase()) || 0 : 0,
        transactionalArrays: txCount,
        browse: true,
        watchPublic: Boolean(pilot?.watch?.publicEnabled),
        watchPrivatePilot: Boolean(pilot?.watch?.privatePilotEnabled),
        practicePublic: Boolean(pilot?.practice?.publicAssessmentEnabled),
        practicePilot: Boolean(pilot?.practice?.experimentalPilotEnabled),
      });
    }
  }

  console.log(JSON.stringify(summary, null, 2));
  await db.close();
  if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
