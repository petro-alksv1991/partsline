'use client';

import { useState } from 'react';

export default function BootstrapCategoriesButton() {
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function handleClick() {
    if (loading) return;
    setLoading(true);
    try {
      const res = await fetch('/api/admin/categories/bootstrap', { method: 'POST' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || 'Помилка імпорту');
      }
      setDone(true);
      window.location.reload();
    } catch (e: any) {
      alert(e?.message || 'Помилка імпорту категорій');
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={handleClick}
      disabled={loading}
      className="rounded-md border px-3 py-1.5 hover:bg-gray-50 disabled:opacity-50"
    >
      {loading ? 'Імпорт…' : done ? 'Імпортовано' : 'Імпортувати демо-категорії'}
    </button>
  );
}