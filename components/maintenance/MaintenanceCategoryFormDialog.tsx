'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import {
  createMaintenanceCategory,
  getMaintenanceCategories,
  type MaintenanceCategoryOption,
} from '@/actions/admin/maintenance-category.action';
import { Button } from '@/components/ui/button';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field';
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
import { useModal } from '@/context/ModalContext';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';
import {
  maintenanceCategorySchema,
  type MaintenanceCategoryFormInput,
} from '@/validators/maintenance-category.schema';

const NO_PARENT = '__none__';

type FlatCategory = {
  id: number;
  name: string;
  depth: number;
};

function flattenCategories(
  nodes: MaintenanceCategoryOption[],
  depth = 0,
): FlatCategory[] {
  return nodes.flatMap((node) => [
    { id: node.id, name: node.name, depth },
    ...flattenCategories(node.children, depth + 1),
  ]);
}

function MaintenanceCategoryForm({ onSuccess }: { onSuccess: () => void }) {
  const { closeModal } = useModal();
  const [isPending, startTransition] = useTransition();
  const [parents, setParents] = useState<MaintenanceCategoryOption[]>([]);

  const { control, handleSubmit } = useForm<MaintenanceCategoryFormInput>({
    resolver: zodResolver(maintenanceCategorySchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: {
      name: '',
      parentId: null,
    },
  });

  useEffect(() => {
    getMaintenanceCategories().then(setParents);
  }, []);

  const flatParents = useMemo(() => flattenCategories(parents), [parents]);

  const parentItems = useMemo<Record<string, string>>(
    () => ({
      [NO_PARENT]: 'Без батьківської категорії',
      ...Object.fromEntries(flatParents.map((item) => [String(item.id), item.name])),
    }),
    [flatParents],
  );

  function onSubmit(data: MaintenanceCategoryFormInput) {
    startTransition(async () => {
      const result = await createMaintenanceCategory(data);
      if (await handleAdminActionResult(result)) return;
      if (result?.status === Status.ERROR) {
        toast.error(result.message);
        return;
      }

      toast.success(result?.message ?? 'Категорію створено');
      closeModal();
      onSuccess();
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <FieldGroup>
        <Controller
          control={control}
          name="name"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel htmlFor="maintenance-category-name">
                Назва<span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                {...field}
                id="maintenance-category-name"
                aria-invalid={fieldState.invalid || undefined}
                autoComplete="off"
              />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />

        <Controller
          control={control}
          name="parentId"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel>Батьківська категорія</FieldLabel>
              <Select
                items={parentItems}
                value={field.value != null ? String(field.value) : NO_PARENT}
                onValueChange={(value) =>
                  field.onChange(!value || value === NO_PARENT ? null : Number(value))
                }
              >
                <SelectTrigger className="w-full" aria-invalid={fieldState.invalid || undefined}>
                  <SelectValue placeholder="Оберіть батьківську категорію" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value={NO_PARENT}>Без батьківської категорії</SelectItem>
                    {flatParents.map((item) => (
                      <SelectItem
                        key={item.id}
                        value={String(item.id)}
                        className={item.depth === 0 ? 'font-medium' : 'text-muted-foreground'}
                        style={
                          item.depth > 0
                            ? { paddingLeft: `${0.375 + item.depth * 1.25}rem` }
                            : undefined
                        }
                      >
                        {item.depth > 0 ? `— ${item.name}` : item.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />

        <Field orientation="horizontal" className="justify-end">
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={closeModal}>
              Скасувати
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Spinner data-icon="inline-start" />}
              Зберегти
            </Button>
          </div>
        </Field>
      </FieldGroup>
    </form>
  );
}

export function useMaintenanceCategoryCreateModal(onCreated?: () => void) {
  const { openModal } = useModal();

  return () => {
    openModal(<MaintenanceCategoryForm onSuccess={onCreated ?? (() => {})} />, {
      title: 'Створити категорію',
      className: 'sm:max-w-lg',
    });
  };
}
