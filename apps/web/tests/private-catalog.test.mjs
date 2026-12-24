import test from "node:test";
import assert from "node:assert/strict";
import {buildCatalog, inQueue} from "../lib/privateCatalog.ts";

const hello = { concept_id:"hello", english:"Hello", filipino:"Kumusta", definition:"A greeting." };
const map = {status:"exact_match", matchedConceptIds:["hello"]};
function sample(id, label, category, mapping) {
  return {
    id, sourceLabel: label, sourceDataset: id.startsWith("tx") ? "transactional-fsl" : "fsl-105",
    dictionaryMapping: mapping, category, outputLocation: id+".json", manualReviewNotes:"private",
    qaClassification:"Ready for visual review",
  };
}

test("catalog groups exact concepts while retaining source and review boundaries", () => {
  const a = sample("tx1","HELLO","TRANSACTIONAL",map);
  const b = sample("f1","HELLO","GREETING",map);
  b.qaClassification = "Needs adjustment";
  const words = buildCatalog([a,b],[hello]);
  assert.equal(words.length,1);
  assert.equal(words[0].category,"GREETING");
  assert.equal(words[0].definition,hello.definition);
  assert.deepEqual(words[0].variants.map(v=>v.id),["tx1","f1"]);
  assert.ok(!JSON.stringify(words).includes("private"));
  assert.ok(inQueue(words[0],"adjustment"));
  assert.ok(inQueue(words[0],"variants"));
  assert.equal(inQueue(words[0],"draft"),false);
  assert.equal(buildCatalog([b,a],[hello])[0].category,"GREETING");
});

test("ambiguous, absent and non-exact mappings stay draft and never inherit a definition", () => {
  const inputs = [
    sample("a","LIGHT","COLOR",{status:"exact_match",matchedConceptIds:["hello","other"]}),
    sample("b","LIGHT","COLOR",{...map,status:"possible_match"}),
    sample("c","WELCOME","TRANSACTIONAL",{...map,matchedConceptIds:["absent"]}),
  ];
  inputs[2].outputLocation = null;
  const words = buildCatalog(inputs,[hello]);
  assert.equal(words.length,3);
  assert.ok(words.every(w=>!w.concept && inQueue(w,"definition")));
  assert.equal(words.filter(w=>inQueue(w,"translation")).length,1);
  assert.equal(words.filter(w=>inQueue(w,"unavailable")).length,1);
});

test("shared number drafts and food terms stay separate from validated content", () => {
  const words = buildCatalog([sample("a","FOUR","NUMBER"),sample("tx2","FOUR","TRANSACTIONAL"),
    sample("b","FISH","FOOD")],[]);
  assert.equal(words.length,2);
  assert.equal(words.find(w=>w.fil==="Apat").variants.length,2);
  assert.equal(words.find(w=>w.fil==="Isda").category,"FOOD");
  assert.ok(words.every(w=>inQueue(w,"draft")));
  assert.deepEqual(buildCatalog([],[]),[]);
});
