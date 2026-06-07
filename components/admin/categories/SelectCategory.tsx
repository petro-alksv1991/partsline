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

interface CategorySelectItem {
  id: number;
  name: string;
  children?: CategorySelectItem[];
}

const ROOT_VALUE = '__root__';

export function SelectCategory({
  categories,
  value,
  onValueChange,
}: {
  categories: CategorySelectItem[];
  value?: number;
  onValueChange?: (id: number | undefined) => void;
}) {
  const items = useMemo<Record<string, string>>(() => ({
    [ROOT_VALUE]: '— Коренева —',
    ...Object.fromEntries(
      categories.flatMap((cat) => [
        [String(cat.id), cat.name],
        ...(cat.children ?? []).map((child) => [String(child.id), child.name]),
      ])
    ),
  }), [categories]);

  return (
    <Select
      items={items}
      value={value !== undefined ? String(value) : ROOT_VALUE}
      onValueChange={(val) =>
        onValueChange?.(val === ROOT_VALUE ? undefined : Number(val))
      }
    >
      <SelectTrigger className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectItem value={ROOT_VALUE}>— Коренева —</SelectItem>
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
