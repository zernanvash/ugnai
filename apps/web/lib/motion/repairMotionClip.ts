import * as THREE from "three";
import type { MotionClip, MotionFrame, Vec3 } from "./types";

export type RepairSide = "Left" | "Right";

export type RepairEvent = {
  kind: "strip_phantom" | "bridge_gap" | "guide_entry" | "stabilize_palm";
  side: RepairSide;
  startFrame1: number;
  endFrame1: number;
  detail: string;
};

export type RepairReport = {
  modified: boolean;
  events: RepairEvent[];
  derivedFramesMask: boolean[];
};

function cloneVec3(v: Vec3): Vec3 {
  return [v[0], v[1], v[2]];
}

function cloneHand(h: Vec3[] | null): Vec3[] | null {
  return h ? h.map(cloneVec3) : null;
}

function dist3(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function lerpVec3(a: Vec3, b: Vec3, u: number): Vec3 {
  return [
    a[0] + (b[0] - a[0]) * u,
    a[1] + (b[1] - a[1]) * u,
    a[2] + (b[2] - a[2]) * u,
  ];
}

function smoothstep(u: number): number {
  const c = Math.max(0, Math.min(1, u));
  return c * c * (3 - 2 * c);
}

function isValidHand(pts: Vec3[] | null | undefined): pts is Vec3[] {
  if (!pts || pts.length !== 21) return false;
  for (let i = 0; i < 21; i++) {
    const p = pts[i];
    if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1]) || !Number.isFinite(p[2])) {
      return false;
    }
  }
  const palmLen = dist3(pts[9], pts[0]);
  return palmLen >= 15;
}

function getPoseIndices(side: RepairSide, mirrored: boolean): { own: number; opp: number } {
  const isLeft = side === "Left";
  const own = mirrored ? (isLeft ? 16 : 15) : (isLeft ? 15 : 16);
  const opp = own === 15 ? 16 : 15;
  return { own, opp };
}

function rotateHandRelativeByWorldDelta(pts: Vec3[], qWorld: THREE.Quaternion): Vec3[] {
  const w = pts[0];
  const out: Vec3[] = [cloneVec3(w)];
  const v = new THREE.Vector3();
  for (let i = 1; i < 21; i++) {
    // Data (x, y_depth, z_up) -> Three (x, z_up, -y_depth) -> rotate -> back to Data (v.x, -v.z, v.y)
    v.set(pts[i][0] - w[0], pts[i][2] - w[2], -(pts[i][1] - w[1])).applyQuaternion(qWorld);
    out.push([w[0] + v.x, w[1] - v.z, w[2] + v.y]);
  }
  return out;
}

function computePalmBasis(pts: Vec3[]): { quat: THREE.Quaternion; acrossPerpLen: number } | null {
  const f = new THREE.Vector3(pts[9][0] - pts[0][0], pts[9][2] - pts[0][2], -(pts[9][1] - pts[0][1]));
  if (f.length() < 12) return null;
  f.normalize();
  const across = new THREE.Vector3(pts[17][0] - pts[5][0], pts[17][2] - pts[5][2], -(pts[17][1] - pts[5][1]));
  const acrossPerp = across.clone().addScaledVector(f, -across.dot(f));
  const acrossPerpLen = acrossPerp.length();
  if (acrossPerpLen < 1e-3) return null;
  const n = new THREE.Vector3().crossVectors(f, across).normalize();
  const u = new THREE.Vector3().crossVectors(n, f).normalize();
  const m = new THREE.Matrix4().makeBasis(f, u, n);
  return { quat: new THREE.Quaternion().setFromRotationMatrix(m), acrossPerpLen };
}

function quatDeg(a: THREE.Quaternion, b: THREE.Quaternion): number {
  return (2 * Math.acos(Math.min(1, Math.max(0, Math.abs(a.dot(b))))) * 180) / Math.PI;
}

function restWristForSide(side: RepairSide, mirrored: boolean): Vec3 {
  const effectiveLeft = mirrored ? side === "Right" : side === "Left";
  const sign = effectiveLeft ? 1 : -1;
  return [sign * 228, -40, -460];
}

