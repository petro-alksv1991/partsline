'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

type Root = { id: number; name: string; children: Root[] };

export default function CategoryPicker({
  roots,
  initialParentId,
  initialCategoryId,
  name = 'categoryId',
  required = true,
  className = '',
}: {
  roots: Root[];                 // <— було any[]
  initialParentId?: number | null;
  initialCategoryId?: number | null; // може бути підкатегорія або сам root
  name?: string;                      // hidden input name
  required?: boolean;
  className?: string;
}) {

  // Визначаємо стартові значення
  const initial = useMemo(() => {
    if (!initialParentId && !initialCategoryId) return { p: '', s: '' } as const;

    const isSub = roots.some((r) => r.children?.some((c) => c.id === initialCategoryId));
    if (isSub) {
      const parent = roots.find((r) => r.children.some((c) => c.id === initialCategoryId));
      return { p: parent?.id ?? '', s: initialCategoryId ?? '' } as const;
    }
    // якщо initialCategoryId — це сам root
    return { p: initialCategoryId ?? initialParentId ?? '', s: '' } as const;
  }, [initialParentId, initialCategoryId, roots]);

  const [parentId, setParentId] = useState<number | ''>(initial.p as any);
  const [subId, setSubId] = useState<number | ''>(initial.s as any);


  const subs = useMemo<Root[]>(() => {
    return roots.find((r) => Number(r.id) === Number(parentId))?.children ?? [];
  }, [parentId, roots]);

  // Не скидаємо підкатегорію на першому рендері
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setSubId('');
  }, [parentId]);

  // Значення, яке піде у форму
  const finalCategoryId = (subId || parentId || '') as number | '';

  return (
    <div className={className}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-sm text-gray-600">Категорія</span>
          <select
            value={parentId}
            onChange={(e) => setParentId(e.target.value ? Number(e.target.value) : '')}
            className="rounded-md border px-3 py-2"
            required={required && !finalCategoryId}
          >
            <option value="">— Оберіть категорію —</option>
            {roots.map((r) => (
              <option key={r.id} value={Number(r.id)}>
                {r.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm text-gray-600">Підкатегорія (необов’язково)</span>
          <select
            value={subId}
            onChange={(e) => setSubId(e.target.value ? Number(e.target.value) : '')}
            className="rounded-md border px-3 py-2"
            disabled={!parentId}               // <— тільки якщо не вибрали батьківську
          >
            <option value="">
              {subs.length ? '— Без підкатегорії —' : '— Нема підкатегорій —'}
            </option>
            {subs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Саме це поле відправляється у форму на сервер */}
      <input type="hidden" name={name} value={finalCategoryId} />
    </div>
  );
}