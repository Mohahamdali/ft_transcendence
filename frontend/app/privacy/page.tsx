"use client";

import { useI18n } from "@/lib/i18n";

export default function PrivacyPage() {
  const { t } = useI18n();
  return (
    <article className="mx-auto max-w-2xl space-y-4 rounded-3xl bg-white p-8 leading-relaxed text-slate-600 shadow-lg shadow-brand-900/5 ring-1 ring-brand-100 sm:p-10">
      <h1 className="text-3xl font-bold text-brand-900">{t("policy.privacyTitle")}</h1>
      <p>{t("policy.privacyParagraph1")}</p>
      <p>{t("policy.privacyParagraph2")}</p>
      <p>{t("policy.privacyParagraph4")}</p>
      <p>{t("policy.privacyParagraph3")}</p>
    </article>
  );
}
