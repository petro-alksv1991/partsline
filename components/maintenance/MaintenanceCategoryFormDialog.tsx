'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import type React from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import {
  createMaintenanceCategory,
  getMaintenanceCategories,
  updateMaintenanceCategory,
  type MaintenanceCategoryOption,
} from '@/actions/admin/maintenance-category.action';
import { Button } from '@/components/ui/button';
import {
  Field,
  FieldDescription,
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

async function uploadCategoryImage(file: File): Promise<string> {
  const body = new FormData();
  body.append('file', file);
  body.append('folder', 'maintenance-category');
  const res = await fetch('/api/upload', { method: 'POST', body });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Помилка завантаження');
  return data.url as string;
}

async function deleteUploadedImage(url: string) {
  const res = await fetch('/api/upload', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: url }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Не вдалося видалити файл');
}

type FlatCategory = {
  id: number;
  name: string;
  depth: number;
};

function flattenCategories(
  nodes: MaintenanceCategoryOption[],
  excludeId?: number,
  depth = 0,
): FlatCategory[] {
  return nodes
    .filter((node) => node.id !== excludeId)
    .flatMap((node) => [
      { id: node.id, name: node.name, depth },
      ...flattenCategories(node.children, excludeId, depth + 1),
    ]);
}

export type MaintenanceCategoryEditable = {
  id: number;
  name: string;
  parentId: number | null;
  imageUrl: string | null;
};

type MaintenanceCategoryFormProps = {
  category?: MaintenanceCategoryEditable;
  onSuccess: () => void;
};

function MaintenanceCategoryForm({ category, onSuccess }: MaintenanceCategoryFormProps) {
  const { closeModal } = useModal();
  const [isPending, startTransition] = useTransition();
  const [parents, setParents] = useState<MaintenanceCategoryOption[]>([]);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const savedImageUrl = category?.imageUrl ?? null;

  const { control, handleSubmit, setValue, watch } = useForm<MaintenanceCategoryFormInput>({
    resolver: zodResolver(maintenanceCategorySchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: {
      name: category?.name ?? '',
      parentId: category?.parentId ?? null,
      imageUrl: savedImageUrl,
    },
  });

  const imageUrl = watch('imageUrl') || null;
  const busy = isPending || uploading || removing;

  useEffect(() => {
    getMaintenanceCategories().then(setParents);
  }, []);

  const flatParents = useMemo(
    () => flattenCategories(parents, category?.id),
    [parents, category?.id],
  );

  // The saved image is removed from storage by the server only after a successful update.
  function discardUploadedImage(url: string | null) {
    if (url && url !== savedImageUrl) deleteUploadedImage(url).catch(() => {});
  }

  const parentItems = useMemo<Record<string, string>>(
    () => ({
      [NO_PARENT]: 'Без батьківської категорії',
      ...Object.fromEntries(flatParents.map((item) => [String(item.id), item.name])),
    }),
    [flatParents],
  );

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFileError('Дозволені лише зображення');
      return;
    }

    setFileError(null);
    setUploading(true);
    try {
      const url = await uploadCategoryImage(file);
      const previous = imageUrl;
      setValue('imageUrl', url, { shouldDirty: true });
      discardUploadedImage(previous);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : 'Не вдалося завантажити файл');
    } finally {
      setUploading(false);
    }
  }

  async function handleRemove() {
    if (!imageUrl) return;
    setFileError(null);
    const current = imageUrl;
    setValue('imageUrl', null, { shouldDirty: true });
    if (current === savedImageUrl) return;
    setRemoving(true);
    try {
      await deleteUploadedImage(current);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : 'Не вдалося видалити файл');
    } finally {
      setRemoving(false);
    }
  }

  function handleCancel() {
    discardUploadedImage(imageUrl);
    closeModal();
  }

  function onSubmit(data: MaintenanceCategoryFormInput) {
    startTransition(async () => {
      const result = category
        ? await updateMaintenanceCategory(category.id, data)
        : await createMaintenanceCategory(data);
      if (await handleAdminActionResult(result)) return;
      if (result?.status === Status.ERROR) {
        toast.error(result.message);
        return;
      }

      toast.success(
        result?.message ?? (category ? 'Категорію оновлено' : 'Категорію створено'),
      );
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

        <Field data-invalid={!!fileError || undefined} data-disabled={busy || undefined}>
          <FieldLabel htmlFor="maintenance-category-image">Зображення</FieldLabel>
          {imageUrl ? (
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageUrl}
                alt=""
                className="size-20 rounded-md border object-cover"
              />
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={handleRemove}
              >
                {removing ? 'Видалення…' : 'Видалити'}
              </Button>
            </div>
          ) : (
            <input
              id="maintenance-category-image"
              type="file"
              accept="image/*"
              disabled={busy}
              onChange={handleFile}
              className="block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-background file:px-3 file:py-1.5 hover:file:bg-muted"
            />
          )}
          <FieldDescription>Лише зображення. Максимум 15 МБ.</FieldDescription>
          {uploading && <p className="text-sm text-muted-foreground">Завантаження…</p>}
          {fileError && <FieldError>{fileError}</FieldError>}
        </Field>

        <Field orientation="horizontal" className="justify-end">
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={handleCancel} disabled={busy}>
              Скасувати
            </Button>
            <Button type="submit" disabled={busy}>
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

export function useMaintenanceCategoryEditModal(onUpdated?: () => void) {
  const { openModal } = useModal();

  return (category: MaintenanceCategoryEditable) => {
    openModal(
      <MaintenanceCategoryForm category={category} onSuccess={onUpdated ?? (() => {})} />,
      {
        title: 'Редагувати категорію',
        className: 'sm:max-w-lg',
      },
    );
  };
}
