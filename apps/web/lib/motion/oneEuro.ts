import type { FacialWeights, MotionFrame, Vec3 } from "./types";

/**
 * Timestamp-aware 1D One Euro Filter (Casiez, Roussel, Vogel — CHI 2012).
 * Adapts cutoff frequency automatically: smooths jitter heavily during slow holds
 * while opening cutoff immediately during fast signing / finger transitions.
 */
export class OneEuroScalar {
  private minCutoff: number;
  private beta: number;
  private dCutoff: number;
  private xPrev: number | null = null;
  private dxPrev = 0;
  private tPrev: number | null = null;

  constructor(minCutoff = 1.4, beta = 0.015, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
  }

  reset(): void {
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }

  private alpha(cutoff: number, dt: number): number {
    const tau = 1.0 / (2.0 * Math.PI * Math.max(cutoff, 1e-4));
    return 1.0 / (1.0 + tau / Math.max(dt, 1e-4));
  }

  filter(x: number, tSec: number, velocityScale = 1.0): number {
    if (this.xPrev === null || this.tPrev === null) {
      this.xPrev = x;
      this.dxPrev = 0;
      this.tPrev = tSec;
      return x;
    }
    const dt = tSec - this.tPrev;
    // Reset smoothly if timestamp jumped backwards or after a long gap (> 0.5s)
    if (dt <= 1e-4 || dt > 0.5) {
      this.xPrev = x;
      this.dxPrev = 0;
      this.tPrev = tSec;
      return x;
    }

    const dx = (x - this.xPrev) / dt;
    const aD = this.alpha(this.dCutoff, dt);
    const dxHat = aD * dx + (1 - aD) * this.dxPrev;

    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat * velocityScale);
    const aX = this.alpha(cutoff, dt);
    const xHat = aX * x + (1 - aX) * this.xPrev;

    this.xPrev = xHat;
    this.dxPrev = dxHat;
    this.tPrev = tSec;
    return xHat;
  }
}

class OneEuroPointTrack {
  private filters: Array<[OneEuroScalar, OneEuroScalar, OneEuroScalar]> = [];
  private minCutoff: number;
  private beta: number;
  private dCutoff: number;

  constructor(count: number, minCutoff: number, beta: number, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    for (let i = 0; i < count; i++) {
      this.filters.push([
        new OneEuroScalar(minCutoff, beta, dCutoff),
        new OneEuroScalar(minCutoff, beta, dCutoff),
        new OneEuroScalar(minCutoff, beta, dCutoff),
      ]);
    }
  }

  reset(): void {
    for (const [fx, fy, fz] of this.filters) {
      fx.reset();
      fy.reset();
      fz.reset();
    }
  }

  filter(pts: Vec3[] | null, tSec: number, velocityScale = 1 / 350): Vec3[] | null {
    if (!pts) {
      // Reset on dropout so reacquisition snaps cleanly instead of lagging from stale coordinates
      this.reset();
      return null;
    }
    const out: Vec3[] = new Array(pts.length);
    for (let i = 0; i < pts.length; i++) {
      if (!this.filters[i]) {
        this.filters[i] = [
          new OneEuroScalar(this.minCutoff, this.beta, this.dCutoff),
          new OneEuroScalar(this.minCutoff, this.beta, this.dCutoff),
          new OneEuroScalar(this.minCutoff, this.beta, this.dCutoff),
        ];
      }
      const [fx, fy, fz] = this.filters[i];
      const [x, y, z] = pts[i];
      out[i] = [
        Math.round(fx.filter(x, tSec, velocityScale) * 100000) / 100000,
        Math.round(fy.filter(y, tSec, velocityScale) * 100000) / 100000,
        Math.round(fz.filter(z, tSec, velocityScale) * 100000) / 100000,
      ];
    }
    return out;
  }
}

/**
 * Scale-invariant One Euro adaptive filter for normalized MotionFrames.
 * Tuned per Casiez et al. (slow holds first, fast finger transitions second):
 *  - Velocity scaled by shoulder width (350 canonical units)
 *  - High beta on hands preserves crisp fast finger transitions with zero peak hiding
 *  - Automatic reset on reacquisition after null dropout gaps
 */
export class OneEuroMotionFilter {
  private poseFilter = new OneEuroPointTrack(17, 1.2, 6.0, 1.0);
  private leftHandFilter = new OneEuroPointTrack(21, 1.5, 14.0, 1.0);
  private rightHandFilter = new OneEuroPointTrack(21, 1.5, 14.0, 1.0);
  private faceFilters = new Map<string, OneEuroScalar>();

  reset(): void {
    this.poseFilter.reset();
    this.leftHandFilter.reset();
    this.rightHandFilter.reset();
    this.faceFilters.clear();
  }

  filter(norm: MotionFrame): MotionFrame {
    const t = norm.t;

    let smoothFace: FacialWeights | null = null;
    if (norm.face) {
      smoothFace = { ...norm.face };
      for (const [k, v] of Object.entries(norm.face)) {
        if (typeof v !== "number") continue;
        let f = this.faceFilters.get(k);
        if (!f) {
          f = new OneEuroScalar(2.0, 4.0, 1.0);
          this.faceFilters.set(k, f);
        }
        (smoothFace as Record<string, number>)[k] = Math.max(
          0,
          Math.min(1, Math.round(f.filter(v, t, 1.0) * 100000) / 100000),
        );
      }
    } else {
      this.faceFilters.clear();
    }

    return {
      t: norm.t,
      pose: this.poseFilter.filter(norm.pose, t, 1 / 350),
      ...(norm.poseVisibility ? { poseVisibility: norm.poseVisibility } : {}),
      leftHand: this.leftHandFilter.filter(norm.leftHand, t, 1 / 350),
      rightHand: this.rightHandFilter.filter(norm.rightHand, t, 1 / 350),
      face: smoothFace,
      confidence: norm.confidence,
    };
  }
}
