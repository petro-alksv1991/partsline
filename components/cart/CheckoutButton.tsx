'use client';

import { useState } from 'react';
import { useCart } from '@/context/CartContext';

export default function CheckoutButton() {
  // у твоєму контексті метод називається clear — даємо йому псевдонім clearCart
  const { items, clear: clearCart } = useCart();
  const [loading, setLoading] = useState(false);

  async function handleCheckout() {
    if (!items.length || loading) return;
    setLoading(true);

    try {
      // 1) створюємо замовлення
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: items.map((it) => ({
            id: it.id,
            productId: it.id ?? null,
            title: it.title,
            price: Number(it.price),
            qty: it.qty || 1,
            image: it.image ?? null,
          })),
          customer: { name: 'Client' },
        }),
      });

      if (!res.ok) throw new Error('fail');
      const data = await res.json();
      const orderId = data?.id ?? data?.orderId;

      // 2) чистимо кошик і синхронізуємо cookie/бейджик
      await fetch('/api/cart', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });

      clearCart(); // чистимо state контексту
      window.dispatchEvent(new CustomEvent('cart:changed')); // миттєво оновлює бейдж «Кошик»

      alert(`Commande #${orderId ?? '—'} créée. Merci!`);
    } catch (e) {
      alert('Impossible de créer la commande, veuillez réessayer.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={handleCheckout}
      disabled={!items.length || loading}
      className="w-full rounded-md bg-black px-4 py-3 text-white disabled:opacity-50"
    >
      {loading ? 'Traitement…' : 'Commander'}
    </button>
  );
}