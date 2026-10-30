'use client';

import { useState } from 'react';
import type React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { ServiceType } from '@prisma/client';

import {
  serviceTypeSchema,
  type ServiceTypeFormInput,
  type ServiceTypeFormValues,
} from '@/validators/service-type.schema';
import {
  createServiceType,
  updateServiceType,
} from '@/actions/admin/service-type.action';
import { runAdminAction } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';
import { DeleteAction } from '@/components/admin/RowActions';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field';

type ServiceTypeFormProps = {
  serviceType?: ServiceType;
};

async function uploadServiceTypeFile(file: File): Promise<string> {
  const body = new FormData();
  body.append('file', file);
  body.append('folder', 'service-type');
  const res = await fetch('/api/upload', { method: 'POST', body });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Помилка завантаження');
  return data.url as string;
}

async function deleteUploadedFile(url: string) {
  const res = await fetch('/api/upload', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: url }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Не вдалося видалити файл');
}

export default function ServiceTypeForm({ serviceType }: ServiceTypeFormProps) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const isEditing = !!serviceType;
  const savedFileUrl = serviceType?.fileUrl ?? null;

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ServiceTypeFormInput, unknown, ServiceTypeFormValues>({
    resolver: zodResolver(serviceTypeSchema),
    defaultValues: {
      name: serviceType?.name ?? '',
      duration: serviceType?.duration ?? 0,
      sort: serviceType?.sort ?? 0,
      fileUrl: savedFileUrl,
    },
  });

  const fileUrl = watch('fileUrl') || null;
  const busy = isPending || uploading || removing;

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
      const url = await uploadServiceTypeFile(file);
      const previous = fileUrl;
      setValue('fileUrl', url, { shouldDirty: true });
      if (previous && previous !== savedFileUrl) {
        deleteUploadedFile(previous).catch(() => {});
      }
    } catch (error) {
      setFileError(error instanceof Error ? error.message : 'Не вдалося завантажити файл');
    } finally {
      setUploading(false);
    }
  }

  async function handleRemove() {
    if (!fileUrl) return;
    setFileError(null);
    const current = fileUrl;
    setValue('fileUrl', null, { shouldDirty: true });
    if (current === savedFileUrl) return;

    setRemoving(true);
    try {
      await deleteUploadedFile(current);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : 'Не вдалося видалити файл');
    } finally {
      setRemoving(false);
    }
  }

  function onSubmit(data: ServiceTypeFormValues) {
    setIsPending(true);
    void (async () => {
      const result = await runAdminAction(() =>
        isEditing ? updateServiceType(serviceType.id, data) : createServiceType(data),
      );
      setIsPending(false);
      if (!result) return;

      if (result.status === Status.ERROR) {
        toast.error(result.message);
        return;
      }

      toast.success(result.message);
      router.push('/admin/service-type');
    })();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className="rounded-lg border bg-white p-4 sm:p-6">
        <FieldGroup>
          <Field data-invalid={!!errors.name}>
            <FieldLabel htmlFor="name">
              Назва <span className="text-destructive">*</span>
            </FieldLabel>
            <Input
              id="name"
              aria-invalid={!!errors.name}
              {...register('name')}
            />
            <FieldError>{errors.name?.message}</FieldError>
          </Field>

          <Field data-invalid={!!errors.duration}>
            <FieldLabel htmlFor="duration">Тривалість (год)</FieldLabel>
            <Input
              id="duration"
              type="number"
              min={0}
              aria-invalid={!!errors.duration}
              {...register('duration', { valueAsNumber: true })}
            />
            <FieldError>{errors.duration?.message}</FieldError>
          </Field>

          <Field data-invalid={!!errors.sort}>
            <FieldLabel htmlFor="sort">Сортування</FieldLabel>
            <Input
              id="sort"
              type="number"
              aria-invalid={!!errors.sort}
              {...register('sort')}
            />
            <FieldError>{errors.sort?.message}</FieldError>
          </Field>

          <Field data-invalid={!!fileError || !!errors.fileUrl} data-disabled={busy}>
            <FieldLabel htmlFor="service-type-file">Зображення</FieldLabel>
            {fileUrl ? (
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={fileUrl}
                  alt=""
                  className="size-20 rounded-md border object-cover"
                />
                <DeleteAction onClick={handleRemove} disabled={busy}>
                  {removing ? 'Видалення…' : 'Видалити'}
                </DeleteAction>
              </div>
            ) : (
              <input
                id="service-type-file"
                type="file"
                accept="image/*"
                disabled={busy}
                onChange={handleFile}
                className="block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-background file:px-3 file:py-1.5 hover:file:bg-muted"
              />
            )}
            <FieldDescription>Лише зображення. Максимум 15 МБ.</FieldDescription>
            {uploading && <p className="text-sm text-muted-foreground">Завантаження…</p>}
            <FieldError>{fileError || errors.fileUrl?.message}</FieldError>
          </Field>
        </FieldGroup>

        <div className="mt-6 flex gap-3">
          <Button type="submit" disabled={busy}>
            {isPending && <Loader2 className="animate-spin" />}
            Зберегти
          </Button>
        </div>
      </div>
    </form>
  );
}
