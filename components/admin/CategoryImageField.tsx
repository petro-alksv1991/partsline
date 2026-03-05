// components/admin/CategoryImageField.tsx
'use client';

import { useState } from 'react';
import ImageUploader from '@/components/admin/ImageUploader';

export default function CategoryImageField({ initial }: { initial?: string | null }) {
  const [url, setUrl] = useState<string>(initial ?? '');

  return (
    <div className="space-y-2">
      <ImageUploader
        label="Зображення"
        value={url || null}
        onChange={(nextUrl: string | null) => setUrl(nextUrl ?? '')}
      />
      <input type="hidden" name="image" value={url} />
    </div>
  );
}