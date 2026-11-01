import { z } from 'zod';

export const maintenanceCategorySchema = z.object({
  name: z.string().trim().min(1, "Назва обов'язкова"),
  parentId: z.number().int().positive().nullable(),
  imageUrl: z.string().trim().max(2048).nullable().optional(),
});

export type MaintenanceCategoryFormValues = z.output<typeof maintenanceCategorySchema>;
export type MaintenanceCategoryFormInput = z.input<typeof maintenanceCategorySchema>;
