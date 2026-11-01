import { z } from "zod"

export const maintenanceWorkItemSchema = z.object({
  description: z.string().min(1, "Введіть опис роботи"),
  images: z.array(z.string()),
  categoryIds: z.array(z.number().int().positive()),
})

export const maintenanceWorkSchema = z.object({
  mileage: z
    .number({ message: "Введіть пробіг" })
    .int("Пробіг має бути цілим числом")
    .min(0, "Пробіг не може бути від'ємним"),
  works: z
    .array(maintenanceWorkItemSchema)
    .min(1, "Додайте хоча б одну роботу"),
})

export type MaintenanceWorkItemInput = z.infer<typeof maintenanceWorkItemSchema>
export type MaintenanceWorkFormValues = z.infer<typeof maintenanceWorkSchema>
