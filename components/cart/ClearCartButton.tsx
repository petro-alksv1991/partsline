'use client';
import { useTransition } from 'react';
import { useRouter } from 'next/navigation';

export default function ClearCartButton() {
  const [pending, start] = useTransition();
  const router = useRouter();

  const onClear = async () => {
    await fetch('/api/cart', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) });
    window.dispatchEvent(new CustomEvent('cart:changed'));
    start(() => router.refresh());
  };

  return (
    <button
      onClick={onClear}
      disabled={pending}
      className="mt-2 w-full rounded-xl border py-2 text-sm hover:bg-gray-50 disabled:opacity-60"
    >
      Vider le panier
    </button>
  );
}
