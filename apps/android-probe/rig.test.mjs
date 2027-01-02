import test from 'node:test';
import assert from 'node:assert/strict';
import {checkRig} from './check-rig.mjs';

const model = new URL('../web/public/lab/UGNAI-Habi.glb', import.meta.url);
test('Habi joints stay framed through synthetic playback in every view', async () => {
  assert.deepEqual(await checkRig(model), {views:600,bones:61});
});
test('a demonstration for another skeleton fails before packaging', async () => {
  await assert.rejects(checkRig(model,{boneNames:['missing']}), /Rig mismatch/);
});

test('a compatible synthetic pose exercises the baked playback path', async () => {
  const result = await checkRig(model, {boneNames:['mixamorigLeftArm'], durationSec:1,
    frameStarts:[0,.5], restQuaternions:[0,0,0,1], quaternions:[0,0,0,1,0,0,0,1]});
  assert.equal(result.views,96);
});
