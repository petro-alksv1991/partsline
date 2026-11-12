import { z } from 'zod';

export const manufacturerSchema = z.object({
  name: z.string().trim().min(1, "Назва обов'язкова"),
  image: z.string().trim().max(2048).nullable().optional(),
});

export type ManufacturerFormValues = z.output<typeof manufacturerSchema>;
export type ManufacturerFormInput = z.input<typeof manufacturerSchema>;
