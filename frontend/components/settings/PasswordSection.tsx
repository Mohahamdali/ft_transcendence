"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { LockIcon } from "@/components/icons";
import { Field, Notice, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { apiPost, errorText, tooManyRequests } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { SettingsCard, useSettings } from "./settings-context";

type Feedback = { type: "success" | "error"; message: string; values?: Record<string, number> } | null;

export function PasswordSection({ onChanged }: { onChanged: () => void }) {
  const { t } = useI18n();
  const { settings } = useSettings();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (next !== repeat) {
      setFeedback({ type: "error", message: "settings.passwordMismatch" });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const result = await apiPost<{ field?: string }>("/api/users/password/", {
        current_password: current,
        new_password: next,
      });
      if (result.ok) {
        setCurrent("");
        setNext("");
        setRepeat("");
        setFeedback({ type: "success", message: "settings.passwordChanged" });
        onChanged();
      } else if (result.status === 429) {
        setFeedback({ type: "error", ...tooManyRequests(result.retryAfter) });
      } else {
        // The server explains which password rule was missed, in the chosen language.
        setFeedback({
          type: "error",
          message:
            result.data?.field === "current"
              ? "settings.wrongPassword"
              : errorText(result.data) ?? "settings.genericError",
        });
      }
    } catch {
      setFeedback({ type: "error", message: "settings.connectionError" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsCard title={t("settings.password")} description={t("settings.passwordHint")}>
      {settings.account.has_password ? (
        <form onSubmit={submit} className="space-y-3">
          {(
            [
              ["current-password", t("settings.currentPassword"), current, setCurrent, "current-password"],
              ["new-password", t("settings.newPassword"), next, setNext, "new-password"],
              ["repeat-password", t("settings.repeatPassword"), repeat, setRepeat, "new-password"],
            ] as const
          ).map(([id, label, value, onChange, autoComplete]) => (
            <Field
              key={id}
              id={id}
              label={label}
              type="password"
              icon={<LockIcon />}
              required
              autoComplete={autoComplete}
              value={value}
              onChange={(event) => onChange(event.target.value)}
              disabled={busy}
            />
          ))}
          <Notice feedback={feedback} />
          <button type="submit" disabled={busy} className={primaryButtonClass}>
            {t(busy ? "settings.checking" : "settings.changePassword")}
          </button>
        </form>
      ) : (
        <>
          <p className="mb-3 text-sm text-slate-600">{t("settings.noPassword")}</p>
          <Link href="/forgot-password" className={secondaryButtonClass}>
            {t("settings.createPassword")}
          </Link>
        </>
      )}
    </SettingsCard>
  );
}
