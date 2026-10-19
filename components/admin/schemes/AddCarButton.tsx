'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import type { TecDocMake, TecDocModelSeries } from '@/lib/tecdoc'
import { Button } from '@/components/ui/button'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@/components/ui/combobox'
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { useModal } from '@/context/ModalContext'
import {
  createSchemeCar,
  updateSchemeCar,
  type SchemeCarListItem,
} from '@/actions/admin/scheme-car.action'
import { handleAdminActionResult } from '@/utils/admin/admin-action.client'
import { Status } from '@/utils/common/status-action.utils'
import {
  formatSchemeCarYearInput,
  schemeCarSchema,
  type SchemeCarFormValues,
} from '@/validators/scheme-car.schema'

type CatalogOption = {
  value: number
  label: string
}

function toMakeOption(make: TecDocMake): CatalogOption {
  return { value: make.mfrId, label: make.mfrName }
}

function toModelOption(model: TecDocModelSeries): CatalogOption {
  return { value: model.vehicleModelSeriesId, label: model.vehicleModelSeriesName }
}

function CatalogCombobox({
  id,
  items,
  inputValue,
  selectedId,
  onInputValueChange,
  onSelect,
  disabled,
  loading,
  placeholder,
  invalid,
}: {
  id: string
  items: CatalogOption[]
  inputValue: string
  selectedId: number | null
  onInputValueChange: (value: string) => void
  onSelect: (option: CatalogOption) => void
  disabled?: boolean
  loading?: boolean
  placeholder: string
  invalid?: boolean
}) {
  const selected = useMemo(() => {
    const match = items.find((item) => item.value === selectedId)
    if (match) return match
    if (!inputValue) return null
    return { value: -1, label: inputValue }
  }, [items, selectedId, inputValue])

  return (
    <Combobox
      items={items}
      inputValue={inputValue}
      onInputValueChange={onInputValueChange}
      value={selected}
      onValueChange={(option) => {
        if (option && option.value > 0) onSelect(option)
      }}
      isItemEqualToValue={(item, current) => item.value === current.value}
      disabled={disabled}
    >
      <ComboboxInput
        id={id}
        placeholder={loading ? 'Завантаження…' : placeholder}
        disabled={disabled}
        showClear
        aria-invalid={invalid || undefined}
        className="w-full"
      />
      <ComboboxContent>
        <ComboboxEmpty>
          {loading ? 'Завантаження…' : 'Нічого не знайдено'}
        </ComboboxEmpty>
        <ComboboxList>
          {(item: CatalogOption) => (
            <ComboboxItem key={item.value} value={item}>
              {item.label}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}

export function AddCarForm({
  car,
  onSaved,
}: {
  car?: SchemeCarListItem
  onSaved?: () => void
}) {
  const { closeModal } = useModal()
  const [isPending, startTransition] = useTransition()
  const [makes, setMakes] = useState<CatalogOption[]>([])
  const [models, setModels] = useState<CatalogOption[]>([])
  const [loadingMakes, setLoadingMakes] = useState(true)
  const [loadingModels, setLoadingModels] = useState(false)

  const {
    control,
    handleSubmit,
    setValue,
    trigger,
    watch,
    formState: { errors, isValid },
  } = useForm<SchemeCarFormValues>({
    resolver: zodResolver(schemeCarSchema),
    mode: 'onChange',
    defaultValues: {
      brand: car?.brand ?? '',
      mfrId: car?.mfrId ?? null,
      model: car?.model ?? '',
      modelSeriesId: car?.modelSeriesId ?? null,
      year: car?.year ?? '',
      engineCode: car?.engineCode ?? '',
    },
  })

  const mfrId = watch('mfrId')
  const modelSeriesId = watch('modelSeriesId')

  useEffect(() => {
    if (car) void trigger()
  }, [car, trigger])

  useEffect(() => {
    const controller = new AbortController()
    setLoadingMakes(true)
    fetch('/api/vehicles/makes', { signal: controller.signal })
      .then((response) => response.json())
      .then((data) => {
        if (data.ok) setMakes((data.makes as TecDocMake[]).map(toMakeOption))
        else toast.error(data.error || 'Не вдалося завантажити марки')
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        toast.error('Не вдалося завантажити марки')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingMakes(false)
      })

    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!mfrId) {
      setModels([])
      return
    }

    const controller = new AbortController()
    setLoadingModels(true)
    setModels([])
    fetch(`/api/vehicles/models?mfrId=${mfrId}`, { signal: controller.signal })
      .then((response) => response.json())
      .then((data) => {
        if (data.ok) setModels((data.models as TecDocModelSeries[]).map(toModelOption))
        else toast.error(data.error || 'Не вдалося завантажити моделі')
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        toast.error('Не вдалося завантажити моделі')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingModels(false)
      })

    return () => controller.abort()
  }, [mfrId])

  function onSubmit(data: SchemeCarFormValues) {
    startTransition(async () => {
      const result = car
        ? await updateSchemeCar(car.id, data)
        : await createSchemeCar(data)
      if (await handleAdminActionResult(result)) return
      if (result.status === Status.ERROR) {
        toast.error(result.message)
        return
      }
      toast.success(result.message)
      onSaved?.()
      closeModal()
    })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate autoComplete="off">
      <FieldGroup>
        <Controller
          control={control}
          name="brand"
          render={({ field }) => (
            <Field data-invalid={!!errors.brand || undefined}>
              <FieldLabel htmlFor="scheme-car-brand">
                Марка<span className="text-destructive">*</span>
              </FieldLabel>
              <CatalogCombobox
                id="scheme-car-brand"
                items={makes}
                inputValue={field.value}
                selectedId={mfrId}
                loading={loadingMakes}
                placeholder="Марка"
                invalid={!!errors.brand}
                onInputValueChange={(text) => {
                  const match = makes.find((item) => item.label === text)
                  const nextMfrId = match?.value ?? null
                  if (nextMfrId !== mfrId) {
                    setValue('model', '', { shouldValidate: true })
                    setValue('modelSeriesId', null, { shouldValidate: true })
                  }
                  setValue('mfrId', nextMfrId, { shouldValidate: true })
                  field.onChange(text)
                }}
                onSelect={(option) => {
                  setValue('mfrId', option.value, { shouldValidate: true })
                  setValue('model', '', { shouldValidate: true })
                  setValue('modelSeriesId', null, { shouldValidate: true })
                  field.onChange(option.label)
                }}
              />
              <FieldError>{errors.brand?.message}</FieldError>
            </Field>
          )}
        />

        <Controller
          control={control}
          name="model"
          render={({ field }) => (
            <Field data-invalid={!!errors.model || undefined}>
              <FieldLabel htmlFor="scheme-car-model">
                Модель<span className="text-destructive">*</span>
              </FieldLabel>
              <CatalogCombobox
                id="scheme-car-model"
                items={models}
                inputValue={field.value}
                selectedId={modelSeriesId}
                loading={loadingModels}
                placeholder={mfrId ? 'Модель' : 'Введіть модель'}
                invalid={!!errors.model}
                onInputValueChange={(text) => {
                  const match = models.find((item) => item.label === text)
                  setValue('modelSeriesId', match?.value ?? null, { shouldValidate: true })
                  field.onChange(text)
                }}
                onSelect={(option) => {
                  setValue('modelSeriesId', option.value, { shouldValidate: true })
                  field.onChange(option.label)
                }}
              />
              <FieldError>{errors.model?.message}</FieldError>
            </Field>
          )}
        />

        <Controller
          control={control}
          name="year"
          render={({ field }) => (
            <Field data-invalid={!!errors.year || undefined}>
              <FieldLabel htmlFor="scheme-car-year">
                Рік<span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="scheme-car-year"
                inputMode="numeric"
                placeholder="dd-MM-YYYY"
                maxLength={10}
                aria-invalid={!!errors.year || undefined}
                name={field.name}
                ref={field.ref}
                value={field.value}
                onBlur={field.onBlur}
                onChange={(event) => field.onChange(formatSchemeCarYearInput(event.target.value))}
              />
              <FieldError>{errors.year?.message}</FieldError>
            </Field>
          )}
        />

        <Controller
          control={control}
          name="engineCode"
          render={({ field }) => (
            <Field data-invalid={!!errors.engineCode || undefined}>
              <FieldLabel htmlFor="scheme-car-engine">
                Код двигуна<span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="scheme-car-engine"
                placeholder="B47D20"
                aria-invalid={!!errors.engineCode || undefined}
                name={field.name}
                ref={field.ref}
                value={field.value}
                onBlur={field.onBlur}
                onChange={(event) =>
                  field.onChange(event.target.value)
                }
              />
              <FieldError>{errors.engineCode?.message}</FieldError>
            </Field>
          )}
        />

        <Field orientation="horizontal" className="justify-end">
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={closeModal}>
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
  )
}

export function AddCarButton({ onSaved }: { onSaved?: () => void }) {
  const { openModal } = useModal()

  return (
    <Button
      type="button"
      variant="outline"
      onClick={() =>
        openModal(<AddCarForm onSaved={onSaved} />, {
          title: 'Додати авто',
          className: 'sm:max-w-lg',
        })
      }
    >
      Додати авто
    </Button>
  )
}
