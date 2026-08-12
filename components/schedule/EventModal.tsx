'use client'

import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import moment from 'moment'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/date-picker'
import { TimePicker } from '@/components/ui/time-picker'
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useModal } from '@/context/ModalContext'
import { TrashIcon } from 'lucide-react'
import { eventSchema, DEFAULT_EVENT_DURATION } from '@/validators/schedule.schema'
import { EventFormData } from '@/types/schedule.type'

type EventModalProps = {
  initialData?: Partial<EventFormData>
  durationMinutes?: number
  isEditing?: boolean
  serviceTypeNames?: string[]
  isPendingOnlineRequest?: boolean
  onSave: (data: EventFormData, durationMinutes: number) => void
  onAccept?: () => void
  onReject?: () => void
  onDelete?: () => void
}

export function EventModal({
  initialData,
  durationMinutes = DEFAULT_EVENT_DURATION,
  isEditing = false,
  serviceTypeNames = [],
  isPendingOnlineRequest = false,
  onSave,
  onAccept,
  onReject,
  onDelete,
}: EventModalProps) {
  const { closeModal } = useModal()

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm<EventFormData>({
    resolver: zodResolver(eventSchema),
    mode: 'onChange',
    defaultValues: {
      date: initialData?.date ?? new Date(),
      time: initialData?.time ?? moment().format('HH:mm'),
      carNumber: initialData?.carNumber ?? '',
      name: initialData?.name ?? '',
      customer_phone: initialData?.customer_phone ?? '',
      description: initialData?.description ?? '',
    },
  })

  function onSubmit(data: EventFormData) {
    onSave(data, durationMinutes)
    closeModal()
  }

  function handleDelete() {
    onDelete?.()
    closeModal()
  }

  function handleAccept() {
    onAccept?.()
    closeModal()
  }

  function handleReject() {
    onReject?.()
    closeModal()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      {isPendingOnlineRequest && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-medium">Новий онлайн-запис</p>
          <p className="mt-1 text-amber-800">
            Клієнт надіслав запит на запис. Підтвердіть або відхиліть його.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" onClick={handleAccept}>
              Підтвердити
            </Button>
            <Button type="button" variant="outline" onClick={handleReject}>
              Відхилити
            </Button>
          </div>
        </div>
      )}

      <FieldGroup>
        <Field data-invalid={!!errors.date || undefined}>
          <FieldLabel>Дата</FieldLabel>
          <Controller
            control={control}
            name="date"
            render={({ field }) => (
              <DatePicker
                value={field.value}
                onChange={field.onChange}
                aria-invalid={!!errors.date || undefined}
              />
            )}
          />
          <FieldError>{errors.date?.message}</FieldError>
        </Field>

        <Field data-invalid={!!errors.time || undefined}>
          <FieldLabel htmlFor="time">Час</FieldLabel>
          <Controller
            control={control}
            name="time"
            render={({ field }) => (
              <TimePicker
                id="time"
                value={field.value}
                onChange={field.onChange}
                aria-invalid={!!errors.time || undefined}
              />
            )}
          />
          <FieldError>{errors.time?.message}</FieldError>
        </Field>

        {serviceTypeNames.length > 0 && (
          <Field>
            <FieldLabel>Послуги</FieldLabel>
            <ul className="flex flex-col gap-1.5">
              {serviceTypeNames.map((name) => (
                <li
                  key={name}
                  className="rounded-md border bg-muted px-3 py-2 text-sm"
                >
                  {name}
                </li>
              ))}
            </ul>
          </Field>
        )}

        <Field>
          <FieldLabel htmlFor="carNumber">Номер машини<span className="text-destructive">*</span></FieldLabel>
          <Input
            id="carNumber"
            placeholder="AA 1234 BB"
            {...register('carNumber')}
          />
          <FieldError>{errors.carNumber?.message}</FieldError>
        </Field>

        <Field>
          <FieldLabel htmlFor="name">Клієнт<span className="text-destructive">*</span></FieldLabel>
          <Input
            id="name"
            placeholder="Ім'я клієнта"
            {...register('name')}
          />
          <FieldError>{errors.name?.message}</FieldError>
        </Field>

        <Field>
          <FieldLabel  htmlFor="customer-phone">Контакти клієнта<span className="text-destructive">*</span></FieldLabel>
          <Input
            id="customer_phone"
            type="text"
            inputMode="tel"
            placeholder="+380 XX XXX XX XX"
            autoComplete='off'
            {...register('customer_phone')}            
          />
          <FieldError>{errors.customer_phone?.message}</FieldError>
        </Field>

        <Field>
          <FieldLabel htmlFor="description">Опис</FieldLabel>
          <Textarea
            id="description"
            placeholder="Опис роботи..."
            rows={3}
            {...register('description')}
          />
        </Field>

        <Field orientation="horizontal" className="justify-between">
          <div>
            {isEditing && onDelete && (
              <Button
                type="button"
                variant="destructive"
                onClick={handleDelete}
              >
                <TrashIcon data-icon="inline-start" />
                Видалити
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={closeModal}>
              Скасувати
            </Button>
            <Button type="submit" disabled={!isValid}>Зберегти</Button>
          </div>
        </Field>
      </FieldGroup>
    </form>
  )
}
