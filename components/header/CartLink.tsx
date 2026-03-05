"use client";

import Link from "next/link";
import { useCart } from "@/context/CartContext";

export default function CartLink() {
  const { items } = useCart();
  const count = (items ?? []).reduce((n, it: any) => n + (Number(it?.qty) || 1), 0);

  return (
    <Link
      href="/cart"
      className="relative inline-flex items-center gap-2 font-extrabold border-2 border-black px-3 py-1 rounded-md"
      aria-label="Aller au panier"
    >
      <span>Panier</span>
      <span
        className="min-w-[1.5rem] text-center rounded-full border border-black px-2 text-sm leading-5"
        aria-live="polite"
      >
        {count}
      </span>
    </Link>
  );
}
/**
 * DEPRECATED: CartLink is intentionally a no-op to prevent duplicate cart buttons.
 * Do not import this component. A single cart button is rendered in Header.
 */