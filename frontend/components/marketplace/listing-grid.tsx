"use client";

import Link from "next/link";
import { ImageIcon } from "@/components/icons";
import { useI18n } from "@/lib/i18n";
import { formatPrice, type Listing } from "./types";

export function ListingGrid({ listings }: { listings: Listing[] }) {
  const { t, locale } = useI18n();
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-4 md:grid-cols-3">
      {listings.map((listing, index) => (
        <li key={listing.id} className="rise min-w-0" style={{ animationDelay: `${Math.min(index, 9) * 35}ms` }}>
          <Link href={`/marketplace/${listing.id}`} className="group block">
            <div className="relative aspect-square overflow-hidden rounded-3xl bg-[var(--fill-strong)]">
              {listing.images[0] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={listing.images[0].url}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
                />
              ) : (
                <span className="grid h-full place-items-center text-slate-400">
                  <ImageIcon className="h-10 w-10" />
                </span>
              )}
              {listing.is_sold && (
                <span className="absolute start-3 top-3 rounded-full bg-brand-900/85 px-3 py-1 text-xs font-semibold text-white">
                  {t("market.sold")}
                </span>
              )}
            </div>
            <p className="mt-2.5 text-lg font-semibold tracking-tight">{formatPrice(listing, locale, t("market.free"))}</p>
            <h3 className="truncate text-[15px] text-slate-600">
              <bdi>{listing.title}</bdi>
            </h3>
            {listing.location && <p className="truncate text-sm text-slate-500">{listing.location}</p>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
