import { z } from "zod"

export const maintenanceWorkItemSchema = z.object({
  description: z.string(),
  images: z.array(z.string()),
  categoryIds: z.array(z.number().int().positive()),
})

export const maintenanceWorkSchema = z.object({
  mileage: z
    .number({ message: "Введіть пробіг" })
    .int("Пробіг має бути цілим числом")
    .min(0, "Пробіг не може бути від'ємним"),
  works: z.array(maintenanceWorkItemSchema),
}).refine(
  ({ works }) =>
    works.some(
      (work) => work.description.trim() !== "" || work.categoryIds.length > 0,
    ),
  {
    message: "Оберіть категорії або додайте опис хоча б для однієї роботи",
    path: ["works"],
  },
)

export type MaintenanceWorkItemInput = z.infer<typeof maintenanceWorkItemSchema>
export type MaintenanceWorkFormValues = z.infer<typeof maintenanceWorkSchema>
