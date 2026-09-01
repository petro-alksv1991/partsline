'use client';

import { useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import {
  fluidSpecFormSchema,
  type FluidSpecFormValues,
} from '@/validators/oil.schema';
import {
  createFluidSpec,
  updateFluidSpec,
  type FluidSpecWithCar,
} from '@/actions/admin/oil.action';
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

type OilFormProps = {
  fluidSpec?: FluidSpecWithCar;
  car?: FluidSpecWithCar['car'];
};

export default function OilForm({ fluidSpec, car }: OilFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const isEditing = !!fluidSpec;
  const sourceCar = fluidSpec?.car ?? car;

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FluidSpecFormValues>({
    resolver: zodResolver(fluidSpecFormSchema),
    defaultValues: {
      brand: sourceCar?.brand ?? '',
      model: sourceCar?.model ?? '',
      engineCode: sourceCar?.engineCode ?? '',
      generation: sourceCar?.generation ?? '',
      yearFrom: sourceCar?.yearFrom ?? '',
      yearTo: sourceCar?.yearTo ?? '',
      volumeFrom: fluidSpec?.volumeFrom ?? '',
      volumeTo: fluidSpec?.volumeTo ?? '',
      viscosity1: fluidSpec?.viscosities[0] ?? '',
      viscosity2: fluidSpec?.viscosities[1] ?? '',
    },
  });

  function onSubmit(data: FluidSpecFormValues) {
    startTransition(async () => {
      const result = await runAdminAction(() =>
        isEditing
          ? updateFluidSpec(fluidSpec.id, data)
          : createFluidSpec(data, car?.id),
      );
      if (!result) return;

      if (result.status === Status.ERROR) {
        toast.error(result.message);
        return;
      }

      toast.success(result.message);
      router.push('/admin/oil');
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className="rounded-lg border bg-white p-4 sm:p-6">
        <FieldGroup>
          <Field data-invalid={!!errors.brand}>
            <FieldLabel htmlFor="brand">
              Марка <span className="text-destructive">*</span>
            </FieldLabel>
            <Input id="brand" aria-invalid={!!errors.brand} {...register('brand')} />
            <FieldError>{errors.brand?.message}</FieldError>
          </Field>

          <Field data-invalid={!!errors.model}>
            <FieldLabel htmlFor="model">
              Модель <span className="text-destructive">*</span>
            </FieldLabel>
            <Input id="model" aria-invalid={!!errors.model} {...register('model')} />
            <FieldError>{errors.model?.message}</FieldError>
          </Field>

          <Field data-invalid={!!errors.engineCode}>
            <FieldLabel htmlFor="engineCode">
              Код двигуна <span className="text-destructive">*</span>
            </FieldLabel>
            <Input
              id="engineCode"
              aria-invalid={!!errors.engineCode}
              {...register('engineCode')}
            />
            <FieldError>{errors.engineCode?.message}</FieldError>
          </Field>

          <Field data-invalid={!!errors.generation}>
            <FieldLabel htmlFor="generation">Кузов</FieldLabel>
            <Input
              id="generation"
              aria-invalid={!!errors.generation}
              {...register('generation')}
            />
            <FieldError>{errors.generation?.message}</FieldError>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field data-invalid={!!errors.yearFrom}>
              <FieldLabel htmlFor="yearFrom">
                Рік від <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="yearFrom"
                aria-invalid={!!errors.yearFrom}
                {...register('yearFrom')}
              />
              <FieldError>{errors.yearFrom?.message}</FieldError>
            </Field>
            <Field data-invalid={!!errors.yearTo}>
              <FieldLabel htmlFor="yearTo">
                Рік до <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="yearTo"
                aria-invalid={!!errors.yearTo}
                {...register('yearTo')}
              />
              <FieldError>{errors.yearTo?.message}</FieldError>
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field data-invalid={!!errors.volumeFrom}>
              <FieldLabel htmlFor="volumeFrom">
                Літри від <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="volumeFrom"
                aria-invalid={!!errors.volumeFrom}
                {...register('volumeFrom')}
              />
              <FieldError>{errors.volumeFrom?.message}</FieldError>
            </Field>
            <Field data-invalid={!!errors.volumeTo}>
              <FieldLabel htmlFor="volumeTo">
                Літри до <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="volumeTo"
                aria-invalid={!!errors.volumeTo}
                {...register('volumeTo')}
              />
              <FieldError>{errors.volumeTo?.message}</FieldError>
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field data-invalid={!!errors.viscosity1}>
              <FieldLabel htmlFor="viscosity1">
                Вʼязкість 1 <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="viscosity1"
                aria-invalid={!!errors.viscosity1}
                placeholder="5W-30"
                {...register('viscosity1')}
              />
              <FieldError>{errors.viscosity1?.message}</FieldError>
            </Field>
            <Field data-invalid={!!errors.viscosity2}>
              <FieldLabel htmlFor="viscosity2">Вʼязкість 2</FieldLabel>
              <Input
                id="viscosity2"
                aria-invalid={!!errors.viscosity2}
                placeholder="0W-20"
                {...register('viscosity2')}
              />
              <FieldError>{errors.viscosity2?.message}</FieldError>
            </Field>
          </div>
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
