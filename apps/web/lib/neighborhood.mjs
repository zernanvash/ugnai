/**
 * Neighborhood explorer taxonomy and pilot capability registry.
 *
 * Maps the 6 illustrated Filipino neighborhood places to dictionary categories
 * so each concept keeps a single dictionary identity while being discoverable
 * through the illustrated map, equivalent list, and bilingual search.
 *
 * Note: Neighborhood places, pilot selection, and feature ranges are project
 * proposals awaiting Deaf FSL community and educator review (see docs/decisions.md#d09).
 */

export const NEIGHBORHOOD_PLACES = [
  {
    id: "plasa",
    nameFil: "Plasa",
    nameEn: "Town Plaza",
    categoryFil: "Pagbati",
    categoryEn: "Greetings & Courtesy",
    description: "Meet neighbors, say hello, thank people, and ask everyday questions.",
    categories: ["Greetings", "Courtesy", "Asking Questions"],
    pilotReadyConceptIds: ["hello"],
    accent: "oklch(53% .108 169)",
    badgeNote: "1 private camera pilot (Hello / Kumusta)",
  },
  {
    id: "bahay",
    nameFil: "Bahay",
    nameEn: "Home",
    categoryFil: "Tao at Pamilya",
    categoryEn: "People & Family",
    description: "Family members, relatives, friends, and the people in your neighborhood.",
    categories: ["People", "Relatives", "Social Connections", "Names and Spelling"],
    pilotReadyConceptIds: [],
    accent: "oklch(66% .163 34)",
    badgeNote: "Browse only",
  },
  {
    id: "palengke",
    nameFil: "Palengke",
    nameEn: "Market",
    categoryFil: "Pagkain",
    categoryEn: "Food & Meals",
    description: "Daily meals and nourishment found around the Filipino kitchen and market.",
    categories: ["Meals"],
    conceptIds: ["food", "breakfast", "lunch", "dinner", "hungry"],
    pilotReadyConceptIds: [],
    accent: "oklch(72% .163 51)",
    badgeNote: "Browse only",
  },
  {
    id: "tindahan",
    nameFil: "Tindahan",
    nameEn: "Sari-sari Store",
    categoryFil: "Inumin at Araw-araw",
    categoryEn: "Drinks & Everyday",
    description: "Drinks and everyday household concepts like water, milk, coffee, tea, and light.",
    categories: ["Drinks", "Everyday", "Parts of the Day"],
    pilotReadyConceptIds: [],
    accent: "oklch(60% .125 232)",
    badgeNote: "Browse only",
  },
  {
    id: "paaralan",
    nameFil: "Paaralan",
    nameEn: "School",
    categoryFil: "Bilang, Kulay at Paaralan",
    categoryEn: "Numbers, Colors & School",
    description: "Counting, primary colors, alphabet basics, and classroom supplies.",
    categories: ["Counting to Three", "Primary Colors", "School Supplies", "Alphabet Basics"],
    pilotReadyConceptIds: [],
    accent: "oklch(59% .13 296)",
    badgeNote: "Browse only",
  },
  {
    id: "bakuran",
    nameFil: "Bakuran",
    nameEn: "Backyard",
    categoryFil: "Damdamin at Hayop",
    categoryEn: "Feelings & Backyard",
    description: "Feelings and physical states. Animal signs require separate verified examples—food labels do not establish animal meanings.",
    categories: ["Feelings", "Physical States"],
    pilotReadyConceptIds: [],
    accent: "oklch(60% .119 149)",
    badgeNote: "Browse only · Animal signs pending",
  },
];

/**
 * Pilot capability status for concepts with local experimental references.
 * Public playback and automatic coaching remain gated until rights, fidelity,
 * and independent Deaf FSL expert reviews are completed.
 */
export const PILOT_ENTRIES = {
  hello: {
    conceptId: "hello",
    placeId: "plasa",
    browse: {
      enabled: true,
      evidence: "Present in apps/web/db/demo.sql (concept_id='hello', Greetings).",
    },
    watch: {
      publicEnabled: false,
      privatePilotEnabled: true,
      habiClipKey: "HELLO",
      sourceLabel: "Transactional FSL v2 (CC BY 4.0) · Franz Columna & Angela Cardano, 2025",
      fsl105Candidates: 20,
      transactionalCandidates: 49,
      missingApprovals: [
        "Confirm archive-to-DOI redistribution rights and attribution terms",
        "Deaf FSL expert linguistic validation of the exact demonstrated variant",
        "Independent animation fidelity check comparing Habi rendition to private source",
      ],
    },
    practice: {
      publicAssessmentEnabled: false,
      experimentalPilotEnabled: true,
      coachRuleId: "hello-wave-v1",
      checkedFeatures: [
        "Hand raised near shoulder-to-head signing zone",
        "Open palm/fingers (not a closed fist)",
        "Clear side-to-side wave motion",
      ],
      missingApprovals: [
        "Reviewer approval of essential observable features and tolerance ranges",
        "Held-out signer validation (false correction, false acceptance, abstention rates)",
        "Deaf FSL educator review of Filipino and English coaching wording",
      ],
    },
  },
};

export function getPlaceById(placeId) {
  return NEIGHBORHOOD_PLACES.find((p) => p.id === placeId) || null;
}

export function getPlaceForConcept(concept) {
  if (!concept) return null;
  for (const place of NEIGHBORHOOD_PLACES) {
    if (place.conceptIds && place.conceptIds.includes(concept.id)) {
      return place;
    }
  }
  for (const place of NEIGHBORHOOD_PLACES) {
    if (place.categories.includes(concept.category)) {
      return place;
    }
  }
  return null;
}

export function conceptMatchesPlace(concept, placeId) {
  if (!placeId) return true;
  const place = getPlaceById(placeId);
  if (!place) return false;
  if (place.conceptIds && place.conceptIds.includes(concept.id)) {
    return true;
  }
  return place.categories.includes(concept.category);
}

export function isCameraPilotConcept(conceptId) {
  return Boolean(PILOT_ENTRIES[conceptId]?.practice?.experimentalPilotEnabled);
}
