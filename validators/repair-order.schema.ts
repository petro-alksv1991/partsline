import { z } from "zod"

export const repairOrderPartSchema = z.object({
  productId: z.number().int().positive().nullable(),
  title: z.string().min(1),
  qty: z.number().int().min(1),
  price: z.number().min(0),
})

export const repairOrderSchema = z.object({
  carNumber: z.string().min(1, "Номер машини є обов'язковим полем"),
  name: z.string().min(1, "Ім'я клієнта є обов'язковим полем"),
  customer_phone: z.string().min(1, "Введіть номер телефону").regex(
    /^\+?[0-9\s\-().]{7,20}$/,
    "Невірний формат номера телефону",
  ),
  comment: z.string().optional(),
  isCompleted: z.boolean(),
  isOrdered: z.boolean(),
  parts: z.array(repairOrderPartSchema),
})

export type RepairOrderPartInput = z.infer<typeof repairOrderPartSchema>
export type RepairOrderFormValues = z.infer<typeof repairOrderSchema>
