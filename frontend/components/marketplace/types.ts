export type Listing = {
  id: number;
  title: string;
  description: string;
  price: string;
  currency: string;
  category: string;
  condition: string;
  location: string;
  is_sold: boolean;
  created_at: string;
  images: { id: number; url: string }[];
  seller: { id: number; username: string; avatar: string | null };
};

export const CATEGORIES = ["electronics", "vehicles", "home", "clothing", "sports", "books", "services", "other"];
export const CONDITIONS = ["new", "good", "used"];
export const CURRENCIES = ["EUR", "MAD", "USD"];

export function formatPrice(listing: Pick<Listing, "price" | "currency">, locale: string, freeLabel: string) {
  const amount = Number(listing.price);
  if (amount === 0) return freeLabel;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: listing.currency,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}
