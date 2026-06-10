'use client';

import { useTransition } from 'react';
import { useForm } from 'react-hook-form';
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
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';
import {
  dossierFormSchema,
  type DossierFormInputValues,
} from '@/validators/dossier.schema';

type DossierFormProps = {
  dossier?: Dossier;
  onSuccess: () => void;
};

function DossierForm({ dossier, onSuccess }: DossierFormProps) {
  const isEditing = !!dossier;
  const { closeModal } = useModal();
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm<DossierFormInputValues>({
    resolver: zodResolver(dossierFormSchema),
    mode: 'onChange',
    defaultValues: {
      carBrand: dossier?.carBrand ?? '',
      carNumber: dossier?.carNumber ?? '',
      customer_phone: dossier?.phone ?? '',
      vin: dossier?.vin ?? '',
    },
  });

  function onSubmit(data: DossierFormInputValues) {
    startTransition(async () => {
      const payload = {
        carBrand: data.carBrand,
        carNumber: data.carNumber,
        phone: data.customer_phone,
        vin: data.vin,
      }
      const result = isEditing
        ? await updateDossier(dossier.id, payload)
        : await createDossier(payload);
      if (await handleAdminActionResult(result)) return;

      if (result?.status === Status.ERROR) {
        toast.error(result.message);
        return;
      }

      toast.success(
        result?.message ?? (isEditing ? 'Досьє оновлено' : 'Досьє створено'),
      );
      closeModal();
      onSuccess();
    });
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

        <Field>
          <FieldLabel htmlFor="carNumber">
            Номер машини<span className="text-destructive">*</span>
          </FieldLabel>
          <Input
            id="carNumber"
            placeholder="AA 1234 BB"
            {...register('carNumber')}
          />
          <FieldError>{errors.carNumber?.message}</FieldError>
        </Field>

        <Field>
          <FieldLabel htmlFor="customer_phone">
            Контакти(тел)<span className="text-destructive">*</span>
          </FieldLabel>
          <Input
            id="customer_phone"
            type="text"
            inputMode="tel"
            placeholder="+380 XX XXX XX XX"
            {...register('customer_phone')}
            autoComplete="off"
          />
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
