import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import YouTube from "react-youtube";

import {
  detectVideoSource,
  extractYouTubeId,
  formatVideoTime,
  watchedPercent,
} from "../../utils/VideoHelpers";
import { Check, Close, Play } from "./Icons";

const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];
const SAVE_INTERVAL_MS = 10_000;
// YT.PlayerState values (kept numeric to avoid a global YouTube API dependency).
const YT_ENDED = 0;
const YT_PLAYING = 1;
const YT_PAUSED = 2;
const YT_BUFFERING = 3;
const YT_CUED = 5;

const MediaIcon = ({ children, className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.7}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {children}
  </svg>
);

const PauseIcon = () => (
  <MediaIcon>
    <path d="M8 5v14M16 5v14" />
  </MediaIcon>
);

const VolumeIcon = ({ muted }) => (
  <MediaIcon>
    <path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4v-5Z" />
    {muted ? (
      <path d="m16 9 5 6m0-6-5 6" />
    ) : (
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
    )}
  </MediaIcon>
);

const FullscreenIcon = ({ active }) => (
  <MediaIcon>
    {active ? (
      <>
        <path d="M9 4v5H4M15 20v-5h5" />
        <path d="M15 4v5h5M9 20v-5H4" />
      </>
    ) : (
      <>
        <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
      </>
    )}
  </MediaIcon>
);

