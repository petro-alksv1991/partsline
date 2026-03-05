'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getCount } from '@/lib/cart';

export default function CartBadge({ className = '' }: { className?: string }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const refresh = () => setCount(getCount());
    refresh();
    window.addEventListener('cart:changed', refresh as EventListener);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('cart:changed', refresh as EventListener);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  return (
    <Link href="/cart" className={`inline-flex items-center gap-2 border-2 border-black rounded-md px-3 py-1 ${className}`}>
      <span>Panier</span>
      <span className="min-w-6 text-center font-bold">{count}</span>
    </Link>
  );
}
