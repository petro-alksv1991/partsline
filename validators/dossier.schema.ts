import { z } from 'zod'

export const dossierSchema = z.object({
  carBrand: z.string(),
  carNumber: z.string().min(1, 'Введіть номер машини'),
  phone: z
    .string()
    .min(1, 'Введіть номер телефону')
    .regex(
      /^\+?[0-9\s\-().]{7,20}$/,
      'Невірний формат номера телефону',
    ),
  email: z.union([
    z.literal(''),
    z.string().email('Невірний формат email'),
  ]),
})

export type DossierFormValues = z.infer<typeof dossierSchema>
