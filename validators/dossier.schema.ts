import { z } from 'zod'

const phoneField = z
  .string()
  .min(1, 'Введіть номер телефону')
  .regex(
    /^\+?[0-9\s\-().]{7,20}$/,
    'Невірний формат номера телефону',
  )

export const DOSSIER_MAX_IMAGES = 1

const imagesField = z
  .array(z.string().url('Невірне посилання на зображення'))
  .max(DOSSIER_MAX_IMAGES, 'Можна додати лише одне зображення')

const vinField = z
  .string()
  .max(17, 'VIN код може містити до 17 символів')
  .regex(/^[A-Za-z0-9]*$/, 'VIN код може містити лише букви і цифри')

export const dossierSchema = z.object({
  carBrand: z.string(),
  carNumber: z.string().min(1, 'Введіть номер машини'),
  phone: phoneField,
  vin: vinField,
  images: imagesField,
})

export type DossierFormValues = z.infer<typeof dossierSchema>

export const dossierFormSchema = z.object({
  carBrand: z.string(),
  carNumber: z.string().min(1, 'Введіть номер машини'),
  customer_phone: phoneField,
  vin: vinField,
  images: imagesField,
})

export type DossierFormInputValues = z.infer<typeof dossierFormSchema>
