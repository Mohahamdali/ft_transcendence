"use client";

import { useState } from "react";
import { secondaryButtonClass } from "@/components/ui";
import { useI18n } from "@/lib/i18n";

/** Shows new recovery codes. They cannot be shown again, so copying and saving are offered. */
export function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const text = codes.join("\n");

  function download() {
    const url = URL.createObjectURL(new Blob([`Connecta\n\n${text}\n`], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "connecta-recovery-codes.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="space-y-4 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200">
      <p className="text-sm text-amber-900">{t("settings.codesNotice")}</p>
      <ul dir="ltr" className="grid grid-cols-2 gap-2 font-mono text-sm" data-testid="recovery-codes">
        {codes.map((code) => (
          <li key={code} className="rounded-lg bg-white px-3 py-1.5 text-center">
            {code}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true), () => {})}
          className={secondaryButtonClass}
        >
          {t(copied ? "settings.copied" : "settings.copy")}
        </button>
        <button type="button" onClick={download} className={secondaryButtonClass}>
          {t("settings.download")}
        </button>
        <button type="button" onClick={onDone} className={secondaryButtonClass}>
          {t("settings.codesSaved")}
        </button>
      </div>
    </div>
  );
}
