"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatDuration } from "@/lib/media";

const SPEEDS = [1, 1.5, 2] as const;

function buildBars(seedStr: string, count = 24): number[] {
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  const bars: number[] = [];
  for (let i = 0; i < count; i++) {
    const mix = ((seed >> (i % 16)) ^ (i * 17 + 7)) & 0xff;
    const h = 28 + (mix % 68);
    bars.push(h);
  }
  return bars;
}

export default function AudioPlayer({ src, isUser }: { src: string; isUser: boolean }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speedIdx, setSpeedIdx] = useState(0);

  const bars = useMemo(() => buildBars(src.slice(-48)), [src]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTime = () => setCurrentTime(audio.currentTime || 0);
    const onMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnded = () => {
      setPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("durationchange", onMeta);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);

    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("durationchange", onMeta);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
    };
  }, [src]);

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.playbackRate = SPEEDS[speedIdx];
      void audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  };

  const cycleSpeed = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextIdx = (speedIdx + 1) % SPEEDS.length;
    setSpeedIdx(nextIdx);
    if (audioRef.current) {
      audioRef.current.playbackRate = SPEEDS[nextIdx];
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * audio.duration;
    setCurrentTime(audio.currentTime);
  };

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const activeBars = Math.round(progress * bars.length);

  return (
    <div className="flex min-w-[220px] max-w-[270px] items-center gap-2.5 py-0.5">
      <audio ref={audioRef} src={src} preload="metadata" />

      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? "Pausar áudio" : "Ouvir áudio"}
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition active:scale-90 ${
          isUser
            ? "bg-white/20 text-white hover:bg-white/30"
            : "bg-[var(--ig-accent)] text-white hover:opacity-90"
        }`}
      >
        {playing ? (
          <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
            <rect x="6" y="5" width="4" height="14" rx="1.2" />
            <rect x="14" y="5" width="4" height="14" rx="1.2" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="currentColor" className="ml-0.5 h-4 w-4">
            <path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l10.8-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z" />
          </svg>
        )}
      </button>

      <div className="flex flex-1 flex-col gap-1">
        <div
          onClick={handleSeek}
          role="slider"
          aria-label="Progresso do áudio"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          className="flex h-7 cursor-pointer items-center gap-[2px]"
        >
          {bars.map((height, idx) => {
            const filled = idx < activeBars;
            return (
              <span
                key={idx}
                style={{ height: `${height}%` }}
                className={`w-[3px] flex-1 rounded-full transition-colors ${
                  isUser
                    ? filled
                      ? "bg-white"
                      : "bg-white/35"
                    : filled
                      ? "bg-[var(--ig-accent)]"
                      : "bg-[var(--ig-fg-subtle)]/40"
                }`}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[10px] leading-none">
          <span className={isUser ? "text-white/80" : "text-[var(--ig-fg-muted)]"}>
            {formatDuration(playing || currentTime > 0 ? currentTime : duration)}
          </span>
          <button
            type="button"
            onClick={cycleSpeed}
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold transition ${
              isUser
                ? "bg-white/15 text-white hover:bg-white/25"
                : "bg-black/10 text-[var(--ig-fg)] hover:bg-black/15 dark:bg-white/10 dark:hover:bg-white/15"
            }`}
          >
            {SPEEDS[speedIdx]}x
          </button>
        </div>
      </div>
    </div>
  );
}
