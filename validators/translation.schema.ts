import { z } from 'zod';

/** Основна мова сайту — французька, тому окремий переклад для неї не потрібен. */
export const TRANSLATION_LOCALES = ['uk', 'pl', 'ro'] as const;
export type TranslationLocale = (typeof TRANSLATION_LOCALES)[number];

export const TRANSLATION_LOCALE_LABELS: Record<TranslationLocale, string> = {
  uk: 'Українська',
  pl: 'Польська',
  ro: 'Румунська',
};

export const TRANSLATABLE_ENTITIES = ['category', 'serviceType', 'maintenanceCategory'] as const;
export type TranslatableEntity = (typeof TRANSLATABLE_ENTITIES)[number];

const translationItemSchema = z.object({
  name: z.string().trim().max(255, 'Максимум 255 символів'),
  description: z.string().trim().max(5000, 'Максимум 5000 символів').optional(),
});

export const translationsSchema = z.object({
  uk: translationItemSchema,
  pl: translationItemSchema,
  ro: translationItemSchema,
});

export type TranslationItem = z.output<typeof translationItemSchema>;
export type TranslationsFormValues = z.output<typeof translationsSchema>;
