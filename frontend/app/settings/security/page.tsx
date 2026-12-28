"use client";

import { useState, type FormEvent } from "react";
import { PasswordSection } from "@/components/settings/PasswordSection";
import { RecoveryCodes } from "@/components/settings/RecoveryCodes";
import { SessionsSection } from "@/components/settings/SessionsSection";
import { useSettings } from "@/components/settings/settings-context";
import { TwoFactorCodeInput } from "@/components/two-factor-code-input";
import {
  Notice,
  cardClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui";
import { apiPost, errorText, tooManyRequests } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

type Feedback = { type: "success" | "error"; message: string; values?: Record<string, number> } | null;
type Setup = { qr_code: string; secret: string };

export default function SecuritySettingsPage() {
  const { t } = useI18n();
  const { settings, reload } = useSettings();
  const enabled = settings.account.two_factor_enabled;
  const [codes, setCodes] = useState<string[] | null>(null);
  const [renewing, setRenewing] = useState(false);
  const [sessionsVersion, setSessionsVersion] = useState(0);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [disabling, setDisabling] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  function resetFlow() {
    setSetup(null);
    setDisabling(false);
    setRenewing(false);
    setCode("");
  }

  async function startSetup() {
    setBusy(true);
    setFeedback(null);
    try {
      const { ok, data } = await apiPost<Setup & { error?: string }>("/api/users/2fa/setup/");
      if (ok && typeof data?.qr_code === "string" && data.qr_code.startsWith("data:image/")) {
        setSetup({ qr_code: data.qr_code, secret: typeof data.secret === "string" ? data.secret : "" });
        setCode("");
      } else {
        setFeedback({ type: "error", message: "settings.setupFailed" });
      }
    } catch {
      setFeedback({ type: "error", message: "settings.connectionError" });
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (code.length !== 6) {
      setFeedback({ type: "error", message: "settings.codeRequired" });
      return;
    }
    const turningOn = setup !== null;
    setBusy(true);
    setFeedback(null);
    try {
      const { ok, status, data, retryAfter } = await apiPost<{ recovery_codes?: string[] }>(
        `/api/users/2fa/${renewing ? "recovery-codes" : turningOn ? "enable" : "disable"}/`,
        { code },
      );
      if (ok) {
        setCodes(data?.recovery_codes ?? null);
        resetFlow();
        reload();
        if (renewing) return;
        setFeedback({
          type: "success",
          message: turningOn
            ? "settings.enabled"
            : "settings.disabled",
        });
        return;
      }
      setCode("");
      if (status === 429) {
        setFeedback({ type: "error", ...tooManyRequests(retryAfter) });
        return;
      }
      setFeedback({
        type: "error",
        message:
          status === 400 && errorText(data) === "Invalid code"
            ? "settings.invalidCode"
            : "settings.genericError",
      });
    } catch {
      setFeedback({ type: "error", message: "settings.connectionError" });
    } finally {
      setBusy(false);
    }
  }

  const showCodeForm = setup !== null || disabling || renewing;

  return (
    <>
      <PasswordSection onChanged={() => setSessionsVersion((version) => version + 1)} />

      <section className={`${cardClass} space-y-5 p-5 sm:p-6`} aria-labelledby="twofa-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="twofa-title" className="text-lg font-semibold text-brand-900">
              {t("settings.twoFactor")}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {t("settings.twoFactorDescription")}
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              enabled ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200" : "bg-slate-100 text-slate-600"
            }`}
          >
            {enabled ? t("settings.on") : t("settings.off")}
          </span>
        </div>

        {setup && (
          <div className="flex flex-col items-center gap-4 text-center text-sm text-slate-600">
            <p>
              <span className="font-semibold text-brand-900">1.</span> {t("settings.scanQrStep")}
            </p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={setup.qr_code}
              alt={t("settings.qrAlt")}
              width={224}
              height={224}
              className="h-56 w-56 rounded-2xl bg-white p-3 ring-1 ring-brand-100 [image-rendering:pixelated]"
            />
            {setup.secret && (
              <div className="space-y-1">
                <p>{t("settings.manualKey")}</p>
                <code
                  dir="ltr"
                  className="block select-all break-all rounded-xl bg-slate-50 px-4 py-2 font-mono text-sm tracking-widest text-brand-900 ring-1 ring-slate-200"
                >
                  {setup.secret.match(/.{1,4}/g)?.join(" ")}
                </code>
              </div>
            )}
            <p>
              <span className="font-semibold text-brand-900">2.</span> {t("settings.enterCodeStep")}
            </p>
          </div>
        )}

        {codes && <RecoveryCodes codes={codes} onDone={() => setCodes(null)} />}

        {renewing && <p className="text-sm text-slate-600">{t("settings.enterCodeToRenew")}</p>}

        {disabling && (
          <p className="text-sm text-slate-600">
            {t("settings.enterCodeToDisable")}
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
                {busy ? t("settings.checking") : setup ? t("settings.turnOn") : renewing ? t("settings.newCodes") : t("settings.turnOff")}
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
                {t("settings.cancel")}
              </button>
            </div>
          </form>
        ) : (
          <>
            <Notice feedback={feedback} />
            {enabled ? (
              <>
                <p className="text-sm text-slate-600">
                  {t("settings.codesLeft", { count: settings.account.recovery_codes_left })}
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setRenewing(true);
                      setCodes(null);
                      setFeedback(null);
                    }}
                    className={secondaryButtonClass}
                  >
                    {t("settings.newCodes")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDisabling(true);
                      setCodes(null);
                      setFeedback(null);
                    }}
                    className={secondaryButtonClass}
                  >
                    {t("settings.turnOff")}
                  </button>
                </div>
              </>
            ) : (
              <button type="button" onClick={startSetup} disabled={busy} className={primaryButtonClass}>
                {busy ? t("settings.preparing") : t("settings.setup2fa")}
              </button>
            )}
          </>
        )}
      </section>

      <SessionsSection key={sessionsVersion} />
    </>
  );
}