function interpolateHandSlerp(
  fromHand: Vec3[],
  toHand: Vec3[],
  wristPos: Vec3,
  s: number,
): Vec3[] {
  const bFrom = computePalmBasis(fromHand);
  const bTo = computePalmBasis(toHand);
  if (!bFrom || !bTo) {
    const out: Vec3[] = [cloneVec3(wristPos)];
    for (let j = 1; j < 21; j++) {
      const relFrom: Vec3 = [fromHand[j][0] - fromHand[0][0], fromHand[j][1] - fromHand[0][1], fromHand[j][2] - fromHand[0][2]];
      const relTo: Vec3 = [toHand[j][0] - toHand[0][0], toHand[j][1] - toHand[0][1], toHand[j][2] - toHand[0][2]];
      const rel = lerpVec3(relFrom, relTo, s);
      out.push([wristPos[0] + rel[0], wristPos[1] + rel[1], wristPos[2] + rel[2]]);
    }
    return out;
  }
  const qTarget = bTo.quat.clone();
  if (bFrom.quat.dot(qTarget) < 0) qTarget.set(-qTarget.x, -qTarget.y, -qTarget.z, -qTarget.w);
  const qBlend = bFrom.quat.clone().slerp(qTarget, s);
  const qFromToBlend = qBlend.clone().multiply(bFrom.quat.clone().invert());
  const qToToBlend = qBlend.clone().multiply(bTo.quat.clone().invert());
  const rotFrom = rotateHandRelativeByWorldDelta(fromHand, qFromToBlend);
  const rotTo = rotateHandRelativeByWorldDelta(toHand, qToToBlend);
  const out: Vec3[] = [cloneVec3(wristPos)];
  for (let j = 1; j < 21; j++) {
    const relA: Vec3 = [rotFrom[j][0] - fromHand[0][0], rotFrom[j][1] - fromHand[0][1], rotFrom[j][2] - fromHand[0][2]];
    const relB: Vec3 = [rotTo[j][0] - toHand[0][0], rotTo[j][1] - toHand[0][1], rotTo[j][2] - toHand[0][2]];
    const rel = lerpVec3(relA, relB, s);
    out.push([wristPos[0] + rel[0], wristPos[1] + rel[1], wristPos[2] + rel[2]]);
  }
  return out;
}

function extractContiguousRuns(frames: MotionFrame[], key: "leftHand" | "rightHand"): Array<{ start: number; end: number }> {
  const runs: Array<{ start: number; end: number }> = [];
  let runStart = -1;
  for (let i = 0; i < frames.length; i++) {
    const valid = isValidHand(frames[i][key]);
    if (valid && runStart === -1) {
      runStart = i;
    } else if (!valid && runStart !== -1) {
      runs.push({ start: runStart, end: i - 1 });
      runStart = -1;
    }
  }
  if (runStart !== -1) runs.push({ start: runStart, end: frames.length - 1 });
  return runs;
}

/**
 * Derive a playback-safe repaired copy of a MotionClip without altering the original clip
 * or raw timestamps/confidence values. All repairs operate solely on the returned clone.
 */
