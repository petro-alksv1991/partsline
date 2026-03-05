'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function ImportCategoriesButton() {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function run() {
    setLoading(true);
    try {
      const res = await fetch('/admin/categories/import', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Помилка імпорту');
      alert(`Імпорт завершено. Створено/оновлено: ${data.count} категорій`);
      router.refresh();
    } catch (e: any) {
      alert(e?.message || 'Помилка імпорту');
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={run}
      disabled={loading}
      className="rounded-md border px-3 py-1.5 hover:bg-gray-50 disabled:opacity-50"
    >
      {loading ? 'Імпорт…' : 'Імпортувати зі статичного масиву'}
    </button>
  );
}