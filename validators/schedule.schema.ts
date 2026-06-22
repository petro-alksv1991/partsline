import { z } from 'zod'

export const SCHEDULE_TIME_MIN = '08:00'
export const SCHEDULE_TIME_MAX = '20:00'
export const DEFAULT_EVENT_DURATION = 30

export const eventSchema = z.object({
    date: z.date({ error: 'Оберіть дату' }),
    time: z
        .string()
        .min(1, 'Оберіть час')
        .regex(/^\d{2}:\d{2}$/, 'Невірний формат часу')
        .refine(
            (value) =>
                value >= SCHEDULE_TIME_MIN && value <= SCHEDULE_TIME_MAX,
            {
                message: `Час має бути між ${SCHEDULE_TIME_MIN} та ${SCHEDULE_TIME_MAX}`,
            }
        ),
    carNumber: z.string().min(1, 'Введіть номер машини'),
    name: z.string().min(1, "Введіть ім'я клієнта"),
    customer_phone: z
        .string()
        .min(1, 'Введіть номер телефону')
        .regex(
            /^\+?[0-9\s\-().]{7,20}$/,
            'Невірний формат номера телефону'
        ),
    description: z.string(),
})