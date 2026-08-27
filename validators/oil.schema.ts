import { z } from 'zod';

export const fluidSpecFormSchema = z.object({
  brand: z.string().trim().min(1, 'Марка обовʼязкова'),
  model: z.string().trim().min(1, 'Модель обовʼязкова'),
  engineCode: z.string().trim().min(1, 'Код двигуна обовʼязковий'),
  generation: z.string().trim().optional(),
  yearFrom: z.string().trim().min(1, 'Рік від обовʼязковий'),
  yearTo: z.string().trim().min(1, 'Рік до обовʼязковий'),
  volumeFrom: z.string().trim().min(1, 'Літри від обовʼязкові'),
  volumeTo: z.string().trim().min(1, 'Літри до обовʼязкові'),
  viscosity1: z.string().trim().min(1, 'Вʼязкість 1 обовʼязкова'),
  viscosity2: z.string().trim().optional(),
});

export type FluidSpecFormValues = z.infer<typeof fluidSpecFormSchema>;
