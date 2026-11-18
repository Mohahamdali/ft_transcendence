import Link from "next/link";
import { Contact, UserRoundPlus, UsersRound } from "lucide-react";
export default function Sidebar() {
  return <aside className="fixed bottom-0 left-0 top-[60px] hidden w-[250px] border-r bg-white p-4 text-gray-800 lg:block">
    <h2 className="mb-4 text-xl font-bold">Ami(e)s</h2>
    <nav className="space-y-2 text-sm font-semibold">
      <Link className="flex items-center gap-3 rounded-lg bg-blue-50 p-3 text-blue-600" href="/friends"><UsersRound/> Accueil</Link>
      <Link className="flex items-center gap-3 rounded-lg p-3 hover:bg-gray-100" href="/friends#invitations"><UserRoundPlus/> Invitations</Link>
      <Link className="flex items-center gap-3 rounded-lg p-3 hover:bg-gray-100" href="/friends#suggestions"><Contact/> Suggestions</Link>
      <Link className="flex items-center gap-3 rounded-lg p-3 hover:bg-gray-100" href="/friends#all-friends"><UsersRound/> Tous les ami(e)s</Link>
    </nav>
  </aside>;
}
