"use client";

// Small sound effects built with the Web Audio API (no audio files needed).

let ctx: AudioContext | null = null;
let unlockInstalled = false;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!ctx) ctx = new AudioCtx();
  return ctx;
}

/** Browsers only allow sound after a user gesture: resume audio on the first click/key. */
export function installAudioUnlock() {
  if (unlockInstalled || typeof window === "undefined") return;
  unlockInstalled = true;
  const unlock = () => {
    const audio = getContext();
    if (audio?.state === "suspended") void audio.resume();
  };
  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });
}

function playTones(tones: { freq: number; at: number; length: number }[], volume = 0.25) {
  try {
    const audio = getContext();
    if (!audio) return;
    if (audio.state === "suspended") void audio.resume();
    const now = audio.currentTime;
    for (const tone of tones) {
      const start = now + tone.at;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = "sine";
      osc.frequency.value = tone.freq;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.length);
      osc.connect(gain).connect(audio.destination);
      osc.start(start);
      osc.stop(start + tone.length + 0.05);
    }
  } catch {
    // Sound is optional: ignore errors (e.g. autoplay blocked).
  }
}

/** Two-tone "ding" for notifications. */
export function playNotificationSound() {
  playTones([
    { freq: 880, at: 0, length: 0.25 },
    { freq: 1320, at: 0.12, length: 0.25 },
  ]);
}

/** Quick rising "pop-pop" for new messages (different from notifications). */
export function playMessageSound() {
  playTones(
    [
      { freq: 660, at: 0, length: 0.12 },
      { freq: 990, at: 0.09, length: 0.18 },
    ],
    0.3,
  );
}

/** Format a badge count like Facebook: +1, +2 … 99+ */
export function badgeLabel(count: number): string {
  return count > 99 ? "99+" : `+${count}`;
}
