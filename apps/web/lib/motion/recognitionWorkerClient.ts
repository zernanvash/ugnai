import type { Clock } from "./liveStreamAdapter";
import type { MotionFrame } from "./types";

const defaultClock: Clock = {
  now: () => (typeof performance !== "undefined" ? performance.now() : Date.now()),
  setTimeout: (fn, delayMs) => globalThis.setTimeout(fn, delayMs),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export type WorkerLike = {
  postMessage: (message: unknown) => void;
  terminate: () => void;
  onmessage: ((event: { data: Record<string, unknown> }) => void) | null;
  onerror: ((event: unknown) => void) | null;
};

export type RecognitionResultPayload = {
  decision: { prediction: string | null; reason: string; outcome?: string };
  ranked: Array<{ conceptId: string; score: number }>;
  workerMs: number;
  roundTripMs: number;
  epoch: number;
};

export type ScoreResponse =
  | { status: "result"; data: RecognitionResultPayload }
  | { status: "cancelled"; epoch: number }
  | { status: "error"; error: string; epoch: number };

type PendingRequest = {
  epoch: number;
  sentAtMs: number;
  resolve: (value: ScoreResponse) => void;
};

/**
 * Epoch-guarded client for apps/web/lib/motion/recognitionWorker.mjs.
 * Guarantees zero stale results, safe cancellation on retry/navigation/unmount,
 * and clean worker termination.
 */
export class RecognitionWorkerClient {
  private worker: WorkerLike | null = null;
  private readonly clock: Clock;
  private epoch = 0;
  private ready = false;
  private disposed = false;
  private readyPromise: Promise<void> | null = null;
  private resolveReady: (() => void) | null = null;
  private rejectReady: ((err: Error) => void) | null = null;
  private pending: PendingRequest | null = null;
  scoreSubmissions = 0;

  constructor(worker: WorkerLike, clock: Clock = defaultClock) {
    this.worker = worker;
    this.clock = clock;

    this.worker.onerror = () => {
      const err = new Error("Worker unavailable");
      if (this.rejectReady) {
        this.rejectReady(err);
        this.rejectReady = null;
        this.resolveReady = null;
      }
      if (this.pending) {
        const req = this.pending;
        this.pending = null;
        req.resolve({ status: "error", error: err.message, epoch: req.epoch });
      }
    };

    this.worker.onmessage = ({ data }) => {
      if (this.disposed || !data || typeof data !== "object") return;
      const type = String(data.type ?? "");
      if (type === "ready") {
        this.ready = true;
        this.resolveReady?.();
        this.resolveReady = null;
        this.rejectReady = null;
        return;
      }

      const msgEpoch = Number(data.epoch ?? -1);
      if (!this.pending || msgEpoch !== this.epoch || msgEpoch !== this.pending.epoch) {
        // Stale or superseded reply — discard silently.
        return;
      }

      const req = this.pending;
      this.pending = null;

      if (type === "result") {
        const roundTripMs = Math.max(0, this.clock.now() - req.sentAtMs);
        req.resolve({
          status: "result",
          data: {
            decision: data.decision as RecognitionResultPayload["decision"],
            ranked: (data.ranked as RecognitionResultPayload["ranked"]) ?? [],
            workerMs: Number(data.workerMs ?? 0),
            roundTripMs,
            epoch: msgEpoch,
          },
        });
      } else if (type === "dropped") {
        req.resolve({ status: "cancelled", epoch: msgEpoch });
      } else {
        req.resolve({
          status: "error",
          error: String(data.error ?? "Analysis failed"),
          epoch: msgEpoch,
        });
      }
    };
  }

  get isReady(): boolean {
    return this.ready && !this.disposed;
  }

  get currentEpoch(): number {
    return this.epoch;
  }

  init(templates: Array<{ conceptId: string; frames: MotionFrame[] }>): Promise<void> {
    if (this.disposed || !this.worker) {
      return Promise.reject(new Error("Worker disposed"));
    }
    this.ready = false;
    this.readyPromise = new Promise<void>((resolve, reject) => {
      this.resolveReady = resolve;
      this.rejectReady = reject;
    });
    this.worker.postMessage({ type: "init", requestId: ++this.epoch, templates });
    return this.readyPromise;
  }

  cancelPending(): void {
    this.epoch += 1;
    if (this.pending) {
      const req = this.pending;
      this.pending = null;
      req.resolve({ status: "cancelled", epoch: req.epoch });
    }
  }

  score(frames: MotionFrame[]): Promise<ScoreResponse> {
    if (this.disposed || !this.worker || !this.ready) {
      return Promise.resolve({
        status: "error",
        error: "Worker not ready",
        epoch: this.epoch,
      });
    }
    // Invalidate any prior in-flight request
    this.cancelPending();
    const myEpoch = ++this.epoch;
    this.scoreSubmissions += 1;
    const sentAtMs = this.clock.now();

    return new Promise<ScoreResponse>((resolve) => {
      this.pending = { epoch: myEpoch, sentAtMs, resolve };
      this.worker?.postMessage({
        type: "score",
        epoch: myEpoch,
        requestId: myEpoch,
        query: { frames },
      });
    });
  }

  dispose(): void {
    this.disposed = true;
    this.ready = false;
    this.cancelPending();
    if (this.rejectReady) {
      this.rejectReady(new Error("Worker disposed"));
      this.rejectReady = null;
      this.resolveReady = null;
    }
    if (this.worker) {
      this.worker.onmessage = null;
      this.worker.onerror = null;
      this.worker.terminate();
      this.worker = null;
    }
  }
}
