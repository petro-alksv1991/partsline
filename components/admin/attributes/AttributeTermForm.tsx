'use client';

import { useEffect, useTransition } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import {
  createAttributeTerm,
  updateAttributeTerm,
  type AttributeTermItem,
} from '@/actions/admin/attribute.action';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { useModal } from '@/context/ModalContext';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';
import { attributeFormSchema, type AttributeFormInput } from '@/validators/attribute.schema';

type AttributeTermFormProps = {
  attributeId: number;
  term?: AttributeTermItem;
  onSuccess: (term?: AttributeTermItem) => void;
  closeOnSuccess?: boolean;
  showCancel?: boolean;
};

export function AttributeTermForm({
  attributeId,
  term,
  onSuccess,
  closeOnSuccess = false,
  showCancel = false,
}: AttributeTermFormProps) {
  const { closeModal } = useModal();
  const [isPending, startTransition] = useTransition();

  const {
    control,
    handleSubmit,
    reset,
    trigger,
    formState: { isValid },
  } = useForm<AttributeFormInput>({
    resolver: zodResolver(attributeFormSchema),
    mode: 'onChange',
    defaultValues: {
      name: term?.name ?? '',
      slug: term?.slug ?? '',
    },
  });

  useEffect(() => {
    if (term) void trigger();
  }, [term, trigger]);

  function onSubmit(data: AttributeFormInput) {
    startTransition(async () => {
      const result = term
        ? await updateAttributeTerm(attributeId, term.id, data)
        : await createAttributeTerm(attributeId, data);
      if (!result || (await handleAdminActionResult(result))) return;
      if (result.status === Status.ERROR) {
        toast.error(result.message);
        return;
      }
      if (result.status !== Status.SUCCESS) return;
      toast.success(result.message);
      const saved = result.data as AttributeTermItem | undefined;
      if (!term) reset({ name: '', slug: '' });
      if (closeOnSuccess) closeModal();
      onSuccess(saved);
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
              <FieldLabel htmlFor={term ? `term-name-${term.id}` : 'term-name'}>
                Назва<span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                {...field}
                id={term ? `term-name-${term.id}` : 'term-name'}
                aria-invalid={fieldState.invalid || undefined}
                autoComplete="off"
                placeholder="Bosch"
              />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />

        <Controller
          control={control}
          name="slug"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel htmlFor={term ? `term-slug-${term.id}` : 'term-slug'}>Slug</FieldLabel>
              <Input
                {...field}
                id={term ? `term-slug-${term.id}` : 'term-slug'}
                aria-invalid={fieldState.invalid || undefined}
                autoComplete="off"
                placeholder="bosch"
              />
              <FieldDescription>Якщо порожньо, slug згенерується з назви.</FieldDescription>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />

        <Field orientation="horizontal" className="justify-end">
          <div className="flex gap-2">
            {showCancel && (
              <Button type="button" variant="outline" onClick={closeModal} disabled={isPending}>
                Скасувати
              </Button>
            )}
            <Button type="submit" disabled={!isValid || isPending}>
              {isPending && <Spinner data-icon="inline-start" />}
              {term ? 'Зберегти' : 'Додати значення'}
            </Button>
          </div>
        </Field>
      </FieldGroup>
    </form>
  );
}

export function useAttributeTermEditModal(attributeId: number, onUpdated: () => void) {
  const { openModal } = useModal();

  return (term: AttributeTermItem) => {
    openModal(
      <AttributeTermForm
        attributeId={attributeId}
        term={term}
        closeOnSuccess
        showCancel
        onSuccess={() => onUpdated()}
      />,
      { title: 'Редагувати значення', className: 'sm:max-w-lg' },
    );
  };
}
