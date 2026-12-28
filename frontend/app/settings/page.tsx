"use client";

import Link from "next/link";
import { LanguageSelector, LogoutButton } from "@/components/nav";
import { SettingsCard, useSettings } from "@/components/settings/settings-context";
import { secondaryButtonClass } from "@/components/ui";
import { useI18n } from "@/lib/i18n";

export default function AccountSettingsPage() {
  const { t, locale } = useI18n();
  const { account } = useSettings().settings;
  const rows = [
    [t("profile.username"), account.username],
    [t("settings.email"), account.email],
    [t("settings.memberSince"), new Date(account.date_joined).toLocaleDateString(locale, { dateStyle: "long" })],
  ];

  return (
    <>
      <SettingsCard title={t("settings.nav.account")}>
        <dl>
          {rows.map(([label, value]) => (
            <div
              key={label}
              className="flex justify-between gap-4 border-t border-[var(--hairline)] py-3.5 text-[15px] first:border-0 first:pt-0"
            >
              <dt className="text-slate-500">{label}</dt>
              <dd className="min-w-0 break-words text-end font-medium">
                <bdi>{value}</bdi>
              </dd>
            </div>
          ))}
        </dl>
        <Link href="/profile/edit" className={`${secondaryButtonClass} mt-2`}>
          {t("profile.edit")}
        </Link>
      </SettingsCard>
      <SettingsCard title={t("common.language")} description={t("settings.languageHint")}>
        <LanguageSelector />
      </SettingsCard>
      <SettingsCard title={t("navigation.logout")} description={t("settings.logoutHint")}>
        <LogoutButton />
      </SettingsCard>
    </>
  );
}
