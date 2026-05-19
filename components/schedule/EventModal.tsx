'use client'

import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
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
import { eventSchema } from '@/validators/schedule-validators'
import { EventFormData } from '@/types/schedule.type'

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
  const [phoneReadOnly, setPhoneReadOnly] = useState(!isEditing)
  const phoneFieldName = useMemo(
    () => `contact-${Math.random().toString(36).slice(2, 10)}`,
    []
  )

  const {
    register,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm<EventFormData>({
    resolver: zodResolver(eventSchema),
    mode: 'onChange',
    defaultValues: {
      carNumber: initialData?.carNumber ?? '',
      name: initialData?.name ?? '',
      phone: initialData?.phone ?? '',
      time: initialData?.time ?? '',
      description: initialData?.description ?? '',
    },
  })

  function onSubmit(data: EventFormData) {
    onSave(data)
    closeModal()
  }

  function handleDelete() {
    onDelete?.()
    closeModal()
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      autoComplete="off"
      noValidate
    >
      {/* Honeypot fields to absorb browser autofill before the real phone field */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          width: 1,
          height: 1,
          padding: 0,
          margin: -1,
          overflow: 'hidden',
          clip: 'rect(0,0,0,0)',
          whiteSpace: 'nowrap',
          border: 0,
        }}
      >
        <input type="text" name="username" tabIndex={-1} autoComplete="username" />
        <input type="password" name="password" tabIndex={-1} autoComplete="new-password" />
        <input type="tel" name="phone" tabIndex={-1} autoComplete="tel" />
        <input type="email" name="email" tabIndex={-1} autoComplete="email" />
      </div>
      <FieldGroup>
        <div className="grid grid-cols-2 gap-2">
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
            <FieldLabel htmlFor="time">Час<span className="text-destructive">*</span></FieldLabel>
            <Input
              id="time"
              type="time"
              {...register('time')}
            />
            <FieldError>{errors.time?.message}</FieldError>
          </Field>
        </div>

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
          <FieldLabel htmlFor={phoneFieldName}>Телефон<span className="text-destructive">*</span></FieldLabel>
          <Input
            {...register('phone')}
            id={phoneFieldName}
            name={phoneFieldName}
            type="text"
            inputMode="tel"
            placeholder="+380 00 000 0000"
            autoComplete="off"
            spellCheck="false"
            readOnly={phoneReadOnly}
            onFocus={() => setPhoneReadOnly(false)}
            aria-autocomplete="none"
            data-lpignore="true"
            data-1p-ignore="true"
            data-bwignore="true"
            data-form-type="other"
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
