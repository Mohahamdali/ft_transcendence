"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { PrivacySection } from "@/components/settings/PrivacySection";
import { TwoFactorCodeInput } from "@/components/two-factor-code-input";
import {
  Notice,
  PageLoading,
  cardClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui";
import { apiPost, errorText } from "@/lib/api";

type Feedback = { type: "success" | "error"; message: string } | null;
type Setup = { qr_code: string };

export default function SecuritySettingsPage() {
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [username, setUsername] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [disabling, setDisabling] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  useEffect(() => {
    fetch("/api/users/me/", { credentials: "same-origin", cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        setSignedIn(true);
        setUsername(typeof data?.username === "string" ? data.username : "");
        setEnabled(data?.two_factor_enabled === true);
      })
      .catch(() => setFeedback({ type: "error", message: "Can't reach the server." }))
      .finally(() => setLoading(false));
  }, []);

  function resetFlow() {
    setSetup(null);
    setDisabling(false);
    setCode("");
  }

  async function startSetup() {
    setBusy(true);
    setFeedback(null);
    try {
      const { ok, data } = await apiPost<Setup & { error?: string }>("/api/users/2fa/setup/");
      if (ok && typeof data?.qr_code === "string" && data.qr_code.startsWith("data:image/")) {
        setSetup({ qr_code: data.qr_code });
        setCode("");
      } else {
        setFeedback({ type: "error", message: errorText(data) ?? "Could not start 2FA setup." });
      }
    } catch {
      setFeedback({ type: "error", message: "Can't reach the server. Try again." });
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (code.length !== 6) {
      setFeedback({ type: "error", message: "Enter the 6-digit code from your authenticator app." });
      return;
    }
    const turningOn = setup !== null;
    setBusy(true);
    setFeedback(null);
    try {
      const { ok, status, data } = await apiPost(
        turningOn ? "/api/users/2fa/enable/" : "/api/users/2fa/disable/",
        { code },
      );
      if (ok) {
        setEnabled(turningOn);
        resetFlow();
        setFeedback({
          type: "success",
          message: turningOn
            ? "Two-factor authentication is now on. You'll need a code each time you log in."
            : "Two-factor authentication is now off.",
        });
        return;
      }
      setCode("");
      setFeedback({
        type: "error",
        message:
          status === 400 && errorText(data) === "Invalid code"
            ? "That code is not correct. Check your app and try again."
            : errorText(data) ?? "Something went wrong. Try again.",
      });
    } catch {
      setFeedback({ type: "error", message: "Can't reach the server. Try again." });
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <PageLoading label="Loading settings..." />;

  if (!signedIn) {
    return (
      <div className="mx-auto w-full max-w-md space-y-4 px-4 text-center">
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">
          You need to log in to manage your settings.
        </p>
        <Link href="/login" className={primaryButtonClass}>
          Log in
        </Link>
      </div>
    );
  }

  const showCodeForm = setup !== null || disabling;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 px-4 py-5 sm:px-6 sm:py-8">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-brand-900">Settings</h1>
        <Link href="/profile/me" className={secondaryButtonClass}>
          Back to profile
        </Link>
      </div>

      <section className={`${cardClass} space-y-5 p-6 sm:p-8`} aria-labelledby="twofa-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="twofa-title" className="text-lg font-semibold text-brand-900">
              Two-factor authentication
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Ask for a code from an authenticator app (Google Authenticator, Authy, 1Password…)
              every time you log in.
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              enabled ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200" : "bg-slate-100 text-slate-600"
            }`}
          >
            {enabled ? "On" : "Off"}
          </span>
        </div>

        {setup && (
          <div className="flex flex-col items-center gap-4 text-center text-sm text-slate-600">
            <p>
              <span className="font-semibold text-brand-900">1.</span> Scan this QR code with your
              authenticator app (Google Authenticator, Authy, 1Password…).
            </p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={setup.qr_code}
              alt="QR code to add Connecta to your authenticator app"
              width={224}
              height={224}
              className="h-56 w-56 rounded-2xl bg-white p-3 ring-1 ring-brand-100 [image-rendering:pixelated]"
            />
            <p>
              <span className="font-semibold text-brand-900">2.</span> Enter the 6-digit code your app shows
              to finish.
            </p>
          </div>
        )}

        {disabling && (
          <p className="text-sm text-slate-600">
            Enter a current code from your authenticator app to turn two-factor authentication off.
          </p>
        )}

        {showCodeForm ? (
          <form onSubmit={submitCode} aria-busy={busy} className="space-y-4">
            <TwoFactorCodeInput
              id="settings-2fa-code"
              value={code}
              onChange={(value) => {
                setCode(value);
                if (feedback?.type === "error") setFeedback(null);
              }}
              disabled={busy}
              autoFocus
            />
            <Notice feedback={feedback} />
            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={busy} className={primaryButtonClass}>
                {busy ? "Checking..." : setup ? "Turn on 2FA" : "Turn off 2FA"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  resetFlow();
                  setFeedback(null);
                }}
                className={secondaryButtonClass}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <>
            <Notice feedback={feedback} />
            {enabled ? (
              <button
                type="button"
                onClick={() => {
                  setDisabling(true);
                  setFeedback(null);
                }}
                className={secondaryButtonClass}
              >
                Turn off 2FA
              </button>
            ) : (
              <button type="button" onClick={startSetup} disabled={busy} className={primaryButtonClass}>
                {busy ? "Preparing..." : "Set up 2FA"}
              </button>
            )}
          </>
        )}
      </section>

      <PrivacySection username={username} />
    </div>
  );
}
