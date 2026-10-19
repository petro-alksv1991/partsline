import moment from 'moment'
import { z } from 'zod'

const YEAR_MIN = 1900

export const schemeCarSchema = z.object({
  brand: z.string().trim().min(1, 'Марка обовʼязкова'),
  mfrId: z.number().int().positive().nullable(),
  model: z.string().trim().min(1, 'Модель обовʼязкова'),
  modelSeriesId: z.number().int().positive().nullable(),
  year: z
    .string()
    .trim()
    .min(1, 'Рік обовʼязковий')
    .regex(/^\d{2}-\d{2}-\d{4}$/, 'Введіть дату у форматі dd-MM-YYYY')
    .refine(isSchemeCarYear, 'Некоректна дата'),
  engineCode: z
    .string()
    .trim()
    .min(1, 'Код двигуна обовʼязковий')
})

export type SchemeCarFormValues = z.infer<typeof schemeCarSchema>

export function formatSchemeCarYearInput(raw: string) {
  const digits = raw.replace(/\D/g, '').slice(0, 8)
  const day = digits.slice(0, 2)
  const month = digits.slice(2, 4)
  const year = digits.slice(4, 8)
  return [day, month, year].filter((part) => part.length > 0).join('-')
}

export function isSchemeCarYear(value: string) {
  const parsed = moment(value, 'DD-MM-YYYY', true)
  if (!parsed.isValid()) return false
  const year = parsed.year()
  return year >= YEAR_MIN && year <= new Date().getFullYear() + 1
}

export function parseSchemeCarYear(value: string) {
  const [day, month, year] = value.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day))
}

export function formatSchemeCarYear(date: Date) {
  const day = String(date.getUTCDate()).padStart(2, '0')
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const year = String(date.getUTCFullYear())
  return `${day}-${month}-${year}`
}

export function formatSchemeCarLabel(car: {
  brand: string
  model: string
  year: string
  engineCode: string
}) {
  return `${car.brand} ${car.model} · ${car.year} · ${car.engineCode}`
}
