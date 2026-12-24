import type { ExtractorConfig } from "./types";

export type TrackLike = {
  stop: () => void;
};

export type StreamLike = {
  getTracks: () => TrackLike[];
};

export type ExtractorLike = {
  init: (config?: ExtractorConfig) => Promise<void>;
  close: () => void;
};

export type CameraStartResult<
  TStream extends StreamLike,
  TExtractor extends ExtractorLike,
> =
  | { status: "ready"; stream: TStream; extractor: TExtractor; token: number }
  | { status: "cancelled"; token: number }
  | { status: "denied"; error: unknown; token: number }
  | { status: "extractor_error"; error: unknown; token: number };

export function stopStreamTracks(stream: StreamLike | null | undefined): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore individual track stop errors during teardown
    }
  }
}

/**
 * Token-guarded camera & motion extractor lifecycle controller.
 *
 * Prevents late-resolving getUserMedia() streams or extractor.init() calls from
 * leaking live camera tracks or corrupting a newer retry/exit state.
 */
export class CameraSessionController<
  TStream extends StreamLike = MediaStream,
  TExtractor extends ExtractorLike = ExtractorLike,
> {
  private token = 0;
  private disposed = false;
  private activeStream: TStream | null = null;
  private activeExtractor: TExtractor | null = null;

  get currentToken(): number {
    return this.token;
  }

  get stream(): TStream | null {
    return this.activeStream;
  }

  get extractor(): TExtractor | null {
    return this.activeExtractor;
  }

  isCurrent(token: number): boolean {
    return !this.disposed && token === this.token;
  }

  stop(): void {
    this.token += 1;
    if (this.activeStream) {
      stopStreamTracks(this.activeStream);
      this.activeStream = null;
    }
    if (this.activeExtractor) {
      try {
        this.activeExtractor.close();
      } catch {
        // Ignore cleanup errors
      }
      this.activeExtractor = null;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.stop();
  }

  async start(deps: {
    requestStream: () => Promise<TStream>;
    createExtractor: () => TExtractor;
    extractorConfig?: ExtractorConfig;
  }): Promise<CameraStartResult<TStream, TExtractor>> {
    this.stop();
    const myToken = this.token;
    if (this.disposed) {
      return { status: "cancelled", token: myToken };
    }

    let stream: TStream;
    try {
      stream = await deps.requestStream();
    } catch (error) {
      if (!this.isCurrent(myToken)) {
        return { status: "cancelled", token: myToken };
      }
      return { status: "denied", error, token: myToken };
    }

    // If cancelled, retried, or unmounted while getUserMedia was pending, stop tracks immediately!
    if (!this.isCurrent(myToken)) {
      stopStreamTracks(stream);
      return { status: "cancelled", token: myToken };
    }

    this.activeStream = stream;

    const extractor = deps.createExtractor();
    try {
      await extractor.init(deps.extractorConfig);
    } catch (error) {
      try {
        extractor.close();
      } catch {
        // Ignore cleanup errors
      }
      stopStreamTracks(stream);
      if (this.activeStream === stream) {
        this.activeStream = null;
      }
      if (!this.isCurrent(myToken)) {
        return { status: "cancelled", token: myToken };
      }
      return { status: "extractor_error", error, token: myToken };
    }

    // If cancelled, retried, or unmounted while extractor.init() was pending, close both immediately!
    if (!this.isCurrent(myToken)) {
      try {
        extractor.close();
      } catch {
        // Ignore cleanup errors
      }
      stopStreamTracks(stream);
      if (this.activeStream === stream) {
        this.activeStream = null;
      }
      return { status: "cancelled", token: myToken };
    }

    this.activeExtractor = extractor;
    return { status: "ready", stream, extractor, token: myToken };
  }
}
