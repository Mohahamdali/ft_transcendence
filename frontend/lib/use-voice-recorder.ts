"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export const MAX_VOICE_SECONDS = 300;
const LEVEL_COUNT = 28;
const MIME_TYPES = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];

type Session = {
  recorder: MediaRecorder;
  stream: MediaStream;
  context: AudioContext;
  timer: ReturnType<typeof setInterval>;
  chunks: Blob[];
  startedAt: number;
  duration: number | null;
  stopped: Promise<void>;
};

export type VoiceRecording = { blob: Blob; duration: number };

export function useVoiceRecorder() {
  const session = useRef<Session | null>(null);
  const attempt = useRef(0);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);

  const stopCapture = useCallback((current: Session) => {
    if (current.duration !== null) return;
    current.duration = (Date.now() - current.startedAt) / 1000;
    clearInterval(current.timer);
    if (current.recorder.state !== "inactive") current.recorder.stop();
    current.stream.getTracks().forEach((track) => track.stop());
    void current.context.close();
  }, []);

  const cancel = useCallback(() => {
    attempt.current += 1;
    if (session.current) stopCapture(session.current);
    session.current = null;
    setRecording(false);
    setSeconds(0);
    setLevels([]);
  }, [stopCapture]);

  useEffect(() => cancel, [cancel]);

  const start = useCallback(async () => {
    const id = ++attempt.current;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (id !== attempt.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, {
        mimeType: MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type)),
        audioBitsPerSecond: 48000,
      });
    } catch (error) {
      stream.getTracks().forEach((track) => track.stop());
      throw error;
    }

    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const chunks: Blob[] = [];
    recorder.ondataavailable = ({ data }) => {
      if (data.size > 0) chunks.push(data);
    };
    const stopped = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });

    const current: Session = {
      recorder,
      stream,
      context,
      chunks,
      stopped,
      startedAt: Date.now(),
      duration: null,
      timer: setInterval(() => {
        const elapsed = (Date.now() - current.startedAt) / 1000;
        setSeconds(Math.min(elapsed, MAX_VOICE_SECONDS));
        analyser.getByteTimeDomainData(samples);
        const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value - 128)), 0);
        setLevels((previous) => [...previous, peak / 128].slice(-LEVEL_COUNT));
        // At the limit the recording stops but is kept, ready to be sent.
        if (elapsed >= MAX_VOICE_SECONDS) stopCapture(current);
      }, 100),
    };
    session.current = current;
    recorder.start();
    setSeconds(0);
    setLevels([]);
    setRecording(true);
  }, [stopCapture]);

  const finish = useCallback(async (): Promise<VoiceRecording | null> => {
    const current = session.current;
    if (!current) return null;
    stopCapture(current);
    await current.stopped;
    const blob = new Blob(current.chunks, { type: current.recorder.mimeType });
    if (blob.size === 0) return null;
    const duration = Math.min(MAX_VOICE_SECONDS, Math.max(1, Math.round(current.duration ?? 0)));
    return { blob, duration };
  }, [stopCapture]);

  return { recording, seconds, levels, start, finish, cancel };
}
