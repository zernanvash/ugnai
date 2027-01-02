import {readFileSync} from 'node:fs';
import * as T from '../web/node_modules/three/build/three.module.js';
import {GLTFLoader} from '../web/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import {createHandGuide} from '../web/lib/motion/habiInspection.ts';
import {applyPlaybackPose, REST_TRANSITION_SEC} from '../web/lib/motion/deterministicPoseClip.ts';
import {setupRig} from './rig.js';

// Check joint visibility on the same square stage as the Android player.
// This cannot evaluate occlusion, skin deformation or linguistic correctness.
export async function checkRig(path, data) {
  const bytes = Uint8Array.from(readFileSync(path));
  const {scene:model} = await new GLTFLoader().parseAsync(bytes.buffer, '');
  const camera = new T.PerspectiveCamera(36,1,.01,100);
  const {extent,fitted,synthetic} = setupRig(T,model,camera);
  const guide = createHandGuide(model);
  const bones = [];
  model.traverse(node => { if (node.isBone) bones.push(node); });
  const groups = {Both:bones};
  for (const side of ['Left','Right']) {
    groups[side] = bones.filter(b => b.name.includes(side+'Hand'));
    if (groups[side].length < 21) throw Error('Incomplete hand rig');
  }
  if (data?.boneNames.some(name => !bones.some(b => b.name === name))) throw Error('Rig mismatch');
  const clip = data && {...data, frameCount:data.frameStarts.length,
    hasFaceData:Boolean(data.faceWeights), playbackDurationSec:data.durationSec+2*REST_TRANSITION_SEC};
  const times = clip ? [0, ...data.frameStarts.map(t => t+REST_TRANSITION_SEC), clip.playbackDurationSec]
    : Array.from({length:25}, (_,i) => i/10);
  const point = new T.Vector3();
  let views = 0;
  for (const time of times) {
    if (clip) applyPlaybackPose(clip,model,time);
    else synthetic(time*1000,2400);
    model.updateMatrixWorld(true);
    for (const [focus,group] of Object.entries(groups)) {
      for (let angle=0; angle<360; angle+=45) {
        guide.update(camera,{focus,angle,joints:false},extent,fitted);
        camera.updateMatrixWorld(true);
        for (const bone of group) {
          point.setFromMatrixPosition(bone.matrixWorld).project(camera);
          if (!(Math.max(Math.abs(point.x),Math.abs(point.y),Math.abs(point.z)) <= 1))
            throw Error('Outside frame at '+time+'s '+focus+' '+angle+' '+bone.name);
        }
        views++;
      }
    }
  }
  return {views,bones:bones.length};
}
