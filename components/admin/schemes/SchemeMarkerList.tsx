'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { EditorMarker } from './types';

type Props = {
  markers: EditorMarker[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
  onChangeCode: (key: string, code: string) => void;
  onRemove: (key: string) => void;
};

export function SchemeMarkerList({
  markers,
  selectedKey,
  onSelect,
  onChangeCode,
  onRemove,
}: Props) {
  if (markers.length === 0) {
    return (
      <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
        Маркерів ще немає.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {markers.map((m, index) => {
        const selected = m.key === selectedKey;
        const code = m.crossCode.trim();
        const empty = code === '';
        return (
          <li
            key={m.key}
            onClick={() => onSelect(m.key)}
            className={cn(
              'cursor-pointer rounded-md border bg-white p-2',
              selected && 'border-blue-500 ring-1 ring-blue-500',
            )}
          >
            <div className="flex items-start gap-2">
              <span
                className={cn(
                  'flex size-6 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold',
                  empty
                    ? 'border-dashed border-gray-500 text-gray-600'
                    : 'border-red-600 bg-red-600 text-white',
                )}
              >
                {index + 1}
              </span>
              {selected ? (
                <Input
                  value={m.crossCode}
                  maxLength={200}
                  placeholder="Крос-код, напр. WK 6044"
                  aria-label={`Крос-код маркера ${index + 1}`}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.preventDefault();
                  }}
                  onChange={(e) => onChangeCode(m.key, e.target.value)}
                />
              ) : empty ? (
                <span className="text-sm text-amber-600">без коду</span>
              ) : (
                <span className="min-w-0 flex-1 text-sm font-medium break-words">{code}</span>
              )}
            </div>

            {selected && (
              <div className="mt-2" onClick={(e) => e.stopPropagation()}>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => onRemove(m.key)}
                >
                  Видалити маркер
                </Button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
