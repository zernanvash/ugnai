export function setupRig(T, model, camera) {
  const bounds = new T.Box3().setFromObject(model);
  model.position.sub(bounds.getCenter(new T.Vector3()));
  camera.position.z = bounds.getSize(new T.Vector3()).length() * 1.7;
  const arms = ['Left', 'Right'].map((side, index) => {
    const bone = model.getObjectByName('mixamorig' + side + 'Arm');
    if (!bone?.isBone) throw new Error('Missing ' + side + ' upper arm');
    // Convert the front-facing rotation axis into the bone parent's rest space.
    const axis = new T.Vector3(0, 0, index ? -1 : 1)
      .applyQuaternion(bone.parent.getWorldQuaternion(new T.Quaternion()).invert());
    return {bone, axis, rest: bone.quaternion.clone()};
  });
  const half = bounds.getSize(new T.Vector3()).multiplyScalar(.5);
  const extent = {minX:-half.x,maxX:half.x,minY:-half.y,maxY:half.y,minZ:-half.z,maxZ:half.z};
  const fitted = {target:[0,0,0], distance:camera.position.z};
  function synthetic(position, duration) {
    const edge = Math.min(position, duration - position);
    const t = Math.min(1, edge / 450);
    const angle = t*t*(3-2*t) * (0.65 - 0.25*Math.sin(Math.PI*position/duration)**2);
    for (const {bone, axis, rest} of arms) {
      bone.quaternion.setFromAxisAngle(axis, angle).multiply(rest);
    }
  }
  return {extent, fitted, synthetic};
}
