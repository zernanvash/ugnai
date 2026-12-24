import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {createHandGuide,front,orbitDistance} from "../lib/motion/habiInspection.ts";

const bounds = {minX:-.7,maxX:.6,minY:.6,maxY:1.8,minZ:-.25,maxZ:.62};
const fitted = {pos:[0,1.2,3],target:[0,1.2,0],distance:3};

test("angled inspection fits every signing bound on wide, portrait and split screens", () => {
  const target = new THREE.Vector3(...fitted.target);
  for (const aspect of [.45,.8,1,1.7]) {
    for (const degrees of [-90,-45,-12,45,90]) {
      const camera = new THREE.PerspectiveCamera(34,aspect,.05,50);
      const angle = THREE.MathUtils.degToRad(degrees);
      const d = orbitDistance(bounds,target,angle,aspect,camera.fov);
      camera.position.set(d*Math.sin(angle),target.y,d*Math.cos(angle));
      camera.lookAt(target);
      camera.updateMatrixWorld();
      for (const x of [bounds.minX,bounds.maxX])
        for (const y of [bounds.minY,bounds.maxY])
          for (const z of [bounds.minZ,bounds.maxZ]) {
            const p = new THREE.Vector3(x,y,z).project(camera);
            assert.ok(Math.abs(p.x)<=.881 && Math.abs(p.y)<=.881 && Math.abs(p.z)<1);
          }
    }
  }
});

test("guide follows the requested hand and falls back to full framing without it", () => {
  const root = new THREE.Group();
  const wrist = new THREE.Bone();
  wrist.name="mixamorigLeftHand";
  wrist.position.set(.4,1.4,.3);
  root.add(wrist);
  const guide = createHandGuide(root);
  const camera = new THREE.PerspectiveCamera(34,1,.05,50);
  guide.update(camera,{...front,focus:"Left",joints:true},bounds,fitted);
  assert.ok(guide.dots.visible);
  assert.equal(camera.position.x,.4);
  wrist.position.x=-.25;
  guide.update(camera,{...front,focus:"Left"},bounds,fitted);
  assert.equal(camera.position.x,-.25);
  assert.equal(guide.dots.visible,false);
  guide.update(camera,{...front,focus:"Right"},bounds,fitted);
  assert.deepEqual(camera.position.toArray(),fitted.pos);
  guide.dispose();
});
