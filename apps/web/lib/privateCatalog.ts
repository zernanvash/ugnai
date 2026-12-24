import type { SignLibraryEntry } from "./signLibrary";

export const categories: Record<string,string> = {
  GREETING: "Pagbati", NUMBER: "Bilang", FAMILY: "Pamilya", RELATIONSHIPS: "Ugnayan",
  FOOD: "Pagkain", DRINK: "Inumin", COLOR: "Kulay", DAYS: "Mga araw", CALENDAR: "Kalendaryo",
  SURVIVAL: "Pang-araw-araw", TRANSACTIONAL: "Pakikipagtransaksyon",
};

// Editorial suggestions for the private preview only. Leave ambiguous senses unresolved.
const drafts: Record<string,string> = {
  AGAIN:"Muli", CASH:"Salaping papel o barya", COIN:"Barya", DISCOUNT:"Diskuwento",
  FOUR:"Apat", FIVE:"Lima", SIX:"Anim", SEVEN:"Pito", EIGHT:"Walo", NINE:"Siyam", TEN:"Sampu",
  "HOW MANY":"Ilan", "HOW MUCH":"Magkano", NO:"Hindi", PLEASE:"Pakiusap", PROBLEM:"Problema",
  RECEIPT:"Resibo", WAIT:"Maghintay", YES:"Oo", "GOOD AFTERNOON":"Magandang hapon",
  "GOOD EVENING":"Magandang gabi", "HOW ARE YOU":"Kumusta ka", "IM FINE":"Mabuti naman ako",
  "NICE TO MEET YOU":"Ikinagagalak kitang makilala", "SEE YOU TOMORROW":"Kita tayo bukas",
  UNDERSTAND:"Nauunawaan", "DON'T UNDERSTAND":"Hindi nauunawaan", KNOW:"Alam",
  "DON'T KNOW":"Hindi alam", WRONG:"Mali", CORRECT:"Tama", SLOW:"Mabagal", FAST:"Mabilis",
  JANUARY:"Enero", FEBRUARY:"Pebrero", MARCH:"Marso", APRIL:"Abril", MAY:"Mayo", JUNE:"Hunyo",
  JULY:"Hulyo", AUGUST:"Agosto", SEPTEMBER:"Setyembre", OCTOBER:"Oktubre", NOVEMBER:"Nobyembre", DECEMBER:"Disyembre",
  MONDAY:"Lunes", TUESDAY:"Martes", WEDNESDAY:"Miyerkules", THURSDAY:"Huwebes", FRIDAY:"Biyernes",
  SATURDAY:"Sabado", SUNDAY:"Linggo", TODAY:"Ngayon", TOMORROW:"Bukas", YESTERDAY:"Kahapon",
  SON:"Anak na lalaki", DAUGHTER:"Anak na babae", GRANDFATHER:"Lolo", GRANDMOTHER:"Lola",
  UNCLE:"Tiyuhin", AUNTIE:"Tiyahin", COUSIN:"Pinsan", PARENTS:"Mga magulang",
  BOY:"Batang lalaki", GIRL:"Batang babae", MAN:"Lalaki", WOMAN:"Babae", DEAF:"Bingi",
  "HARD OF HEARING":"Mahina ang pandinig", BLIND:"Bulag", MARRIED:"May asawa",
  GREEN:"Berde", BROWN:"Kayumanggi", BLACK:"Itim", WHITE:"Puti", ORANGE:"Kahel",
  GRAY:"Abo", PINK:"Rosas", VIOLET:"Lila", LIGHT:"Mapusyaw", DARK:"Madilim",
  BREAD:"Tinapay", EGG:"Itlog", FISH:"Isda", MEAT:"Karne", CHICKEN:"Manok", RICE:"Kanin",
  LONGANISA:"Longganisa", SHRIMP:"Hipon", CRAB:"Alimango", HOT:"Mainit", COLD:"Malamig",
  JUICE:"Katas ng prutas", BEER:"Serbesa", WINE:"Alak", SUGAR:"Asukal", "NO SUGAR":"Walang asukal",
};

type Word = {concept_id:string; english:string; filipino:string; definition:string};
export type PreviewVariant = Pick<SignLibraryEntry,"id"|"sourceDataset"|"sourceLabel"|"qaClassification"|"manualReviewStatus"|"outputLocation"|"category">;
export type PreviewWord = {
  key:string; concept:string; title:string; fil:string; definition:string; category:string;
  variants:PreviewVariant[];
};

export function buildCatalog(entries: SignLibraryEntry[], words: Word[]) {
  const byId = new Map(words.map(w => [w.concept_id,w]));
  const catalog = new Map<string,PreviewWord>();
  for (const entry of entries) {
    const {id,sourceDataset,sourceLabel,qaClassification,manualReviewStatus,outputLocation,category} = entry;
    const mapping = entry.dictionaryMapping;
    const word = mapping?.status === "exact_match" && mapping.matchedConceptIds.length === 1
      ? byId.get(mapping.matchedConceptIds[0]) : undefined;
    const label = sourceLabel.replaceAll("_"," ").replaceAll("’","'").trim().toUpperCase();
    // Only these repeated draft labels have a shared proposed sense across the two archives.
    const shared = /^(FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN|YES|NO)$/.test(label);
    const key = word ? word.concept_id : "draft:" + (shared ? label : id);
    const item: PreviewWord = catalog.get(key) ?? {
      key, concept:word?.concept_id ?? "", title:word?.english || (label === "WEELCHAIR PERSON" ? "Wheelchair user" :
        label === "IM FINE" ? "I'm fine" : label[0] + label.slice(1).toLowerCase()),
      fil:word?.filipino || drafts[label] || "", definition:word?.definition || "", category, variants:[],
    };
    if (sourceDataset === "fsl-105") item.category = category;
    item.variants.push({id,sourceDataset,sourceLabel,qaClassification,manualReviewStatus,outputLocation,category});
    catalog.set(key,item);
  }
  return [...catalog.values()].sort((a,b) => a.title.localeCompare(b.title,"en"));
}

export const queues = {
  draft:"Draft concepts", translation:"Missing Filipino", definition:"Missing definition",
  variants:"Multiple sources", adjustment:"Animation needs adjustment", unavailable:"Missing animation",
};
export function inQueue(word: PreviewWord, queue:string) {
  switch (queue) {
    case "draft": return !word.concept;
    case "translation": return !word.fil;
    case "definition": return !word.definition;
    case "variants": return word.variants.length > 1;
    case "adjustment": return word.variants.some(v => v.qaClassification === "Needs adjustment");
    case "unavailable": return word.variants.some(v => !v.outputLocation);
    default: return true;
  }
}
