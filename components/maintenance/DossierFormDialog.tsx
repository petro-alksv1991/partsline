'use client';

import { useEffect, useRef, useTransition } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import type { Dossier } from '@prisma/client';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useModal } from '@/context/ModalContext';
import { createDossier, updateDossier } from '@/actions/admin/dossier.action';
import { DossierAutocompleteField } from '@/components/maintenance/DossierAutocompleteField';
import { DossierImagesField } from '@/components/maintenance/DossierImagesField';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';
import {
  dossierFormSchema,
  type DossierFormInputValues,
} from '@/validators/dossier.schema';

function deleteUploadedImage(url: string) {
  return fetch('/api/upload', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: url }),
  }).catch(() => {});
}

type DossierFormProps = {
  dossier?: Dossier;
  onSuccess: () => void;
};

function DossierForm({ dossier, onSuccess }: DossierFormProps) {
  const isEditing = !!dossier;
  const router = useRouter();
  const { closeModal } = useModal();
  const [isPending, startTransition] = useTransition();

  const {
    register,
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isValid },
  } = useForm<DossierFormInputValues>({
    resolver: zodResolver(dossierFormSchema),
    mode: 'onChange',
    defaultValues: {
      carBrand: dossier?.carBrand ?? '',
      carNumber: dossier?.carNumber ?? '',
      customer_phone: dossier?.phone ?? '',
      vin: dossier?.vin ?? '',
      images: dossier?.images ?? [],
    },
  });

  const images = watch('images');
  const savedImages = dossier?.images ?? [];
  // Нові файли, вже завантажені в S3, але ще не збережені в досьє.
  const pendingUploads = useRef<Set<string>>(new Set());
  const submitted = useRef(false);

  useEffect(() => {
    const pending = pendingUploads.current;
    return () => {
      if (submitted.current) return;
      pending.forEach((url) => void deleteUploadedImage(url));
    };
  }, []);

  function addImage(url: string) {
    pendingUploads.current.add(url);
    setValue('images', [...images, url], { shouldDirty: true, shouldValidate: true });
  }

  function removeImage(url: string) {
    setValue(
      'images',
      images.filter((image) => image !== url),
      { shouldDirty: true, shouldValidate: true },
    );
    // Збережене зображення видаляє сервер після успішного оновлення.
    if (!savedImages.includes(url) && pendingUploads.current.delete(url)) {
      void deleteUploadedImage(url);
    }
  }

  function onSubmit(data: DossierFormInputValues) {
    startTransition(async () => {
      const payload = {
        carBrand: data.carBrand,
        carNumber: data.carNumber,
        phone: data.customer_phone,
        vin: data.vin,
        images: data.images,
      }
      const result = isEditing
        ? await updateDossier(dossier.id, payload)
        : await createDossier(payload);
      if (await handleAdminActionResult(result)) return;

      if (result?.status === Status.ERROR) {
        toast.error(result.message);
        return;
      }

      submitted.current = true;
      pendingUploads.current.clear();
      toast.success(
        result?.message ?? (isEditing ? 'Досьє оновлено' : 'Досьє створено'),
      );
      closeModal();
      onSuccess();
    });
  }

  function handleSelectExistingDossier(dossierId: number) {
    closeModal();
    router.push(`/admin/maintenance/${dossierId}/maintenance-work`);
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate autoComplete="off">
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="carBrand">Марка машини</FieldLabel>
          <Input
            id="carBrand"
            placeholder="Toyota"
            {...register('carBrand')}
          />
          <FieldError>{errors.carBrand?.message}</FieldError>
        </Field>

        <Field data-invalid={!!errors.carNumber || undefined}>
          <FieldLabel htmlFor="carNumber">
            Номер машини<span className="text-destructive">*</span>
          </FieldLabel>
          {isEditing ? (
            <Input
              id="carNumber"
              placeholder="AA 1234 BB"
              aria-invalid={!!errors.carNumber || undefined}
              {...register('carNumber')}
            />
          ) : (
            <Controller
              control={control}
              name="carNumber"
              render={({ field }) => (
                <DossierAutocompleteField
                  id="carNumber"
                  field="carNumber"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  placeholder="AA 1234 BB"
                  invalid={!!errors.carNumber}
                  onSelectExisting={handleSelectExistingDossier}
                />
              )}
            />
          )}
          <FieldError>{errors.carNumber?.message}</FieldError>
        </Field>

        <Field data-invalid={!!errors.customer_phone || undefined}>
          <FieldLabel htmlFor="customer_phone">
            Контакти(тел)<span className="text-destructive">*</span>
          </FieldLabel>
          {isEditing ? (
            <Input
              id="customer_phone"
              type="text"
              inputMode="tel"
              placeholder="+380 XX XXX XX XX"
              aria-invalid={!!errors.customer_phone || undefined}
              autoComplete="off"
              {...register('customer_phone')}
            />
          ) : (
            <Controller
              control={control}
              name="customer_phone"
              render={({ field }) => (
                <DossierAutocompleteField
                  id="customer_phone"
                  field="phone"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  placeholder="+380 XX XXX XX XX"
                  invalid={!!errors.customer_phone}
                  onSelectExisting={handleSelectExistingDossier}
                />
              )}
            />
          )}
          <FieldError>{errors.customer_phone?.message}</FieldError>
        </Field>

        <Field>
          <FieldLabel htmlFor="vin">VIN код</FieldLabel>
          <Input
            id="vin"
            type="text"
            placeholder="VIN код"
            maxLength={17}
            {...register('vin', {
              onChange: (e) => {
                e.target.value = e.target.value.replace(/[^A-Za-z0-9]/g, '')
              },
            })}
            autoComplete="off"
          />
          <FieldError>{errors.vin?.message}</FieldError>
        </Field>

        <Field>
          <DossierImagesField
            value={images}
            onAdd={addImage}
            onRemove={removeImage}
            disabled={isPending}
          />
          <FieldError>{errors.images?.message}</FieldError>
        </Field>

        <Field orientation="horizontal" className="justify-end">
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={closeModal}>
              Скасувати
            </Button>
            <Button type="submit" disabled={!isValid || isPending}>
              Зберегти
            </Button>
          </div>
        </Field>
      </FieldGroup>
    </form>
  );
}

export function useDossierCreateModal(onCreated: () => void) {
  const { openModal } = useModal();

  return () => {
    openModal(<DossierForm onSuccess={onCreated} />, {
      title: 'Створити досьє',
      className: 'sm:max-w-lg',
    });
  };
}

export function useDossierEditModal(onUpdated: () => void) {
  const { openModal } = useModal();

  return (dossier: Dossier) => {
    openModal(
      <DossierForm dossier={dossier} onSuccess={onUpdated} />,
      {
        title: 'Редагувати досьє',
        className: 'sm:max-w-lg',
      },
    );
  };
}
