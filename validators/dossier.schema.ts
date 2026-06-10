import { z } from 'zod'

const phoneField = z
  .string()
  .min(1, 'Введіть номер телефону')
  .regex(
    /^\+?[0-9\s\-().]{7,20}$/,
    'Невірний формат номера телефону',
  )

const vinField = z
  .string()
  .max(17, 'VIN код може містити до 17 символів')
  .regex(/^[A-Za-z0-9]*$/, 'VIN код може містити лише букви і цифри')

export const dossierSchema = z.object({
  carBrand: z.string(),
  carNumber: z.string().min(1, 'Введіть номер машини'),
  phone: phoneField,
  vin: vinField,
})

export type DossierFormValues = z.infer<typeof dossierSchema>

export const dossierFormSchema = z.object({
  carBrand: z.string(),
  carNumber: z.string().min(1, 'Введіть номер машини'),
  customer_phone: phoneField,
  vin: vinField,
})

export type DossierFormInputValues = z.infer<typeof dossierFormSchema>
