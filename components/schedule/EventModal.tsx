'use client'

import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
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

const eventSchema = z.object({
  carNumber: z.string().min(1, 'Введіть номер машини'),
  clientName: z.string().min(1, "Введіть ім'я клієнта"),
  phone: z
    .string()
    .min(1, 'Введіть номер телефону')
    .regex(
      /^\+?[0-9\s\-().]{7,20}$/,
      'Невірний формат номера телефону'
    ),
  time: z.string().min(1, 'Введіть час'),
  description: z.string(),
})

export type EventFormData = z.infer<typeof eventSchema>

type EventModalProps = {
  initialData?: Partial<EventFormData>
  isEditing?: boolean
  onSave: (data: EventFormData) => void
  onDelete?: () => void
}

export function EventModal({
  initialData,
  isEditing = false,
  onSave,
  onDelete,
}: EventModalProps) {
  const { closeModal } = useModal()

  const {
    register,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm<EventFormData>({
    resolver: zodResolver(eventSchema),
    mode: 'onChange',
    defaultValues: {
      carNumber: initialData?.carNumber ?? '',
      clientName: initialData?.clientName ?? '',
      phone: initialData?.phone ?? '',
      time: initialData?.time ?? '',
      description: initialData?.description ?? '',
    },
  })

  function onSubmit(data: EventFormData) {
    console.log('data', data)
    onSave(data)
    closeModal()
  }

  function handleDelete() {
    onDelete?.()
    closeModal()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <FieldGroup>
        <div className="grid grid-cols-2 gap-2">
          <Field>
            <FieldLabel htmlFor="carNumber">Номер машини</FieldLabel>
            <Input
              id="carNumber"
              placeholder="AA 1234 BB"
              {...register('carNumber')}
            />
            <FieldError>{errors.carNumber?.message}</FieldError>
          </Field>
          <Field>
            <FieldLabel htmlFor="time">Час</FieldLabel>
            <Input
              id="time"
              type="time"
              {...register('time')}
            />
            <FieldError>{errors.time?.message}</FieldError>
          </Field>
        </div>

        <Field>
          <FieldLabel htmlFor="clientName">Клієнт</FieldLabel>
          <Input
            id="clientName"
            placeholder="Ім'я клієнта"
            {...register('clientName')}
          />
          <FieldError>{errors.clientName?.message}</FieldError>
        </Field>

        <Field>
          <FieldLabel htmlFor="phone">Телефон</FieldLabel>
          <Input
            id="phone"
            type="tel"
            placeholder="+380 00 000 0000"
            {...register('phone')}
          />
          <FieldError>{errors.phone?.message}</FieldError>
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
