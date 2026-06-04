'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Field, FieldLabel } from '@/components/ui/field';

type Root = { id: number; name: string; children: Root[] };

export default function CategoryPicker({
  roots,
  initialParentId,
  initialCategoryId,
  name = 'categoryId',
  className = '',
  onCategoryChange,
}: {
  roots: Root[];
  initialParentId?: number | null;
  initialCategoryId?: number | null;
  name?: string;
  className?: string;
  onCategoryChange?: (id: number | '') => void;
}) {
  const initial = useMemo(() => {
    if (!initialParentId && !initialCategoryId) return { p: '', s: '' } as const;

    const isSub = roots.some((r) => r.children?.some((c) => c.id === initialCategoryId));
    if (isSub) {
      const parent = roots.find((r) => r.children.some((c) => c.id === initialCategoryId));
      return { p: parent?.id ?? '', s: initialCategoryId ?? '' } as const;
    }
    return { p: initialCategoryId ?? initialParentId ?? '', s: '' } as const;
  }, [initialParentId, initialCategoryId, roots]);

  const [parentId, setParentId] = useState<number | ''>(initial.p as any);
  const [subId, setSubId] = useState<number | ''>(initial.s as any);

  const subs = useMemo<Root[]>(() => {
    return roots.find((r) => Number(r.id) === Number(parentId))?.children ?? [];
  }, [parentId, roots]);

  const parentItems = useMemo<Record<string, string>>(() => {
    return Object.fromEntries(roots.map((r) => [String(r.id), r.name]));
  }, [roots]);

  const subItems = useMemo<Record<string, string>>(() => {
    return Object.fromEntries(subs.map((s) => [String(s.id), s.name]));
  }, [subs]);

  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setSubId('');
  }, [parentId]);

  const finalCategoryId = (subId || parentId || '') as number | '';

  useEffect(() => {
    onCategoryChange?.(finalCategoryId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parentId, subId]);

  return (
    <div className={className}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel>Категорія</FieldLabel>
          <Select
            items={parentItems}
            value={parentId !== '' ? String(parentId) : null}
            onValueChange={(val) => setParentId(val ? Number(val) : '')}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="— Оберіть категорію —" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {roots.map((r) => (
                  <SelectItem key={r.id} value={String(r.id)}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>

        <Field>
          <FieldLabel>Підкатегорія (необов'язково)</FieldLabel>
          <Select
            items={subItems}
            value={subId !== '' ? String(subId) : null}
            onValueChange={(val) => setSubId(val ? Number(val) : '')}
            disabled={!parentId}
          >
            <SelectTrigger className="w-full">
              <SelectValue
                placeholder={
                  subs.length ? '— Без підкатегорії —' : '— Нема підкатегорій —'
                }
              />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {subs.map((s) => (
                  <SelectItem key={s.id} value={String(s.id)}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
      </div>

      <input type="hidden" name={name} value={finalCategoryId} />
    </div>
  );
}
