"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { MicIcon, PhoneIcon, VideoIcon } from "@/components/icons";
import { formatDuration } from "@/components/chat/types";
import { Avatar } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import type { CallState } from "./call-provider";

function StreamVideo({ stream, muted = false, className }: { stream: MediaStream | null; muted?: boolean; className: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return <video ref={ref} autoPlay playsInline muted={muted} className={className} />;
}

function RoundButton({
  label,
  onClick,
  tone = "glass",
  pressed,
  children,
}: {
  label: string;
  onClick: () => void;
  tone?: "glass" | "red" | "green";
  pressed?: boolean;
  children: ReactNode;
}) {
  const tones = {
    glass: pressed ? "bg-white text-brand-900" : "bg-white/20 text-white hover:bg-white/30",
    red: "bg-[#ff3b30] text-white hover:bg-[#e0342a]",
    green: "bg-[#30b94d] text-white hover:bg-[#28a343]",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={`grid h-14 w-14 place-items-center rounded-full backdrop-blur-md transition active:scale-95 ${tones[tone]}`}
    >
      {children}
    </button>
  );
}

function Struck({ off, children }: { off: boolean; children: ReactNode }) {
  return (
    <span className="relative">
      {children}
      {off && <span className="absolute inset-0 m-auto h-0.5 w-8 -rotate-45 rounded bg-current" />}
    </span>
  );
}

export function CallOverlay({
  call,
  notice,
  localStream,
  remoteStream,
  onAccept,
  onHangUp,
}: {
  call: CallState | null;
  notice: string | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  onAccept: () => void;
  onHangUp: () => void;
}) {
  const { t } = useI18n();
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [small, setSmall] = useState(false);
  const [now, setNow] = useState(0);
  const startedAt = call?.startedAt ?? null;
  const callOpen = Boolean(call);

  useEffect(() => {
    if (callOpen) return;
    setMuted(false);
    setCameraOff(false);
    setSmall(false);
  }, [callOpen]);

  useEffect(() => {
    if (!startedAt) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [startedAt]);

  if (!call) {
    return (
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-20 z-[60] flex justify-center px-4">
        {notice && (
          <p className="rise rounded-full bg-brand-900/90 px-5 py-2.5 text-sm font-medium text-white shadow-xl backdrop-blur">
            {t(notice)}
          </p>
        )}
      </div>
    );
  }

  const { person, phase, video } = call;
  const status =
    phase === "active" && startedAt
      ? formatDuration((now - startedAt) / 1000)
      : t(phase === "calling" ? "calls.calling" : phase === "incoming" ? (video ? "calls.incomingVideo" : "calls.incomingVoice") : "calls.connecting");

  if (phase === "incoming") {
    return (
      <div
        role="alertdialog"
        aria-label={`${person.username}, ${status}`}
        className="rise fixed inset-x-3 top-3 z-[60] mx-auto flex max-w-md items-center gap-3 rounded-3xl bg-brand-900/90 p-3.5 text-white shadow-2xl backdrop-blur-xl"
      >
        <Avatar name={person.username} src={person.avatar} className="h-12 w-12 text-lg !ring-0" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{person.username}</p>
          <p className="truncate text-sm text-white/70">{status}</p>
        </div>
        <RoundButton label={t("calls.decline")} tone="red" onClick={onHangUp}>
          <PhoneIcon className="h-6 w-6 rotate-[135deg]" />
        </RoundButton>
        <RoundButton label={t("calls.accept")} tone="green" onClick={onAccept}>
          {video ? <VideoIcon className="h-6 w-6" /> : <PhoneIcon className="h-6 w-6" />}
        </RoundButton>
      </div>
    );
  }

  const hasLocalVideo = Boolean(localStream?.getVideoTracks().length);

  function toggle(kind: "audio" | "video", off: boolean) {
    localStream?.getTracks().forEach((track) => {
      if (track.kind === kind) track.enabled = !off;
    });
    if (kind === "audio") setMuted(off);
    else setCameraOff(off);
  }

  return (
    <section
      role="dialog"
      aria-label={t("calls.callWith", { username: person.username })}
      className={`fixed z-[60] overflow-hidden bg-[#1c1c1e] text-white shadow-2xl ${
        small ? "bottom-20 end-3 h-52 w-40 rounded-3xl lg:bottom-4 lg:end-4" : "inset-0"
      }`}
    >
      {person.avatar && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={person.avatar} alt="" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-40 blur-3xl" />
      )}
      <StreamVideo
        stream={remoteStream}
        className={video && phase === "active" ? "absolute inset-0 h-full w-full object-contain" : "sr-only"}
      />
      {small ? (
        <button
          type="button"
          onClick={() => setSmall(false)}
          aria-label={t("calls.expand")}
          className="absolute inset-0 flex flex-col items-center justify-end gap-1 bg-gradient-to-t from-black/60 to-transparent p-3 text-sm"
        >
          {!video && <Avatar name={person.username} src={person.avatar} className="mb-3 h-20 w-20 text-3xl !ring-0" />}
          <span className="max-w-full truncate font-semibold">{person.username}</span>
          <span className="tabular-nums text-white/80">{status}</span>
        </button>
      ) : (
        <div className="relative flex h-full flex-col items-center justify-between px-6 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-10">
          <button
            type="button"
            onClick={() => setSmall(true)}
            className="absolute start-4 top-4 rounded-full bg-white/15 px-4 py-2 text-sm font-medium backdrop-blur-md hover:bg-white/25"
          >
            {t("calls.minimize")}
          </button>
          <div className={`flex flex-col items-center text-center ${video && phase === "active" ? "mt-2" : "mt-[14vh]"}`}>
            {!(video && phase === "active") && (
              <span className={`relative mb-6 rounded-full ${phase === "calling" ? "call-pulse" : ""}`}>
                <Avatar name={person.username} src={person.avatar} className="relative h-32 w-32 text-5xl !ring-0" />
              </span>
            )}
            <h2 className="text-3xl font-semibold tracking-tight drop-shadow">{person.username}</h2>
            <p className="mt-1 tabular-nums text-white/80 drop-shadow" role="status" aria-live={phase === "active" ? "off" : "polite"}>
              {status}
            </p>
          </div>
          <div className="flex gap-5">
            <RoundButton label={t(muted ? "calls.unmute" : "calls.mute")} pressed={muted} onClick={() => toggle("audio", !muted)}>
              <Struck off={muted}>
                <MicIcon className="h-6 w-6" />
              </Struck>
            </RoundButton>
            {hasLocalVideo && (
              <RoundButton
                label={t(cameraOff ? "calls.cameraOn" : "calls.cameraOff")}
                pressed={cameraOff}
                onClick={() => toggle("video", !cameraOff)}
              >
                <Struck off={cameraOff}>
                  <VideoIcon className="h-6 w-6" />
                </Struck>
              </RoundButton>
            )}
            <RoundButton label={t("calls.end")} tone="red" onClick={onHangUp}>
              <PhoneIcon className="h-6 w-6 rotate-[135deg]" />
            </RoundButton>
          </div>
          {hasLocalVideo && !cameraOff && (
            <StreamVideo
              stream={localStream}
              muted
              className="absolute end-4 top-4 h-40 w-28 -scale-x-100 rounded-2xl object-cover shadow-xl ring-1 ring-white/20 sm:h-36 sm:w-56"
            />
          )}
        </div>
      )}
    </section>
  );
}
