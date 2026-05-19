import { Schedule } from '@prisma/client'
import { z } from 'zod'

export const eventSchema = z.object({
  carNumber: z.string().min(1, 'Введіть номер машини'),
  name: z.string().min(1, "Введіть ім'я клієнта"),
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

export type EventFormData = Omit<Schedule, 'id' | 'startDate' | 'endDate'>

export type CalendarEvent = {
  id: number
  title: string
  start: Date
  end: Date
  data: EventFormData
}