const VideoPlayer = ({
  lecture,
  onClose,
  showMarkComplete = false,
  onMarkComplete,
  isCompleted = false,
  inline = false,
  resumeSeconds = 0,
  onResume,
  onSavePosition,
  onProgress,
}) => {
  const uid = useId();
  const shellRef = useRef(null);
  const videoRef = useRef(null);
  const youtubeRef = useRef(null);
  const ytStateRef = useRef(YT_CUED);
  const timeRef = useRef({ position: 0, duration: 0 });
  const checkpointRef = useRef({ at: 0, position: -1 });
  const saveCallbackRef = useRef(null);
  const resumeAppliedRef = useRef(false);
  const togglePlayRef = useRef(() => {});
  const flushRef = useRef(() => {});

  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [volume, setVolumeState] = useState(0.8);
  const [muted, setMutedState] = useState(false);
  const [playbackRate, setPlaybackRateState] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const source = useMemo(
    () => detectVideoSource(lecture?.lectureUrl, lecture?.videoSource),
    [lecture?.lectureUrl, lecture?.videoSource]
  );
  const youtubeId = useMemo(
    () => (source === "youtube" ? extractYouTubeId(lecture?.lectureUrl) : null),
    [lecture?.lectureUrl, source]
  );
  const totalTime = duration || (Number(lecture?.lectureDuration) || 0) * 60;
  const playedPercent = totalTime
    ? Math.min(100, Math.max(0, (currentTime * 100) / totalTime))
    : 0;

  // Reset all playback state when a different lesson (or a retried source)
  // is loaded. Nothing from the previous lesson may leak into checkpoints.
  useEffect(() => {
    setIsPlaying(false);
    setDuration(0);
    setCurrentTime(0);
    setBuffered(0);
    setIsLoading(true);
    setError("");
    ytStateRef.current = YT_CUED;
    timeRef.current = { position: 0, duration: 0 };
    checkpointRef.current = { at: 0, position: -1 };
    resumeAppliedRef.current = false;
  }, [lecture?.lectureId, lecture?.lectureUrl, reloadKey]);

  useEffect(() => {
    saveCallbackRef.current = onSavePosition || onProgress || null;
  }, [onProgress, onSavePosition]);

  const readTime = useCallback(() => {
    let position = 0;
    let total = 0;

    if (source === "youtube" && youtubeRef.current?.getCurrentTime) {
      position = Number(youtubeRef.current.getCurrentTime()) || 0;
      total = Number(youtubeRef.current.getDuration()) || 0;
    } else if (videoRef.current) {
      position = Number(videoRef.current.currentTime) || 0;
      total = Number(videoRef.current.duration) || 0;
    }

    const safe = Number.isFinite(position) && position > 0 ? position : 0;
    const safeTotal = Number.isFinite(total) && total > 0 ? total : 0;
    timeRef.current = { position: safe, duration: safeTotal };
    return timeRef.current;
  }, [source]);

  const syncTime = useCallback(() => {
    const { position, duration: total } = readTime();
    setCurrentTime(position);
    if (total) setDuration(total);
  }, [readTime]);

  const persistPosition = useCallback(
    (force = false) => {
      const callback = saveCallbackRef.current;
      if (!callback) return;

      const { position, duration: total } = readTime();
      const now = Date.now();
      if (!force && (!total || !position)) return;
      if (!force && now - checkpointRef.current.at < SAVE_INTERVAL_MS) return;

      const positionSeconds = Math.floor(position);
      if (!force && positionSeconds === checkpointRef.current.position) return;
      checkpointRef.current = { at: now, position: positionSeconds };

      callback({
        positionSeconds,
        durationSeconds: Math.floor(total),
        percentWatched: watchedPercent(positionSeconds, total),
      });
    },
    [readTime]
  );

  useEffect(() => {
    flushRef.current = persistPosition;
  }, [persistPosition]);

  // Flush the last watched second when the lesson is changed or the player
  // disappears, not only on the throttled interval.
  useEffect(
    () => () => {
      flushRef.current?.(true);
    },
    [lecture?.lectureId]
  );

  const notifyResume = useCallback(
    (savedSeconds, total) => {
      if (resumeAppliedRef.current) return;
      resumeAppliedRef.current = true;
      const saved = Math.max(0, Number(savedSeconds) || 0);
      if (saved) onResume?.(saved, { durationSeconds: total || 0 });
    },
    [onResume]
  );

  const togglePlay = useCallback(() => {
    if (error) return;

    if (source === "youtube") {
      const player = youtubeRef.current;
      if (!player) return;
      if (ytStateRef.current === YT_PLAYING) player.pauseVideo?.();
      else player.playVideo?.();
      return;
    }

    const video = videoRef.current;
    if (!video) return;
    if (video.paused || video.ended) {
      const attempt = video.play();
      if (attempt?.catch) {
        attempt.catch(() => setError("Playback was blocked. Click play again."));
      }
    } else {
      video.pause();
    }
  }, [error, source]);

  useEffect(() => {
    togglePlayRef.current = togglePlay;
  }, [togglePlay]);

  // Modal players own the keyboard; inline players only react when focused so
  // space can still scroll the classroom page.
  useEffect(() => {
    if (inline) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && onClose) {
        onClose();
        return;
      }
      const tag = event.target?.tagName?.toLowerCase();
      const typing =
        ["input", "textarea", "select"].includes(tag) ||
        event.target?.isContentEditable;
      if ((event.key === " " || event.code === "Space") && !typing) {
        event.preventDefault();
        togglePlayRef.current?.();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [inline, onClose]);

  useEffect(() => {
    const handleFullscreenChange = () =>
      setIsFullscreen(document.fullscreenElement === shellRef.current);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  // YouTube has no timeupdate event; poll only while it is actually playing.
  useEffect(() => {
    if (source !== "youtube") return undefined;
    const timer = window.setInterval(() => {
      if (ytStateRef.current !== YT_PLAYING) return;
      syncTime();
      const loaded = Number(youtubeRef.current?.getVideoLoadedFraction?.()) || 0;
      setBuffered(Math.min(100, Math.round(loaded * 100)));
      persistPosition(false);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [persistPosition, source, syncTime]);

  const applyResume = useCallback(
    (total) => {
      if (resumeAppliedRef.current) return;
      const saved = Math.max(0, Number(resumeSeconds) || 0);
      const target = total > 0 ? Math.min(saved, Math.max(0, total - 1)) : saved;

      if (source === "youtube") {
        // The player starts at `startSeconds`; no extra seek is needed.
        notifyResume(saved, total);
        return;
      }
      if (videoRef.current && target) videoRef.current.currentTime = target;
      setCurrentTime(target);
      notifyResume(saved, total);
    },
    [notifyResume, resumeSeconds, source]
  );

  const handleSeek = (event) => {
    const total = readTime().duration || totalTime;
    if (!total) return;
    const target = (Number(event.target.value) * total) / 100;
    if (source === "youtube") youtubeRef.current?.seekTo?.(target, true);
    else if (videoRef.current) videoRef.current.currentTime = target;
    setCurrentTime(target);
  };

  const applyVolume = useCallback(
    (nextVolume, nextMuted) => {
      if (source === "youtube") {
        youtubeRef.current?.setVolume?.(Math.round(nextVolume * 100));
        if (nextMuted || nextVolume === 0) youtubeRef.current?.mute?.();
        else youtubeRef.current?.unMute?.();
      } else if (videoRef.current) {
        videoRef.current.volume = nextVolume;
        videoRef.current.muted = nextMuted || nextVolume === 0;
      }
    },
    [source]
  );

  const changeVolume = (event) => {
    const next = Number(event.target.value) / 100;
    setVolumeState(next);
    setMutedState(next === 0);
    applyVolume(next, next === 0);
  };

  const toggleMute = () => {
    const nextMuted = !muted;
    const nextVolume = !nextMuted && volume === 0 ? 0.8 : volume;
    if (!nextMuted && volume === 0) setVolumeState(nextVolume);
    setMutedState(nextMuted);
    applyVolume(nextVolume, nextMuted);
  };

  const changeRate = (event) => {
    const next = Number(event.target.value);
    setPlaybackRateState(next);
    if (source === "youtube") youtubeRef.current?.setPlaybackRate?.(next);
    else if (videoRef.current) videoRef.current.playbackRate = next;
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement === shellRef.current) {
        await document.exitFullscreen?.();
      } else {
        await shellRef.current?.requestFullscreen?.();
      }
    } catch {
      setError("Fullscreen is not available in this browser.");
    }
  };

  const handleRetry = () => {
    checkpointRef.current = { at: 0, position: -1 };
    setError("");
    setIsLoading(true);
    setReloadKey((previous) => previous + 1);
    if (source === "direct") videoRef.current?.load?.();
  };

  const handleYouTubeReady = (event) => {
    const player = event.target;
    youtubeRef.current = player;
    player.setVolume?.(Math.round(volume * 100));
    if (muted) player.mute?.();
    player.setPlaybackRate?.(playbackRate);
  };

  const handleYouTubeState = (event) => {
    const state = event.data;
    ytStateRef.current = state;
    setIsPlaying(state === YT_PLAYING);
    setIsLoading(state === YT_BUFFERING || state === YT_CUED);

    if (state === YT_PLAYING) {
      syncTime();
      notifyResume(resumeSeconds, readTime().duration);
      persistPosition(false);
    }
    if (state === YT_PAUSED || state === YT_ENDED) {
      syncTime();
      persistPosition(true);
    }
  };

  const handleDirectTimeUpdate = () => {
    syncTime();
    persistPosition(false);
  };

  const handleDirectProgress = () => {
    const video = videoRef.current;
    if (!video?.duration || !video.buffered?.length) return;
    const end = video.buffered.end(video.buffered.length - 1);
    setBuffered(Math.min(100, Math.max(0, Math.round((end * 100) / video.duration))));
  };

  const handleShellKeyDown = (event) => {
    const tag = event.target?.tagName?.toLowerCase();
    const typing =
      ["input", "textarea", "select", "button"].includes(tag) ||
      event.target?.isContentEditable;
    if ((event.key === " " || event.code === "Space") && !typing) {
      event.preventDefault();
      togglePlay();
    }
  };

  const renderMedia = () => {
    if (!lecture?.lectureUrl || !source || (source === "youtube" && !youtubeId)) {
      return (
        <div className="flex aspect-video w-full flex-col items-center justify-center bg-ink text-paper">
          <Play className="h-8 w-8 text-lime" />
          <p className="mono mt-3 text-xs uppercase tracking-[0.08em] text-paper/75">
            No playable video was added to this lesson
          </p>
        </div>
      );
    }

    if (source === "youtube") {
      return (
        <YouTube
          key={`${youtubeId}-${reloadKey}`}
          videoId={youtubeId}
          onReady={handleYouTubeReady}
          onStateChange={handleYouTubeState}
          onError={() => {
            setError("This YouTube video cannot be played in this browser.");
            setIsLoading(false);
          }}
          opts={{
            playerVars: {
              autoplay: 0,
              rel: 0,
              modestbranding: 1,
              playsinline: 1,
              start: Math.floor(Math.max(0, Number(resumeSeconds) || 0)),
            },
          }}
          iframeClassName="w-full aspect-video"
        />
      );
    }

    return (
      <video
        key={reloadKey}
        ref={videoRef}
        className="aspect-video w-full bg-black"
        controlsList="nodownload"
        playsInline
        preload="metadata"
        src={lecture.lectureUrl}
        onLoadedMetadata={(event) => {
          const total = Number(event.currentTarget.duration) || 0;
          setDuration(total);
          setIsLoading(false);
          applyResume(total);
          syncTime();
        }}
        onCanPlay={() => setIsLoading(false)}
        onWaiting={() => setIsLoading(true)}
        onPlaying={() => {
          setIsPlaying(true);
          setIsLoading(false);
        }}
        onPause={() => {
          setIsPlaying(false);
          persistPosition(true);
        }}
        onEnded={() => {
          setIsPlaying(false);
          persistPosition(true);
        }}
        onTimeUpdate={handleDirectTimeUpdate}
        onProgress={handleDirectProgress}
        onVolumeChange={() => {
          const video = videoRef.current;
          if (!video) return;
          setMutedState(video.muted);
          if (video.volume > 0) setVolumeState(video.volume);
        }}
        onError={() => {
          setError("This video file could not be loaded. Please retry.");
          setIsLoading(false);
        }}
      >
        Your browser does not support the video tag.
      </video>
    );
  };

  const player = (
    <div
      ref={shellRef}
      tabIndex={inline ? 0 : undefined}
      onKeyDown={inline ? handleShellKeyDown : undefined}
      aria-label="Video player"
      className={`border border-ink bg-card ${inline ? "" : "animate-slideUp"}`}
    >
      {!inline && (
        <div className="flex items-center justify-between gap-4 border-b border-ink px-5 py-4">
          <div className="min-w-0">
            <p className="font-mono text-xs uppercase tracking-[0.08em] text-accent">
              Now playing
            </p>
            <h3 className="display truncate text-xl font-semibold text-ink">
              {lecture?.lectureTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close video"
            className="flex h-9 w-9 shrink-0 items-center justify-center border border-ink/20 text-slate-500 transition-colors hover:border-ink hover:text-ink"
          >
            <Close className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="relative bg-ink">
        {renderMedia()}

        {source === "direct" && !error && lecture?.lectureUrl && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? "Pause video" : "Play video"}
            className="absolute inset-0 flex items-center justify-center"
          >
            {!isPlaying && (
              <span className="flex h-14 w-14 items-center justify-center border border-ink bg-lime text-ink">
                <Play className="h-5 w-5" />
              </span>
            )}
          </button>
        )}

        {isLoading && !error && lecture?.lectureUrl && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-ink/20">
            <span
              role="status"
              aria-label="Loading video"
              className="h-9 w-9 animate-spin rounded-full border-2 border-paper/30 border-t-accent"
            />
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-ink px-6 text-center text-paper"
          >
            <p className="text-sm font-semibold">{error}</p>
            <button
              type="button"
              onClick={handleRetry}
              className="ui-btn ui-btn-soft"
            >
              Retry video
            </button>
          </div>
        )}
      </div>

      <div className="border-t border-ink/20 bg-ink px-3 py-2.5 text-paper">
        <div
          className="relative flex h-4 items-center focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-cobalt"
          aria-label="Video timeline"
        >
          <span className="absolute inset-x-0 h-1 bg-paper/25" />
          <span
            className="absolute left-0 h-1 bg-paper/45"
            style={{ width: `${Math.max(playedPercent, buffered)}%` }}
          />
          <span
            className="absolute left-0 h-1 bg-accent"
            style={{ width: `${playedPercent}%` }}
          />
          <span
            className="absolute h-3 w-3 -translate-x-1/2 border border-ink bg-paper"
            style={{ left: `${playedPercent}%` }}
          />
          <label className="sr-only" htmlFor={`${uid}-seek`}>
            Seek video
          </label>
          <input
            id={`${uid}-seek`}
            type="range"
            min="0"
            max="100"
            step="0.1"
            value={playedPercent}
            onChange={handleSeek}
            aria-valuetext={`${formatVideoTime(currentTime)} of ${formatVideoTime(totalTime)}`}
            className="absolute inset-0 z-10 h-full w-full cursor-pointer appearance-none bg-transparent opacity-0"
          />
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? "Pause video" : "Play video"}
            className="flex h-8 w-8 shrink-0 items-center justify-center border border-paper/30 text-paper hover:border-lime hover:text-lime"
          >
            {isPlaying ? <PauseIcon /> : <Play className="h-4 w-4" />}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted || volume === 0 ? "Unmute video" : "Mute video"}
              aria-pressed={muted || volume === 0}
              className="flex h-8 w-8 items-center justify-center border border-paper/30 text-paper hover:border-lime hover:text-lime"
            >
              <VolumeIcon muted={muted || volume === 0} />
            </button>
            <label className="sr-only" htmlFor={`${uid}-volume`}>
              Volume
            </label>
            <input
              id={`${uid}-volume`}
              type="range"
              min="0"
              max="100"
              value={muted ? 0 : Math.round(volume * 100)}
              onChange={changeVolume}
              className="h-1 w-16 cursor-pointer accent-lime sm:w-24"
            />
          </div>

          <p className="mono text-[11px] tracking-[0.04em] text-paper/80">
            {formatVideoTime(currentTime)} / {formatVideoTime(totalTime)}
          </p>

          <div className="ml-auto flex items-center gap-2">
            <label className="sr-only" htmlFor={`${uid}-speed`}>
              Playback speed
            </label>
            <select
              id={`${uid}-speed`}
              value={playbackRate}
              onChange={changeRate}
              className="border border-paper/30 bg-ink px-1.5 py-1 font-mono text-xs text-paper"
            >
              {PLAYBACK_RATES.map((rate) => (
                <option key={rate} value={rate}>
                  {rate}x
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              className="flex h-8 w-8 items-center justify-center border border-paper/30 text-paper hover:border-lime hover:text-lime"
            >
              <FullscreenIcon active={isFullscreen} />
            </button>
          </div>
        </div>
      </div>

      {!inline && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink px-5 py-4">
          <p className="font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
            Duration · {lecture?.lectureDuration || 0} min
          </p>
          {showMarkComplete && !isCompleted && (
            <button
              type="button"
              onClick={() => onMarkComplete?.(lecture?.lectureId)}
              className="ui-btn ui-btn-primary"
            >
              <Check className="h-4 w-4" /> Mark as complete
            </button>
          )}
          {isCompleted && (
            <span className="inline-flex items-center gap-2 border border-ink bg-lime px-3 py-2 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-ink">
              <Check className="h-3.5 w-3.5" /> Completed
            </span>
          )}
        </div>
      )}
    </div>
  );

  if (inline) return player;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm animate-fadeIn"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div className="relative w-full max-w-5xl">{player}</div>
    </div>
  );
};

export default React.memo(VideoPlayer);
