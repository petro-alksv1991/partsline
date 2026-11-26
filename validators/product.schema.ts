import { z } from 'zod'
import { PRODUCT_SIDE_VALUES } from '@/lib/product-sides'

export const productSchema = z.object({
  title: z.string().min(1, "Назва обов'язкова"),
  sku: z.string().optional(),
  slug: z.string().optional(),
  price: z.coerce
    .number({ error: "Введіть числове значення" })
    .positive("Ціна має бути більше 0"),
  code: z.string().optional(),
  quantityStore: z.coerce.number().min(0, "Не може бути від'ємним").default(0),
  quantityStock: z.coerce.number().min(0, "Не може бути від'ємним").default(0),
  crossCode: z.string().optional(),
  description: z.string().optional(),
  side: z.enum(PRODUCT_SIDE_VALUES).nullable().default(null),
  categoryId: z
    .number({ error: "Оберіть категорію" })
    .positive("Оберіть категорію"),
})

export type ProductFormValues = z.output<typeof productSchema>
export type ProductFormInput = z.input<typeof productSchema>
