'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Field,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useModal } from '@/context/ModalContext'
import { TrashIcon } from 'lucide-react'

export type EventFormData = {
  carNumber: string
  clientName: string
  phone: string
  time: string
  description: string
}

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

  const [form, setForm] = useState<EventFormData>({
    carNumber: initialData?.carNumber ?? '',
    clientName: initialData?.clientName ?? '',
    phone: initialData?.phone ?? '',
    time: initialData?.time ?? '',
    description: initialData?.description ?? '',
  })

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    onSave(form)
    closeModal()
  }

  function handleDelete() {
    onDelete?.()
    closeModal()
  }

  return (
    <form onSubmit={handleSubmit}>
      <FieldGroup>
        <div className="grid grid-cols-2 gap-4">
          <Field>
            <FieldLabel htmlFor="carNumber">Номер машини</FieldLabel>
            <Input
              id="carNumber"
              name="carNumber"
              placeholder="AA 1234 BB"
              value={form.carNumber}
              onChange={handleChange}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="time">Час</FieldLabel>
            <Input
              id="time"
              name="time"
              type="time"
              value={form.time}
              onChange={handleChange}
              required
            />
          </Field>
        </div>

        <Field>
          <FieldLabel htmlFor="clientName">Клієнт</FieldLabel>
          <Input
            id="clientName"
            name="clientName"
            placeholder="Ім'я клієнта"
            value={form.clientName}
            onChange={handleChange}
            required
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="phone">Телефон</FieldLabel>
          <Input
            id="phone"
            name="phone"
            type="tel"
            placeholder="+380 00 000 0000"
            value={form.phone}
            onChange={handleChange}
            required
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="description">Опис</FieldLabel>
          <Textarea
            id="description"
            name="description"
            placeholder="Опис роботи..."
            rows={3}
            value={form.description}
            onChange={handleChange}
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
            <Button type="submit">Зберегти</Button>
          </div>
        </Field>
      </FieldGroup>
    </form>
  )
}
