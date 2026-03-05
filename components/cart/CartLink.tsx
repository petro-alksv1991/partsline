'use client';

import Link from 'next/link';
import { useCart } from '@/context/CartContext';

export default function CartLink() {
  const { count } = useCart();

  return (
    <Link
      href="/cart"
      aria-label="Aller au panier"
      className="inline-flex items-center gap-2 font-semibold border-2 border-black rounded-md px-3 py-2"
    >
      <span>Panier</span>
      <span
        className="inline-flex min-w-6 h-6 items-center justify-center rounded-full text-xs px-1 border border-black"
        aria-live="polite"
        aria-atomic="true"
      >
        {count}
      </span>
    </Link>
  );
}