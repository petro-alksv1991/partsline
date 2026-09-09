/**
 * CATÉGORIES UNIVERSELLES — SOURCE UNIQUE (2026-08-02).
 *
 * Problème corrigé : il existait TROIS définitions concurrentes de « universel », sur deux clés
 * différentes, maintenues séparément —
 *   1. `UNIVERSAL_CATEGORY_IDS` (19 ids)   → utilisé par /api/search/results (page plaque) ;
 *   2. `UNIVERSAL_CATEGORIES`   (7 slugs)  → utilisé par /api/category/products (page catégorie) ;
 *   3. `chemicalCats`           (11 slugs) → utilisé par l'index V4 (chemin `excluded_chemistry`).
 *
 * Conséquences mesurées :
 *   • un même produit pouvait être universel sur une page et filtré-véhicule sur l'autre, ce qui
 *     contredit la convergence plaque ↔ catégorie visée par la migration V4 ;
 *   • 9 des 11 catégories chimiques (lave-glace, liquide-de-frein, liquide-de-refroidissement,
 *     liquides-de-transmission, fluides-hydrauliques, huile-pour-compresseur, cire, céramique,
 *     efface-rayures) n'étant dans AUCUNE des deux listes de routes, elles étaient jugées par
 *     correspondance OE — sans objet pour un consommable, donc résultat arbitraire dans les deux sens,
 *     et un build TecDoc réseau consommé pour rien à chaque véhicule.
 *
 * Règle retenue : UNION des trois. Un produit universel selon N'IMPORTE laquelle des définitions l'est
 * partout. Choix délibérément FN-safe — « universel » signifie TOUJOURS AFFICHÉ, donc l'union ne peut
 * jamais masquer un produit ; elle ne peut qu'en révéler un qui était filtré à tort.
 */
import { isChemicalCategory } from './v4';

/** Slugs universels « métier » (consommables et accessoires sans fitment véhicule). */
export const UNIVERSAL_SLUGS: readonly string[] = [
  'lubrifiants',
  'nettoyant-et-absorbant',
  'pneus-jantes-et-accessoires',
  // ── ajoutés à l'audit final 2026-06-30 (preuve type='U' dans l'arbre TecDoc) ──
  'lubrifiants-moteurs',
  'nettoyant-frein',
  'adblue',
  'nettoyant-plastique',
  'detailing-automobile'
];
const SLUG_SET = new Set(UNIVERSAL_SLUGS);

/**
 * Ids de catégories universelles (lubrifiants + enfants, essuie-glaces + enfants, carrosserie + enfants).
 * Conservés parce que la page plaque partitionne le stock AVANT de connaître les slugs. À réconcilier
 * avec `UNIVERSAL_SLUGS` quand un accès DB permettra de résoudre id → slug (cf. `auditUniversalMismatch`).
 */
export const UNIVERSAL_CATEGORY_IDS: ReadonlySet<number> = new Set([
  40,                                     // Lubrifiants
  41, 42, 43, 44, 45, 46, 47, 127, 128, 129, // Lubrifiants (enfants)
  98,                                     // Essuie-glaces
  99, 100, 101,                           // Essuie-glaces (enfants)
  104,                                    // Carrosserie (nettoyants / absorbants)
  105, 106, 107,                          // Carrosserie (enfants)
  205,                                    // Detailing automobile
]);

/**
 * Un produit est-il hors filtrage véhicule ? Union des trois définitions historiques.
 * @param slug       slug de la catégorie (ou de la sous-catégorie affichée)
 * @param categoryId id de catégorie, quand il est connu (page plaque)
 */
export function isUniversalCategory(slug: string | null | undefined, categoryId?: number | null): boolean {
  const s = String(slug ?? '');
  if (s && (SLUG_SET.has(s) || isChemicalCategory(s))) return true;
  return categoryId != null && UNIVERSAL_CATEGORY_IDS.has(categoryId);
}

/**
 * OBSERVABILITÉ — signale les cas où les deux clés (slug / id) ne s'accordent pas, afin de réconcilier
 * les listes avec des données réelles plutôt qu'à l'aveugle. Purement informatif : la décision reste
 * l'union, donc aucun produit n'est masqué par ce désaccord.
 * @returns `null` si les deux clés concordent, sinon la nature du désaccord.
 */
export function auditUniversalMismatch(slug: string, categoryId: number): 'slug-only' | 'id-only' | null {
  const bySlug = SLUG_SET.has(slug) || isChemicalCategory(slug);
  const byId = UNIVERSAL_CATEGORY_IDS.has(categoryId);
  if (bySlug === byId) return null;
  return bySlug ? 'slug-only' : 'id-only';
}
