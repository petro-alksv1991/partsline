// components/CartBadge.tsx
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getCount } from '@/lib/cart';

export default function CartBadge() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const refresh = () => setCount(getCount());
    refresh();
    const onChange = () => refresh();
    window.addEventListener('cart:changed', onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener('cart:changed', onChange);
      window.removeEventListener('storage', onChange);
    };
  }, []);

  return (
    <Link
      href="/cart"
      className="inline-flex items-center gap-2 px-3 py-1 font-semibold border rounded-md hover:bg-zinc-50"
      aria-label="Aller au panier"
    >
      <span>Panier</span>
      <span className="text-sm min-w-6 text-center rounded-full border px-2 py-0.5">
        {count}
      </span>
    </Link>
  );
}
