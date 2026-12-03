'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { createAttributeTerm, getProductAttributeCatalog } from '@/actions/admin/attribute.action';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FieldDescription, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { runAdminAction } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';
import type {
  ProductAttributeOption,
  ProductAttributeSelection,
  ProductAttributeTermOption,
} from '@/types/product-attribute';
import { cn } from '@/lib/utils';

function sameSelections(left: ProductAttributeSelection[], right: ProductAttributeSelection[]) {
  if (left.length !== right.length) return false;
  return left.every((item, index) => {
    const other = right[index];
    return (
      item.attributeId === other.attributeId &&
      item.visible === other.visible &&
      item.termIds.length === other.termIds.length &&
      item.termIds.every((termId, termIndex) => termId === other.termIds[termIndex])
    );
  });
}

export default function ProductAttributesField({
  value,
  onChange,
}: {
  value: ProductAttributeSelection[];
  onChange: (value: ProductAttributeSelection[]) => void;
}) {
  const [catalog, setCatalog] = useState<ProductAttributeOption[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [addId, setAddId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [creatingId, setCreatingId] = useState<number | null>(null);
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  valueRef.current = value;
  onChangeRef.current = onChange;

  useEffect(() => {
    let cancelled = false;
    getProductAttributeCatalog().then((result) => {
      if (cancelled) return;
      setCatalog(result.items);
      setError(result.error ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!catalog || error) return;
    const termsByAttribute = new Map(
      catalog.map((attribute) => [attribute.id, new Set(attribute.terms.map((term) => term.id))]),
    );
    const current = valueRef.current;
    const next = current.flatMap((item) => {
      const terms = termsByAttribute.get(item.attributeId);
      if (!terms) return [];
      return [{ ...item, termIds: item.termIds.filter((termId) => terms.has(termId)) }];
    });
    if (!sameSelections(current, next)) onChangeRef.current(next);
  }, [catalog, error]);

  const available = useMemo(
    () => (catalog ?? []).filter((attribute) => !value.some((item) => item.attributeId === attribute.id)),
    [catalog, value],
  );
  const selectItems = useMemo(
    () => Object.fromEntries(available.map((attribute) => [String(attribute.id), attribute.name])),
    [available],
  );

  function updateItem(attributeId: number, patch: (item: ProductAttributeSelection) => ProductAttributeSelection) {
    onChangeRef.current(
      valueRef.current.map((item) => (item.attributeId === attributeId ? patch(item) : item)),
    );
  }

  function addAttribute() {
    const attributeId = Number(addId);
    if (!attributeId || value.some((item) => item.attributeId === attributeId)) return;
    onChange([...value, { attributeId, visible: true, termIds: [] }]);
    setAddId(null);
  }

  async function addTerm(attribute: ProductAttributeOption) {
    const name = drafts[attribute.id]?.trim() ?? '';
    if (!name) return;
    setCreatingId(attribute.id);
    const result = await runAdminAction(() => createAttributeTerm(attribute.id, { name, slug: '' }));
    setCreatingId(null);
    if (!result) return;
    if (result.status === Status.ERROR) {
      toast.error(result.message);
      return;
    }
    if (result.status !== Status.SUCCESS) return;
    const term = result.data as ProductAttributeTermOption | undefined;
    if (!term) return;
    setCatalog((current) =>
      (current ?? []).map((item) => {
        if (item.id !== attribute.id) return item;
        if (item.terms.some((existing) => existing.id === term.id)) return item;
        return {
          ...item,
          terms: [...item.terms, term].sort((a, b) => a.name.localeCompare(b.name, 'uk')),
        };
      }),
    );
    updateItem(attribute.id, (item) => ({
      ...item,
      termIds: item.termIds.includes(term.id) ? item.termIds : [...item.termIds, term.id],
    }));
    setDrafts((current) => ({ ...current, [attribute.id]: '' }));
    toast.success(result.message);
  }

  return (
    <FieldSet>
      <FieldLegend>Фільтри</FieldLegend>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <FieldDescription>
          Позначте значення для цього товару. Нові фільтри створюються в розділі «Фільтри».
        </FieldDescription>
        <Link href="/admin/attributes" className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'shrink-0')}>
          Керувати фільтрами
        </Link>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {!catalog && !error && <p className="text-sm text-muted-foreground">Завантаження фільтрів…</p>}

      {catalog && catalog.length === 0 && !error && (
        <p className="text-sm text-muted-foreground">
          Ще немає фільтрів. Створіть перший, наприклад «Бренд» або «Матеріал», і додайте його значення.
        </p>
      )}

      {available.length > 0 && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select items={selectItems} value={addId} onValueChange={(next) => setAddId(next)}>
            <SelectTrigger className="w-full sm:w-72">
              <SelectValue placeholder="Оберіть фільтр" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {available.map((attribute) => (
                  <SelectItem key={attribute.id} value={String(attribute.id)}>
                    {attribute.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <Button type="button" variant="outline" onClick={addAttribute} disabled={!addId}>
            Додати
          </Button>
        </div>
      )}

      {catalog &&
        value.map((selection) => {
          const attribute = catalog.find((item) => item.id === selection.attributeId);
          if (!attribute) return null;
          const draft = drafts[attribute.id] ?? '';
          const creating = creatingId === attribute.id;
          return (
            <div key={attribute.id} className="flex flex-col gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="font-medium">{attribute.name}</p>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id={`attribute-${attribute.id}-visible`}
                      checked={selection.visible}
                      onCheckedChange={(checked) =>
                        updateItem(attribute.id, (item) => ({ ...item, visible: checked === true }))
                      }
                    />
                    <FieldLabel htmlFor={`attribute-${attribute.id}-visible`} className="cursor-pointer font-normal">
                      Видимий на сторінці товару
                    </FieldLabel>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onChange(value.filter((item) => item.attributeId !== attribute.id))}
                  >
                    Прибрати
                  </Button>
                </div>
              </div>

              {attribute.terms.length > 0 ? (
                <div className="flex max-h-48 flex-col gap-2 overflow-y-auto">
                  {attribute.terms.map((term) => {
                    const checkboxId = `attribute-${attribute.id}-term-${term.id}`;
                    return (
                      <div key={term.id} className="flex items-center gap-2">
                        <Checkbox
                          id={checkboxId}
                          checked={selection.termIds.includes(term.id)}
                          onCheckedChange={(checked) =>
                            updateItem(attribute.id, (item) => ({
                              ...item,
                              termIds:
                                checked === true
                                  ? [...item.termIds, term.id]
                                  : item.termIds.filter((id) => id !== term.id),
                            }))
                          }
                        />
                        <FieldLabel htmlFor={checkboxId} className="cursor-pointer font-normal">
                          {term.name}
                        </FieldLabel>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">У цього фільтра ще немає значень.</p>
              )}

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input
                  value={draft}
                  onChange={(event) =>
                    setDrafts((current) => ({ ...current, [attribute.id]: event.target.value }))
                  }
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return;
                    event.preventDefault();
                    void addTerm(attribute);
                  }}
                  placeholder="Нове значення"
                  disabled={creating}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void addTerm(attribute)}
                  disabled={creating || !draft.trim()}
                >
                  {creating && <Spinner data-icon="inline-start" />}
                  Додати значення
                </Button>
              </div>
            </div>
          );
        })}
    </FieldSet>
  );
}
