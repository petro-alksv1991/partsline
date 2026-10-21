'use client';

import { useEffect, useRef } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { markerHasCrossCode, type EditorMarker, type MarkerSide } from './types';

const selectedSideClass =
  'aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground hover:aria-pressed:border-primary hover:aria-pressed:bg-primary hover:aria-pressed:text-primary-foreground';

type Props = {
  markers: EditorMarker[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
  onChangeSide: (key: string, side: MarkerSide | null) => void;
  onChangeCode: (key: string, index: number, code: string) => void;
  onAddCode: (key: string) => void;
  onRemoveCode: (key: string, index: number) => void;
  onRemove: (key: string) => void;
};

export function SchemeMarkerList({
  markers,
  selectedKey,
  onSelect,
  onChangeSide,
  onChangeCode,
  onAddCode,
  onRemoveCode,
  onRemove,
}: Props) {
  const pendingFocus = useRef<{ key: string; index: number } | null>(null);

  useEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    pendingFocus.current = null;
    document.getElementById(`scheme-cross-code-${pending.key}-${pending.index}`)?.focus();
  }, [markers]);

  function addCode(key: string, nextIndex: number) {
    pendingFocus.current = { key, index: nextIndex };
    onAddCode(key);
  }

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
        const codes = m.crossCodes.map((code) => code.trim()).filter(Boolean);
        const empty = !markerHasCrossCode(m.crossCodes);
        const fields = m.crossCodes.length > 0 ? m.crossCodes : [''];
        return (
          <li
            key={m.key}
            onClick={() => onSelect(m.key)}
            className={cn(
              'flex cursor-pointer flex-col gap-2 rounded-md border bg-white p-2',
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
                <div
                  className="flex min-w-0 flex-1 flex-col gap-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <ToggleGroup
                    variant="outline"
                    size="sm"
                    spacing={0}
                    aria-label={`Сторона маркера ${index + 1}`}
                    value={m.side ? [m.side] : []}
                    onValueChange={(value) => {
                      const next = value[0];
                      onChangeSide(m.key, next === 'L' || next === 'R' ? next : null);
                    }}
                  >
                    <ToggleGroupItem
                      value="L"
                      aria-label="Ліва сторона"
                      className={selectedSideClass}
                    >
                      L
                    </ToggleGroupItem>
                    <ToggleGroupItem
                      value="R"
                      aria-label="Права сторона"
                      className={selectedSideClass}
                    >
                      R
                    </ToggleGroupItem>
                  </ToggleGroup>
                  {fields.map((code, codeIndex) => (
                    <InputGroup key={codeIndex}>
                      <InputGroupInput
                        id={`scheme-cross-code-${m.key}-${codeIndex}`}
                        value={code}
                        maxLength={200}
                        placeholder="Крос-код, напр. WK 6044"
                        aria-label={`Крос-код ${codeIndex + 1} маркера ${index + 1}`}
                        onKeyDown={(e) => {
                          if (e.key !== 'Enter') return;
                          e.preventDefault();
                          if (code.trim() && codeIndex === fields.length - 1) {
                            addCode(m.key, fields.length);
                          }
                        }}
                        onChange={(e) => onChangeCode(m.key, codeIndex, e.target.value)}
                      />
                      {fields.length > 1 && (
                        <InputGroupAddon align="inline-end">
                          <InputGroupButton
                            aria-label={`Видалити крос-код ${codeIndex + 1} маркера ${index + 1}`}
                            onClick={() => onRemoveCode(m.key, codeIndex)}
                          >
                            <X />
                          </InputGroupButton>
                        </InputGroupAddon>
                      )}
                    </InputGroup>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => addCode(m.key, fields.length)}
                  >
                    <Plus data-icon="inline-start" />
                    Додати крос-код
                  </Button>
                </div>
              ) : empty ? (
                <span className="flex min-w-0 flex-1 items-center gap-2 text-sm text-amber-600">
                  {m.side && <span className="font-medium text-foreground">{m.side}</span>}
                  без коду
                </span>
              ) : (
                <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm font-medium break-words">
                  {m.side && <span className="text-muted-foreground">{m.side}</span>}
                  {codes.map((code, codeIndex) => (
                    <span key={`${code}-${codeIndex}`}>{code}</span>
                  ))}
                </span>
              )}
            </div>

            {selected && (
              <div onClick={(e) => e.stopPropagation()}>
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
