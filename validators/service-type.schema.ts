import { z } from 'zod';

export const serviceTypeSchema = z.object({
  name: z.string().trim().min(1, 'Поле назва обовʼязкове'),
  duration: z
    .number({ message: 'Тривалість має бути числом' })
    .int('Тривалість має бути цілим числом')
    .min(0, 'Тривалість не може бути відʼємною'),
  fileUrl: z.string().trim().max(2048).nullable().optional(),
});

export type ServiceTypeFormValues = z.infer<typeof serviceTypeSchema>;
