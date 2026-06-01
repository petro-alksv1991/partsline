'use client';

import { useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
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
import { updateDossier } from '@/actions/admin/dossier.action';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';

const dossierEditFormSchema = z.object({
  carBrand: z.string(),
  carNumber: z.string().min(1, 'Введіть номер машини'),
  customer_phone: z
    .string()
    .min(1, 'Введіть номер телефону')
    .regex(
      /^\+?[0-9\s\-().]{7,20}$/,
      'Невірний формат номера телефону',
    ),
  contact_email: z.union([
    z.literal(''),
    z.string().email('Невірний формат email'),
  ]),
});

type DossierEditFormValues = z.infer<typeof dossierEditFormSchema>;

type DossierEditFormProps = {
  dossier: Dossier;
  onUpdated: () => void;
};

function DossierEditForm({ dossier, onUpdated }: DossierEditFormProps) {
  const { closeModal } = useModal();
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm<DossierEditFormValues>({
    resolver: zodResolver(dossierEditFormSchema),
    mode: 'onChange',
    defaultValues: {
      carBrand: dossier.carBrand ?? '',
      carNumber: dossier.carNumber,
      customer_phone: dossier.phone,
      contact_email: dossier.email ?? '',
    },
  });

  function onSubmit(data: DossierEditFormValues) {
    startTransition(async () => {
      const result = await updateDossier(dossier.id, {
        carBrand: data.carBrand,
        carNumber: data.carNumber,
        phone: data.customer_phone,
        email: data.contact_email,
      });
      if (await handleAdminActionResult(result)) return;

      if (result?.status === Status.ERROR) {
        toast.error(result.message);
        return;
      }

      toast.success(result?.message ?? 'Досьє оновлено');
      closeModal();
      onUpdated();
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate autoComplete="off">
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="edit-carBrand">Марка машини</FieldLabel>
          <Input
            id="edit-carBrand"
            placeholder="Toyota"
            {...register('carBrand')}
          />
          <FieldError>{errors.carBrand?.message}</FieldError>
        </Field>

        <Field>
          <FieldLabel htmlFor="edit-carNumber">
            Номер машини<span className="text-destructive">*</span>
          </FieldLabel>
          <Input
            id="edit-carNumber"
            placeholder="AA 1234 BB"
            {...register('carNumber')}
          />
          <FieldError>{errors.carNumber?.message}</FieldError>
        </Field>

        <Field>
          <FieldLabel htmlFor="edit-customer_phone">
            контакти(тел)<span className="text-destructive">*</span>
          </FieldLabel>
          <Input
            id="edit-customer_phone"
            type="text"
            inputMode="tel"
            placeholder="+380 XX XXX XX XX"
            {...register('customer_phone')}
            autoComplete="off"
          />
          <FieldError>{errors.customer_phone?.message}</FieldError>
        </Field>

        <Field>
          <FieldLabel htmlFor="edit-contact_email">Пошта</FieldLabel>
          <Input
            id="edit-contact_email"
            type="text"
            inputMode="email"
            placeholder="Email"
            {...register('contact_email')}
            autoComplete="off"
          />
          <FieldError>{errors.contact_email?.message}</FieldError>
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

export function useDossierEditModal(onUpdated: () => void) {
  const { openModal } = useModal();

  return (dossier: Dossier) => {
    openModal(<DossierEditForm dossier={dossier} onUpdated={onUpdated} />, {
      title: 'Редагувати досьє',
      className: 'sm:max-w-lg',
    });
  };
}
