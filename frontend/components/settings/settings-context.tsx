"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useState, type ReactNode } from "react";
import { BellIcon, CodeIcon, EyeIcon, LockIcon, UserIcon } from "@/components/icons";
import { Notice, PageLoading, cardClass, primaryButtonClass } from "@/components/ui";
import { apiPatch } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { useI18n } from "@/lib/i18n";

export type Audience = "everyone" | "friends" | "nobody";
export type Preferences = {
  message_privacy: Audience;
  call_privacy: Audience;
  details_privacy: Audience;
  show_online: boolean;
  login_alerts: boolean;
  notify_messages: boolean;
  notify_posts: boolean;
  notify_comments: boolean;
  notify_reactions: boolean;
  notify_friends: boolean;
  notify_groups: boolean;
  account: {
    email: string;
    username: string;
    has_password: boolean;
    two_factor_enabled: boolean;
    recovery_codes_left: number;
    date_joined: string;
  };
};

const SettingsContext = createContext<{
  settings: Preferences;
  save: (change: Partial<Preferences>) => Promise<void>;
  reload: () => void;
} | null>(null);

export function useSettings() {
  const value = useContext(SettingsContext);
  if (!value) throw new Error("useSettings must be used inside SettingsShell");
  return value;
}

const SECTIONS = [
  { href: "/settings", key: "settings.nav.account", icon: UserIcon },
  { href: "/settings/security", key: "settings.nav.security", icon: LockIcon },
  { href: "/settings/privacy", key: "settings.nav.privacy", icon: EyeIcon },
  { href: "/settings/notifications", key: "settings.nav.notifications", icon: BellIcon },
  { href: "/settings/developer", key: "settings.nav.developer", icon: CodeIcon },
];

export function SettingsShell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const { data, setData, status, reload } = useApi<Preferences>("/api/users/settings/");
  const [saveFailed, setSaveFailed] = useState(false);

  async function save(change: Partial<Preferences>) {
    if (!data) return;
    setSaveFailed(false);
    setData({ ...data, ...change });
    const result = await apiPatch<Preferences>("/api/users/settings/", change).catch(() => null);
    if (result?.ok && result.data) {
      setData(result.data);
    } else {
      setSaveFailed(true);
      reload();
    }
  }

  if (!data) {
    if (status === null) return <PageLoading label={t("settings.loading")} />;
    const signedOut = status === 401 || status === 403;
    return (
      <div className="mx-auto w-full max-w-md space-y-4 px-4 text-center">
        <Notice feedback={{ type: "error", message: signedOut ? "settings.loginRequired" : "settings.connectionError" }} />
        {signedOut ? (
          <Link href="/login" className={primaryButtonClass}>
            {t("auth.login")}
          </Link>
        ) : (
          <button type="button" onClick={reload} className={primaryButtonClass}>
            {t("common.retry")}
          </button>
        )}
      </div>
    );
  }

  return (
    <SettingsContext.Provider value={{ settings: data, save, reload }}>
      <div className="mx-auto w-full max-w-4xl">
        <h1 className="mb-5 text-3xl font-bold tracking-tight text-brand-900">{t("settings.heading")}</h1>
        <div className="grid items-start gap-5 md:grid-cols-[13rem_minmax(0,1fr)]">
          <nav
            aria-label={t("settings.heading")}
            className="-mx-3 flex gap-1.5 overflow-x-auto px-3 pb-1 md:sticky md:top-24 md:mx-0 md:flex-col md:px-0"
          >
            {SECTIONS.map(({ href, key, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                    active ? "bg-white text-brand-600 shadow-[var(--card-shadow)]" : "text-slate-600 hover:bg-black/5"
                  }`}
                >
                  <Icon className="h-[1.125rem] w-[1.125rem]" />
                  {t(key)}
                </Link>
              );
            })}
          </nav>
          <div className="min-w-0 space-y-5">
            {saveFailed && <Notice feedback={{ type: "error", message: "settings.genericError" }} />}
            {children}
          </div>
        </div>
      </div>
    </SettingsContext.Provider>
  );
}

export function SettingsCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className={`${cardClass} p-5 sm:p-6`}>
      <h2 className="text-lg font-semibold text-brand-900">{title}</h2>
      {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Row({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-t border-[var(--hairline)] py-3.5 first:border-0 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-[15px] font-medium text-brand-900">
          {label}
        </label>
        {hint && (
          <p id={`${id}-hint`} className="mt-0.5 text-sm text-slate-500">
            {hint}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}

type Keys<T> = { [K in keyof Preferences]: Preferences[K] extends T ? K : never }[keyof Preferences];

export function ToggleRow({ name, label, hint }: { name: Keys<boolean>; label: string; hint?: string }) {
  const { settings, save } = useSettings();
  return (
    <Row id={name} label={label} hint={hint}>
      <input
        id={name}
        type="checkbox"
        role="switch"
        checked={settings[name]}
        aria-describedby={hint ? `${name}-hint` : undefined}
        onChange={(event) => void save({ [name]: event.target.checked })}
        className="relative h-[1.9rem] w-[3.1rem] shrink-0 cursor-pointer appearance-none rounded-full bg-[#d1d1d6] transition before:absolute before:start-0.5 before:top-0.5 before:h-[1.65rem] before:w-[1.65rem] before:rounded-full before:bg-white before:shadow before:transition-all checked:bg-[#30b94d] checked:before:start-[1.35rem]"
      />
    </Row>
  );
}

export function AudienceRow({ name, label, hint }: { name: Keys<Audience>; label: string; hint?: string }) {
  const { settings, save } = useSettings();
  const { t } = useI18n();
  return (
    <Row id={name} label={label} hint={hint}>
      <select
        id={name}
        value={settings[name]}
        aria-describedby={hint ? `${name}-hint` : undefined}
        onChange={(event) => void save({ [name]: event.target.value as Audience })}
        className="shrink-0 rounded-xl border-0 bg-[var(--fill)] px-3 py-2 text-sm font-medium text-brand-900"
      >
        {(["everyone", "friends", "nobody"] as const).map((value) => (
          <option key={value} value={value}>
            {t(`settings.audience.${value}`)}
          </option>
        ))}
      </select>
    </Row>
  );
}
