'use client';

import { useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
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
import { dossierSchema, type DossierFormValues } from '@/validators/dossier.schema';
import { createDossier } from '@/actions/admin/dossier.action';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';

type DossierCreateFormProps = {
  onCreated: () => void;
};

function DossierCreateForm({ onCreated }: DossierCreateFormProps) {
  const { closeModal } = useModal();
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm<DossierFormValues>({
    resolver: zodResolver(dossierSchema),
    mode: 'onChange',
    defaultValues: {
      carBrand: '',
      carNumber: '',
      phone: '',
      email: '',
    },
  });

  function onSubmit(data: DossierFormValues) {
    startTransition(async () => {
      const result = await createDossier(data);
      if (await handleAdminActionResult(result)) return;

      if (result?.status === Status.ERROR) {
        toast.error(result.message);
        return;
      }

      toast.success(result?.message ?? 'Досьє створено');
      closeModal();
      onCreated();
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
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
          <FieldLabel htmlFor="phone">
            Номер телефона<span className="text-destructive">*</span>
          </FieldLabel>
          <Input
            id="phone"
            type="text"
            inputMode="tel"
            placeholder="+380 XX XXX XX XX"
            autoComplete="off"
            {...register('phone')}
          />
          <FieldError>{errors.phone?.message}</FieldError>
        </Field>

        <Field>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            id="email"
            type="email"
            placeholder="client@example.com"
            autoComplete="off"
            {...register('email')}
          />
          <FieldError>{errors.email?.message}</FieldError>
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
    openModal(<DossierCreateForm onCreated={onCreated} />, {
      title: 'Створити досьє',
      className: 'sm:max-w-lg',
    });
  };
}
