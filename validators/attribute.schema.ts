import { z } from 'zod';

export const attributeFormSchema = z.object({
  name: z.string().trim().min(1, "Назва обов'язкова").max(80, 'Занадто довга назва'),
  slug: z.string().trim().max(80, 'Занадто довгий slug').optional(),
});

export type AttributeFormValues = z.output<typeof attributeFormSchema>;
export type AttributeFormInput = z.input<typeof attributeFormSchema>;
