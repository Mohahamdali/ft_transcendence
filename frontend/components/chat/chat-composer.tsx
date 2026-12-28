"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUpIcon, FileTextIcon, GamepadIcon, MicIcon, PaperclipIcon, SmileIcon, TrashIcon, XIcon } from "@/components/icons";
import { apiPostMultipart } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useVoiceRecorder } from "@/lib/use-voice-recorder";
import { firstError } from "@/lib/use-api";
import { describeMessage, formatDuration, formatFileSize, messageKind, type ChatMessage } from "./types";

type Props = {
  roomName: string;
  connected: boolean;
  value: string;
  onChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onSent: (message: ChatMessage) => void;
  replyTo: ChatMessage | null;
  onCancelReply: () => void;
  /** Shows a button that invites the other person to a game. */
  onPlay?: () => void;
};

const MB = 1024 * 1024;
const IMAGE_TYPES = [".jpg", ".jpeg", ".png", ".gif", ".webp"];
const FILE_TYPES = [...IMAGE_TYPES, ".pdf", ".zip", ".docx", ".xlsx", ".pptx", ".txt", ".csv", ".md", ".mp3", ".mp4"];
const EMOJIS = [
  ..."😀😄😁😂🤣😊😍😘😎🤩🥳😇🙂😉😜🤔😴😅😬🙄😢😭😡😱🤯🤗👍👎👏🙌🙏💪👋🤝✌️👌❤️💔💙🔥⭐🎉🎂🎮🏆⚽☕🍕🌙☀️".matchAll(/\p{Emoji}\uFE0F?/gu),
].map(([emoji]) => emoji);

const extensionOf = (name: string) => (/\.[^.]+$/.exec(name)?.[0] ?? "").toLowerCase();

const roundButton =
  "grid h-10 w-10 shrink-0 place-items-center rounded-full transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40";

