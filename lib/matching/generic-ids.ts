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
  // Distribution = COURROIE + CHAÎNE (le site cat. 57 couvre les deux).
  //  BELT : kits/courroie/pompe+kit/poulies/galets (SANS 3308 « Cache » = habillage).
  //  CHAÎNE (FIX-0 2026-07-04) : 1389 Kit distribution par chaîne · 1123 Chaîne · 571 Tendeur chaîne ·
  //    1075 Coulisse/guide chaîne. (Exclus : 5171 « Chaîne à neige », 2930 « chaîne commande pompe à huile ».)
  'courroie-de-distribution': [307, 306, 3096, 61350, 3321, 308, 313, 545, 1389, 1123, 571, 1075],

  // ── P1-partiel (2026-07-04) : lignes 🟢 haute confiance (MATCHING_ROADMAP §C, pollution <6 %,
  //    generic ancré par le stock).
  'disques-de-frein': [82],                    // Disque de frein (pollution 0 %)
  'filtre-d-habitacle': [424, 8175],           // Filtre habitacle + Kit filtres habitacle (0 %)
  'filtres-air': [8],                          // Filtre à air (1 %)
  'joints-rotule-et-composants-associs': [2462], // Rotule de suspension (1 %)
  'filtres-huiles': [7],                       // Filtre à huile (2 %)
  'filtres-carburant': [9],                    // Filtre à carburant (3 %)
  'plaquettes-de-frein': [402],                // Kit de plaquettes (6 % ; EXCLUT 407 capteur d'usure = produit distinct)

  // ── P1-étendu (2026-07-04) : catégories 🟡 data-ancrées (Section C). Règle STRICTE (LINKED ∪ OE filtré,
  //    0 IAM). Risque = FN (pas FP) si un generic produit manque → capté par garde-fou /matching-health.
  'bras-de-suspension-et-composants-associs': [273, 251, 2905],   // Bras de liaison + Suspension bras + Jeu de bras
  'composants-de-direction': [914, 51, 284, 286],                 // Rotule barre conn. + Rotule direction int. + Barre conn. + Crémaillère
  'barre-stabilisatrice-et-composants-associs': [3229, 1334, 3230], // Entretoise/tige + Suspension stab. + Biellette
  'roulement-de-roue-et-moyeu-de-roue': [654, 653, 655],          // Kit roulement + Moyeu + Roulement (EXCLUT 82 disque = pollution)
  'amortisseur': [854],                                           // Amortisseur (EXCLUT 3365 soufflet)
  'etrier-de-frein': [78, 405],                                   // Étrier + Kit réparation étrier (sensible ; EXCLUT douilles/piston/boulon)
  // Injecteur : PROVISOIRE — exclut la pollution non-injecteur (3937 tuyau de fuite, 3966 écran thermique,
  //   5001 vis) ; garde injecteurs + joints/kits. ⚠ ANOMALIE : le stock s'ancre sur des JOINTS (3892) →
  //   à confirmer mécano (32 « forsunki » = injecteurs ou ущільнення ?). Voir MATCHING_ROADMAP §C.
  // 2026-07-06 : le generic 3898 (Porte-injecteur) fut soupçonné de causer 1 FN (FEBI 29141 sur Mercedes
  //   CLK). VÉRIF : ajouter 3898 ne récupère RIEN (aucun article 3898 dans l'ensemble lié du kType) →
  //   cause réelle = résolution nœud/kType, PAS le mapping generic. Donc NON modifié. Voir
  //   PROD_VERIFY_GENERIC_HOLES.md (+ anomalie injecteur plus large, même cause, ouverte).
  'injecteur': [3902, 3905, 3894, 3892, 4051, 61547, 61551],
};

/** GENERIC_IDS курованої категорії або null (немає курації → поведінка поточна, без фільтра). */
export function genericIdsForSlug(slug: string | null | undefined): number[] | null {
  if (!slug) return null;
  const v = GENERIC_IDS_BY_SLUG[slug];
  return v && v.length ? v : null;
}

/** Зворотний пошук slug за набором generic-id (для журналу fallback P2). */
const _keyOf = (ids: number[]) => [...ids].sort((a, b) => a - b).join(',');
export function slugForGenericIds(ids: number[]): string {
  const key = _keyOf(ids);
  for (const [slug, v] of Object.entries(GENERIC_IDS_BY_SLUG)) if (_keyOf(v) === key) return slug;
  return '(inconnu)';
}

// ── MATCHING_ENGINE_STRICT — класифікація «мотор-специфічна категорія» ─────────────────────────
// Деталь залежить від ТОЧНОГО двигуна, а не лише від марки конструктора. Спільна OE (шлях OE_BRAND)
// тут ОМАНЛИВА: один OE (корпус/різьба) спільний для кількох варіантів двигуна (напр. K9K 636/846…),
// тож пропускає фільтр іншого варіанта. Виміряно 101 авто: OE_BRAND дає тут −328 показів БЕЗ жодної
// артикульної підтримки (0 реального FN). Ці generic-id втрачають право на шлях OE_BRAND, коли
// MATCHING_ENGINE_STRICT активний → авторитет лише LINKED ∪ PONT (Shafer). Нейтрально поки прапор off.
const ENGINE_SPECIFIC_GENERICS = new Set<number>([
  9,                                          // Filtre à carburant
  7,                                          // Filtre à huile
  3902, 3905, 3894, 3892, 4051, 61547, 61551, // Injecteur (+ joints/kits curés du slug)
]);

/** Мотор-специфічна категорія (за generic-id) → OE_BRAND ненадійний. */
export function isEngineSpecific(gids: number[] | null | undefined): boolean {
  return !!gids && gids.some(g => ENGINE_SPECIFIC_GENERICS.has(g));
}
