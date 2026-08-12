import { z } from 'zod';
import { MAX_APPOINTMENT_SERVICE_TYPES } from '@/utils/common/service-type.utils';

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
  serviceTypeIds: z
    .array(z.number().int().positive())
    .min(1, 'Sélectionnez au moins un service')
    .max(
      MAX_APPOINTMENT_SERVICE_TYPES,
      `Vous pouvez sélectionner jusqu'à ${MAX_APPOINTMENT_SERVICE_TYPES} services`,
    )
    .refine((ids) => new Set(ids).size === ids.length, 'Services en double'),
  startDate: z.iso.datetime('Date invalide'),
});

export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;
