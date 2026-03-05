'use client';

import { useEffect, useState } from 'react';

export default function CartToast() {
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    const onAdded = (e: any) => {
      const t = e?.detail?.item?.title || 'Товар';
      setMsg(`Додано: ${t}`);
      const id = setTimeout(() => setMsg(null), 1600);
      return () => clearTimeout(id);
    };
    window.addEventListener('cart:added', onAdded as any);
    return () => window.removeEventListener('cart:added', onAdded as any);
  }, []);

  if (!msg) return null;

  return (
    <div className="fixed bottom-4 right-4 px-4 py-3 bg-black text-white rounded shadow-lg">
      {msg}
    </div>
  );
}
