import * as THREE from "three";
import type { ClipFramingBounds, FittedCameraPose } from "./cameraFraming";

export type Inspection = { angle: number; focus: "Both" | "Left" | "Right"; joints: boolean };
export const front: Inspection = { angle: 0, focus: "Both", joints: false };

// Fit all eight corners to the rotated camera instead of orbiting at a fixed
// distance. The longest dimension can change substantially at side angles.
export function orbitDistance(bounds: ClipFramingBounds, target: THREE.Vector3, angle: number, aspect: number, fov: number) {
  const tan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const sin = Math.sin(angle), cos = Math.cos(angle);
  let distance = 0;
  for (const x of [bounds.minX - target.x, bounds.maxX - target.x]) {
    for (const z of [bounds.minZ - target.z, bounds.maxZ - target.z]) {
      const depth = sin*x + cos*z;
      const horizontal = Math.abs(cos*x - sin*z) / aspect;
      const vertical = Math.max(bounds.maxY - target.y, target.y - bounds.minY);
      distance = Math.max(distance, depth + Math.max(horizontal, vertical) / (tan * .88));
    }
  }
  return distance;
}

export function createHandGuide(root: THREE.Object3D) {
  const bones: THREE.Bone[] = [];
  root.traverse(obj => {
    if (obj instanceof THREE.Bone && /(Left|Right)Hand((Index|Middle|Ring|Pinky|Thumb)[1-4])?$/.test(obj.name)) bones.push(obj);
  });
  const positions = new THREE.BufferAttribute(new Float32Array(bones.length * 3), 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", positions);
  const dots = new THREE.Points(geometry, new THREE.PointsMaterial({
    color: 0xffee8c, depthTest: false, depthWrite: false, transparent: true, size: 5, sizeAttenuation: false,
  }));
  dots.frustumCulled = false;
  dots.renderOrder = 20;
  const point = new THREE.Vector3();
  const target = new THREE.Vector3();
  const box = new THREE.Box3();
  const offset = new THREE.Vector3();
  return {
    dots,
    update(camera: THREE.PerspectiveCamera, view: Inspection, bounds: ClipFramingBounds, fitted: FittedCameraPose) {
      dots.visible = view.joints;
      box.makeEmpty();
      if (view.joints || view.focus !== "Both") {
        root.updateMatrixWorld(true);
        bones.forEach((bone,i) => {
          point.setFromMatrixPosition(bone.matrixWorld);
          positions.setXYZ(i,point.x,point.y,point.z);
          if (bone.name.includes(view.focus+"Hand")) box.expandByPoint(point);
        });
        positions.needsUpdate = true;
      }
      const angle = THREE.MathUtils.degToRad(view.angle);
      target.set(...fitted.target);
      let distance = fitted.distance;
      if (!box.isEmpty()) {
        box.getCenter(target);
        // Fixed minimum field of view avoids pumping as fingers open and close.
        distance = .215 / (Math.tan(THREE.MathUtils.degToRad(camera.fov/2)) * Math.min(1,camera.aspect));
      } else if (angle !== 0) {
        distance = orbitDistance(bounds,target,angle,camera.aspect,camera.fov);
      }
      offset.set(Math.sin(angle),0,Math.cos(angle));
      camera.position.copy(target).addScaledVector(offset,distance);
      camera.lookAt(target);
    },
    dispose() {
      geometry.dispose();
      dots.material.dispose();
    },
  };
}