export function repairMotionClip(input: MotionClip): { clip: MotionClip; report: RepairReport } {
  const mirrored = Boolean(input.mirrored);
  const frames: MotionFrame[] = input.frames.map((f) => ({
    ...f,
    pose: f.pose ? f.pose.map(cloneVec3) : null,
    poseVisibility: f.poseVisibility ? [...f.poseVisibility] : f.poseVisibility,
    leftHand: cloneHand(f.leftHand),
    rightHand: cloneHand(f.rightHand),
    confidence: { ...f.confidence },
  }));
  const derivedFramesMask = new Array<boolean>(frames.length).fill(false);
  const events: RepairEvent[] = [];

  const markDerived = (idx: number) => {
    derivedFramesMask[idx] = true;
  };

  for (const side of ["Left", "Right"] as const) {
    const key = side === "Left" ? "leftHand" : "rightHand";
    const oppKey = side === "Left" ? "rightHand" : "leftHand";
    const { own: ownPoseIdx, opp: oppPoseIdx } = getPoseIndices(side, mirrored);

    // Pass 1: Strip isolated 1-2 frame opposite-side phantom hand detections
    for (const run of extractContiguousRuns(frames, key)) {
      const len = run.end - run.start + 1;
      if (len > 2) continue;
      let isOppositePhantom = true;
      let maxOwnDist = 0;
      let minOppDist = Infinity;
      for (let i = run.start; i <= run.end; i++) {
        const h = frames[i][key];
        const pOwn = frames[i].pose?.[ownPoseIdx] ?? null;
        const pOpp = frames[i].pose?.[oppPoseIdx] ?? null;
        const oppH = frames[i][oppKey];
        if (!h || !pOwn || !pOpp) {
          isOppositePhantom = false;
          break;
        }
        const ownDist = dist3(h[0], pOwn);
        const oppPoseDist = dist3(h[0], pOpp);
        const oppHandDist = isValidHand(oppH) ? dist3(h[0], oppH[0]) : Infinity;
        const oppDist = Math.min(oppPoseDist, oppHandDist);
        maxOwnDist = Math.max(maxOwnDist, ownDist);
        minOppDist = Math.min(minOppDist, oppDist);
        const ownIsAtRest = pOwn[2] < -260;
        const wrongSideX = Math.abs(pOwn[0]) > 140 && Math.sign(h[0][0]) !== Math.sign(pOwn[0]);
        if (!(ownDist > 420 && ownIsAtRest && (oppHandDist < 260 || (wrongSideX && oppPoseDist < 520)))) {
          isOppositePhantom = false;
          break;
        }
      }
      if (isOppositePhantom) {
        for (let i = run.start; i <= run.end; i++) {
          frames[i][key] = null;
          markDerived(i);
        }
        events.push({
          kind: "strip_phantom",
          side,
          startFrame1: run.start + 1,
          endFrame1: run.end + 1,
          detail: `ownDist=${Math.round(maxOwnDist)}mm oppDist=${Math.round(minOppDist)}mm`,
        });
      }
    }

    // Pass 2: Stabilize isolated 1-frame palm roll flips (e.g. MEAT/synthetic outlier) BEFORE bridging
    let runs = extractContiguousRuns(frames, key);
    for (const run of runs) {
      const len = run.end - run.start + 1;
      if (len < 4) continue;
      const bases = Array.from({ length: len }, (_, k) => computePalmBasis(frames[run.start + k][key]!));

      // Interior 1-frame palm roll flip where prev & next agree (< 38 deg) yet middle snaps (> 65 deg)
      for (let k = 1; k < len - 1; k++) {
        const bPrev = bases[k - 1];
        const bCur = bases[k];
        const bNext = bases[k + 1];
        if (!bPrev || !bCur || !bNext) continue;
        const spanDeg = quatDeg(bPrev.quat, bNext.quat);
        const qNext = bNext.quat.clone();
        if (bPrev.quat.dot(qNext) < 0) qNext.set(-qNext.x, -qNext.y, -qNext.z, -qNext.w);
        const midQuat = bPrev.quat.clone().slerp(qNext, 0.5);
        const outlierDeg = quatDeg(bCur.quat, midQuat);
        if (spanDeg < 38 && outlierDeg > 65) {
          const qWorldDelta = midQuat.clone().multiply(bCur.quat.clone().invert());
          frames[run.start + k][key] = rotateHandRelativeByWorldDelta(frames[run.start + k][key]!, qWorldDelta);
          markDerived(run.start + k);
          bases[k] = computePalmBasis(frames[run.start + k][key]!);
          events.push({
            kind: "stabilize_palm",
            side,
            startFrame1: run.start + k + 1,
            endFrame1: run.start + k + 1,
            detail: `outlier=${Math.round(outlierDeg)}deg span=${Math.round(spanDeg)}deg width=${bCur.acrossPerpLen.toFixed(1)}mm`,
          });
        }
      }
    }

    // Pass 3: Bridge short bracketed dropouts where retargeter loses tracking (pose < -220 or >= 2 frames)
    // Never bridge right into a tiny 1-2f exit stub (prevents delaying intentional drops).
    runs = extractContiguousRuns(frames, key);
    for (let r = 0; r < runs.length - 1; r++) {
      const prevRun = runs[r];
      const nextRun = runs[r + 1];
      if (nextRun.end - nextRun.start + 1 < 3) continue;
      const gStart = prevRun.end + 1;
      const gEnd = nextRun.start - 1;
      const gapLen = gEnd - gStart + 1;
      if (gapLen <= 0 || gapLen > 6) continue;

      const prevHand = frames[prevRun.end][key]!;
      const nextHand = frames[nextRun.start][key]!;
      if (dist3(prevHand[0], nextHand[0]) > 550) continue;

      const gapHasLowPose = Array.from({ length: gapLen }, (_, k) => frames[gStart + k].pose?.[ownPoseIdx]).some(
        (p) => Boolean(p && p[2] < -220),
      );
      if (gapLen === 1 && !gapHasLowPose && dist3(prevHand[0], nextHand[0]) < 180) {
        continue;
      }

      const pPrev = frames[prevRun.end].pose?.[ownPoseIdx] ?? null;
      const pNext = frames[nextRun.start].pose?.[ownPoseIdx] ?? null;
      const canUsePoseArc = Boolean(
        gapLen >= 2 &&
          pPrev &&
          pNext &&
          Array.from({ length: gapLen }, (_, k) => frames[gStart + k].pose?.[ownPoseIdx]).every((p) => Boolean(p)),
      );

      for (let k = 0; k < gapLen; k++) {
        const idx = gStart + k;
        const u = (k + 1) / (gapLen + 1);
        const s = smoothstep(u);
        const linearWrist = lerpVec3(prevHand[0], nextHand[0], s);
        let wrist = linearWrist;
        if (canUsePoseArc && pPrev && pNext) {
          const pCur = frames[idx].pose![ownPoseIdx]!;
          const linPose = lerpVec3(pPrev, pNext, u);
          if (dist3(pCur, linPose) < 220) {
            const errPrev: Vec3 = [prevHand[0][0] - pPrev[0], prevHand[0][1] - pPrev[1], prevHand[0][2] - pPrev[2]];
            const errNext: Vec3 = [nextHand[0][0] - pNext[0], nextHand[0][1] - pNext[1], nextHand[0][2] - pNext[2]];
            const err = lerpVec3(errPrev, errNext, u);
            const arcWrist: Vec3 = [pCur[0] + err[0], pCur[1] + err[1], pCur[2] + err[2]];
            wrist = lerpVec3(linearWrist, arcWrist, 0.5);
          }
        }
        frames[idx][key] = interpolateHandSlerp(prevHand, nextHand, wrist, s);
        markDerived(idx);
      }
      events.push({
        kind: "bridge_gap",
        side,
        startFrame1: gStart + 1,
        endFrame1: gEnd + 1,
        detail: `${gapLen}f pose=${canUsePoseArc ? "arc" : "lerp"}`,
      });
    }

    // Pass 4: Arm-only pre-entry & post-exit wrist guidance (keeps hand/fingers null and unfabricated)
    runs = extractContiguousRuns(frames, key);
    const restWrist = restWristForSide(side, mirrored);
    const guideSideKey = side === "Left" ? "left" : "right";
    for (let r = 0; r < runs.length; r++) {
      const run = runs[r];
      const entryHand = frames[run.start][key]!;
      const prevGapLimit = r === 0 ? 0 : runs[r - 1].end + 6;
      const availBefore = run.start - prevGapLimit;
      const entryDistFromRest = dist3(entryHand[0], restWrist);
      if (availBefore >= 3 && entryDistFromRest > 240 && entryHand[0][2] > -290) {
        const rampLen = Math.min(4, availBefore);
        const startIdx = run.start - rampLen;
        for (let step = 0; step < rampLen; step++) {
          const idx = startIdx + step;
          const u = (step + 1) / (rampLen + 1);
          const s = smoothstep(u);
          const wrist = lerpVec3(restWrist, entryHand[0], s);
          frames[idx].derivedGuideWrist = {
            ...(frames[idx].derivedGuideWrist ?? {}),
            [guideSideKey]: wrist,
          };
          markDerived(idx);
        }
        events.push({
          kind: "guide_entry",
          side,
          startFrame1: startIdx + 1,
          endFrame1: run.start,
          detail: `${rampLen}f arm_only restDist=${Math.round(entryDistFromRest)}mm`,
        });
      }
    }
  }

  return {
    clip: { ...input, frames },
    report: {
      modified: events.length > 0,
      events,
      derivedFramesMask,
    },
  };
}
