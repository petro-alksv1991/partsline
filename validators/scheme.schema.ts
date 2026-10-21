import { z } from 'zod'

const percent = z.number().min(0).max(100)

export const schemeMarkerSchema = z.object({
  labelX: percent,
  labelY: percent,
  pointX: percent,
  pointY: percent,
  side: z.enum(['L', 'R']).nullable(),
  crossCodes: z.array(z.string().trim().min(1).max(200)),
})

export const schemeSchema = z.object({
  imageUrl: z.string().min(1, "Завантажте зображення"),
  categoryId: z
    .number({ message: "Оберіть категорію" })
    .int()
    .positive("Оберіть категорію"),
  markers: z.array(schemeMarkerSchema),
})

export type SchemeFormValues = z.output<typeof schemeSchema>
export type SchemeMarkerValues = z.output<typeof schemeMarkerSchema>
