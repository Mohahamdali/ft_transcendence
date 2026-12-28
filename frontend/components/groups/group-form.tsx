"use client";

import { useState, type FormEvent } from "react";
import { Notice, inputClass, primaryButtonClass } from "@/components/ui";
import { apiPostMultipart } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { firstError } from "@/lib/use-api";
import type { Group } from "./types";

const labelClass = "mb-1.5 block text-sm font-semibold text-brand-900";

export function GroupForm({ group, onSaved }: { group?: Group; onSaved: (group: Group) => void }) {
  const { t } = useI18n();
  const [name, setName] = useState(group?.name ?? "");
  const [description, setDescription] = useState(group?.description ?? "");
  const [privacy, setPrivacy] = useState(group?.privacy ?? "public");
  const [cover, setCover] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const body = new FormData();
    body.append("name", name);
    body.append("description", description);
    body.append("privacy", privacy);
    if (cover) body.append("cover", cover);
    setBusy(true);
    setError(null);
    const result = await apiPostMultipart<Group>(
      group ? `/api/groups/${group.id}/` : "/api/groups/",
      body,
      undefined,
      group ? "PATCH" : "POST",
    ).catch(() => null);
    setBusy(false);
    if (result?.ok && result.data) onSaved(result.data);
    else setError(firstError(result?.data) ?? "settings.genericError");
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="group-name" className={labelClass}>
          {t("groups.name")}
        </label>
        <input
          id="group-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          minLength={3}
          maxLength={80}
          required
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="group-description" className={labelClass}>
          {t("groups.description")}
        </label>
        <textarea
          id="group-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={1000}
          rows={3}
          className={inputClass}
        />
      </div>
      <fieldset disabled={group?.privacy === "private"} className="grid gap-2 sm:grid-cols-2">
        <legend className={labelClass}>{t("groups.privacy")}</legend>
        {(["public", "private"] as const).map((value) => (
          <label
            key={value}
            className="cursor-pointer rounded-2xl border border-slate-200 p-3 has-checked:border-brand-600 has-checked:bg-brand-50"
          >
            <span className="flex items-center gap-2 font-medium">
              <input
                type="radio"
                name="privacy"
                checked={privacy === value}
                onChange={() => setPrivacy(value)}
                className="accent-brand-600"
              />
              {t(`groups.${value}`)}
            </span>
            <span className="mt-1 block text-sm text-slate-500">{t(`groups.${value}Hint`)}</span>
          </label>
        ))}
      </fieldset>
      <div>
        <label htmlFor="group-cover" className={labelClass}>
          {t("groups.cover")}
        </label>
        <input
          id="group-cover"
          type="file"
          accept="image/jpeg,image/png,image/gif,image/webp"
          onChange={(event) => setCover(event.target.files?.[0] ?? null)}
          className="block w-full text-sm text-slate-600 file:me-3 file:rounded-xl file:border-0 file:bg-[var(--fill)] file:px-4 file:py-2 file:font-semibold file:text-brand-900"
        />
      </div>
      {error && <Notice feedback={{ type: "error", message: error }} />}
      <button type="submit" disabled={busy} className={`${primaryButtonClass} w-full`}>
        {t(busy ? "profile.saving" : group ? "common.save" : "groups.create")}
      </button>
    </form>
  );
}
