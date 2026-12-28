"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  BellIcon,
  GamepadIcon,
  GroupIcon,
  HomeIcon,
  MessageCircleIcon,
  ReelsIcon,
  SearchIcon,
  SettingsIcon,
  StoreIcon,
  UserIcon,
  UsersIcon,
} from "@/components/icons";
import { CallProvider } from "@/components/calls/call-provider";
import { GameSocket } from "@/components/games/game-socket";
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
  { href: "/", key: "navigation.home", icon: HomeIcon },
  { href: "/reels", key: "navigation.reels", icon: ReelsIcon },
  { href: "/search", key: "navigation.search", icon: SearchIcon },
  { href: "/friends", key: "navigation.friends", icon: UsersIcon },
  { href: "/chat", key: "navigation.messages", icon: MessageCircleIcon },
  { href: "/groups", key: "navigation.groups", icon: GroupIcon },
  { href: "/games", key: "navigation.games", icon: GamepadIcon },
  { href: "/marketplace", key: "navigation.marketplace", icon: StoreIcon },
  { href: "/notification", key: "navigation.notifications", icon: BellIcon },
  { href: "/profile/me", key: "navigation.profile", icon: UserIcon },
  { href: "/settings", key: "navigation.settings", icon: SettingsIcon },
];
const tabBarLinks = ["/", "/friends", "/chat", "/marketplace", "/profile/me"].flatMap((href) =>
  sidebarLinks.filter((link) => link.href === href),
);

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function TabBar() {
  const pathname = usePathname();
  const { t } = useI18n();
  const [unread, setUnread] = useState(false);

  useEffect(() => {
    const update = (event: Event) => setUnread((event as CustomEvent<boolean>).detail);
    window.addEventListener("messages-unread", update);
    return () => window.removeEventListener("messages-unread", update);
  }, []);

  return (
    <nav
      aria-label={t("navigation.main")}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-white/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150 lg:hidden"
    >
      <div className="mx-auto grid max-w-xl grid-cols-5">
        {tabBarLinks.map(({ href, key, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={key}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex min-w-0 flex-col items-center gap-0.5 px-1 py-2 text-[10px] font-medium ${
                active ? "text-brand-600" : "text-slate-500"
              }`}
            >
              <span className="relative">
                <Icon className="h-6 w-6" />
                {href === "/chat" && unread && (
                  <span className="absolute -end-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white" />
                )}
              </span>
              <span className="max-w-full truncate">{t(key)}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function LeftSidebar() {
  const pathname = usePathname();
  const { t } = useI18n();

  return (
    <aside className="hidden lg:block">
      <nav aria-label={t("navigation.sidebar")} className="sticky top-24 space-y-1">
        {sidebarLinks.map(({ href, key, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={key}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[15px] font-medium transition ${
                active
                  ? "bg-brand-600 text-white"
                  : "text-brand-900 hover:bg-black/5"
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" />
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
      <section className="sticky top-24 rounded-2xl bg-white p-4 shadow-[var(--card-shadow)]">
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
    <CallProvider>
    <div className={`flex min-h-screen w-full flex-col ${user ? "pb-16 lg:pb-0" : ""}`}>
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
      <footer className="flex flex-wrap items-center justify-center gap-6 border-t border-black/5 py-5 text-sm text-slate-500">
        <span>Connecta · {t("footer.tagline")}</span>
        <Link href="/privacy" className="transition hover:text-brand-600">
          {t("footer.privacy")}
        </Link>
        <Link href="/terms" className="transition hover:text-brand-600">
          {t("footer.terms")}
        </Link>
      </footer>
      {user && <TabBar />}
      {user && <GameSocket key={user.id} />}
    </div>
    </CallProvider>
  );
}
