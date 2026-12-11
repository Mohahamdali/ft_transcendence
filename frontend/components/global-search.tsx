"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { apiPost } from "@/lib/api";
import { Avatar } from "@/components/ui";
import { useCurrentUser } from "@/components/use-current-user";
import { useI18n } from "@/lib/i18n";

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

type Relationships = {
  friends: FriendshipRequest[];
  incoming: FriendshipRequest[];
  sent: FriendshipRequest[];
};

async function getJson<T>(
  path: string,
  signal: AbortSignal | undefined,
  errorLabel: string,
): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin",
    cache: "no-store",
    signal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(errorLabel);
  }
  return data as T;
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 5 5" strokeLinecap="round" />
    </svg>
  );
}

export default function GlobalSearch() {
  const router = useRouter();
  const searchRef = useRef<HTMLDivElement>(null);
  const { user } = useCurrentUser();
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchUser[]>([]);
  const [relationships, setRelationships] = useState<Relationships>({
    friends: [],
    incoming: [],
    sent: [],
  });
  const [relationshipsReady, setRelationshipsReady] = useState(false);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function handleOutsidePointerDown(event: PointerEvent) {
      if (!searchRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handleOutsidePointerDown);
    return () => document.removeEventListener("pointerdown", handleOutsidePointerDown);
  }, []);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    Promise.all([
      getJson<FriendshipRequest[]>("/api/friends/", controller.signal, t("search.relationshipError")),
      getJson<FriendshipRequest[]>("/api/friends/requests/", controller.signal, t("search.relationshipError")),
      getJson<FriendshipRequest[]>("/api/friends/sent-requests/", controller.signal, t("search.relationshipError")),
    ])
      .then(([friends, incoming, sent]) => {
        setRelationships({ friends, incoming, sent });
        setRelationshipsReady(true);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setRelationshipsReady(false);
          setError(cause instanceof Error ? cause.message : t("search.relationshipError"));
        }
      });
    return () => controller.abort();
  }, [user?.id, t]);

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
        t("search.loadError"),
      )
        .then(setResults)
        .catch((cause: unknown) => {
          if (!controller.signal.aborted) {
            setResults([]);
            setError(cause instanceof Error ? cause.message : t("search.failed"));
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
  }, [query, user?.id, t]);

  function relationshipLabel(personId: number) {
    if (!relationshipsReady) return t("search.viewProfile");
    if (
      relationships.friends.some(
        (row) =>
          row.status === "accepted" &&
          (row.sender === personId || row.receiver === personId),
      )
    ) {
      return t("search.friends");
    }
    if (
      relationships.incoming.some(
        (row) => row.sender === personId && row.status === "pending",
      )
    ) {
      return t("search.incomingRequest");
    }
    if (
      relationships.sent.some(
        (row) => row.receiver === personId && row.status === "pending",
      )
    ) {
      return t("search.requestSent");
    }
    return t("search.addFriend");
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = query.trim();
    if (!term) {
      setOpen(true);
      return;
    }
    setOpen(false);
    router.push(`/search?q=${encodeURIComponent(term)}`);
  }

  async function messageUser(person: SearchUser) {
    setError(null);
    try {
      const response = await apiPost<{ name?: string }>(
        "/api/chat/conversations/",
        { recipient_id: person.id },
      );
      if (!response.ok || !response.data?.name) {
        setError(t("search.startConversationError"));
        return;
      }
      setOpen(false);
      router.push(`/chat?room=${encodeURIComponent(response.data.name)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("search.startConversationError"));
    }
  }

  const showDropdown = open;

  return (
    <div ref={searchRef} className="relative order-3 w-full min-w-0 md:order-none md:w-auto md:max-w-md md:flex-1">
      <form onSubmit={submitSearch} role="search">
        <label htmlFor="global-user-search" className="sr-only">
          {t("search.label")}
        </label>
        <div className="flex items-center gap-2 rounded-full bg-slate-100 px-4 transition focus-within:bg-white focus-within:ring-2 focus-within:ring-brand-500/30">
          <span className="text-slate-500">
            <SearchIcon />
          </span>
          <input
            id="global-user-search"
            type="search"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
            }}
            placeholder={t("search.placeholder")}
            autoComplete="off"
            aria-expanded={showDropdown}
            aria-controls="global-search-results"
            className="h-11 min-w-0 flex-1 bg-transparent text-sm text-brand-900 placeholder:text-slate-500 focus:outline-none"
          />
        </div>
      </form>

      {showDropdown && (
        <div
          id="global-search-results"
          className="absolute inset-x-0 top-[calc(100%+0.6rem)] z-50 max-h-[min(70vh,32rem)] w-full overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl md:min-w-[26rem]"
        >
          {!query.trim() ? (
            <p className="px-3 py-4 text-sm text-slate-500">{t("search.peopleHint")}</p>
          ) : searching ? (
            <p className="px-3 py-4 text-sm text-slate-500">{t("search.searchingPeople")}</p>
          ) : error ? (
            <p role="alert" className="px-3 py-4 text-sm text-rose-600">{error}</p>
          ) : results.length === 0 ? (
            <p className="px-3 py-4 text-sm text-slate-500">{t("search.noPeople")}</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {results.map((person) => (
                <div key={person.id} className="flex items-center gap-3 px-2 py-3">
                  <Link
                    href={`/profile/${person.id}`}
                    onClick={() => setOpen(false)}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-xl"
                  >
                    <Avatar
                      name={person.display_name}
                      src={person.avatar}
                      className="h-11 w-11 shrink-0 text-sm"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-brand-900">
                        {person.display_name}
                      </span>
                      <span className="block truncate text-xs text-slate-500">
                        @{person.username}
                      </span>
                    </span>
                  </Link>
                  <Link
                    href={`/profile/${person.id}`}
                    onClick={() => setOpen(false)}
                    className="shrink-0 rounded-lg bg-brand-50 px-2.5 py-2 text-xs font-semibold text-brand-700 transition hover:bg-brand-100"
                  >
                    {relationshipLabel(person.id)}
                  </Link>
                  {person.can_message && (
                    <button
                      type="button"
                      onClick={() => void messageUser(person)}
                      className="shrink-0 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100"
                    >
                      {t("search.message")}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          {query.trim() && (
            <Link
              href={`/search?q=${encodeURIComponent(query.trim())}`}
              onClick={() => setOpen(false)}
              className="mt-1 block rounded-xl px-3 py-3 text-center text-sm font-semibold text-brand-700 transition hover:bg-brand-50"
            >
              {t("search.allResults")}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
