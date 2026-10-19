'use client';

import { useMemo } from 'react';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export interface CategorySelectItem {
  id: number;
  name: string;
  children?: CategorySelectItem[];
}

const ROOT_VALUE = '__root__';

export function SelectCategory({
  categories,
  value,
  onValueChange,
  allowRoot = true,
  invalid = false,
}: {
  categories: CategorySelectItem[];
  value?: number;
  onValueChange?: (id: number | undefined) => void;
  allowRoot?: boolean;
  invalid?: boolean;
}) {
  const items = useMemo<Record<string, string>>(() => ({
    ...(allowRoot ? { [ROOT_VALUE]: '— Коренева —' } : {}),
    ...Object.fromEntries(
      categories.flatMap((cat) => [
        [String(cat.id), cat.name],
        ...(cat.children ?? []).map((child) => [String(child.id), child.name]),
      ])
    ),
  }), [allowRoot, categories]);

  return (
    <Select
      items={items}
      value={value !== undefined ? String(value) : allowRoot ? ROOT_VALUE : null}
      onValueChange={(val) =>
        onValueChange?.(!val || val === ROOT_VALUE ? undefined : Number(val))
      }
    >
      <SelectTrigger className="w-full" aria-invalid={invalid || undefined}>
        <SelectValue placeholder="Оберіть категорію" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {allowRoot && <SelectItem value={ROOT_VALUE}>— Коренева —</SelectItem>}
          {categories.flatMap((cat) => [
            <SelectItem key={cat.id} value={String(cat.id)} className="font-medium">
              {cat.name}
            </SelectItem>,
            ...(cat.children ?? []).map((child) => (
              <SelectItem key={child.id} value={String(child.id)} className="pl-8 text-gray-700">
                — {child.name}
              </SelectItem>
            )),
          ])}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
