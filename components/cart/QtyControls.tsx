'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

export default function QtyControls({ productId, qty }: { productId: string; qty: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [localQty, setLocalQty] = useState(qty);

  const updateQty = async (next: number) => {
    setLocalQty(next);
    await fetch('/api/cart', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId, qty: next }),
    });
    startTransition(() => router.refresh());
  };

  const removeLine = async () => {
    await fetch('/api/cart', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId }),
    });
    startTransition(() => router.refresh());
  };

  return (
    <div className="inline-flex items-center gap-2">
      <button
        disabled={pending || localQty <= 1}
        onClick={() => updateQty(localQty - 1)}
        className="px-3 py-2 border rounded-lg disabled:opacity-50"
      >−</button>
      <input
        type="number"
        min={1}
        max={99}
        value={localQty}
        onChange={(e) => updateQty(Math.max(1, Math.min(99, parseInt(e.target.value || '1', 10))))}
        className="w-14 text-center border rounded-lg py-2"
      />
      <button
        disabled={pending || localQty >= 99}
        onClick={() => updateQty(localQty + 1)}
        className="px-3 py-2 border rounded-lg disabled:opacity-50"
      >+</button>
      <button
        onClick={removeLine}
        className="ml-3 text-sm text-red-600 hover:underline"
      >Supprimer</button>
    </div>
  );
}
