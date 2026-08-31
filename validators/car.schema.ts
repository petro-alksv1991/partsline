import { z } from 'zod';

export const getCarsByVehicleSchema = z.object({
  brand: z.string().trim().min(1, 'Поле brand обовʼязкове'),
  model: z.string().trim().min(1, 'Поле model обовʼязкове'),
  yearFrom: z.string().trim().min(1, 'Поле yearFrom обовʼязкове'),
  engineCode: z.string().trim().min(1, 'Поле engineCode обовʼязкове'),
});

export type GetCarsByVehicleInput = z.infer<typeof getCarsByVehicleSchema>;
