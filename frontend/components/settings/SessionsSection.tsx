"use client";

import { useState } from "react";
import { timeAgo } from "@/components/posts-feed/time-ago";
import { Notice, secondaryButtonClass } from "@/components/ui";
import { apiDelete } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { useI18n } from "@/lib/i18n";
import { SettingsCard, ToggleRow } from "./settings-context";

type Session = {
  id: number;
  device: string;
  ip_address: string | null;
  last_used: string;
  is_current: boolean;
};

export function SessionsSection() {
  const { t, locale } = useI18n();
  const { data, failed, reload } = useApi<Session[]>("/api/users/sessions/");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function close(path: string) {
    setBusy(true);
    const result = await apiDelete(path).catch(() => null);
    setError(!result?.ok);
    setBusy(false);
    reload();
  }

  return (
    <SettingsCard title={t("settings.sessions")} description={t("settings.sessionsHint")}>
      {(failed || error) && <Notice feedback={{ type: "error", message: "settings.genericError" }} />}
      <ul className="divide-y divide-[var(--hairline)]">
        {data?.map((session) => (
          <li key={session.id} className="flex items-center justify-between gap-3 py-3 first:pt-0">
            <div className="min-w-0">
              <p className="truncate text-[15px] font-medium">
                <bdi>{session.device}</bdi>
              </p>
              <p className="text-sm text-slate-500">
                {session.is_current ? (
                  <span className="font-medium text-emerald-700">{t("settings.thisDevice")}</span>
                ) : (
                  t("settings.lastUsed", { when: timeAgo(session.last_used, locale) })
                )}
                {session.ip_address && <bdi> · {session.ip_address}</bdi>}
              </p>
            </div>
            {!session.is_current && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void close(`/api/users/sessions/${session.id}/`)}
                className={`${secondaryButtonClass} shrink-0 !px-3.5 !py-1.5`}
              >
                {t("navigation.logout")}
              </button>
            )}
          </li>
        ))}
      </ul>
      {(data?.length ?? 0) > 1 && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void close("/api/users/sessions/")}
          className="mt-2 text-sm font-semibold text-[var(--danger)] hover:underline disabled:opacity-60"
        >
          {t("settings.logoutOthers")}
        </button>
      )}
      <div className="mt-4 border-t border-[var(--hairline)] pt-4">
        <ToggleRow name="login_alerts" label={t("settings.loginAlerts")} hint={t("settings.loginAlertsHint")} />
      </div>
    </SettingsCard>
  );
}
