
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Home, Users, UserRound, Search, Bell, Grid3X3, ChevronDown,
} from "lucide-react";

import { Logo } from "./logo";
import { Avatar } from "./ui";
import { useCurrentUser } from "./use-current-user";
import { fetchMyProfile, type Profile } from "@/lib/profile";
import { apiPost, notifyAuthChanged } from "@/lib/api";

// Logout
export function LogoutButton({ className = "" }: { className?: string }) {
  const router = useRouter();

  async function logout() {
    await apiPost("/api/users/logout/");
    notifyAuthChanged();
    router.push("/login");
  }

  return (
    <button onClick={() => void logout()} className={className}>
      Log out
    </button>
  );
}

// Navbar
export default function Nav() {
  const { user, loading } = useCurrentUser();
  const pathname = usePathname();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [menu, setMenu] = useState(false);
  const [query, setQuery] = useState("");

  // Get real avatar
  useEffect(() => {
    if (!user) {
      setProfile(null);
      return;
    }

    fetchMyProfile()
      .then(setProfile)
      .catch(() => setProfile(null));
  }, [user?.id]);

  // Search users
  async function search(e: React.FormEvent) {
    e.preventDefault();

    if (!query.trim()) return;

    const response = await fetch("/api/friends/users/", {
      credentials: "same-origin",
    });

    if (!response.ok) return;

    const users = await response.json();

    const found = users.find((u: { username: string }) =>
      u.username.toLowerCase() === query.trim().toLowerCase()
    );

    if (found) {
      window.location.href = `/profile/${found.id}`;
    }
  }

  const links = [
    { name: "Home", href: "/", icon: Home },
    { name: "Friends", href: "/friends", icon: Users },
    { name: "Profile", href: "/profile/me", icon: UserRound },
  ];

  return (
    <header className="sticky top-0 z-50 border-b bg-white shadow-sm">
      <div className="grid h-16 grid-cols-3 items-center px-4">

        {/* Left: Logo and Search */}
        <div className="flex items-center gap-4">
          <Logo />

          {user && (
            <form onSubmit={search} className="hidden items-center gap-2 rounded-full bg-slate-100 px-3 py-2 sm:flex">
              <Search size={18} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Connecta"
                className="w-32 bg-transparent text-sm outline-none lg:w-44"
              />
            </form>
          )}
        </div>

        {/* Center: Navigation */}
        {user && (
          <nav className="flex h-full justify-center gap-2">
            {links.map((item) => {
              const Icon = item.icon;
              const active = item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href.split("/")[1]
                    ? `/${item.href.split("/")[1]}`
                    : "/");

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.name}
                  className={`relative flex w-12 items-center justify-center sm:w-20 ${
                    active ? "text-blue-600" : "text-slate-500"
                  }`}
                >
                  <Icon size={24} />

                  {active && (
                    <span className="absolute bottom-0 h-1 w-full rounded bg-blue-600" />
                  )}
                </Link>
              );
            })}
          </nav>
        )}

        {/* Right: Actions and Account */}
        <div className="flex items-center justify-end gap-2">
          {!loading && user ? (
            <>
              <Link href="/friends" title="Applications"
                className="rounded-full bg-slate-100 p-2 hover:bg-slate-200">
                <Grid3X3 size={20} />
              </Link>

              <Link href="/friends#invitations" title="Notifications"
                className="rounded-full bg-slate-100 p-2 hover:bg-slate-200">
                <Bell size={20} />
              </Link>

              <Link href="/profile/me" title="My Profile">
                {profile?.avatar ? (
                  <img src={profile.avatar} alt={user.username}
                    className="h-10 w-10 rounded-full border object-cover" />
                ) : (
                  <Avatar name={user.username} className="h-10 w-10" />
                )}
              </Link>

              <div className="relative">
                <button onClick={() => setMenu(!menu)}
                  className="rounded-full bg-slate-100 p-2 hover:bg-slate-200">
                  <ChevronDown size={18} />
                </button>

                {menu && (
                  <div className="absolute right-0 top-12 w-44 rounded-xl border bg-white p-2 shadow-lg">
                    <Link href="/profile/me" className="block rounded-lg p-2 text-sm hover:bg-slate-100">
                      My Profile
                    </Link>

                    <Link href="/profile/edit" className="block rounded-lg p-2 text-sm hover:bg-slate-100">
                      Edit Profile
                    </Link>

                    <LogoutButton className="w-full rounded-lg p-2 text-left text-sm text-red-600 hover:bg-red-50" />
                  </div>
                )}
              </div>
            </>
          ) : !loading ? (
            <>
              <Link href="/login">Log in</Link>
              <Link href="/register" className="rounded-lg bg-blue-600 px-4 py-2 text-white">
                Sign up
              </Link>
            </>
          ) : null}
        </div>
      </div>
    </header>
  );
}
