'use client';

import { useEffect, useState, useTransition } from 'react';
import type React from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import {
  createManufacturer,
  updateManufacturer,
  type ManufacturerListItem,
} from '@/actions/admin/manufacturer.action';
import {
  isAllowedManufacturerImage,
  MANUFACTURER_IMAGE_ACCEPT,
  MANUFACTURER_IMAGE_ERROR,
} from '@/lib/manufacturer-image-file';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { useModal } from '@/context/ModalContext';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';
import {
  manufacturerSchema,
  type ManufacturerFormInput,
} from '@/validators/manufacturer.schema';

const FOLDER = 'Manufacturer';

async function uploadManufacturerImage(file: File): Promise<string> {
  const body = new FormData();
  body.append('file', file);
  body.append('folder', FOLDER);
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

type ManufacturerFormProps = {
  manufacturer?: ManufacturerListItem;
  onSuccess: () => void;
};

function ManufacturerForm({ manufacturer, onSuccess }: ManufacturerFormProps) {
  const { closeModal } = useModal();
  const [isPending, startTransition] = useTransition();
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const savedImage = manufacturer?.image ?? null;

  const {
    control,
    handleSubmit,
    setValue,
    trigger,
    watch,
    formState: { isValid },
  } = useForm<ManufacturerFormInput>({
    resolver: zodResolver(manufacturerSchema),
    mode: 'onChange',
    defaultValues: {
      name: manufacturer?.name ?? '',
      image: savedImage,
    },
  });

  const image = watch('image') || null;
  const busy = isPending || uploading || removing;

  useEffect(() => {
    if (manufacturer) void trigger();
  }, [manufacturer, trigger]);

  function discardUploadedImage(url: string | null) {
    if (url && url !== savedImage) deleteUploadedImage(url).catch(() => {});
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isAllowedManufacturerImage(file.name, file.type)) {
      setFileError(MANUFACTURER_IMAGE_ERROR);
      return;
    }

    setFileError(null);
    setUploading(true);
    try {
      const url = await uploadManufacturerImage(file);
      const previous = image;
      setValue('image', url, { shouldDirty: true });
      discardUploadedImage(previous);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : 'Не вдалося завантажити файл');
    } finally {
      setUploading(false);
    }
  }

  async function handleRemove() {
    if (!image) return;
    setFileError(null);
    const current = image;
    setValue('image', null, { shouldDirty: true, shouldValidate: true });
    if (current === savedImage) return;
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
    discardUploadedImage(image);
    closeModal();
  }

  function onSubmit(data: ManufacturerFormInput) {
    startTransition(async () => {
      const result = manufacturer
        ? await updateManufacturer(manufacturer.id, data)
        : await createManufacturer(data);
      if (await handleAdminActionResult(result)) return;
      if (result?.status === Status.ERROR) {
        toast.error(result.message);
        return;
      }

      toast.success(
        result?.message ?? (manufacturer ? 'Виробника оновлено' : 'Виробника створено'),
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
              <FieldLabel htmlFor="manufacturer-name">
                Назва<span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                {...field}
                id="manufacturer-name"
                aria-invalid={fieldState.invalid || undefined}
                autoComplete="off"
              />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />

        <Field data-invalid={!!fileError || undefined} data-disabled={busy || undefined}>
          <FieldLabel htmlFor="manufacturer-image">Зображення</FieldLabel>
          {image ? (
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image} alt="" className="size-20 rounded-md border object-cover" />
              <Button type="button" variant="outline" disabled={busy} onClick={handleRemove}>
                {removing ? 'Видалення…' : 'Видалити'}
              </Button>
            </div>
          ) : (
            <input
              id="manufacturer-image"
              type="file"
              accept={MANUFACTURER_IMAGE_ACCEPT}
              disabled={busy}
              onChange={handleFile}
              className="block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-background file:px-3 file:py-1.5 hover:file:bg-muted"
            />
          )}
          <FieldDescription>Лише PNG, JPG або JPEG. Максимум 15 МБ.</FieldDescription>
          {uploading && <p className="text-sm text-muted-foreground">Завантаження…</p>}
          {fileError && <FieldError>{fileError}</FieldError>}
        </Field>

        <Field orientation="horizontal" className="justify-end">
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={handleCancel} disabled={busy}>
              Скасувати
            </Button>
            <Button type="submit" disabled={!isValid || busy || !!fileError}>
              {isPending && <Spinner data-icon="inline-start" />}
              Зберегти
            </Button>
          </div>
        </Field>
      </FieldGroup>
    </form>
  );
}

export function useManufacturerCreateModal(onCreated: () => void) {
  const { openModal } = useModal();

  return () => {
    openModal(<ManufacturerForm onSuccess={onCreated} />, {
      title: 'Додати запис',
      className: 'sm:max-w-lg',
    });
  };
}

export function useManufacturerEditModal(onUpdated: () => void) {
  const { openModal } = useModal();

  return (manufacturer: ManufacturerListItem) => {
    openModal(<ManufacturerForm manufacturer={manufacturer} onSuccess={onUpdated} />, {
      title: 'Редагувати виробника',
      className: 'sm:max-w-lg',
    });
  };
}
