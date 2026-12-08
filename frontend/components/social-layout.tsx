"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Avatar } from "@/components/ui";
import { useCurrentUser } from "@/components/use-current-user";
import Nav from "@/components/nav";
import { useI18n } from "@/lib/i18n";

type OnlineContact = {
  id: number;
  username: string;
  display_name: string;
  avatar: string | null;
  is_online: boolean;
};

const sidebarLinks = [
  { href: "/", key: "navigation.home" },
  { href: "/search", key: "navigation.search" },
  { href: "/friends", key: "navigation.friends" },
  { href: "/chat", key: "navigation.messages" },
  { href: "/notification", key: "navigation.notifications" },
  { href: "/profile/me", key: "navigation.profile" },
  { href: "/settings/security", key: "navigation.settings" },
];

function LeftSidebar() {
  const pathname = usePathname();
  const { t } = useI18n();

  return (
    <aside className="hidden lg:block">
      <nav aria-label={t("navigation.sidebar")} className="sticky top-24 space-y-1">
        {sidebarLinks.map(({ href, key }) => {
          const active =
            href === "/"
              ? pathname === "/"
              : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={key}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center rounded-xl px-4 py-3 text-sm font-semibold transition ${
                active
                  ? "bg-brand-100 text-brand-700"
                  : "text-slate-600 hover:bg-white hover:text-brand-700"
              }`}
            >
              {t(key)}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

function OnlineContacts() {
  const { user } = useCurrentUser();
  const { t } = useI18n();
  const [contacts, setContacts] = useState<OnlineContact[]>([]);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!user) {
      setContacts([]);
      return;
    }

    let active = true;
    const loadContacts = async () => {
      try {
        const response = await fetch("/api/chat/contacts/", {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!response.ok) throw new Error(t("navigation.loadContactsError"));
        const data: OnlineContact[] = await response.json();
        if (active) {
          setContacts(data.filter((contact) => contact.is_online));
          setError(false);
        }
      } catch {
        if (active) setError(true);
      }
    };

    void loadContacts();
    const interval = window.setInterval(loadContacts, 15000);
    window.addEventListener("user-status-changed", loadContacts);
    window.addEventListener("friends-changed", loadContacts);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("user-status-changed", loadContacts);
      window.removeEventListener("friends-changed", loadContacts);
    };
  }, [user?.id, t]);

  return (
    <aside className="hidden xl:block">
      <section className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-bold text-brand-900">{t("navigation.onlineContacts")}</h2>
        {error ? (
          <p className="mt-3 text-sm text-rose-600">{t("navigation.loadContactsError")}</p>
        ) : contacts.length ? (
          <div className="mt-3 space-y-2">
            {contacts.map((contact) => (
              <Link
                key={contact.id}
                href={`/profile/${contact.id}`}
                className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-slate-50"
              >
                <span className="relative">
                  <Avatar
                    name={contact.display_name}
                    src={contact.avatar}
                    className="h-10 w-10 text-sm"
                  />
                  <span className="absolute bottom-0 end-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white" />
                </span>
                <span className="min-w-0 truncate text-sm font-semibold text-slate-700">
                  {contact.display_name}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-500">{t("navigation.noOnlineContacts")}</p>
        )}
      </section>
    </aside>
  );
}

export default function SocialLayout({ children }: { children: React.ReactNode }) {
  const { user } = useCurrentUser();
  const { t } = useI18n();

  return (
    <div className="flex min-h-screen w-full flex-col">
      <Nav />
      <div
        className={`mx-auto grid w-full flex-1 grid-cols-1 gap-4 px-3 sm:px-6 lg:gap-6 lg:px-8 ${
          user ? "lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)_18rem]" : ""
        }`}
      >
        {user && <LeftSidebar />}
        <div className="min-w-0 py-4 sm:py-6">{children}</div>
        {user && <OnlineContacts />}
      </div>
      <footer className="flex flex-wrap items-center justify-center gap-6 border-t border-slate-200 bg-white py-5 text-sm text-slate-500">
        <span>Connecta · {t("footer.tagline")}</span>
        <Link href="/privacy" className="transition hover:text-brand-600">
          {t("footer.privacy")}
        </Link>
        <Link href="/terms" className="transition hover:text-brand-600">
          {t("footer.terms")}
        </Link>
      </footer>
    </div>
  );
}
