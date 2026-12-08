"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { XIcon } from "@/components/icons";
import { primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { useI18n } from "@/lib/i18n";

type Props = {
  file: File;
  title: string;
  aspect: number; // width / height, e.g. 1 for avatar, 16/5 for cover
  outputWidth: number;
  outputHeight: number;
  circular?: boolean;
  saving?: boolean;
  uploadProgress?: number | null;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => void | Promise<void>;
};

export default function ImageCropModal({
  file,
  title,
  aspect,
  outputWidth,
  outputHeight,
  circular = false,
  saving = false,
  uploadProgress = null,
  onCancel,
  onConfirm,
}: Props) {
  const { t } = useI18n();
  const [imageUrl, setImageUrl] = useState<string>("");
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(
    null
  );
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState("");

  const frameRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    startX: number;
    startY: number;
  } | null>(null);
  const [frameSize, setFrameSize] = useState<{ w: number; h: number }>({
    w: 320,
    h: 320 / aspect,
  });

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setLocalError("");
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setFrameSize({ w: rect.width, h: rect.height });
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [aspect]);

  // Base scale so the image always covers the crop frame at zoom = 1
  const baseScale = naturalSize
    ? Math.max(frameSize.w / naturalSize.w, frameSize.h / naturalSize.h)
    : 1;
  const effectiveScale = baseScale * zoom;

  const clampOffset = useCallback(
    (nextX: number, nextY: number, currentZoom: number) => {
      if (!naturalSize) return { x: 0, y: 0 };
      const scale =
        Math.max(frameSize.w / naturalSize.w, frameSize.h / naturalSize.h) *
        currentZoom;
      const renderedW = naturalSize.w * scale;
      const renderedH = naturalSize.h * scale;
      const maxOffsetX = Math.max(0, (renderedW - frameSize.w) / 2);
      const maxOffsetY = Math.max(0, (renderedH - frameSize.h) / 2);
      return {
        x: Math.min(maxOffsetX, Math.max(-maxOffsetX, nextX)),
        y: Math.min(maxOffsetY, Math.max(-maxOffsetY, nextY)),
      };
    },
    [naturalSize, frameSize.w, frameSize.h]
  );

  function handleZoomChange(nextZoom: number) {
    const clampedZoom = Math.min(3, Math.max(1, nextZoom));
    setZoom(clampedZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, clampedZoom));
  }

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (saving) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    dragStartRef.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      startX: offset.x,
      startY: offset.y,
    };
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragging || !dragStartRef.current) return;
    const dx = event.clientX - dragStartRef.current.pointerX;
    const dy = event.clientY - dragStartRef.current.pointerY;
    setOffset(
      clampOffset(
        dragStartRef.current.startX + dx,
        dragStartRef.current.startY + dy,
        zoom
      )
    );
  }

  function handlePointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    event.currentTarget.releasePointerCapture(event.pointerId);
    setDragging(false);
    dragStartRef.current = null;
  }

  async function handleSave() {
    const img = imgRef.current;
    if (!img || !naturalSize || saving) return;
    setLocalError("");

    try {
      const canvas = document.createElement("canvas");
      canvas.width = outputWidth;
      canvas.height = outputHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        setLocalError(t("profile.processingImage"));
        return;
      }

      // Compute source rectangle in natural image coordinates
      const ratioToOutput = outputWidth / frameSize.w;
      const drawW = naturalSize.w * effectiveScale * ratioToOutput;
      const drawH = naturalSize.h * effectiveScale * ratioToOutput;
      const drawX = (outputWidth - drawW) / 2 + offset.x * ratioToOutput;
      const drawY = (outputHeight - drawH) / 2 + offset.y * ratioToOutput;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, drawX, drawY, drawW, drawH);

      const outputMime =
        file.type === "image/png" ? "image/png" : "image/jpeg";
      const ext = outputMime === "image/png" ? "png" : "jpg";

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, outputMime, 0.92)
      );

      if (!blob) {
        setLocalError(t("profile.cropGenerationFailed"));
        return;
      }

      const uniqueName = `${circular ? "avatar" : "cover"}-${Date.now()}.${ext}`;
      const croppedFile = new File([blob], uniqueName, { type: outputMime });
      await onConfirm(croppedFile);
    } catch {
      setLocalError(t("profile.cropFailed"));
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-brand-900/50 p-4 backdrop-blur-xs"
      onClick={() => !saving && onCancel()}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#e5e9f1] bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#edf0f5] px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-brand-900">{title}</h2>
            <p className="text-xs text-slate-500">{t("profile.cropInstructions")}</p>
          </div>
          <button
            type="button"
            aria-label={t("common.close")}
            disabled={saving}
            onClick={onCancel}
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-brand-900 disabled:opacity-50"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {localError && (
            <p
              role="alert"
              className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700 ring-1 ring-red-200"
            >
              {localError}
            </p>
          )}

          {/* Interactive crop frame */}
          <div className="flex justify-center">
            <div
              ref={frameRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ aspectRatio: String(aspect) }}
              className={`relative w-full touch-none select-none overflow-hidden bg-slate-900 ${
                circular
                  ? "max-w-[18rem] rounded-full ring-4 ring-brand-100"
                  : "rounded-2xl ring-1 ring-slate-200"
              } ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
            >
              {imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  ref={imgRef}
                  src={imageUrl}
                  alt={t("profile.cropPreview")}
                  draggable={false}
                  onLoad={(event) => {
                    const target = event.currentTarget;
                    setNaturalSize({
                      w: target.naturalWidth,
                      h: target.naturalHeight,
                    });
                    setOffset({ x: 0, y: 0 });
                  }}
                  style={{
                    width: naturalSize
                      ? `${naturalSize.w * effectiveScale}px`
                      : "100%",
                    height: naturalSize
                      ? `${naturalSize.h * effectiveScale}px`
                      : "100%",
                    transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                  }}
                  className="pointer-events-none absolute left-1/2 top-1/2 max-w-none select-none"
                />
              )}

              {/* Subtle grid overlay */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/40"
              />
            </div>
          </div>

          {/* Zoom controls */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={saving || zoom <= 1}
              onClick={() => handleZoomChange(zoom - 0.15)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-sm font-bold text-brand-900 transition hover:bg-brand-50 disabled:opacity-40"
              aria-label={t("profile.zoomOut")}
            >
              −
            </button>
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              disabled={saving}
              onChange={(event) => handleZoomChange(Number(event.target.value))}
              aria-label={t("profile.zoomIn")}
              className="h-2 flex-1 cursor-pointer accent-brand-600"
            />
            <button
              type="button"
              disabled={saving || zoom >= 3}
              onClick={() => handleZoomChange(zoom + 0.15)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-sm font-bold text-brand-900 transition hover:bg-brand-50 disabled:opacity-40"
              aria-label={t("profile.zoomIn")}
            >
              +
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setZoom(1);
                setOffset({ x: 0, y: 0 });
              }}
              className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-brand-600 transition hover:bg-brand-50"
            >
              {t("common.reset")}
            </button>
          </div>
        </div>

        <div className="border-t border-[#edf0f5] bg-[#fafbff] px-5 py-3.5">
          {uploadProgress !== null && (
            <div className="mb-3">
              <div className="mb-1 flex items-center justify-between text-xs font-medium text-slate-500">
                <span>
                  {uploadProgress < 100
                    ? t("profile.uploading")
                    : t("profile.finishing")}
                </span>
                <span>{uploadProgress}%</span>
              </div>
              <div
                className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
                role="progressbar"
                aria-label={t("profile.uploadProgress")}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={uploadProgress}
              >
                <span
                  className="block h-full rounded-full bg-brand-500 transition-[width] duration-700 ease-out"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={onCancel}
              className={secondaryButtonClass}
            >
              {t("profile.cancel")}
            </button>
            <button
              type="button"
              disabled={saving || !naturalSize}
              onClick={handleSave}
              className={primaryButtonClass}
            >
              {saving ? t("profile.saving") : t("profile.applyCrop")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
