"use client";

import { useState } from "react";
import { PrivacySection } from "@/components/settings/PrivacySection";
import { AudienceRow, SettingsCard, ToggleRow, useSettings } from "@/components/settings/settings-context";
import { Avatar, Notice, secondaryButtonClass } from "@/components/ui";
import { apiDelete } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { useI18n } from "@/lib/i18n";

function BlockedPeople() {
  const { t } = useI18n();
  const { data, setData, failed } = useApi<{ id: number; username: string }[]>("/api/chat/blocks/");
  const [error, setError] = useState(false);

  async function unblock(id: number) {
    const result = await apiDelete(`/api/chat/blocks/${id}/`).catch(() => null);
    setError(!result?.ok);
    if (result?.ok) setData((current) => current?.filter((person) => person.id !== id) ?? null);
  }

  return (
    <SettingsCard title={t("settings.blocked")} description={t("settings.blockedHint")}>
      {(failed || error) && <Notice feedback={{ type: "error", message: "settings.genericError" }} />}
      {data?.length === 0 && <p className="text-sm text-slate-500">{t("settings.noBlocked")}</p>}
      <ul className="space-y-2">
        {data?.map((person) => (
          <li key={person.id} className="flex items-center gap-3">
            <Avatar name={person.username} className="h-9 w-9 text-sm !ring-0" />
            <span className="min-w-0 flex-1 truncate font-medium">{person.username}</span>
            <button type="button" onClick={() => void unblock(person.id)} className={`${secondaryButtonClass} !px-3.5 !py-1.5`}>
              {t("chat.unblock")}
            </button>
          </li>
        ))}
      </ul>
    </SettingsCard>
  );
}

export default function PrivacySettingsPage() {
  const { t } = useI18n();
  const { settings } = useSettings();
  return (
    <>
      <SettingsCard title={t("settings.whoCan")}>
        <AudienceRow name="message_privacy" label={t("settings.messagePrivacy")} hint={t("settings.messagePrivacyHint")} />
        <AudienceRow name="call_privacy" label={t("settings.callPrivacy")} />
        <AudienceRow name="details_privacy" label={t("settings.detailsPrivacy")} hint={t("settings.detailsPrivacyHint")} />
        <ToggleRow name="show_online" label={t("settings.showOnline")} hint={t("settings.showOnlineHint")} />
      </SettingsCard>
      <BlockedPeople />
      <PrivacySection username={settings.account.username} />
    </>
  );
}
