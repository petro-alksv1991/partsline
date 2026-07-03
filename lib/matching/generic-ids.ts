/**
 * SENSIBLE_V2 — курована таблиця GENERIC_IDS за категорією (версіонована в коді).
 *
 * Проблема (аудит COMPRESSEUR_AUDIT.md, 2026-07-03): вузол TecDoc містить не лише продукт-тип,
 * а й ПІД-КОМПОНЕНТИ (коусинет вала компресора = 3171 OE multi-fit, клапани, муфти, диски).
 * `oeToConstructors` будувалось з УСІХ артикулів → компресор іншої моделі тієї ж марки проходив
 * OE_BRAND через спільну OE з коусинетом. Fix: фільтрувати OE_SET за genericArticleId продукту-типу.
 *
 * genericArticleId ідентифіковано ОДИН РАЗ за міткою; у рантаймі критерієм є ЛИШЕ ID (не текст мітки,
 * бо він залежить від мови постачальника). Compresseur {447} валідовано наземною істиною Catalogue
 * (320082/32593/32966 виживають, kt2481 195→23≈22). Пасок — курація провізорна (без ground-truth Andrij).
 */

export const GENERIC_IDS_BY_SLUG: Record<string, number[]> = {
  // Compresseur, climatisation (validé terrain)
  'compresseur-de-climatisation': [447],
  // Courroie trap. à nervures + Jeu de courroies + Pompe à eau + jeu
  'composants-et-courroie-accessoire': [305, 542, 4172],
  // Famille courroie crantée : kits/courroie/pompe+kit/poulies/galets (SANS 3308 « Cache » = habillage)
  'courroie-de-distribution': [307, 306, 3096, 61350, 3321, 308, 313, 545],
};

/** GENERIC_IDS курованої категорії або null (немає курації → поведінка поточна, без фільтра). */
export function genericIdsForSlug(slug: string | null | undefined): number[] | null {
  if (!slug) return null;
  const v = GENERIC_IDS_BY_SLUG[slug];
  return v && v.length ? v : null;
}
