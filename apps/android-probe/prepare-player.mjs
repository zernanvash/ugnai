import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {stripTypeScriptTypes} from 'node:module';
import {fileURLToPath} from 'node:url';

const src = import.meta.dirname;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

function unitRotations(values) {
  for (let i=0; i<values.length; i+=4) {
    if (Math.abs(Math.hypot(values[i],values[i+1],values[i+2],values[i+3])-1) > .001) return false;
  }
  return true;
}

export function prepare(words, approvals, assets, directory = join(src, 'approved')) {
  const seen = new Set();
  for (const entry of approvals) {
    const {id, concept, credit, variant, sha256} = entry;
    const word = words.find(w => w.id === concept);
    if (!word || seen.has(concept) || typeof id !== 'string' || !/^[a-z0-9-]+$/.test(id) ||
        entry.audience !== 'internal-android' || entry.ownerApproved !== true ||
        entry.derivativeDistribution !== true || entry.educatorReviewed !== true ||
        entry.fidelityReviewed !== true || ![credit, variant, entry.clearanceRef].every(
          v => typeof v === 'string' && v.trim())) {
      throw Error('Missing clearance or ambiguous demonstration');
    }
    const bytes = readFileSync(join(directory, id + '.json'));
    if (hash(bytes) !== sha256) throw Error('Demonstration differs from reviewed asset');
    const pose = JSON.parse(bytes);
    if (pose.concept !== concept || pose.id !== id) throw Error('Demonstration identity mismatch');
    seen.add(concept);
    // Project only playback fields. Never copy source or capture metadata.
    const {frameStarts, durationSec, boneNames, restQuaternions, quaternions, faceWeights} = pose;
    const floats = (a,n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);
    const frames = frameStarts?.length, bones = boneNames?.length;
    if (!frames || !bones || !Number.isFinite(durationSec) || durationSec <= 0 ||
        !floats(frameStarts, frames) || frameStarts[0] !== 0 || frameStarts.at(-1) > durationSec ||
        frameStarts.some((t,i) => i && t <= frameStarts[i-1]) ||
        !Array.isArray(boneNames) || new Set(boneNames).size !== bones || boneNames.some(name => typeof name !== 'string' || !name) ||
        !floats(restQuaternions, bones*4) || !floats(quaternions, frames*bones*4) ||
        !unitRotations(restQuaternions) || !unitRotations(quaternions) ||
        (faceWeights != null && !floats(faceWeights, frames*16))) throw Error('Malformed pose');
    const file = 'pose-' + sha256 + '.json';
    writeFileSync(join(assets,file), JSON.stringify({
      frameStarts, durationSec, boneNames, restQuaternions, quaternions, faceWeights
    }));
    word.demo = {file, credit, variant};
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const assets = process.argv[2];
  for (const name of ['habiInspection','deterministicPoseClip']) {
    const ts = readFileSync(join(src,'../web/lib/motion',name+'.ts'),'utf8');
    writeFileSync(join(assets,name+'.js'), stripTypeScriptTypes(ts));
  }
  const path = join(assets, 'words.json');
  const words = JSON.parse(readFileSync(path));
  prepare(words, JSON.parse(readFileSync(join(src,'approved.json'))), assets);
  for (const word of words) {
    if (!word.demo) continue;
    const {checkRig} = await import('./check-rig.mjs');
    await checkRig(join(src,'../web/public/lab/UGNAI-Habi.glb'),
      JSON.parse(readFileSync(join(assets,word.demo.file))));
  }
  writeFileSync(path, JSON.stringify(words));
}
