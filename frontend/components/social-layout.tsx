"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Avatar } from "@/components/ui";
import { useCurrentUser } from "@/components/use-current-user";
import Nav from "@/components/nav";

type OnlineContact = {
  id: number;
  username: string;
  display_name: string;
  avatar: string | null;
  is_online: boolean;
};

const sidebarLinks = [
  { href: "/", label: "Home" },
  { href: "/search", label: "Search" },
  { href: "/friends", label: "Friends" },
  { href: "/chat", label: "Messages" },
  { href: "/notification", label: "Notifications" },
  { href: "/profile/me", label: "Profile" },
  { href: "/settings/security", label: "Settings" },
];

function LeftSidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden lg:block">
      <nav aria-label="Sidebar" className="sticky top-24 space-y-1">
        {sidebarLinks.map(({ href, label }) => {
          const active =
            href === "/"
              ? pathname === "/"
              : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={label}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center rounded-xl px-4 py-3 text-sm font-semibold transition ${
                active
                  ? "bg-brand-100 text-brand-700"
                  : "text-slate-600 hover:bg-white hover:text-brand-700"
              }`}
            >
              {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

function OnlineContacts() {
  const { user } = useCurrentUser();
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
        if (!response.ok) throw new Error("Unable to load contacts.");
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
    const interval = window.setInterval(loadContacts, 30000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [user?.id]);

  return (
    <aside className="hidden xl:block">
      <section className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-bold text-brand-900">Online contacts</h2>
        {error ? (
          <p className="mt-3 text-sm text-rose-600">Unable to load contacts.</p>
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
                  <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white" />
                </span>
                <span className="min-w-0 truncate text-sm font-semibold text-slate-700">
                  {contact.display_name}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-500">No contacts are online right now.</p>
        )}
      </section>
    </aside>
  );
}

export default function SocialLayout({ children }: { children: React.ReactNode }) {
  const { user } = useCurrentUser();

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
        <span>Connecta · Connect · Share · Belong</span>
        <Link href="/privacy" className="transition hover:text-brand-600">
          Privacy
        </Link>
        <Link href="/terms" className="transition hover:text-brand-600">
          Terms of Service
        </Link>
      </footer>
    </div>
  );
}
