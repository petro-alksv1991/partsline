/**
 * Категорії без прив'язки до авто: мастила, очисники, шини і технічні рідини.
 * Такі товари не фільтруються за OEM.
 */
const UNIVERSAL_SLUGS: readonly string[] = [
  'lubrifiants',
  'nettoyant-et-absorbant',
  'pneus-jantes-et-accessoires',
  'lubrifiants-moteurs',
  'nettoyant-frein',
  'adblue',
  'nettoyant-plastique',
  'detailing-automobile',
  'cire',
  'cramique',
  'efface-rayures',
  'fluides-hydrauliques',
  'huile-pour-compresseur',
  'lave-glace',
  'liquide-de-frein',
  'liquide-de-refroidissement',
  'liquides-de-transmission',
  'oil-additives',
  'systme-d-essuie-glaces',
  'pompe-lave-phare',
  'pompe-de-lave-glace',
  'rservoir-lave-glace',
  'carrosserie',
  'vrin-de-coffre',
  'vrin-de-capot',
  'rservoirs-de-carburant-et-composants-associs'
];
const SLUG_SET = new Set(UNIVERSAL_SLUGS);

export function isUniversalCategory(slug: string | null | undefined): boolean {
  const s = String(slug ?? '');
  return s.length > 0 && SLUG_SET.has(s);
}
