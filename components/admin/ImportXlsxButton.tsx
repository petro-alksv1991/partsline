'use client';

import { useRef, useState, useTransition } from 'react';
import { importProductsFromXlsx } from '@/actions/admin/product.action';

export default function ImportXlsxButton() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleClick() {
    inputRef.current?.click();
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setMessage(null);
    const formData = new FormData();
    formData.append('file', file);

    startTransition(async () => {
      const result = await importProductsFromXlsx(formData);
      if (result && 'message' in result) {
        setMessage({ text: result.message, ok: result.status === 'SUCCESS' });
      }
      if (inputRef.current) inputRef.current.value = '';
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls"
        className="hidden"
        onChange={handleFileChange}
      />
      <button
        type="button"
        onClick={handleClick}
        disabled={isPending}
        className="rounded-md border px-3 py-1.5 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isPending ? 'Імпорт…' : 'Імпорт xlsx'}
      </button>
      {message && (
        <p className={`text-xs max-w-xs text-right ${message.ok ? 'text-green-600' : 'text-red-600'}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
