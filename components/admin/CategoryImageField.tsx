// components/admin/CategoryImageField.tsx
'use client';

import { useState } from 'react';
import ImageUploader from '@/components/admin/ImageUploader';

export default function CategoryImageField({
  initial,
  onUrlChange,
}: {
  initial?: string | null;
  onUrlChange?: (url: string) => void;
}) {
  const [url, setUrl] = useState<string>(initial ?? '');

  function handleChange(nextUrl: string | null) {
    const val = nextUrl ?? '';
    setUrl(val);
    onUrlChange?.(val);
  }

  return (
    <div className="space-y-2">
      <ImageUploader
        label="Зображення"
        value={url || null}
        onChange={handleChange}
      />
      <input type="hidden" name="image" value={url} />
    </div>
  );
}