//SEARCH
"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  cardClass,
  inputClass,
  secondaryButtonClass,
} from "@/components/ui";
import { useCurrentUser } from "@/components/use-current-user";

type UserResult = {
  id: number;
  username: string;
  is_online: boolean;
};

type PostResult = {
  id: number;
  content: string;
  created_at: string;
  author: { id: number; username: string };
};

type Page<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};

type SearchResponse = {
  query: string;
  users: Page<UserResult>;
  posts: Page<PostResult>;
};

const emptyPage = <T,>(): Page<T> => ({
  count: 0,
  next: null,
  previous: null,
  results: [],
});

export default function SearchPage() {
  const { user, loading: accountLoading } = useCurrentUser();
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [searchType, setSearchType] = useState<"all" | "users" | "posts">("all");
  const [sort, setSort] = useState("relevance");
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [author, setAuthor] = useState("");
  const [page, setPage] = useState(1);
  const [retryIndex, setRetryIndex] = useState(0);
  const [results, setResults] = useState<SearchResponse>({
    query: "",
    users: emptyPage<UserResult>(),
    posts: emptyPage<PostResult>(),
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(queryInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [queryInput]);

  useEffect(() => {
    if (!user || !query) {
      setResults({
        query: "",
        users: emptyPage<UserResult>(),
        posts: emptyPage<PostResult>(),
      });
      setLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    const parameters = new URLSearchParams({
      q: query,
      type: searchType,
      sort,
      page: String(page),
      page_size: "10",
    });
    if (onlineOnly && searchType !== "posts") {
      parameters.set("online", "true");
    }
    if (author.trim() && searchType !== "users") {
      parameters.set("author", author.trim());
    }

    setLoading(true);
    setError(null);
    void fetch(`/api/search/?${parameters.toString()}`, {
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Search request failed.");
        const data = await response.json() as SearchResponse;
        setResults(data);
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setError("Search could not be completed. Please try again.");
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [author, onlineOnly, page, query, retryIndex, searchType, sort, user]);

  const showUsers = searchType !== "posts";
  const showPosts = searchType !== "users";
  const canGoBack = page > 1;
  const canGoForward =
    (showUsers && Boolean(results.users.next)) ||
    (showPosts && Boolean(results.posts.next));

  if (accountLoading) {
    return (
      <p role="status" className="mx-auto p-8 text-sm text-slate-500">
        Loading your account…
      </p>
    );
  }
  if (!user) {
    return (
      <p className="mx-auto max-w-xl rounded-2xl bg-white p-8 text-center text-brand-900">
        Sign in to search users and posts.
      </p>
    );
  }

  return (
    <section className="mx-auto w-full max-w-5xl space-y-6">
      <header>
        <h1 className="text-3xl font-bold text-brand-900">Search Connecta</h1>
        <p className="mt-2 text-sm text-slate-600">
          Find people and posts by username, name, or post text.
        </p>
      </header>

      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(queryInput.trim());
          setPage(1);
        }}
        className={`${cardClass} grid gap-4 p-5 sm:grid-cols-2`}
      >
        <label className="sm:col-span-2">
          <span className="mb-1 block text-sm font-semibold text-brand-900">
            Search terms
          </span>
          <input
            type="search"
            value={queryInput}
            onChange={(event) => setQueryInput(event.target.value)}
            maxLength={100}
            placeholder="Try a username or phrase"
            className={inputClass}
          />
        </label>
        <label>
          <span className="mb-1 block text-sm font-semibold text-brand-900">
            Search in
          </span>
          <select
            value={searchType}
            onChange={(event) => {
              const nextType = event.target.value as "all" | "users" | "posts";
              setSearchType(nextType);
              if (nextType === "users" && (sort === "newest" || sort === "oldest")) {
                setSort("relevance");
              }
              setPage(1);
            }}
            className={inputClass}
          >
            <option value="all">People and posts</option>
            <option value="users">People</option>
            <option value="posts">Posts</option>
          </select>
        </label>
        <label>
          <span className="mb-1 block text-sm font-semibold text-brand-900">
            Sort
          </span>
          <select
            value={sort}
            onChange={(event) => {
              setSort(event.target.value);
              setPage(1);
            }}
            className={inputClass}
          >
            <option value="relevance">Most relevant</option>
            <option value="newest" disabled={searchType === "users"}>Newest posts</option>
            <option value="oldest" disabled={searchType === "users"}>Oldest posts</option>
            <option value="username">Username / author</option>
          </select>
        </label>
        {searchType !== "posts" && (
          <label className="flex items-center gap-2 text-sm text-brand-900">
            <input
              type="checkbox"
              checked={onlineOnly}
              onChange={(event) => setOnlineOnly(event.target.checked)}
              className="h-4 w-4 accent-brand-600"
            />
            Online users only
          </label>
        )}
        {searchType !== "users" && (
          <label>
            <span className="mb-1 block text-sm font-semibold text-brand-900">
              Post author
            </span>
            <input
              type="search"
              value={author}
              onChange={(event) => {
                setAuthor(event.target.value);
                setPage(1);
              }}
              maxLength={150}
              placeholder="Exact username"
              className={inputClass}
            />
          </label>
        )}
        <div className="flex items-center justify-between gap-3 sm:col-span-2">
          <p className="text-xs text-slate-500">Results update as you type.</p>
          <button type="submit" className={secondaryButtonClass}>
            Search
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
          <button
            type="button"
            onClick={() => setRetryIndex((current) => current + 1)}
            className="ml-2 font-semibold underline"
          >
            Retry
          </button>
        </p>
      )}
      {!query ? (
        <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
          Enter a word or phrase to see matching people and posts.
        </p>
      ) : loading ? (
        <p role="status" className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500">
          Searching…
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {showUsers && (
            <section className={`${cardClass} p-5`} aria-labelledby="people-results">
              <h2 id="people-results" className="mb-4 text-xl font-bold text-brand-900">
                People ({results.users.count})
              </h2>
              {results.users.results.length ? (
                <ul className="space-y-2">
                  {results.users.results.map((person) => (
                    <li key={person.id}>
                      <Link
                        href={`/profile/${person.id}`}
                        className="flex items-center justify-between rounded-xl p-3 hover:bg-brand-50"
                      >
                        <span className="font-semibold text-brand-800">
                          {person.username}
                        </span>
                        <span className="text-xs text-slate-500">
                          {person.is_online ? "Online" : "Offline"}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">No matching people.</p>
              )}
            </section>
          )}
          {showPosts && (
            <section className={`${cardClass} p-5`} aria-labelledby="post-results">
              <h2 id="post-results" className="mb-4 text-xl font-bold text-brand-900">
                Posts ({results.posts.count})
              </h2>
              {results.posts.results.length ? (
                <ul className="space-y-3">
                  {results.posts.results.map((post) => (
                    <li key={post.id} className="rounded-xl bg-brand-50/70 p-4">
                      <p className="whitespace-pre-wrap break-words text-sm text-brand-900">
                        {post.content}
                      </p>
                      <p className="mt-3 text-xs text-slate-500">
                        By{" "}
                        <Link
                          href={`/profile/${post.author.id}`}
                          className="font-semibold text-brand-700 hover:underline"
                        >
                          {post.author.username}
                        </Link>{" "}
                        · {new Date(post.created_at).toLocaleDateString()}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">No matching posts.</p>
              )}
            </section>
          )}
        </div>
      )}

      {query && !loading && (canGoBack || canGoForward) && (
        <nav aria-label="Search result pages" className="flex justify-center gap-3">
          <button
            type="button"
            disabled={!canGoBack}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            className={`${secondaryButtonClass} disabled:opacity-50`}
          >
            Previous
          </button>
          <span className="self-center text-sm text-slate-600">Page {page}</span>
          <button
            type="button"
            disabled={!canGoForward}
            onClick={() => setPage((current) => current + 1)}
            className={`${secondaryButtonClass} disabled:opacity-50`}
          >
            Next
          </button>
        </nav>
      )}
    </section>
  );
}
