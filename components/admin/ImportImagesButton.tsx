'use client';

import { useRef, useState } from 'react';
import { linkProductImages } from '@/actions/admin/product.action';

function extractCodeFromFilename(filename: string): string {
  const nameWithoutExt = filename.replace(/\.[^.]+$/, '');
  const underscoreIndex = nameWithoutExt.indexOf('_');
  return underscoreIndex !== -1
    ? nameWithoutExt.slice(0, underscoreIndex)
    : nameWithoutExt;
}

interface UploadState {
  phase: 'idle' | 'uploading' | 'linking' | 'done' | 'error';
  current: number;
  total: number;
  message: string;
  ok: boolean;
}

const INITIAL_STATE: UploadState = {
  phase: 'idle',
  current: 0,
  total: 0,
  message: '',
  ok: true,
};

export default function ImportImagesButton() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<UploadState>(INITIAL_STATE);

  function handleClick() {
    if (state.phase === 'uploading' || state.phase === 'linking') return;
    setState(INITIAL_STATE);
    inputRef.current?.click();
  }

  async function handleFilesChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []).filter((f) =>
      f.type.startsWith('image/'),
    );
    if (!files.length) return;

    setState({ phase: 'uploading', current: 0, total: files.length, message: '', ok: true });

    const uploaded: { code: string; url: string }[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const code = extractCodeFromFilename(file.name);

      setState((prev) => ({ ...prev, current: i + 1 }));

      try {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('folder', 'products');

        const res = await fetch('/api/upload', { method: 'POST', body: formData });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          console.warn(`Не вдалося завантажити ${file.name}:`, err?.error);
          continue;
        }
        const data = await res.json();
        if (data.url) {
          uploaded.push({ code, url: data.url });
        }
      } catch (err) {
        console.warn(`Помилка при завантаженні ${file.name}:`, err);
      }
    }

    if (!uploaded.length) {
      setState({
        phase: 'done',
        current: files.length,
        total: files.length,
        message: 'Жодного файлу не вдалося завантажити',
        ok: false,
      });
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    setState((prev) => ({ ...prev, phase: 'linking' }));

    const result = await linkProductImages(uploaded);

    if (result && 'message' in result) {
      setState({
        phase: 'done',
        current: files.length,
        total: files.length,
        message: result.message,
        ok: result.status === 'SUCCESS',
      });
    }

    if (inputRef.current) inputRef.current.value = '';
  }

  const isLoading = state.phase === 'uploading' || state.phase === 'linking';

  return (
    <div className="flex flex-col items-end gap-1">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        // @ts-expect-error – webkitdirectory is non-standard but widely supported
        webkitdirectory=""
        className="hidden"
        onChange={handleFilesChange}
      />
      <button
        type="button"
        onClick={handleClick}
        disabled={isLoading}
        className="rounded-md border px-3 py-1.5 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
      >
        {state.phase === 'uploading'
          ? `Завантаження ${state.current}/${state.total}…`
          : state.phase === 'linking'
            ? "Прив'язка…"
            : 'Імпорт фото'}
      </button>
      {state.phase === 'done' && state.message && (
        <p
          className={`text-xs max-w-xs text-right ${state.ok ? 'text-green-600' : 'text-red-600'}`}
        >
          {state.message}
        </p>
      )}
    </div>
  );
}
