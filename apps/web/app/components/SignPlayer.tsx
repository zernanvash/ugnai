"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  Video,
} from "lucide-react";
import { ReviewBadge } from "./ReviewBadge";

export type Clip = {
  id: string;
  status: string;
  context: string;
  region: string;
  credit: string;
  playbackUrl?: string;
};

const SPEEDS = [0.5, 0.75, 1, 1.25] as const;
const FRAME_STEP_SECONDS = 1 / 30;

export function SignPlayer({
  english,
  filipino,
  clips,
}: {
  english: string;
  filipino: string;
  clips: Clip[];
}) {
  const [index, setIndex] = useState(0);
  const [videoError, setVideoError] = useState(false);
  const [videoAttempt, setVideoAttempt] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [loop, setLoop] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const clip = clips[index];

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = speed;
  }, [speed, clip?.id, videoAttempt]);

  if (!clip) {
    return (
      <div className="blank">
        <Video size={20} aria-hidden="true" />
        <span>No demonstration available yet.</span>
      </div>
    );
  }

  function selectClip(nextIndex: number) {
    if (videoRef.current) {
      videoRef.current.pause();
    }
    setIndex(nextIndex);
    setIsPlaying(false);
    setVideoError(false);
    setVideoAttempt(0);
  }

  function togglePlay() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || video.ended) {
      const promise = video.play();
      if (promise && typeof promise.catch === "function") {
        promise.catch(() => {});
      }
    } else {
      video.pause();
    }
  }

  function replayClip() {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = 0;
    video.playbackRate = speed;
    const promise = video.play();
    if (promise && typeof promise.catch === "function") {
      promise.catch(() => {});
    }
  }

  function stepFrame(direction: -1 | 1) {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    const duration = Number.isFinite(video.duration) ? video.duration : Infinity;
    const nextTime = Math.min(
      Math.max(0, video.currentTime + direction * FRAME_STEP_SECONDS),
      duration,
    );
    video.currentTime = nextTime;
  }

  return (
    <>
      {clips.length > 0 && (
        <div
          className="choices"
          role="group"
          aria-label="Choose demonstration"
        >
          {clips.map((c, i) => (
            <button
              type="button"
              key={c.id}
              className="choice-btn"
              aria-pressed={i === index}
              onClick={() => selectClip(i)}
            >
              <span className="choice-region">{c.region}</span>
              <span className="choice-context">{c.context}</span>
            </button>
          ))}
        </div>
      )}

      <div className="video-stage">
        {videoError ? (
          <div className="video-error" role="alert">
            <AlertCircle size={22} aria-hidden="true" />
            <p>
              This clip could not be played. You can retry or choose another
              demonstration.
            </p>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setVideoError(false);
                setVideoAttempt((n) => n + 1);
              }}
            >
              <RotateCcw size={16} aria-hidden="true" />
              <span>Retry video</span>
            </button>
          </div>
        ) : (
          <video
            ref={videoRef}
            key={`${clip.id}-${videoAttempt}`}
            controls
            playsInline
            loop={loop}
            preload="metadata"
            aria-label={`${english} (${filipino}) — ${clip.region}, ${clip.context}`}
            src={
              clip.playbackUrl ||
              "/api/demonstrations/" +
                encodeURIComponent(clip.id) +
                "/playback"
            }
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => setIsPlaying(false)}
            onLoadedMetadata={(e) => {
              e.currentTarget.playbackRate = speed;
            }}
            onError={() => {
              setIsPlaying(false);
              setVideoError(true);
            }}
          />
        )}
      </div>

      {!videoError && (
        <div
          className="player-toolbar"
          role="toolbar"
          aria-label="Sign playback controls"
        >
          <div className="player-controls-group">
            <button
              type="button"
              className="player-btn"
              onClick={togglePlay}
              aria-label={isPlaying ? "Pause demonstration" : "Play demonstration"}
            >
              {isPlaying ? (
                <Pause size={16} aria-hidden="true" />
              ) : (
                <Play size={16} aria-hidden="true" />
              )}
              <span>{isPlaying ? "Pause" : "Play"}</span>
            </button>

            <button
              type="button"
              className="player-btn"
              onClick={replayClip}
              aria-label="Replay demonstration from start"
            >
              <RotateCcw size={16} aria-hidden="true" />
              <span>Replay</span>
            </button>

            <button
              type="button"
              className="player-btn"
              onClick={() => stepFrame(-1)}
              aria-label="Step back one frame"
              title="Step back one frame"
            >
              <SkipBack size={16} aria-hidden="true" />
            </button>

            <button
              type="button"
              className="player-btn"
              onClick={() => stepFrame(1)}
              aria-label="Step forward one frame"
              title="Step forward one frame"
            >
              <SkipForward size={16} aria-hidden="true" />
            </button>

            <button
              type="button"
              className="player-btn"
              aria-pressed={loop}
              onClick={() => setLoop((v) => !v)}
              aria-label="Loop demonstration"
              title="Loop demonstration"
            >
              <Repeat size={16} aria-hidden="true" />
              <span>Loop</span>
            </button>
          </div>

          <div
            className="speed-group"
            role="group"
            aria-label="Playback speed"
          >
            <span className="speed-label" aria-hidden="true">
              Speed
            </span>
            {SPEEDS.map((rate) => (
              <button
                key={rate}
                type="button"
                className="speed-btn"
                aria-pressed={speed === rate}
                onClick={() => setSpeed(rate)}
              >
                {rate}×
              </button>
            ))}
          </div>
        </div>
      )}

      <dl className="clip-meta">
        <div className="meta-item">
          <dt>Context</dt>
          <dd>{clip.context}</dd>
        </div>
        <div className="meta-item">
          <dt>Region</dt>
          <dd>{clip.region}</dd>
        </div>
        <div className="meta-item">
          <dt>Contributor</dt>
          <dd>{clip.credit}</dd>
        </div>
        <div className="meta-item">
          <dt>Review status (simulated)</dt>
          <dd>
            <ReviewBadge status={clip.status} />
          </dd>
        </div>
      </dl>
    </>
  );
}
