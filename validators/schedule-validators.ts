import { z } from 'zod'

export const eventSchema = z.object({
    carNumber: z.string().min(1, 'Введіть номер машини'),
    name: z.string().min(1, "Введіть ім'я клієнта"),
    clientContact: z
        .string()
        .min(1, 'Введіть номер телефону')
        .regex(
            /^\+?[0-9\s\-().]{7,20}$/,
            'Невірний формат номера телефону'
        ),
    time: z.string().min(1, 'Введіть час'),
    description: z.string(),
})