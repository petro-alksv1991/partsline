'use client';

import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { PhoneInput } from '@/components/ui/phone-input';
import { Field, FieldError, FieldGroup, FieldLabel, FieldTitle } from '@/components/ui/field';
import { customerInfoSchema, type CustomerInfoFormValues } from '@/validators/appointment.schema';
import { cn } from '@/lib/utils';

type CustomerInfoFormProps = {
  defaultValues: CustomerInfoFormValues;
  onChange: (values: CustomerInfoFormValues, isValid: boolean) => void;
};

export function CustomerInfoForm({ defaultValues, onChange }: CustomerInfoFormProps) {
  const form = useForm<CustomerInfoFormValues>({
    resolver: zodResolver(customerInfoSchema),
    defaultValues,
    mode: 'onChange',
  });

  const { errors } = form.formState;

  useEffect(() => {
    const subscription = form.watch((values) => {
      const parsed = customerInfoSchema.safeParse(values);
      onChange(values as CustomerInfoFormValues, parsed.success);
    });

    return () => subscription.unsubscribe();
  }, [form, onChange]);

  return (
    <section className="flex flex-col rounded-2xl border border-gray-200 bg-white p-3 shadow-sm sm:p-6">
      <h3 className="mb-1 text-base font-bold text-gray-900 sm:text-lg">3. Vos informations</h3>
      <p className="mb-3 text-sm text-gray-600 sm:mb-4">
        Vérifiez vos coordonnées avant de continuer.
      </p>

      <form autoComplete="off" noValidate onSubmit={(event) => event.preventDefault()}>
        <FieldGroup>
          <Field data-invalid={!!errors.appointmentName || undefined}>
            <FieldTitle>
              Nom <span className="text-destructive">*</span>
            </FieldTitle>
            <Input
              id="appointmentName"
              aria-invalid={!!errors.appointmentName || undefined}
              autoComplete="off"
              {...form.register('appointmentName')}
            />
            <FieldError
              errors={
                errors.appointmentName ? [{ message: errors.appointmentName.message }] : undefined
              }
            />
          </Field>

          <Field data-invalid={!!errors.phone || undefined}>
            <FieldLabel htmlFor="appointment_phone">
              Numéro de contact <span className="text-destructive">*</span>
            </FieldLabel>
            <Controller
              control={form.control}
              name="phone"
              render={({ field }) => (
                <PhoneInput
                  id="appointment_phone"
                  placeholder="xxxxxxxxx"
                  aria-invalid={!!errors.phone || undefined}
                  value={field.value}
                  onChange={field.onChange}
                  autoComplete="off"
                />
              )}
            />
            <FieldError errors={errors.phone ? [{ message: errors.phone.message }] : undefined} />
          </Field>

          <Field data-invalid={!!errors.carNumber || undefined}>
            <FieldLabel htmlFor="appointment_car_number">
              Numéro d&apos;immatriculation <span className="text-destructive">*</span>
            </FieldLabel>
            <Input
              id="appointment_car_number"
              placeholder="AA-123-BB"
              aria-invalid={!!errors.carNumber || undefined}
              {...form.register('carNumber')}
              autoComplete="off"
            />
            <FieldError
              errors={errors.carNumber ? [{ message: errors.carNumber.message }] : undefined}
            />
          </Field>

          <Field data-invalid={!!errors.description || undefined}>
            <FieldLabel htmlFor="appointment_description">
              Précisez ce qu&apos;il faut faire
            </FieldLabel>
            <Textarea
              id="appointment_description"
              rows={3}
              aria-invalid={!!errors.description || undefined}
              {...form.register('description')}
              autoComplete="off"
            />
            <FieldError
              errors={errors.description ? [{ message: errors.description.message }] : undefined}
            />
          </Field>
        </FieldGroup>
      </form>
    </section>
  );
}
