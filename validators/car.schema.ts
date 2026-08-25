import { z } from 'zod';

export const getCarsByVehicleSchema = z.object({
  brand: z.string().trim().min(1, 'Поле brand обовʼязкове'),
  modelGeneration: z.string().trim().min(1, 'Поле modelGeneration обовʼязкове'),
  year: z.string().trim().min(1, 'Поле year обовʼязкове'),
  engineCode: z.string().trim().min(1, 'Поле engineCode обовʼязкове'),
});

export type GetCarsByVehicleInput = z.infer<typeof getCarsByVehicleSchema>;
