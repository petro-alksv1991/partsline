'use client';

import { useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { ServiceType } from '@prisma/client';

import {
  serviceTypeSchema,
  type ServiceTypeFormValues,
} from '@/validators/service-type.schema';
import {
  createServiceType,
  updateServiceType,
} from '@/actions/admin/service-type.action';
import { runAdminAction } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field';

type ServiceTypeFormProps = {
  serviceType?: ServiceType;
};

export default function ServiceTypeForm({ serviceType }: ServiceTypeFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const isEditing = !!serviceType;

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ServiceTypeFormValues>({
    resolver: zodResolver(serviceTypeSchema),
    defaultValues: {
      name: serviceType?.name ?? '',
      duration: serviceType?.duration ?? 0,
    },
  });

  function onSubmit(data: ServiceTypeFormValues) {
    startTransition(async () => {
      const result = await runAdminAction(() =>
        isEditing ? updateServiceType(serviceType.id, data) : createServiceType(data),
      );
      if (!result) return;

      if (result.status === Status.ERROR) {
        toast.error(result.message);
        return;
      }

      toast.success(result.message);
      router.push('/admin/service-type');
    });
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
        </FieldGroup>

        <div className="mt-6 flex gap-3">
          <Button type="submit" disabled={isPending}>
            {isPending && <Loader2 className="animate-spin" />}
            Зберегти
          </Button>
        </div>
      </div>
    </form>
  );
}
