import { z } from 'zod'

export const categorySchema = z.object({
  name: z.string().min(1, "Назва обов'язкова"),
  slug: z.string().optional(),
  description: z.string().optional(),
  image: z.string().optional(),
  showOnHome: z.boolean().default(false),
  sort: z.coerce.number().default(0),
  parentId: z.number().optional(),
})

export type CategoryFormValues = z.output<typeof categorySchema>
export type CategoryFormInput = z.input<typeof categorySchema>
