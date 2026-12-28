"use client";

import { SettingsCard, ToggleRow } from "@/components/settings/settings-context";
import { useI18n } from "@/lib/i18n";

const KINDS = ["messages", "posts", "comments", "reactions", "friends", "groups"] as const;

export default function NotificationSettingsPage() {
  const { t } = useI18n();
  return (
    <SettingsCard title={t("settings.nav.notifications")} description={t("settings.notificationsHint")}>
      {KINDS.map((kind) => (
        <ToggleRow key={kind} name={`notify_${kind}`} label={t(`settings.notify.${kind}`)} />
      ))}
    </SettingsCard>
  );
}
