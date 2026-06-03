import { z } from "zod";

export const registerSchema = z.object({
  email: z
    .string()
    .min(1, "L'adresse e-mail est requise")
    .email("Adresse e-mail invalide"),
  password: z
    .string()
    .min(8, "Le mot de passe doit contenir au moins 8 caractères"),
  phone: z
    .string()
    .min(1, "Le numéro de téléphone est requis")
    .regex(
      /^\+?[0-9\s\-().]{7,20}$/,
      "Format de numéro de téléphone invalide"
    ),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
