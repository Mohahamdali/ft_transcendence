"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { VideoIcon } from "@/components/icons";
import { Notice, cardClass, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { apiPostMultipart } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { firstError } from "@/lib/use-api";
import { MAX_REEL_BYTES, MAX_REEL_SECONDS, type Reel } from "./types";

export function ReelForm() {
  const { t } = useI18n();
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [checked, setChecked] = useState(false);
  const [caption, setCaption] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  const busy = progress !== null;

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  function choose(chosen: File | null | undefined) {
    if (!chosen) return;
    setChecked(false);
    if (chosen.size > MAX_REEL_BYTES) {
      setFile(null);
      setError("reels.tooBig");
      return;
    }
    setError(null);
    setFile(chosen);
  }

  function refuse(message: string) {
    setFile(null);
    setError(message);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file || !checked) return;
    const body = new FormData();
    body.append("video", file);
    body.append("caption", caption);
    setProgress(0);
    setError(null);
    const result = await apiPostMultipart<Reel>("/api/reels/", body, setProgress).catch(() => null);
    if (result?.ok && result.data) {
      router.push(`/reels/${result.data.id}`);
    } else {
      setProgress(null);
      setError(firstError(result?.data) ?? "settings.genericError");
    }
  }

  const input = (
    <input
      type="file"
      accept="video/mp4,video/webm"
      aria-label={t("reels.choose")}
      disabled={busy}
      onChange={(event) => {
        choose(event.target.files?.[0]);
        event.target.value = "";
      }}
      className="sr-only"
    />
  );

  return (
    <form onSubmit={submit} className={`${cardClass} mx-auto grid max-w-3xl gap-6 p-5 sm:grid-cols-[15rem_1fr] sm:p-7`}>
      <div className="mx-auto w-full max-w-60">
        {preview ? (
          <video
            key={preview}
            src={preview}
            autoPlay
            muted
            loop
            playsInline
            aria-label={t("reels.preview")}
            onLoadedMetadata={(event) => {
              const { duration, videoWidth } = event.currentTarget;
              if (!videoWidth) refuse("reels.badVideo");
              // Videos recorded in the browser may not know their own length.
              else if (Number.isFinite(duration) && duration > MAX_REEL_SECONDS + 0.5) refuse("reels.tooLong");
              else setChecked(true);
            }}
            onError={() => refuse("reels.badVideo")}
            className="aspect-[9/16] w-full rounded-2xl bg-[#101014] object-contain"
          />
        ) : (
          <label
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              choose(event.dataTransfer.files[0]);
            }}
            className="flex aspect-[9/16] cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl bg-[var(--fill)] p-5 text-center text-sm font-semibold text-slate-600 transition focus-within:outline-3 focus-within:outline-brand-600/40 hover:bg-[var(--fill-strong)]"
          >
            <VideoIcon className="h-9 w-9 text-brand-600" />
            {t("reels.choose")}
            {input}
          </label>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-5">
        <h1 className="text-2xl font-bold tracking-tight">{t("reels.create")}</h1>
        <div>
          <label htmlFor="reel-caption" className="mb-1.5 block text-sm font-semibold">
            {t("reels.caption")}
          </label>
          <textarea
            id="reel-caption"
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
            maxLength={300}
            rows={4}
            dir="auto"
            disabled={busy}
            placeholder={t("reels.captionHint")}
            className={`${inputClass} resize-none`}
          />
          <p className="mt-1 text-end text-xs text-slate-500">{caption.length}/300</p>
        </div>
        <p className="text-sm text-slate-500">{t("reels.hint")}</p>
        {error && <Notice feedback={{ type: "error", message: error }} />}
        {busy && (
          <div
            role="progressbar"
            aria-label={t("reels.uploading")}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            className="h-2 overflow-hidden rounded-full bg-[var(--fill)]"
          >
            <div className="h-full bg-brand-600 transition-[width]" style={{ width: `${progress}%` }} />
          </div>
        )}
        <div className="mt-auto flex flex-wrap justify-end gap-2">
          {preview && !busy && (
            <label className={`${secondaryButtonClass} cursor-pointer focus-within:outline-3 focus-within:outline-brand-600/40`}>
              {t("reels.change")}
              {input}
            </label>
          )}
          <button type="submit" disabled={!checked || busy} className={primaryButtonClass}>
            {t(busy ? "reels.uploading" : "reels.publish")}
          </button>
        </div>
      </div>
    </form>
  );
}
