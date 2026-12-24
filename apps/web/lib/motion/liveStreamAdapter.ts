import type { ExtractorLike, StreamLike, TrackLike } from "./cameraLifecycle";
import { buildSyntheticClip } from "./syntheticClips.mjs";
import type { ExtractorConfig, MotionFrame, RawLandmarkFrame, Vec3 } from "./types";

export type TimerHandle = ReturnType<typeof setTimeout> | number;

export type Clock = {
  now: () => number;
  setTimeout: (fn: () => void, delayMs: number) => TimerHandle;
  clearTimeout: (handle: TimerHandle) => void;
};

export const systemClock: Clock = {
  now: () => (typeof performance !== "undefined" ? performance.now() : Date.now()),
  setTimeout: (fn, delayMs) => globalThis.setTimeout(fn, delayMs),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/**
 * Deterministic virtual clock for Node unit tests and offline segmentation experiments.
 */
export class ControllableClock implements Clock {
  private currentMs = 0;
  private nextId = 1;
  private timers = new Map<number, { fireAt: number; fn: () => void }>();

  now(): number {
    return this.currentMs;
  }

  setTimeout(fn: () => void, delayMs: number): number {
    const id = this.nextId++;
    this.timers.set(id, { fireAt: this.currentMs + Math.max(0, delayMs), fn });
    return id;
  }

  clearTimeout(handle: TimerHandle): void {
    this.timers.delete(Number(handle));
  }

  get pendingCount(): number {
    return this.timers.size;
  }

  advanceBy(ms: number): void {
    const target = this.currentMs + Math.max(0, ms);
    while (true) {
      let nextEntry: [number, { fireAt: number; fn: () => void }] | null = null;
      for (const entry of this.timers.entries()) {
        if (entry[1].fireAt <= target) {
          if (!nextEntry || entry[1].fireAt < nextEntry[1].fireAt) {
            nextEntry = entry;
          }
        }
      }
      if (!nextEntry) break;
      const [id, timer] = nextEntry;
      this.timers.delete(id);
      this.currentMs = timer.fireAt;
      timer.fn();
    }
    this.currentMs = target;
  }

  runAll(maxSteps = 5000): void {
    let steps = 0;
    while (this.timers.size > 0 && steps < maxSteps) {
      let nextEntry: [number, { fireAt: number; fn: () => void }] | null = null;
      for (const entry of this.timers.entries()) {
        if (!nextEntry || entry[1].fireAt < nextEntry[1].fireAt) {
          nextEntry = entry;
        }
      }
      if (!nextEntry) break;
      const [id, timer] = nextEntry;
      this.timers.delete(id);
      this.currentMs = timer.fireAt;
      timer.fn();
      steps += 1;
    }
  }
}

export type TimedFramePacket =
  | {
      normalized: true;
      frame: MotionFrame;
      index: number;
      receivedAtMs: number;
    }
  | {
      normalized: false;
      raw: RawLandmarkFrame;
      mirrored: boolean;
      index: number;
      receivedAtMs: number;
    };

export type ScriptedWindow = {
  label: string | null;
  startFrame: number;
  endFrame: number;
  startSec: number;
  endSec: number;
};

export type SimulatedStreamScenario = {
  id: string;
  label: string;
  description: string;
  fps: number;
  frames: MotionFrame[];
  /** Delivery intervals (ms) between frame[i-1] and frame[i]. Length === frames.length. */
  deliveryDelaysMs: number[];
  /** Ground-truth scripted attempt windows for offline evaluation only (never read by segmenter). */
  scriptedWindows: ScriptedWindow[];
};

export class FakeMediaTrack implements TrackLike {
  readonly id: string;
  stopped = false;
  stopCount = 0;
  private onStop?: () => void;

  constructor(id = "fake-video-track-1", onStop?: () => void) {
    this.id = id;
    this.onStop = onStop;
  }

  stop(): void {
    this.stopCount += 1;
    if (!this.stopped) {
      this.stopped = true;
      this.onStop?.();
    }
  }
}

export class FakeMediaStream implements StreamLike {
  private readonly tracks: FakeMediaTrack[];

  constructor(tracks?: FakeMediaTrack[]) {
    this.tracks = tracks ?? [new FakeMediaTrack()];
  }

  getTracks(): FakeMediaTrack[] {
    return this.tracks;
  }

  get allStopped(): boolean {
    return this.tracks.every((t) => t.stopped);
  }
}

export class FakeStreamExtractor implements ExtractorLike {
  initialized = false;
  closed = false;
  closeCount = 0;
  private readonly clock: Clock;
  private readonly initDelayMs: number;
  private readonly failInit: boolean;
  private onClose?: () => void;

  constructor(options?: {
    clock?: Clock;
    initDelayMs?: number;
    failInit?: boolean;
    onClose?: () => void;
  }) {
    this.clock = options?.clock ?? systemClock;
    this.initDelayMs = options?.initDelayMs ?? 0;
    this.failInit = options?.failInit ?? false;
    this.onClose = options?.onClose;
  }

  async init(_config?: ExtractorConfig): Promise<void> {
    if (this.initDelayMs > 0) {
      await new Promise<void>((resolve) => {
        this.clock.setTimeout(resolve, this.initDelayMs);
      });
    }
    if (this.failInit) {
      throw new Error("Simulated extractor init failure");
    }
    if (!this.closed) {
      this.initialized = true;
    }
  }

  close(): void {
    this.closeCount += 1;
    if (!this.closed) {
      this.closed = true;
      this.initialized = false;
      this.onClose?.();
    }
  }
}

function makePose(): Vec3[] {
  const pose: Vec3[] = Array.from({ length: 17 }, () => [0, 0, 0]);
  pose[11] = [-5, 0, 0];
  pose[12] = [5, 0, 0];
  return pose;
}

function makeIdleFrame(t: number): MotionFrame {
  return {
    t,
    pose: makePose(),
    leftHand: null,
    rightHand: null,
    face: null,
    confidence: { pose: 1, left: 0, right: 0, face: 0 },
  };
}

function cloneSyntheticFrames(kind: string, variantShift = 0.35): MotionFrame[] {
  const clip = buildSyntheticClip(kind, variantShift) as { frames: Array<Record<string, unknown>> };
  return clip.frames.map((f) => ({
    t: Number(f.t),
    pose: (f.pose as Vec3[] | null)?.map((p) => [...p] as Vec3) ?? null,
    leftHand: (f.leftHand as Vec3[] | null)?.map((p) => [...p] as Vec3) ?? null,
    rightHand: (f.rightHand as Vec3[] | null)?.map((p) => [...p] as Vec3) ?? null,
    face: null,
    confidence: {
      pose: Number((f.confidence as Record<string, number>)?.pose ?? 1),
      left: Number((f.confidence as Record<string, number>)?.left ?? 0),
      right: Number((f.confidence as Record<string, number>)?.right ?? 0),
      face: 0,
    },
  }));
}

function mirrorHand(hand: Vec3[] | null): Vec3[] | null {
  if (!hand) return null;
  return hand.map(([x, y, z]) => [-x, y, z]);
}

function rebaseTimestamps(frames: MotionFrame[], startSec: number, dtSec: number): MotionFrame[] {
  return frames.map((f, i) => ({
    ...f,
    t: +(startSec + i * dtSec).toFixed(6),
  }));
}

function uniformDelays(count: number, fps: number): number[] {
  const stepMs = 1000 / fps;
  return Array.from({ length: count }, (_, i) => (i === 0 ? 0 : stepMs));
}

export const SIMULATED_SCENARIO_IDS = [
  "hello",
  "thanks",
  "one",
  "two",
  "three",
  "ctrl_static_palm",
  "missing",
  "idle_only",
  "held_handshape",
  "leading_trailing_rest",
  "mirrored",
  "variable_fps",
  "duplicate_timestamps",
  "prolonged_gaps",
  "two_adjacent_attempts",
] as const;

export type SimulatedScenarioId = (typeof SIMULATED_SCENARIO_IDS)[number];

export function buildSimulatedScenario(id: SimulatedScenarioId | string): SimulatedStreamScenario {
  const fps = 24;
  const dt = 1 / fps;

  if (
    id === "hello" ||
    id === "thanks" ||
    id === "one" ||
    id === "two" ||
    id === "three" ||
    id === "ctrl_static_palm" ||
    id === "ctrl_similar_number" ||
    id === "ctrl_two_handed"
  ) {
    const frames = cloneSyntheticFrames(id, 0.35);
    const expected = id.startsWith("ctrl_") ? null : id;
    return {
      id,
      label: id,
      description: `Direct synthetic fixture (${id}) streamed at ${fps} fps.`,
      fps,
      frames,
      deliveryDelaysMs: uniformDelays(frames.length, fps),
      scriptedWindows: [
        {
          label: expected,
          startFrame: 0,
          endFrame: frames.length - 1,
          startSec: frames[0].t,
          endSec: frames[frames.length - 1].t,
        },
      ],
    };
  }

  if (id === "missing") {
    const frames = cloneSyntheticFrames("hello", 0.35);
    for (let i = 5; i < frames.length; i++) {
      frames[i].rightHand = null;
      frames[i].confidence.right = 0;
    }
    return {
      id: "missing",
      label: "Tracking loss",
      description: "Hand disappears after 5 frames (< 8 continuous frames required).",
      fps,
      frames,
      deliveryDelaysMs: uniformDelays(frames.length, fps),
      scriptedWindows: [],
    };
  }

  if (id === "idle_only") {
    const frames = Array.from({ length: 28 }, (_, i) => makeIdleFrame(+(i * dt).toFixed(6)));
    return {
      id: "idle_only",
      label: "Idle only",
      description: "28 frames with pose visible and hands resting out of signing space.",
      fps,
      frames,
      deliveryDelaysMs: uniformDelays(frames.length, fps),
      scriptedWindows: [],
    };
  }

  if (id === "held_handshape") {
    const lead = Array.from({ length: 8 }, (_, i) => makeIdleFrame(+(i * dt).toFixed(6)));
    const sign = rebaseTimestamps(cloneSyntheticFrames("two", 0.35), 8 * dt, dt);
    const trail = Array.from({ length: 10 }, (_, i) => makeIdleFrame(+((8 + sign.length + i) * dt).toFixed(6)));
    const frames = [...lead, ...sign, ...trail];
    return {
      id: "held_handshape",
      label: "Held handshape (Two)",
      description: "Static number hold (Two) bounded by leading and trailing rest.",
      fps,
      frames,
      deliveryDelaysMs: uniformDelays(frames.length, fps),
      scriptedWindows: [
        {
          label: "two",
          startFrame: 8,
          endFrame: 8 + sign.length - 1,
          startSec: sign[0].t,
          endSec: sign[sign.length - 1].t,
        },
      ],
    };
  }

  if (id === "leading_trailing_rest") {
    const lead = Array.from({ length: 10 }, (_, i) => makeIdleFrame(+(i * dt).toFixed(6)));
    const sign = rebaseTimestamps(cloneSyntheticFrames("hello", 0.35), 10 * dt, dt);
    const trail = Array.from({ length: 10 }, (_, i) => makeIdleFrame(+((10 + sign.length + i) * dt).toFixed(6)));
    const frames = [...lead, ...sign, ...trail];
    return {
      id: "leading_trailing_rest",
      label: "Leading & trailing rest (Hello)",
      description: "Hello wave with 10 rest frames before and after.",
      fps,
      frames,
      deliveryDelaysMs: uniformDelays(frames.length, fps),
      scriptedWindows: [
        {
          label: "hello",
          startFrame: 10,
          endFrame: 10 + sign.length - 1,
          startSec: sign[0].t,
          endSec: sign[sign.length - 1].t,
        },
      ],
    };
  }

  if (id === "mirrored") {
    const base = cloneSyntheticFrames("hello", 0.35);
    const frames: MotionFrame[] = base.map((f) => ({
      ...f,
      leftHand: mirrorHand(f.rightHand),
      rightHand: null,
      confidence: {
        pose: f.confidence.pose,
        left: f.confidence.right,
        right: 0,
        face: 0,
      },
    }));
    return {
      id: "mirrored",
      label: "Mirrored left-hand Hello",
      description: "Hello mirrored onto the left hand (tests left-hand tracking & V3 symmetry).",
      fps,
      frames,
      deliveryDelaysMs: uniformDelays(frames.length, fps),
      scriptedWindows: [
        {
          label: "hello",
          startFrame: 0,
          endFrame: frames.length - 1,
          startSec: frames[0].t,
          endSec: frames[frames.length - 1].t,
        },
      ],
    };
  }

  if (id === "variable_fps") {
    const base = cloneSyntheticFrames("hello", 0.35);
    const stepPatternMs = [0, 32, 58, 29, 64, 38, 52, 31, 60, 36, 48, 33, 55, 40, 46, 35];
    let tMs = 0;
    const frames = base.map((f, i) => {
      tMs += stepPatternMs[i % stepPatternMs.length];
      return { ...f, t: +(tMs / 1000).toFixed(6) };
    });
    return {
      id: "variable_fps",
      label: "Variable frame rate (Hello)",
      description: "Jittered frame intervals (29–64 ms, ~15–34 fps) within V3 maxFrameDeltaSec.",
      fps,
      frames,
      deliveryDelaysMs: stepPatternMs.slice(0, frames.length),
      scriptedWindows: [
        {
          label: "hello",
          startFrame: 0,
          endFrame: frames.length - 1,
          startSec: frames[0].t,
          endSec: frames[frames.length - 1].t,
        },
      ],
    };
  }

  if (id === "duplicate_timestamps") {
    const base = cloneSyntheticFrames("hello", 0.35);
    const frames: MotionFrame[] = [];
    const delays: number[] = [];
    for (let i = 0; i < base.length; i++) {
      frames.push(base[i]);
      delays.push(i === 0 ? 0 : 1000 / fps);
      if (i === 4 || i === 10) {
        // Inject exact duplicate timestamp as seen when rAF fires twice per video frame
        frames.push({ ...base[i] });
        delays.push(8);
      }
    }
    return {
      id: "duplicate_timestamps",
      label: "Duplicate timestamps (Hello)",
      description: "Injects repeated frame timestamps to verify monotonic deduplication.",
      fps,
      frames,
      deliveryDelaysMs: delays,
      scriptedWindows: [
        {
          label: "hello",
          startFrame: 0,
          endFrame: frames.length - 1,
          startSec: frames[0].t,
          endSec: frames[frames.length - 1].t,
        },
      ],
    };
  }

  if (id === "prolonged_gaps") {
    const base = cloneSyntheticFrames("hello", 0.35);
    // Split 16-frame clip into 6 frames + 400ms gap + 6 frames (neither half reaches 8 continuous frames)
    const firstHalf = base.slice(0, 6);
    const secondHalf = base.slice(10, 16).map((f, idx) => ({
      ...f,
      t: +(firstHalf[firstHalf.length - 1].t + 0.4 + idx * dt).toFixed(6),
    }));
    const frames = [...firstHalf, ...secondHalf];
    const delays = frames.map((_, i) => (i === 0 ? 0 : i === 6 ? 400 : 1000 / fps));
    return {
      id: "prolonged_gaps",
      label: "Prolonged tracking gap",
      description: "400 ms dropout splits clip into two 6-frame fragments (< 8 continuous frames).",
      fps,
      frames,
      deliveryDelaysMs: delays,
      scriptedWindows: [],
    };
  }

  if (id === "two_adjacent_attempts") {
    const lead = Array.from({ length: 8 }, (_, i) => makeIdleFrame(+(i * dt).toFixed(6)));
    const first = rebaseTimestamps(cloneSyntheticFrames("hello", 0.35), 8 * dt, dt);
    const midStart = 8 + first.length;
    const mid = Array.from({ length: 10 }, (_, i) => makeIdleFrame(+((midStart + i) * dt).toFixed(6)));
    const secondStart = midStart + mid.length;
    const second = rebaseTimestamps(cloneSyntheticFrames("one", 0.35), secondStart * dt, dt);
    const trailStart = secondStart + second.length;
    const trail = Array.from({ length: 10 }, (_, i) => makeIdleFrame(+((trailStart + i) * dt).toFixed(6)));
    const frames = [...lead, ...first, ...mid, ...second, ...trail];
    return {
      id: "two_adjacent_attempts",
      label: "Two adjacent attempts (Hello -> One)",
      description: "Two distinct signs separated by a 10-frame (~417 ms) rest pause.",
      fps,
      frames,
      deliveryDelaysMs: uniformDelays(frames.length, fps),
      scriptedWindows: [
        {
          label: "hello",
          startFrame: 8,
          endFrame: 8 + first.length - 1,
          startSec: first[0].t,
          endSec: first[first.length - 1].t,
        },
        {
          label: "one",
          startFrame: secondStart,
          endFrame: secondStart + second.length - 1,
          startSec: second[0].t,
          endSec: second[second.length - 1].t,
        },
      ],
    };
  }

  return buildSimulatedScenario("hello");
}

/**
 * Feeds timestamped frames incrementally using a controllable clock.
 * Strictly causal: listeners only ever receive the current frame, never future frames.
 */
export class SimulatedFrameStreamer {
  private readonly scenario: SimulatedStreamScenario;
  private readonly clock: Clock;
  private readonly speedMultiplier: number;
  private timer: TimerHandle | null = null;
  private cursor = 0;
  private running = false;
  private onFrame: ((packet: TimedFramePacket) => void) | null = null;
  private onComplete: (() => void) | null = null;

  constructor(
    scenario: SimulatedStreamScenario,
    options?: { clock?: Clock; speedMultiplier?: number },
  ) {
    this.scenario = scenario;
    this.clock = options?.clock ?? systemClock;
    this.speedMultiplier = options?.speedMultiplier ?? 1;
  }

  get isRunning(): boolean {
    return this.running;
  }

  get emittedCount(): number {
    return this.cursor;
  }

  start(handlers: {
    onFrame: (packet: TimedFramePacket) => void;
    onComplete?: () => void;
  }): void {
    this.stop();
    this.onFrame = handlers.onFrame;
    this.onComplete = handlers.onComplete ?? null;
    this.cursor = 0;
    this.running = true;
    this.scheduleNext();
  }

  stop(): void {
    this.running = false;
    if (this.timer !== null) {
      this.clock.clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private scheduleNext(): void {
    if (!this.running) return;
    if (this.cursor >= this.scenario.frames.length) {
      this.running = false;
      this.onComplete?.();
      return;
    }
    const rawDelay = this.scenario.deliveryDelaysMs[this.cursor] ?? 1000 / this.scenario.fps;
    const delayMs = this.cursor === 0 ? 0 : Math.max(1, rawDelay / this.speedMultiplier);
    this.timer = this.clock.setTimeout(() => {
      this.timer = null;
      if (!this.running) return;
      const idx = this.cursor;
      const frame = this.scenario.frames[idx];
      this.cursor += 1;
      this.onFrame?.({
        normalized: true,
        frame,
        index: idx,
        receivedAtMs: this.clock.now(),
      });
      this.scheduleNext();
    }, delayMs);
  }
}
