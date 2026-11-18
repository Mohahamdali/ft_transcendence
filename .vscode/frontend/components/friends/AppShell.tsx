"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FriendsProvider } from "./FriendsProvider";
import AppHeader from "./AppHeader";
import Sidebar from "./Sidebar";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const social = pathname.startsWith("/friends") || pathname.startsWith("/profile");
  return <FriendsProvider>
    {social ? <>
      <AppHeader/><Sidebar/>
      <div className="min-h-screen bg-[#f0f2f5] pt-[60px] lg:pl-[250px]">{children}</div>
    </> : <div className="mx-auto max-w-4xl p-6 text-slate-100">
      <header className="py-4 text-center text-xl font-bold">Mini Facebook</header>
      <main className="py-12">{children}</main>
      <footer className="flex flex-wrap justify-center gap-5 py-5 text-sm text-slate-400">
        <Link href="/privacy" className="hover:text-white">Confidentialité</Link>
        <Link href="/terms" className="hover:text-white">Conditions d’utilisation</Link>
      </footer>
    </div>}
  </FriendsProvider>;
}
