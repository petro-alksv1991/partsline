'use client';

import { useEffect, useTransition } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { createAttribute, updateAttribute, type AttributeListItem } from '@/actions/admin/attribute.action';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { useModal } from '@/context/ModalContext';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';
import { attributeFormSchema, type AttributeFormInput } from '@/validators/attribute.schema';

type AttributeFormTarget = Pick<AttributeListItem, 'id' | 'name' | 'slug'>;

function AttributeForm({
  attribute,
  onSuccess,
}: {
  attribute?: AttributeFormTarget;
  onSuccess: () => void;
}) {
  const { closeModal } = useModal();
  const [isPending, startTransition] = useTransition();

  const {
    control,
    handleSubmit,
    trigger,
    formState: { isValid },
  } = useForm<AttributeFormInput>({
    resolver: zodResolver(attributeFormSchema),
    mode: 'onChange',
    defaultValues: {
      name: attribute?.name ?? '',
      slug: attribute?.slug ?? '',
    },
  });

  useEffect(() => {
    if (attribute) void trigger();
  }, [attribute, trigger]);

  function onSubmit(data: AttributeFormInput) {
    startTransition(async () => {
      const result = attribute
        ? await updateAttribute(attribute.id, data)
        : await createAttribute(data);
      if (await handleAdminActionResult(result)) return;
      if (result?.status === Status.ERROR) {
        toast.error(result.message);
        return;
      }
      toast.success(result?.message ?? 'Збережено');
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
              <FieldLabel htmlFor="attribute-name">
                Назва<span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                {...field}
                id="attribute-name"
                aria-invalid={fieldState.invalid || undefined}
                autoComplete="off"
                placeholder="Бренд"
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
              <FieldLabel htmlFor="attribute-slug">Slug</FieldLabel>
              <Input
                {...field}
                id="attribute-slug"
                aria-invalid={fieldState.invalid || undefined}
                autoComplete="off"
                placeholder="brand"
              />
              <FieldDescription>Якщо порожньо, slug згенерується з назви.</FieldDescription>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />

        <Field orientation="horizontal" className="justify-end">
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={closeModal} disabled={isPending}>
              Скасувати
            </Button>
            <Button type="submit" disabled={!isValid || isPending}>
              {isPending && <Spinner data-icon="inline-start" />}
              Зберегти
            </Button>
          </div>
        </Field>
      </FieldGroup>
    </form>
  );
}

export function useAttributeCreateModal(onCreated: () => void) {
  const { openModal } = useModal();

  return () => {
    openModal(<AttributeForm onSuccess={onCreated} />, {
      title: 'Новий фільтр',
      className: 'sm:max-w-lg',
    });
  };
}

export function useAttributeEditModal(onUpdated: () => void) {
  const { openModal } = useModal();

  return (attribute: AttributeFormTarget) => {
    openModal(<AttributeForm attribute={attribute} onSuccess={onUpdated} />, {
      title: 'Редагувати фільтр',
      className: 'sm:max-w-lg',
    });
  };
}
