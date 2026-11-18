"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useFriends } from "@/components/friends/FriendsProvider";

export default function ProfilePage() {
  const params = useParams<{id:string}>();
  const { currentUser, getUser, friends, sentIds, rejectedIds, sendRequest, removeFriend, loading, error } = useFriends();
  const isMe = params.id === "me" || params.id === currentUser?.id;
  const person = isMe ? currentUser : getUser(params.id);
  const isFriend = friends.some((f) => f.id === person?.id);
  if (loading) return <main className="p-8 text-gray-600">Chargement du profil...</main>;
  if (!person) return <main className="p-8 text-gray-700">Profil introuvable. <Link className="text-blue-600 underline" href="/friends">Retour aux amis</Link></main>;
  return <main className="mx-auto max-w-5xl p-4 text-gray-900 sm:p-8">
    {error && <p className="mb-3 rounded bg-red-50 p-3 text-red-700">{error}</p>}
    <section className="rounded-xl bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center gap-5">
        <img src={person.avatar} alt={person.name} className="h-28 w-28 rounded-full border-4 border-white shadow"/>
        <div className="min-w-0 flex-1"><h1 className="text-2xl font-bold">{person.name}</h1><p className="mt-1 text-sm text-gray-500">{isMe ? "Votre profil" : isFriend ? "Vous êtes ami(e)s" : "Profil utilisateur"}</p></div>
        {!isMe && (isFriend
          ? <button onClick={() => void removeFriend(person.id)} className="rounded-lg bg-gray-200 px-4 py-2 text-sm font-semibold">Retirer des amis</button>
          : <button disabled={sentIds.includes(person.id)} onClick={() => void sendRequest(person.id)} className="rounded-lg bg-[#0866ff] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{sentIds.includes(person.id) ? "Demande envoyée" : rejectedIds.includes(person.id) ? "Demande refusée — renvoyer" : "Envoyer une demande"}</button>)}
      </div>
    </section>
    <section className="mt-5 rounded-xl bg-white p-6 shadow-sm"><h2 className="text-lg font-bold">À propos</h2><p className="mt-2 text-sm text-gray-600">Les informations supplémentaires du profil seront ajoutées avec le module Profile.</p></section>
    <Link href="/friends" className="mt-5 inline-block text-sm font-semibold text-blue-600">← Retour à la liste des amis</Link>
  </main>;
}
