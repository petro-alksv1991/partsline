'use client';

import { useState } from 'react';
import { XCircleIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { FieldError } from '@/components/ui/field';

export default function ProductImageField({
  urls,
  setUrls,
}: {
  urls: string[];
  setUrls: (urls: string[]) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setErr(null);
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/products/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || 'Помилка завантаження');
      setUrls([...urls, data.url]);
    } catch (e: any) {
      setErr(e?.message || 'Не вдалося завантажити файл');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  }

  async function remove(path: string) {
    setErr(null);
    try {
      const res = await fetch('/api/products/upload', {
        method: 'DELETE',
        body: JSON.stringify({ path }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || 'Помилка видалення');
      setUrls(urls.filter((item) => item !== path));
    } catch (e: any) {
      setErr(e?.message || 'Не вдалося видалити файл');
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-row flex-wrap gap-2">
        {urls.map((item, index) => (
          <div key={index} className="relative">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute -right-2 -top-2 rounded-full bg-background shadow-sm"
              onClick={() => remove(item)}
            >
              <XCircleIcon />
            </Button>
            <img
              src={item}
              alt="preview"
              className="size-20 rounded object-cover border"
            />
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-1.5">
        <input
          type="file"
          accept="image/*"
          disabled={loading}
          onChange={handleFile}
          className="block w-full text-sm file:mr-3 file:rounded file:border file:px-3 file:py-1.5 file:bg-white hover:file:bg-gray-50"
        />
        {loading && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner />
            Завантаження…
          </div>
        )}
        {err && <FieldError>{err}</FieldError>}
      </div>
    </div>
  );
}
