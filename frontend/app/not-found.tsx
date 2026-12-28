"use client";

import Link from "next/link";
import { primaryButtonClass } from "@/components/ui";
import { useI18n } from "@/lib/i18n";

export default function NotFound() {
  const { t } = useI18n();
  return (
    <main className="grid min-h-[60vh] place-content-center justify-items-center gap-4 p-6 text-center">
      <h1 className="text-3xl font-bold">{t("notFound.title")}</h1>
      <p className="text-slate-500">{t("notFound.text")}</p>
      <Link href="/" className={primaryButtonClass}>{t("notFound.home")}</Link>
    </main>
  );
}
