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
      /^\+33[0-9]{9}$/,
      "Format de numéro de téléphone invalide (ex: +33xxxxxxxxx)"
    ),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
