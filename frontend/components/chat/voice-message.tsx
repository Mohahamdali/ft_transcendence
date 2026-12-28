"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { PauseIcon, PlayIcon } from "@/components/icons";
import { useI18n } from "@/lib/i18n";
import { formatDuration } from "./types";

const SPEEDS = [1, 1.5, 2];
let playing: HTMLAudioElement | null = null;

export function VoiceMessage({
  url,
  duration,
  mine,
}: {
  url: string;
  duration: number;
  mine: boolean;
}) {
  const { t } = useI18n();
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      audio?.pause();
      if (playing === audio) playing = null;
    };
  }, []);

  async function toggle() {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    if (playing !== audio) playing?.pause();
    playing = audio;
    setFailed(false);
    try {
      audio.playbackRate = speed;
      await audio.play();
    } catch (error) {
      // Pausing before playback starts also rejects; that is not a failure.
      if (!(error instanceof DOMException && error.name === "AbortError")) setFailed(true);
    }
  }

  function changeSpeed() {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  }

  if (failed) return <p className="py-1 text-sm">{t("chat.voicePlayError")}</p>;

  return (
    <div className="flex w-56 max-w-full items-center gap-2.5 py-0.5" dir="ltr">
      <audio
        ref={audioRef}
        src={url}
        preload="none"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
        onEnded={() => {
          setIsPlaying(false);
          setPosition(0);
        }}
      />
      <button
        type="button"
        onClick={() => void toggle()}
        aria-label={isPlaying ? t("chat.voicePause") : t("chat.voicePlay")}
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full transition active:scale-95 ${
          mine ? "bg-white text-brand-600" : "bg-brand-600 text-white"
        }`}
      >
        {isPlaying ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="h-4 w-4" />}
      </button>
      <input
        type="range"
        min={0}
        max={duration}
        step={0.1}
        value={Math.min(position, duration)}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (audioRef.current) audioRef.current.currentTime = next;
          setPosition(next);
        }}
        aria-label={t("chat.voiceSeek")}
        aria-valuetext={formatDuration(position)}
        className={`voice-range min-w-0 flex-1 cursor-pointer ${mine ? "text-white" : "text-brand-600"}`}
        style={{ "--progress": `${Math.min(100, (position / duration) * 100)}%` } as CSSProperties}
      />
      <span className="w-8 shrink-0 text-xs tabular-nums">
        {formatDuration(isPlaying || position > 0 ? position : duration)}
      </span>
      <button
        type="button"
        onClick={changeSpeed}
        aria-label={`${t("chat.voiceSpeed")}: ${speed}×`}
        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
          mine ? "bg-white/20" : "bg-slate-200"
        }`}
      >
        {speed}×
      </button>
    </div>
  );
}
