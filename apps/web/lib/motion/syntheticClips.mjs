// Generated test geometry only. These are not instructional demonstrations.
function makeSyntheticHand({ x = 0, z = 0, thumbExtended = true, indexExtended = true, middleExtended = true, ringExtended = false, pinkyExtended = false } = {}) {
  const hand = Array.from({ length: 21 }, () => [x, 0, z]);
  hand[0] = [x, 0, z];
  hand[5] = [x - 0.3, 0, z + 1.0];
  hand[9] = [x, 0, z + 1.0];
  hand[13] = [x + 0.3, 0, z + 1.0];
  hand[17] = [x + 0.6, 0, z + 1.0];
  hand[1] = [x - 0.3, 0, z + 0.3];
  hand[2] = [x - 0.5, 0, z + 0.6];
  if (thumbExtended) {
    hand[3] = [x - 0.8, 0, z + 0.95];
    hand[4] = [x - 1.1, 0, z + 1.3];
  } else {
    hand[3] = [x - 0.35, 0, z + 0.75];
    hand[4] = [x + 0.1, 0, z + 0.65];
  }
  const setFinger = (mcpIdx, extended) => {
    const [mx, , mz] = hand[mcpIdx];
    if (extended) {
      hand[mcpIdx + 1] = [mx, 0, mz + 0.45];
      hand[mcpIdx + 2] = [mx, 0, mz + 0.85];
      hand[mcpIdx + 3] = [mx, 0, mz + 1.2];
    } else {
      hand[mcpIdx + 1] = [mx, 0.25, mz + 0.15];
      hand[mcpIdx + 2] = [mx, 0.2, mz - 0.2];
      hand[mcpIdx + 3] = [mx, 0.05, mz - 0.45];
    }
  };
  setFinger(5, indexExtended);
  setFinger(9, middleExtended);
  setFinger(13, ringExtended);
  setFinger(17, pinkyExtended);
  return hand;
}

export function buildSyntheticClip(kind, variantShift = 0) {
  const length = 16;
  const frames = [];
  for (let i = 0; i < length; i++) {
    const pose = Array.from({ length: 17 }, () => [0, 0, 0]);
    pose[11] = [-5, 0, 0];
    pose[12] = [5, 0, 0];
    let rightHand = null;
    let leftHand = null;

    if (kind === "hello") {
      rightHand = makeSyntheticHand({
        x: 2.5 + Math.sin((i / (length - 1)) * Math.PI * 2) * 1.4 + variantShift * 0.1,
        z: 3.5 + variantShift * 0.1,
        thumbExtended: true, indexExtended: true, middleExtended: true, ringExtended: true, pinkyExtended: true,
      });
    } else if (kind === "thanks") {
      rightHand = makeSyntheticHand({
        x: 0.4 + variantShift * 0.1,
        z: 1.5 - (i / (length - 1)) * 4.5 + variantShift * 0.1,
        thumbExtended: true, indexExtended: true, middleExtended: true, ringExtended: true, pinkyExtended: true,
      });
      leftHand = makeSyntheticHand({
        x: -0.4 - variantShift * 0.1,
        z: 1.5 - (i / (length - 1)) * 4.5 + variantShift * 0.1,
        thumbExtended: true, indexExtended: true, middleExtended: true, ringExtended: true, pinkyExtended: true,
      });
    } else if (kind === "one") {
      rightHand = makeSyntheticHand({
        x: 1.2 + variantShift * 0.1, z: 0.5 + variantShift * 0.15,
        thumbExtended: false, indexExtended: true, middleExtended: false, ringExtended: false, pinkyExtended: false,
      });
    } else if (kind === "two") {
      rightHand = makeSyntheticHand({
        x: 1.2 + variantShift * 0.1, z: 0.5 + variantShift * 0.15,
        thumbExtended: false, indexExtended: true, middleExtended: true, ringExtended: false, pinkyExtended: false,
      });
    } else if (kind === "three") {
      rightHand = makeSyntheticHand({
        x: 1.2 + variantShift * 0.1, z: 0.5 + variantShift * 0.15,
        thumbExtended: true, indexExtended: true, middleExtended: true, ringExtended: false, pinkyExtended: false,
      });
    } else if (kind === "ctrl_static_palm") {
      // Static closed fist far away
      rightHand = makeSyntheticHand({
        x: -3.5, z: -4.0,
        thumbExtended: false, indexExtended: false, middleExtended: false, ringExtended: false, pinkyExtended: false,
      });
    } else if (kind === "ctrl_similar_number") {
      // Four fingers extended, thumb folded, low left
      rightHand = makeSyntheticHand({
        x: -2.0, z: -3.5,
        thumbExtended: false, indexExtended: true, middleExtended: true, ringExtended: true, pinkyExtended: true,
      });
    } else if (kind === "ctrl_two_handed") {
      rightHand = makeSyntheticHand({
        x: 3.0, z: -2.5 + (i / (length - 1)) * 2.0,
        thumbExtended: false, indexExtended: false, middleExtended: false, ringExtended: false, pinkyExtended: true,
      });
      leftHand = makeSyntheticHand({
        x: -3.0, z: -2.5,
        thumbExtended: false, indexExtended: false, middleExtended: false, ringExtended: false, pinkyExtended: false,
      });
    }

    frames.push({
      t: i / 24,
      pose,
      leftHand,
      rightHand,
      confidence: { pose: 1, left: leftHand ? 1 : 0, right: rightHand ? 1 : 0 },
    });
  }
  return { version: "ugnai-motion-v1", fps: 24, frames };
}
