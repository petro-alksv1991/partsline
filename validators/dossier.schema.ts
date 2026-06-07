import { z } from 'zod'

const phoneField = z
  .string()
  .min(1, 'Введіть номер телефону')
  .regex(
    /^\+?[0-9\s\-().]{7,20}$/,
    'Невірний формат номера телефону',
  )

const emailField = z.union([
  z.literal(''),
  z.string().email('Невірний формат email'),
])

export const dossierSchema = z.object({
  carBrand: z.string(),
  carNumber: z.string().min(1, 'Введіть номер машини'),
  phone: phoneField,
  email: emailField,
})

export type DossierFormValues = z.infer<typeof dossierSchema>

export const dossierFormSchema = z.object({
  carBrand: z.string(),
  carNumber: z.string().min(1, 'Введіть номер машини'),
  customer_phone: phoneField,
  contact_email: emailField,
})

export type DossierFormInputValues = z.infer<typeof dossierFormSchema>

