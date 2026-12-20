'use client';

import { useEffect, useState, useTransition } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { getTranslations, saveTranslations } from '@/actions/admin/translation.action';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldGroup, FieldLabel, FieldSet, FieldLegend } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useModal } from '@/context/ModalContext';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';
import {
  TRANSLATION_LOCALES,
  TRANSLATION_LOCALE_LABELS,
  translationsSchema,
  type TranslatableEntity,
  type TranslationsFormValues,
} from '@/validators/translation.schema';

const EMPTY: TranslationsFormValues = {
  uk: { name: '', description: '' },
  pl: { name: '', description: '' },
  ro: { name: '', description: '' },
};

type TranslationsFormProps = {
  entity: TranslatableEntity;
  id: number;
  withDescription: boolean;
  onSaved?: () => void;
};

function TranslationsForm({ entity, id, withDescription, onSaved }: TranslationsFormProps) {
  const { closeModal } = useModal();
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();

  const { control, handleSubmit, reset } = useForm<TranslationsFormValues>({
    resolver: zodResolver(translationsSchema),
    defaultValues: EMPTY,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await getTranslations(entity, id);
      if (cancelled) return;
      if (await handleAdminActionResult(result)) return;
      if (result.status !== Status.SUCCESS || !('data' in result)) {
        toast.error(result.message);
        closeModal();
        return;
      }
      reset(result.data as TranslationsFormValues);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [entity, id, reset, closeModal]);

  function onSubmit(data: TranslationsFormValues) {
    startTransition(async () => {
      const result = await saveTranslations(entity, id, data);
      if (await handleAdminActionResult(result)) return;
      if (result?.status === Status.ERROR) {
        toast.error(result.message);
        return;
      }
      toast.success(result?.message ?? 'Переклади збережено');
      closeModal();
      onSaved?.();
    });
  }

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Spinner />
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <FieldGroup>
        <p className="text-sm text-muted-foreground">
          Порожня назва — переклад для цієї мови не зберігається.
        </p>
        {TRANSLATION_LOCALES.map((locale) => (
          <FieldSet key={locale} className="rounded-md border p-3">
            <FieldLegend variant="label">
              {TRANSLATION_LOCALE_LABELS[locale]}{' '}
              <span className="uppercase text-muted-foreground">({locale})</span>
            </FieldLegend>
            <Controller
              control={control}
              name={`${locale}.name`}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor={`translation-${locale}-name`}>Назва</FieldLabel>
                  <Input
                    {...field}
                    id={`translation-${locale}-name`}
                    autoComplete="off"
                    aria-invalid={fieldState.invalid || undefined}
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />
            {withDescription && (
              <Controller
                control={control}
                name={`${locale}.description`}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid || undefined}>
                    <FieldLabel htmlFor={`translation-${locale}-description`}>Опис</FieldLabel>
                    <Textarea
                      {...field}
                      value={field.value ?? ''}
                      id={`translation-${locale}-description`}
                      rows={3}
                      aria-invalid={fieldState.invalid || undefined}
                    />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />
            )}
          </FieldSet>
        ))}

        <Field orientation="horizontal" className="justify-end">
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={closeModal} disabled={isPending}>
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

/** Opens a modal for editing name (and optionally description) translations of an entity. */
export function useTranslationsModal(onSaved?: () => void) {
  const { openModal } = useModal();

  return (entity: TranslatableEntity, item: { id: number; name: string }) => {
    openModal(
      <TranslationsForm
        entity={entity}
        id={item.id}
        withDescription={entity === 'category'}
        onSaved={onSaved}
      />,
      {
        title: `Переклади: ${item.name}`,
        className: 'sm:max-w-lg max-h-[90vh] overflow-y-auto',
      },
    );
  };
}
