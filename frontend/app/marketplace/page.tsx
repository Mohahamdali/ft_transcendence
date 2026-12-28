"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PlusIcon, SearchIcon } from "@/components/icons";
import { ListingGrid } from "@/components/marketplace/listing-grid";
import { CATEGORIES, CONDITIONS, CURRENCIES, type Listing } from "@/components/marketplace/types";
import { EmptyNote, Notice, PageLoading, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { useCurrentUser } from "@/components/use-current-user";
import { useI18n } from "@/lib/i18n";
import { useApi } from "@/lib/use-api";

const EMPTY = { q: "", category: "", condition: "", currency: "", min_price: "", max_price: "", sort: "newest" };
const selectClass =
  "rounded-full border-0 bg-white px-4 py-2 text-sm font-medium text-brand-900 shadow-[var(--card-shadow)]";

export default function MarketplacePage() {
  const { t } = useI18n();
  const { user, loading: userLoading } = useCurrentUser();
  const [filters, setFilters] = useState(EMPTY);
  const [applied, setApplied] = useState(EMPTY);
  const [mine, setMine] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    // Waits for a pause in typing before asking the server.
    const timer = setTimeout(() => {
      setApplied(filters);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [filters]);

  const query = new URLSearchParams({ page: String(page) });
  Object.entries(applied).forEach(([name, value]) => value && query.set(name, value));
  if (mine && user) query.set("seller", String(user.id));
  const { data, loading, failed } = useApi<{ count: number; next: string | null; results: Listing[] }>(
    user ? `/api/marketplace/?${query}` : null,
  );

  if (userLoading) return <PageLoading label={t("common.loading")} />;
  if (!user) return <Notice feedback={{ type: "error", message: "settings.loginRequired" }} />;

  const change = (name: keyof typeof EMPTY) => (event: { target: { value: string } }) =>
    setFilters({ ...filters, [name]: event.target.value });

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight">{t("navigation.marketplace")}</h1>
        <div className="flex gap-2">
          <button
            type="button"
            aria-pressed={mine}
            onClick={() => {
              setMine(!mine);
              setPage(1);
            }}
            className={`${secondaryButtonClass} aria-pressed:border-brand-600 aria-pressed:text-brand-600`}
          >
            {t("market.mine")}
          </button>
          <Link href="/marketplace/new" className={`${primaryButtonClass} gap-1.5`}>
            <PlusIcon className="h-4 w-4" />
            {t("market.sell")}
          </Link>
        </div>
      </div>

      <label className="mb-3 flex items-center gap-2.5 rounded-2xl bg-white px-4 shadow-[var(--card-shadow)]">
        <SearchIcon className="h-5 w-5 text-slate-500" />
        <input
          type="search"
          value={filters.q}
          onChange={change("q")}
          maxLength={100}
          aria-label={t("market.search")}
          placeholder={t("market.search")}
          className="min-w-0 flex-1 bg-transparent py-3.5 text-[15px] focus:outline-none"
        />
      </label>

      <div className="-mx-3 mb-3 flex gap-2 overflow-x-auto px-3 py-1" role="group" aria-label={t("market.category")}>
        {["", ...CATEGORIES].map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={filters.category === value}
            onClick={() => setFilters({ ...filters, category: value })}
            className="shrink-0 rounded-full bg-white px-4 py-2 text-sm font-medium shadow-[var(--card-shadow)] transition aria-pressed:bg-brand-900 aria-pressed:text-white"
          >
            {t(value ? `market.category.${value}` : "market.all")}
          </button>
        ))}
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        <select value={filters.sort} onChange={change("sort")} aria-label={t("market.sort")} className={selectClass}>
          {["newest", "price_low", "price_high"].map((value) => (
            <option key={value} value={value}>
              {t(`market.sort.${value}`)}
            </option>
          ))}
        </select>
        <select value={filters.condition} onChange={change("condition")} aria-label={t("market.condition")} className={selectClass}>
          <option value="">{t("market.anyCondition")}</option>
          {CONDITIONS.map((value) => (
            <option key={value} value={value}>
              {t(`market.condition.${value}`)}
            </option>
          ))}
        </select>
        <select value={filters.currency} onChange={change("currency")} aria-label={t("market.currency")} className={selectClass}>
          <option value="">{t("market.anyCurrency")}</option>
          {CURRENCIES.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
        {(["min_price", "max_price"] as const).map((name) => (
          <input
            key={name}
            type="number"
            min="0"
            max="99999999"
            inputMode="decimal"
            value={filters[name]}
            onChange={change(name)}
            aria-label={t(`market.${name}`)}
            placeholder={t(`market.${name}`)}
            className={`${selectClass} w-32`}
          />
        ))}
      </div>

      {failed && <Notice feedback={{ type: "error", message: "settings.genericError" }} />}
      {!data && loading && <PageLoading label={t("common.loading")} />}
      {data?.results.length === 0 && <EmptyNote>{t(mine ? "market.emptyMine" : "market.empty")}</EmptyNote>}
      {data && <ListingGrid listings={data.results} />}
      {data && (page > 1 || data.next) && (
        <div className="mt-8 flex justify-center gap-3">
          <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)} className={secondaryButtonClass}>
            {t("common.previous")}
          </button>
          <button type="button" disabled={!data.next} onClick={() => setPage(page + 1)} className={secondaryButtonClass}>
            {t("common.next")}
          </button>
        </div>
      )}
    </div>
  );
}
