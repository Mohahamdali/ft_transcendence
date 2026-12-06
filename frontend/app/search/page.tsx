"use client";

import Link from "next/link";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Avatar, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { useCurrentUser } from "@/components/use-current-user";
import { apiPost } from "@/lib/api";

type SearchUser = {
  id: number;
  username: string;
  display_name: string;
  avatar: string | null;
  can_message: boolean;
};

type FriendshipRequest = {
  id: number;
  sender: number;
  receiver: number;
  status: "pending" | "accepted" | "rejected";
};

type RelationshipData = {
  friends: FriendshipRequest[];
  incoming: FriendshipRequest[];
  sent: FriendshipRequest[];
};

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin",
    cache: "no-store",
    signal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const detail =
      typeof data?.detail === "string" ? data.detail : "Unable to load search data.";
    throw new Error(detail);
  }
  return data as T;
}

function getErrorMessage(data: unknown, fallback: string) {
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    if (typeof record.detail === "string") return record.detail;
    if (typeof record.error === "string") return record.error;
  }
  return fallback;
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-72 items-center justify-center">
          <span className="h-8 w-8 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
        </div>
      }
    >
      <SearchContent />
    </Suspense>
  );
}

function SearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: userLoading } = useCurrentUser();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchUser[]>([]);
  const [relationships, setRelationships] = useState<RelationshipData>({
    friends: [],
    incoming: [],
    sent: [],
  });
  const [searching, setSearching] = useState(false);
  const [relationshipsLoading, setRelationshipsLoading] = useState(true);
  const [relationshipsReady, setRelationshipsReady] = useState(false);
  const [busyUserId, setBusyUserId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setQuery(searchParams.get("q") ?? "");
  }, [searchParams]);

  async function loadRelationships(signal?: AbortSignal) {
    const [friends, incoming, sent] = await Promise.all([
      getJson<FriendshipRequest[]>("/api/friends/", signal),
      getJson<FriendshipRequest[]>("/api/friends/requests/", signal),
      getJson<FriendshipRequest[]>("/api/friends/sent-requests/", signal),
    ]);
    setRelationships({ friends, incoming, sent });
    setRelationshipsReady(true);
  }

  useEffect(() => {
    if (userLoading) return;
    if (!user) {
      setRelationshipsLoading(false);
      setRelationshipsReady(false);
      return;
    }
    const controller = new AbortController();
    setRelationshipsLoading(true);
    setRelationshipsReady(false);
    loadRelationships(controller.signal)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setRelationshipsReady(false);
          setError(cause instanceof Error ? cause.message : "Unable to load friends.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setRelationshipsLoading(false);
      });
    return () => controller.abort();
  }, [user, userLoading]);

  useEffect(() => {
    const term = query.trim();
    if (!term || !user) {
      setResults([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearching(true);
      setError(null);
      getJson<SearchUser[]>(
        `/api/chat/users/search/?q=${encodeURIComponent(term)}`,
        controller.signal,
      )
        .then(setResults)
        .catch((cause: unknown) => {
          if (!controller.signal.aborted) {
            setResults([]);
            setError(cause instanceof Error ? cause.message : "Search failed.");
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, user]);

  async function refreshRelationships() {
    setRelationshipsReady(false);
    await loadRelationships();
  }

  async function actOnFriendship(
    person: SearchUser,
    action: "send" | "accept" | "reject",
    requestId?: number,
  ) {
    setBusyUserId(person.id);
    setActionError(null);
    try {
      const path =
        action === "send"
          ? "/api/friends/send-request/"
          : `/api/friends/${action}-request/${requestId}/`;
      const body = action === "send" ? { receiver_id: person.id } : {};
      const response = await apiPost(path, body);
      if (!response.ok) {
        setActionError(
          getErrorMessage(response.data, "Unable to update the friend request."),
        );
        await refreshRelationships();
        return;
      }
      await refreshRelationships();
    } catch (cause) {
      setActionError(
        cause instanceof Error ? cause.message : "Unable to update the friend request.",
      );
    } finally {
      setBusyUserId(null);
    }
  }

  async function startConversation(person: SearchUser) {
    setBusyUserId(person.id);
    setActionError(null);
    try {
      const response = await apiPost<{ name?: string }>(
        "/api/chat/conversations/",
        { recipient_id: person.id },
      );
      if (!response.ok || !response.data?.name) {
        setActionError(
          getErrorMessage(response.data, "Unable to start this conversation."),
        );
        return;
      }
      router.push(`/chat?room=${encodeURIComponent(response.data.name)}`);
    } catch (cause) {
      setActionError(
        cause instanceof Error ? cause.message : "Unable to start this conversation.",
      );
    } finally {
      setBusyUserId(null);
    }
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
  }

  const relationshipFor = (personId: number) => {
    const friendship = relationships.friends.find(
      (row) =>
        row.status === "accepted" &&
        (row.sender === personId || row.receiver === personId),
    );
    if (friendship) return { status: "friends" as const };

    const incoming = relationships.incoming.find(
      (row) => row.sender === personId && row.status === "pending",
    );
    if (incoming) return { status: "incoming" as const, requestId: incoming.id };

    const sent = relationships.sent.find(
      (row) => row.receiver === personId && row.status === "pending",
    );
    if (sent) return { status: "sent" as const };

    return { status: "none" as const };
  };

  if (userLoading || relationshipsLoading) {
    return (
      <div className="mx-auto flex min-h-72 w-full max-w-4xl items-center justify-center">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto w-full max-w-xl rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200">
        <h1 className="text-xl font-bold">Sign in to find people</h1>
        <Link href="/login" className={`${primaryButtonClass} mt-5`}>
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 px-4 py-5 sm:px-6 sm:py-8">
      <header className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-7">
        <p className="text-sm font-semibold text-brand-600">Connecta people</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-brand-900 sm:text-3xl">
          Find people
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Search by username or name to connect and start a conversation.
        </p>
        <form onSubmit={submitSearch} role="search" className="mt-5">
          <label htmlFor="people-search" className="sr-only">
            Search people
          </label>
          <input
            id="people-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name or username"
            className={inputClass}
          />
        </form>
      </header>

      {(error || actionError) && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">
          {actionError ?? error}
        </p>
      )}

      <section aria-live="polite" className="space-y-3">
        {!query.trim() ? (
          <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            Enter a name or username to search.
          </p>
        ) : searching ? (
          <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500 ring-1 ring-slate-200">
            Searching…
          </p>
        ) : results.length === 0 && !error ? (
          <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            No people found. Try another name or username.
          </p>
        ) : (
          results.map((person) => {
            const relationship = relationshipFor(person.id);
            const busy = busyUserId === person.id;
            return (
              <article
                key={person.id}
                className="flex flex-col gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:flex-row sm:items-center sm:px-5"
              >
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <Avatar
                    name={person.display_name}
                    src={person.avatar}
                    className="h-14 w-14 text-lg"
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-brand-900">
                      {person.display_name}
                    </span>
                    <span className="mt-0.5 block truncate text-sm text-slate-500">
                      @{person.username}
                    </span>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  {!relationshipsReady ? (
                    <span className="px-2 text-sm text-slate-500">
                      Friend status unavailable
                    </span>
                  ) : relationship.status === "friends" ? (
                    <span className="rounded-xl bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700">
                      Friends
                    </span>
                  ) : relationship.status === "sent" ? (
                    <button
                      type="button"
                      disabled
                      className={`${secondaryButtonClass} cursor-not-allowed`}
                    >
                      Request sent
                    </button>
                  ) : relationship.status === "incoming" ? (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void actOnFriendship(person, "accept", relationship.requestId)
                        }
                        className={primaryButtonClass}
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void actOnFriendship(person, "reject", relationship.requestId)
                        }
                        className={secondaryButtonClass}
                      >
                        Reject
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void actOnFriendship(person, "send")}
                      className={primaryButtonClass}
                    >
                      Add friend
                    </button>
                  )}
                  {person.can_message && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void startConversation(person)}
                      className={secondaryButtonClass}
                    >
                      Message
                    </button>
                  )}
                </div>
              </article>
            );
          })
        )}
      </section>
    </main>
  );
}
