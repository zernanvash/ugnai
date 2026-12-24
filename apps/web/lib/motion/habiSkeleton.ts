import * as THREE from "three";

/**
 * Build a minimal Three.js bone hierarchy directly from a UGNAI-Habi.glb ArrayBuffer or Buffer
 * for deterministic headless retargeting & QA benchmarking in Node.js without WebGL.
 */
export function buildHabiSkeletonFromGlb(glbBytes: Uint8Array): THREE.Group {
  const view = new DataView(glbBytes.buffer, glbBytes.byteOffset, glbBytes.byteLength);
  const jsonLen = view.getUint32(12, true);
  const jsonText = new TextDecoder("utf-8").decode(
    glbBytes.subarray(20, 20 + jsonLen),
  );
  const gltf = JSON.parse(jsonText) as {
    nodes: Array<{
      name?: string;
      translation?: [number, number, number];
      rotation?: [number, number, number, number];
      scale?: [number, number, number];
      children?: number[];
    }>;
  };

  const root = new THREE.Group();
  const objs = gltf.nodes.map((n) => {
    const isBone = Boolean(n.name && n.name.startsWith("mixamorig:"));
    const o = isBone ? new THREE.Bone() : new THREE.Object3D();
    o.name = n.name || "";
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });

  const hasParent = new Set<number>();
  gltf.nodes.forEach((n, i) => {
    (n.children || []).forEach((c) => {
      objs[i].add(objs[c]);
      hasParent.add(c);
    });
  });

  objs.forEach((o, i) => {
    if (!hasParent.has(i)) root.add(o);
  });
  root.updateMatrixWorld(true);
  return root;
}
