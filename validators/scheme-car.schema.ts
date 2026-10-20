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
    .regex(/^\d{4}$/, 'Введіть рік у форматі YYYY')
    .refine(isSchemeCarYear, 'Некоректний рік'),
  engineCode: z
    .string()
    .trim()
    .min(1, 'Код двигуна обовʼязковий')
})

export type SchemeCarFormValues = z.infer<typeof schemeCarSchema>

export function formatSchemeCarYearInput(raw: string) {
  return raw.replace(/\D/g, '').slice(0, 4)
}

export function isSchemeCarYear(value: string) {
  if (!/^\d{4}$/.test(value)) return false
  const year = Number(value)
  return year >= YEAR_MIN && year <= new Date().getFullYear() + 1
}

export function parseSchemeCarYear(value: string) {
  return Number(value)
}

export function formatSchemeCarYear(year: number) {
  return String(year)
}

export function formatSchemeCarLabel(car: {
  brand: string
  model: string
  year: string
  engineCode: string
}) {
  return `${car.brand} ${car.model} · ${car.year} · ${car.engineCode}`
}
