"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Notice, cardClass, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { apiDelete, apiPost, errorText, tooManyRequests } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

type Feedback = { type: "success" | "error"; message: string; values?: Record<string, number> } | null;

type ApiKey = {
  id: number;
  name: string;
  prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
  is_active: boolean;
};

const KEYS_URL = "/api/public/keys/";

const ENDPOINTS: { method: string; path: string; key: string }[] = [
  { method: "GET", path: "/api/public/v1/posts/", key: "developer.endpoint.listPosts" },
  { method: "POST", path: "/api/public/v1/posts/", key: "developer.endpoint.createPost" },
  { method: "GET", path: "/api/public/v1/posts/{id}/", key: "developer.endpoint.readPost" },
  { method: "PUT", path: "/api/public/v1/posts/{id}/", key: "developer.endpoint.updatePost" },
  { method: "DELETE", path: "/api/public/v1/posts/{id}/", key: "developer.endpoint.deletePost" },
  { method: "GET", path: "/api/public/v1/me/", key: "developer.endpoint.readMe" },
  { method: "PUT", path: "/api/public/v1/me/", key: "developer.endpoint.updateMe" },
  { method: "GET", path: "/api/public/v1/friends/", key: "developer.endpoint.friends" },
];

const EXAMPLE = 'curl -k -H "X-API-Key: cnk_..." https://localhost:8443/api/public/v1/me/';

function formatDate(value: string | null, locale: string) {
  if (!value) return null;
  return new Date(value).toLocaleString(locale);
}

export function DeveloperSection() {
  const { t, locale } = useI18n();
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const loadKeys = useCallback(async () => {
    try {
      const response = await fetch(KEYS_URL, { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      if (Array.isArray(data)) setKeys(data as ApiKey[]);
    } catch {
      setFeedback({ type: "error", message: "settings.connectionError" });
    }
  }, []);

  useEffect(() => {
    void loadKeys();
  }, [loadKeys]);

  async function createKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setFeedback({ type: "error", message: "developer.nameRequired" });
      return;
    }
    setBusy(true);
    setFeedback(null);
    setNewKey(null);
    setCopied(false);
    try {
      const { ok, status, data, retryAfter } = await apiPost<{ key?: string; error?: string }>(KEYS_URL, { name: trimmed });
      if (ok && typeof data?.key === "string") {
        setNewKey(data.key);
        setName("");
        await loadKeys();
        return;
      }
      if (status === 429) {
        setFeedback({ type: "error", ...tooManyRequests(retryAfter) });
        return;
      }
      setFeedback({ type: "error", message: errorText(data) ?? "settings.genericError" });
    } catch {
      setFeedback({ type: "error", message: "settings.connectionError" });
    } finally {
      setBusy(false);
    }
  }

  async function revokeKey(apiKey: ApiKey) {
    if (!window.confirm(t("developer.revokeConfirm", { name: apiKey.name }))) return;
    setBusy(true);
    setFeedback(null);
    try {
      const { ok } = await apiDelete(`${KEYS_URL}${apiKey.id}/`);
      if (ok) {
        setFeedback({ type: "success", message: "developer.revoked" });
        await loadKeys();
      } else {
        setFeedback({ type: "error", message: "settings.genericError" });
      }
    } catch {
      setFeedback({ type: "error", message: "settings.connectionError" });
    } finally {
      setBusy(false);
    }
  }

  async function copyKey() {
    if (!newKey) return;
    try {
      await navigator.clipboard.writeText(newKey);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className={`${cardClass} space-y-5 p-5 sm:p-6`} aria-labelledby="developer-title">
      <div>
        <h2 id="developer-title" className="text-lg font-semibold text-brand-900">
          {t("developer.title")}
        </h2>
        <p className="mt-1 text-sm text-slate-500">{t("developer.description")}</p>
      </div>

      <form onSubmit={createKey} aria-busy={busy} className="flex flex-col gap-3 sm:flex-row">
        <label htmlFor="api-key-name" className="sr-only">
          {t("developer.nameLabel")}
        </label>
        <input
          id="api-key-name"
          value={name}
          maxLength={50}
          onChange={(event) => setName(event.target.value)}
          placeholder={t("developer.namePlaceholder")}
          className={inputClass}
          disabled={busy}
        />
        <button type="submit" disabled={busy} className={`${primaryButtonClass} whitespace-nowrap`}>
          {t("developer.create")}
        </button>
      </form>

      {newKey && (
        <div className="space-y-2 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800 ring-1 ring-emerald-200" role="status">
          <p className="font-semibold">{t("developer.copyNow")}</p>
          <code dir="ltr" className="block select-all break-all rounded-lg bg-white px-3 py-2 font-mono text-xs text-brand-900 ring-1 ring-emerald-200">
            {newKey}
          </code>
          <button type="button" onClick={copyKey} className={secondaryButtonClass}>
            {copied ? t("developer.copied") : t("developer.copy")}
          </button>
        </div>
      )}

      <Notice feedback={feedback} />

      {keys.length === 0 ? (
        <p className="text-sm text-slate-500">{t("developer.noKeys")}</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
          {keys.map((apiKey) => (
            <li key={apiKey.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
              <div className="min-w-0">
                <p className="font-semibold text-brand-900">
                  {apiKey.name}{" "}
                  <code dir="ltr" className="font-mono text-xs text-slate-500">
                    cnk_{apiKey.prefix}_…
                  </code>
                </p>
                <p className="text-xs text-slate-500">
                  {t("developer.created", { date: formatDate(apiKey.created_at, locale) ?? "" })}
                  {" · "}
                  {apiKey.last_used_at
                    ? t("developer.lastUsed", { date: formatDate(apiKey.last_used_at, locale) ?? "" })
                    : t("developer.neverUsed")}
                </p>
              </div>
              {apiKey.is_active ? (
                <button type="button" disabled={busy} onClick={() => revokeKey(apiKey)} className={secondaryButtonClass}>
                  {t("developer.revoke")}
                </button>
              ) : (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                  {t("developer.revokedBadge")}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      <details className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600 ring-1 ring-slate-200">
        <summary className="cursor-pointer font-semibold text-brand-900">{t("developer.docsTitle")}</summary>
        <div className="mt-3 space-y-3">
          <p>{t("developer.docsAuth")}</p>
          <p>{t("developer.docsLimit")}</p>
          <div className="overflow-x-auto">
            <table dir="ltr" className="w-full text-left text-xs">
              <tbody>
                {ENDPOINTS.map((endpoint) => (
                  <tr key={`${endpoint.method} ${endpoint.path}`} className="border-t border-slate-200">
                    <td className="py-1.5 pe-3 font-mono font-semibold text-brand-700">{endpoint.method}</td>
                    <td className="py-1.5 pe-3 font-mono">{endpoint.path}</td>
                    <td className="py-1.5" dir="auto">{t(endpoint.key)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <code dir="ltr" className="block break-all rounded-lg bg-white px-3 py-2 font-mono text-xs ring-1 ring-slate-200">
            {EXAMPLE}
          </code>
        </div>
      </details>
    </section>
  );
}