export function ChatComposer({ roomName, connected, value, onChange, onSubmit, onSent, replyTo, onCancelReply, onPlay }: Props) {
  const { t, locale } = useI18n();
  const recorder = useVoiceRecorder();
  const [starting, setStarting] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<{ file: File; preview: string | null } | null>(null);
  const [progress, setProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const mounted = useRef(true);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLInputElement>(null);
  const emojiRef = useRef<HTMLDivElement>(null);
  const sendingRef = useRef(false);
  sendingRef.current = sending;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (replyTo) inputRef.current?.focus();
  }, [replyTo]);

  useEffect(
    () => () => {
      if (file?.preview) URL.revokeObjectURL(file.preview);
    },
    [file],
  );

  useEffect(() => {
    if (!emojiOpen) return;
    const close = (event: PointerEvent) => {
      if (!emojiRef.current?.contains(event.target as Node)) setEmojiOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [emojiOpen]);

  function chooseFile(chosen: File | null | undefined) {
    if (!chosen || sendingRef.current) return;
    const extension = extensionOf(chosen.name);
    const image = IMAGE_TYPES.includes(extension);
    if (!FILE_TYPES.includes(extension)) return setError(t("chat.fileType"));
    if (!chosen.size || chosen.size > (image ? 5 : 10) * MB) return setError(t("chat.fileTooLarge"));
    setError(null);
    setFile({ file: chosen, preview: image ? URL.createObjectURL(chosen) : null });
    inputRef.current?.focus();
  }
  const chooseFileRef = useRef(chooseFile);
  chooseFileRef.current = chooseFile;

  useEffect(() => {
    // The whole conversation around the composer accepts dropped files.
    const area = rootRef.current?.parentElement;
    if (!area) return;
    const over = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      setDragging(true);
    };
    const leave = (event: DragEvent) => {
      if (!area.contains(event.relatedTarget as Node | null)) setDragging(false);
    };
    const drop = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      setDragging(false);
      chooseFileRef.current(event.dataTransfer.files[0]);
    };
    area.addEventListener("dragover", over);
    area.addEventListener("dragleave", leave);
    area.addEventListener("drop", drop);
    return () => {
      area.removeEventListener("dragover", over);
      area.removeEventListener("dragleave", leave);
      area.removeEventListener("drop", drop);
    };
  }, []);

  async function sendFile() {
    if (!file || sending) return;
    setSending(true);
    setProgress(0);
    setError(null);
    const body = new FormData();
    body.append("file", file.file);
    body.append("message", value.trim());
    if (replyTo) body.append("reply_to", String(replyTo.id));
    const result = await apiPostMultipart<ChatMessage>(`/api/chat/messages/${roomName}/file/`, body, (percent) => {
      if (mounted.current) setProgress(percent);
    }).catch(() => null);
    if (!mounted.current) return;
    setSending(false);
    if (result?.ok && result.data) {
      setFile(null);
      onSent(result.data);
    } else {
      setError(firstError(result?.data) ?? t("chat.fileError"));
    }
  }

  function insertEmoji(emoji: string) {
    const input = inputRef.current;
    const at = input?.selectionStart ?? value.length;
    const next = value.slice(0, at) + emoji + value.slice(input?.selectionEnd ?? at);
    if (next.length > 2000) return;
    onChange(next);
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(at + emoji.length, at + emoji.length);
    });
  }

  async function startRecording() {
    setError(null);
    setStarting(true);
    try {
      await recorder.start();
    } catch (cause) {
      const denied = cause instanceof DOMException && cause.name === "NotAllowedError";
      setError(t(denied ? "chat.voiceDenied" : "chat.voiceUnavailable"));
    } finally {
      setStarting(false);
    }
  }

  async function sendRecording() {
    if (sending) return;
    setSending(true);
    setError(null);
    try {
      const recording = await recorder.finish();
      if (!recording) throw new Error("empty recording");
      const body = new FormData();
      body.append("audio", recording.blob, "voice");
      body.append("duration", String(recording.duration));
      if (replyTo) body.append("reply_to", String(replyTo.id));
      const result = await apiPostMultipart<ChatMessage>(
        `/api/chat/messages/${roomName}/voice/`,
        body,
      );
      if (!result.ok || !result.data) throw new Error("upload failed");
      if (!mounted.current) return;
      recorder.cancel();
      onSent(result.data);
    } catch {
      if (mounted.current) setError(t("chat.voiceSendError"));
    } finally {
      if (mounted.current) setSending(false);
    }
  }

  return (
    <div ref={rootRef} className="relative border-t border-slate-200/70 bg-white/80 p-2.5 backdrop-blur-xl sm:p-3">
      {error && (
        <p role="alert" className="mb-2 px-2 text-xs text-rose-600">
          {error}
        </p>
      )}

      {dragging && (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-xl border-2 border-dashed border-brand-600 bg-brand-50 font-semibold text-brand-700">
          {t("chat.dropFile")}
        </div>
      )}

      {replyTo && (
        <div className="mb-2 flex items-center gap-2 rounded-2xl border-s-[3px] border-brand-600 bg-slate-100 py-1.5 pe-1.5 ps-3">
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold text-brand-700">{t("chat.replyingTo", { username: replyTo.username })}</p>
            <p className="truncate text-slate-600" dir="auto">
              {describeMessage(messageKind(replyTo), replyTo.message || (replyTo.attachment?.name ?? ""), t)}
            </p>
          </div>
          <button type="button" onClick={onCancelReply} aria-label={t("chat.cancelReply")} className={`${roundButton} text-slate-600 hover:bg-slate-200`}>
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      {file && (
        <div className="mb-2 flex items-center gap-3 rounded-2xl bg-slate-100 p-2">
          {file.preview ? (
            <img src={file.preview} alt="" className="h-14 w-14 rounded-xl object-cover" />
          ) : (
            <span className="grid h-14 w-14 place-items-center rounded-xl bg-white text-brand-600">
              <FileTextIcon />
            </span>
          )}
          <div className="min-w-0 flex-1 text-sm">
            <bdi className="block truncate font-semibold">{file.file.name}</bdi>
            {sending ? (
              <>
                <p className="text-slate-500">{t("chat.uploading", { count: progress })}</p>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full bg-brand-600 transition-[width]" style={{ width: `${progress}%` }} />
                </div>
              </>
            ) : (
              <p className="text-slate-500">{formatFileSize(file.file.size, locale)}</p>
            )}
          </div>
          <button type="button" disabled={sending} onClick={() => setFile(null)} aria-label={t("chat.removeFile")} className={`${roundButton} text-slate-600 hover:bg-slate-200`}>
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      {recorder.recording ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={recorder.cancel}
            disabled={sending}
            aria-label={t("chat.voiceCancel")}
            title={t("chat.voiceCancel")}
            className={`${roundButton} text-rose-600 hover:bg-rose-50`}
          >
            <TrashIcon />
          </button>
          <div className="flex h-10 min-w-0 flex-1 items-center gap-3 rounded-full bg-slate-100 px-4">
            <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-rose-500" />
            <span className="sr-only" role="status">
              {sending ? t("chat.voiceSending") : t("chat.voiceRecording")}
            </span>
            <span className="text-sm font-medium tabular-nums text-brand-900">
              {formatDuration(recorder.seconds)}
            </span>
            <span
              className="flex h-6 min-w-0 flex-1 items-center justify-end gap-[3px] overflow-hidden"
              aria-hidden="true"
            >
              {recorder.levels.map((level, index) => (
                <span
                  key={index}
                  className="w-[3px] shrink-0 rounded-full bg-brand-500"
                  style={{ height: `${Math.max(12, Math.min(100, level * 160))}%` }}
                />
              ))}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void sendRecording()}
            disabled={sending}
            aria-label={t("chat.voiceSend")}
            title={t("chat.voiceSend")}
            className={`${roundButton} bg-brand-600 text-white hover:bg-brand-700`}
          >
            <ArrowUpIcon />
          </button>
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            setEmojiOpen(false);
            if (!file) return onSubmit(event);
            event.preventDefault();
            void sendFile();
          }}
          className="flex items-center gap-1 sm:gap-1.5"
        >
          <input
            ref={pickerRef}
            type="file"
            accept={FILE_TYPES.join(",")}
            hidden
            onChange={(event) => {
              chooseFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={sending}
            onClick={() => pickerRef.current?.click()}
            aria-label={t("chat.attach")}
            title={t("chat.attach")}
            className={`${roundButton} text-brand-600 hover:bg-brand-50`}
          >
            <PaperclipIcon />
          </button>
          {onPlay && (
            <button type="button" onClick={onPlay} aria-label={t("chat.play")} title={t("chat.play")} className={`${roundButton} text-brand-600 hover:bg-brand-50`}>
              <GamepadIcon className="h-6 w-6" />
            </button>
          )}
          <div className="flex h-10 min-w-0 flex-1 rounded-full bg-slate-100 transition focus-within:ring-2 focus-within:ring-brand-500/30">
            <input
              ref={inputRef}
              type="text"
              value={value}
              maxLength={2000}
              onChange={(event) => onChange(event.target.value)}
              onPaste={(event) => {
                const pasted = event.clipboardData.files[0];
                if (!pasted) return;
                event.preventDefault();
                chooseFile(pasted);
              }}
              aria-label={t("chat.writeMessage")}
              placeholder={t(file ? "chat.addCaption" : "chat.writeMessage")}
              dir="auto"
              className="min-w-0 flex-1 rounded-full bg-transparent px-4 text-[15px] text-brand-900 !outline-none placeholder:text-slate-500"
            />
            <div
              ref={emojiRef}
              className="relative"
              onKeyDown={(event) => {
                if (event.key === "Escape" && emojiOpen) {
                  event.stopPropagation();
                  setEmojiOpen(false);
                }
              }}
            >
              <button
                type="button"
                onClick={() => setEmojiOpen((current) => !current)}
                aria-label={t("chat.emoji")}
                aria-expanded={emojiOpen}
                title={t("chat.emoji")}
                className={`${roundButton} text-slate-500 hover:text-brand-600`}
              >
                <SmileIcon />
              </button>
              {emojiOpen && (
                <div className="absolute bottom-12 end-0 z-20 grid max-h-56 w-64 grid-cols-6 overflow-y-auto rounded-2xl bg-white p-2 shadow-xl ring-1 ring-black/5">
                  {EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => insertEmoji(emoji)}
                      className="grid h-10 place-items-center rounded-xl text-xl hover:bg-[var(--fill)]"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          {value.trim() || file ? (
            <button
              type="submit"
              disabled={!connected || sending}
              aria-label={t("chat.send")}
              title={t("chat.send")}
              className={`${roundButton} bg-brand-600 text-white hover:bg-brand-700`}
            >
              <ArrowUpIcon />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startRecording()}
              disabled={starting}
              aria-label={t("chat.voiceRecord")}
              title={t("chat.voiceRecord")}
              className={`${roundButton} text-brand-600 hover:bg-brand-50`}
            >
              <MicIcon />
            </button>
          )}
        </form>
      )}
    </div>
  );
}
