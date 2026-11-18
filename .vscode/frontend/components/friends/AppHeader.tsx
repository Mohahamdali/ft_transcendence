"use client";
import Link from "next/link";
import { Bell, Home, MessageCircle, Search, Users } from "lucide-react";
import { useFriends } from "./FriendsProvider";

export default function AppHeader() {
  const { currentUser } = useFriends();
  return <header className="fixed inset-x-0 top-0 z-50 flex h-[60px] items-center justify-between border-b bg-white px-4 shadow-sm text-gray-800">
    <div className="flex items-center gap-3">
      <Link href="/friends" className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0866ff] text-2xl font-bold text-white">f</Link>
      <div className="hidden items-center gap-2 rounded-full bg-gray-100 px-3 py-2 sm:flex"><Search size={17}/><input className="w-52 bg-transparent text-sm outline-none" placeholder="Rechercher"/></div>
    </div>
    <nav className="absolute left-1/2 hidden -translate-x-1/2 gap-8 md:flex">
      <Link href="/friends" className="text-[#0866ff]"><Home size={24}/></Link>
      <Link href="/friends" className="text-[#0866ff]"><Users size={24}/></Link>
    </nav>
    <div className="flex items-center gap-3">
      <span className="rounded-full bg-gray-100 p-2"><MessageCircle size={19}/></span><span className="rounded-full bg-gray-100 p-2"><Bell size={19}/></span>
      <Link href={`/profile/${currentUser?.id ?? "me"}`} className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-gray-200">
        {currentUser?.avatar ? <img src={currentUser.avatar} alt="Profil" className="h-full w-full"/> : "?"}
      </Link>
    </div>
  </header>;
}
