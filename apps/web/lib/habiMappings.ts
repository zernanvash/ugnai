/**
 * Prepared private-reference-to-dictionary concept mapping architecture (Phase 6).
 *
 * Preserves multiple source demonstrations per concept, full CC BY 4.0 provenance,
 * and strict release gates:
 *  - Public dictionary playback remains disabled for all entries until rights,
 *    animation fidelity, and Deaf FSL expert linguistic reviews are completed.
 *  - Hello/Kumusta retains its existing non-production private pilot restriction.
 *  - Automated camera practice coaching is NOT expanded beyond Hello/Kumusta.
 *  - Ambiguous labels (e.g. LIGHT[COLOR] vs light-glow/light-weight, FOOD vs ANIMAL)
 *    are explicitly excluded from automatic concept linking.
 */

export type CandidateSourceTrack = {
  libraryEntryId: string;
  sourceDataset: "fsl-105" | "transactional-fsl";
  sourceLabel: string;
  attribution: string;
  license: "CC BY 4.0";
  doi: string;
  publicEnabled: false;
  requiresApprovals: readonly [
    "redistribution_rights",
    "animation_fidelity_review",
    "deaf_fsl_expert_validation",
  ];
};

export type PreparedConceptMapping = {
  conceptId: string;
  english: string;
  filipino: string;
  candidateTracks: CandidateSourceTrack[];
};

const FSL105_ATTR = "FSL-105 v2 · Isaiah Jassen Tupal, 2023";
const FSL105_DOI = "https://doi.org/10.17632/48y2y99mb9.2";
const TX_ATTR = "Transactional FSL v2 · Franz Columna & Angela Cardano, 2025";
const TX_DOI = "https://doi.org/10.17632/jdyrr7cm4z.2";

const REQUIRED_APPROVALS = [
  "redistribution_rights",
  "animation_fidelity_review",
  "deaf_fsl_expert_validation",
] as const;

function fslTrack(id: number, label: string): CandidateSourceTrack {
  return {
    libraryEntryId: `fsl-105:${id}`,
    sourceDataset: "fsl-105",
    sourceLabel: label,
    attribution: FSL105_ATTR,
    license: "CC BY 4.0",
    doi: FSL105_DOI,
    publicEnabled: false,
    requiresApprovals: REQUIRED_APPROVALS,
  };
}

function txTrack(label: string): CandidateSourceTrack {
  return {
    libraryEntryId: `transactional-fsl:${label}`,
    sourceDataset: "transactional-fsl",
    sourceLabel: label,
    attribution: TX_ATTR,
    license: "CC BY 4.0",
    doi: TX_DOI,
    publicEnabled: false,
    requiresApprovals: REQUIRED_APPROVALS,
  };
}

/**
 * Exact semantic candidate mappings for existing concepts in apps/web/db/demo.sql.
 * Multiple source tracks per concept are preserved distinctly without auto-merging.
 */
export const PREPARED_DICTIONARY_MAPPINGS: Record<string, PreparedConceptMapping> = {
  hello: {
    conceptId: "hello",
    english: "Hello",
    filipino: "Kumusta",
    candidateTracks: [fslTrack(3, "HELLO"), txTrack("HELLO")],
  },
  thanks: {
    conceptId: "thanks",
    english: "Thank you",
    filipino: "Salamat",
    candidateTracks: [fslTrack(7, "THANK YOU"), txTrack("THANK_YOU")],
  },
  "you-are-welcome": {
    conceptId: "you-are-welcome",
    english: "You are welcome",
    filipino: "Walang anuman",
    // Note: transactional-fsl:WELCOME ("Welcome" in store context) is intentionally NOT merged here.
    candidateTracks: [fslTrack(8, "YOURE WELCOME")],
  },
  morning: {
    conceptId: "morning",
    english: "Good morning",
    filipino: "Magandang umaga",
    candidateTracks: [fslTrack(0, "GOOD MORNING")],
  },
  one: {
    conceptId: "one",
    english: "One",
    filipino: "Isa",
    candidateTracks: [fslTrack(20, "ONE"), txTrack("ONE")],
  },
  two: {
    conceptId: "two",
    english: "Two",
    filipino: "Dalawa",
    candidateTracks: [fslTrack(21, "TWO"), txTrack("TWO")],
  },
  three: {
    conceptId: "three",
    english: "Three",
    filipino: "Tatlo",
    candidateTracks: [fslTrack(22, "THREE"), txTrack("THREE")],
  },
  mother: {
    conceptId: "mother",
    english: "Mother",
    filipino: "Ina",
    candidateTracks: [fslTrack(53, "MOTHER")],
  },
  father: {
    conceptId: "father",
    english: "Father",
    filipino: "Ama",
    candidateTracks: [fslTrack(52, "FATHER")],
  },
  milk: {
    conceptId: "milk",
    english: "Milk",
    filipino: "Gatas",
    candidateTracks: [fslTrack(98, "MILK")],
  },
  coffee: {
    conceptId: "coffee",
    english: "Coffee",
    filipino: "Kape",
    candidateTracks: [fslTrack(99, "COFFEE")],
  },
  tea: {
    conceptId: "tea",
    english: "Tea",
    filipino: "Tsaa",
    candidateTracks: [fslTrack(100, "TEA")],
  },
  red: {
    conceptId: "red",
    english: "Red",
    filipino: "Pula",
    candidateTracks: [fslTrack(74, "RED")],
  },
  blue: {
    conceptId: "blue",
    english: "Blue",
    filipino: "Asul",
    candidateTracks: [fslTrack(72, "BLUE")],
  },
  yellow: {
    conceptId: "yellow",
    english: "Yellow",
    filipino: "Dilaw",
    candidateTracks: [fslTrack(78, "YELLOW")],
  },
};

export const AMBIGUOUS_MAPPING_EXCLUSIONS: Record<string, string> = {
  "fsl-105:83": "LIGHT (COLOR) must not map to light-glow (Liwanag) or light-weight (Magaan).",
  "fsl-105:87": "FISH (FOOD) must not map to animal vocabulary.",
  "fsl-105:89": "CHICKEN (FOOD) must not map to animal vocabulary.",
  "fsl-105:93": "SHRIMP (FOOD) must not map to animal vocabulary.",
  "fsl-105:94": "CRAB (FOOD) must not map to animal vocabulary.",
  "transactional-fsl:WELCOME":
    "Store/hospitality WELCOME must not be merged automatically with you-are-welcome (Walang anuman).",
};
