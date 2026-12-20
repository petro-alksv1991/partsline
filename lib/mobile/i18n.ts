import type { Locale } from '@prisma/client';
import { TRANSLATION_LOCALES } from '@/validators/translation.schema';

/**
 * Мова, якою додаток просить дані (заголовок Accept-Language: uk | pl | ro | fr).
 * null — французька: це основна мова, її тексти лежать у самих записах, а не в перекладах.
 */
export function mobileLocale(req: Request): Locale | null {
  const header = req.headers.get('accept-language') ?? '';
  const code = header.split(',')[0]?.split(/[-_;]/)[0]?.trim().toLowerCase();
  return (TRANSLATION_LOCALES as readonly string[]).includes(code ?? '') ? (code as Locale) : null;
}

/** Prisma-фільтр для зв'язку translations: лише потрібна мова (для французької — нічого). */
export function translationWhere(locale: Locale | null) {
  return { where: { locale: { in: locale ? [locale] : [] } } };
}

type WithTranslations = {
  name: string;
  description?: string | null;
  translations?: { name: string; description?: string | null }[];
};

/** Перекладена назва, а якщо перекладу немає — французька. */
export function trName(row: WithTranslations): string {
  return row.translations?.[0]?.name || row.name;
}

/** Перекладений опис, а якщо його немає — французький. */
export function trDescription(row: WithTranslations): string | null {
  return row.translations?.[0]?.description || row.description || null;
}
