import type { CartItemRow } from "@/types/cart.type";

export const toEUR = (n: number) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 2,
  }).format(n);

export const deliveryPrice = Number(process.env.NEXT_PUBLIC_DELIVERY_PRICE || 0);

export const productHref = (it: CartItemRow) => {
  if (it?.slug) return `/product/${it.slug}`;
  const q = encodeURIComponent(it?.title || String(it?.id ?? ""));
  return `/search?q=${q}`;
};
