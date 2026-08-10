import { z } from 'zod';

export const customerInfoSchema = z.object({
  appointmentName: z.string().min(1, 'Le nom est requis'),
  phone: z
    .string()
    .min(1, 'Le numéro de contact est requis')
    .regex(/^\+33[0-9]{9}$/, 'Format invalide (ex: +33xxxxxxxxx)'),
  carNumber: z.string().min(1, "Le numéro d'immatriculation est requis"),
  description: z.string(),
});

export type CustomerInfoFormValues = z.infer<typeof customerInfoSchema>;

export const createAppointmentSchema = customerInfoSchema.extend({
  serviceTypeId: z.number().int().positive(),
  startDate: z.iso.datetime('Date invalide'),
});

export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;
