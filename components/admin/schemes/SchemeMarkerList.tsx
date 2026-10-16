'use client';

import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { SchemeCrossCodeOption } from '@/actions/admin/scheme.action';
import { CrossCodePicker } from './CrossCodePicker';
import type { EditorMarker } from './types';

type Props = {
  markers: EditorMarker[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
  onAddCode: (key: string, option: SchemeCrossCodeOption) => void;
  onRemoveCode: (key: string, crossCodeId: number) => void;
  onRemove: (key: string) => void;
};

export function SchemeMarkerList({
  markers,
  selectedKey,
  onSelect,
  onAddCode,
  onRemoveCode,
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
    <ul className="space-y-2">
      {markers.map((m, index) => {
        const selected = m.key === selectedKey;
        const empty = m.crossCodes.length === 0;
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
              <div className="min-w-0 flex-1 space-y-1">
                {empty ? (
                  <span className="text-sm text-amber-600">без коду</span>
                ) : (
                  m.crossCodes.map((code) => (
                    <div key={code.id} className="flex items-start gap-1 text-sm">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium break-words">{code.crossCode}</div>
                        <div className="truncate text-xs text-muted-foreground">
                          {code.product.title}
                        </div>
                      </div>
                      {selected && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label="Прибрати код"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveCode(m.key, code.id);
                          }}
                        >
                          <X />
                        </Button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {selected && (
              <div className="mt-2 space-y-2" onClick={(e) => e.stopPropagation()}>
                <CrossCodePicker
                  excludeIds={m.crossCodes.map((c) => c.id)}
                  onPick={(option) => onAddCode(m.key, option)}
                />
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
