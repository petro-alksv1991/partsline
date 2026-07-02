import { z } from "zod"

export const productSaleItemSchema = z.object({
  productId: z.number().int().positive().nullable(),
  title: z.string().min(1),
  price: z.number().min(0),
  quantity: z.number().int().min(1),
  quantityStore: z.number().int().min(0),
  image: z.string().nullable(),
})

export const productSaleSchema = z.object({
  items: z.array(productSaleItemSchema).min(1, "Додайте хоча б один товар"),
})

export type ProductSaleItemInput = z.infer<typeof productSaleItemSchema>
export type ProductSaleFormValues = z.infer<typeof productSaleSchema>
