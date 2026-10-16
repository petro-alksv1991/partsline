import { z } from 'zod'

const percent = z.number().min(0).max(100)

export const schemeMarkerSchema = z.object({
  labelX: percent,
  labelY: percent,
  pointX: percent,
  pointY: percent,
  crossCodeIds: z.array(z.number().int().positive()),
})

export const schemeSchema = z.object({
  imageUrl: z.string().min(1, "Завантажте зображення"),
  markers: z.array(schemeMarkerSchema),
})

export type SchemeFormValues = z.output<typeof schemeSchema>
export type SchemeMarkerValues = z.output<typeof schemeMarkerSchema>
