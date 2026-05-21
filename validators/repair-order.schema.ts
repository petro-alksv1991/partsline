import { z } from "zod"

export const repairOrderSchema = z.object({
  carNumber: z.string().min(1, "Номер машини є обов'язковим полем"),
  name: z.string().min(1, "Ім'я клієнта є обов'язковим полем"),
  phone: z.string().min(1, "Контакти клієнта є обов'язковим полем"),
  comment: z.string().optional(),
  isCompleted: z.boolean(),
  parts: z.array(z.string()),
})

export type RepairOrderFormValues = z.infer<typeof repairOrderSchema>
