import { z } from 'zod';

export const customerInfoSchema = z.object({
  appointmentName: z.string().min(1, 'Le nom est requis'),
  phone: z
    .string()
    .min(1, 'Le numéro de contact est requis')
    .regex(/^\+33[0-9]{9}$/, 'Format invalide (ex: +33xxxxxxxxx)'),
  carNumber: z.string().min(1, "Le numéro d'immatriculation est requis"),
});

export type CustomerInfoFormValues = z.infer<typeof customerInfoSchema>;
