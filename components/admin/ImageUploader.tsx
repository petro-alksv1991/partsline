'use client';
import { useState } from 'react';
import type React from 'react';

type Props = {
  label?: string;
  value?: string | null;
  onChange: (url: string | null) => void;
  accept?: string; // за замовч. "image/*"
  folder?: string;
};

async function deleteImageFromServer(url: string) {
  const res = await fetch('/api/upload', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: url }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Не вдалося видалити файл');
}

export default function ImageUploader({ label = 'Зображення', value, onChange, accept = 'image/*', folder }: Props) {
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handleRemove() {
    if (!value) return;
    setErr(null);
    setDeleting(true);
    try {
      await deleteImageFromServer(value);
      onChange(null);
    } catch (e: any) {
      setErr(e?.message || 'Не вдалося видалити файл');
    } finally {
      setDeleting(false);
    }
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setErr(null);
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('file', f);
      if (folder) fd.append('folder', folder);
      const res = await fetch('/api/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Помилка завантаження');
      onChange(data.url as string);
    } catch (e: any) {
      setErr(e?.message || 'Не вдалося завантажити файл');
    } finally {
      setLoading(false);
      e.target.value = ''; // скинути інпут
    }
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium">{label}</label>

      {value ? (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt="preview" className="h-20 w-20 rounded object-cover border" />
          <button
            type="button"
            className="rounded border px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50"
            onClick={handleRemove}
            disabled={deleting}
          >
            {deleting ? 'Видалення…' : 'Видалити'}
          </button>
        </div>
      ) : (
        <input
          type="file"
          accept={accept}
          disabled={loading}
          onChange={handleFile}
          className="block w-full text-sm file:mr-3 file:rounded file:border file:px-3 file:py-1.5 file:bg-white hover:file:bg-gray-50"
        />
      )}

      {loading && <div className="text-sm text-gray-500">Завантаження…</div>}
      {err && <div className="text-sm text-red-600">{err}</div>}
    </div>
  );
}