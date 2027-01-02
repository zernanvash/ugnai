import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, writeFileSync, readFileSync, rmSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {applyPlaybackPose, REST_TRANSITION_SEC} from '../web/lib/motion/deterministicPoseClip.ts';
import {Bone} from '../web/node_modules/three/build/three.module.js';
import {prepare} from './prepare-player.mjs';

function fixture(t, changes = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'ugnai-probe-'));
  t.after(() => rmSync(directory, {recursive:true,force:true}));
  const bytes = JSON.stringify({
    concept:'sample', id:'generated', boneNames:['mixamorigLeftArm'],
    frameStarts:[0,.5], durationSec:1, restQuaternions:[0,0,0,1],
    quaternions:[0,0,0,1,0,0,1,0], extra:'do not copy', ...changes
  });
  writeFileSync(join(directory,'generated.json'), bytes);
  const entry = {
    id:'generated', concept:'sample', audience:'internal-android',
    clearanceRef:'synthetic-test', credit:'Generated', variant:'Test only',
    ownerApproved:true, educatorReviewed:true, derivativeDistribution:true, fidelityReviewed:true,
    sha256:createHash('sha256').update(bytes).digest('hex')
  };
  return {directory,entry};
}

test('the empty release list reads no motion and changes no words', () => {
  const words = [{id:'sample'}];
  prepare(words, [], 'absent');
  assert.deepEqual(words, [{id:'sample'}]);
});

test('only the approved concept receives projected playback data', t => {
  const {directory,entry} = fixture(t);
  const words = [{id:'sample'},{id:'other'}];
  prepare(words,[entry],directory,directory);
  const data = JSON.parse(readFileSync(join(directory,words[0].demo.file)));
  assert.equal(data.extra,undefined);
  assert.equal(data.quaternions.length,8);
  assert.equal(words[1].demo,undefined);
});

test('incomplete rights, incorrect audience, traversal and changed bytes fail closed', t => {
  const {directory,entry} = fixture(t);
  for (const key of Object.keys(entry)) {
    const invalid = {...entry};
    delete invalid[key];
    assert.throws(() => prepare([{id:'sample'}],[invalid],directory,directory));
  }
  for (const invalid of [{audience:'public'},{id:'../test'},{ownerApproved:false},{sha256:'wrong'}]) {
    assert.throws(() => prepare([{id:'sample'}],[{...entry,...invalid}],directory,directory));
  }
  assert.deepEqual(readdirSync(directory), ['generated.json']);
});

test('reject wrong identity, invalid timelines and incomplete motion', t => {
  for (const change of [{concept:'other'},{frameStarts:[0,0]},{quaternions:[1]}]) {
    const {directory,entry} = fixture(t, change);
    assert.throws(() => prepare([{id:'sample'}],[entry],directory,directory));
  }
});

test('generated pose follows the shared Habi timeline and returns to rest', t => {
  const {directory,entry} = fixture(t);
  const words = [{id:'sample'}];
  prepare(words,[entry],directory,directory);
  const clip = JSON.parse(readFileSync(join(directory,words[0].demo.file)));
  clip.frameCount = clip.frameStarts.length;
  clip.playbackDurationSec = clip.durationSec + 2*REST_TRANSITION_SEC;
  const arm = new Bone();
  arm.name = clip.boneNames[0];
  applyPlaybackPose(clip,arm,REST_TRANSITION_SEC+.5);
  assert.equal(arm.quaternion.z,1);
  applyPlaybackPose(clip,arm,clip.playbackDurationSec);
  assert.equal(arm.quaternion.z,0);
  assert.equal(arm.quaternion.w,1);
});

test('invalid rotations and duplicate bone tracks cannot ship', t => {
  for (const change of [
    {restQuaternions:[0,0,0,0]},
    {quaternions:[0,0,0,1,0,0,0,2]},
    {boneNames:['arm','arm'], restQuaternions:[0,0,0,1,0,0,0,1],
      quaternions:Array(4).fill([0,0,0,1]).flat()}
  ]) {
    const {directory,entry} = fixture(t,change);
    assert.throws(() => prepare([{id:'sample'}],[entry],directory,directory), /Malformed pose/);
  }
});
