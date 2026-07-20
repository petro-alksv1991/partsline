// ─── Variantes de freinage (essieu + Ø disque / dimension) ──────────────────────────────────────
// Un même kType est lié par TecDoc à plusieurs variantes de freinage (2-3 Ø disque/essieu selon
// finition). L'identification véhicule (kType/VIN) ne descend pas au disque → on affiche toutes les
// variantes. Ce module GROUPE les produits affichés en variantes cliquables ; le filtrage est INITIÉ
// par l'utilisateur et ne fait que RESTREINDRE. Il ne masque JAMAIS un produit sans critère (FN-safe).
// Cf. docs/SPEC_FILTRE_DISQUE_FREINAGE_2026-07-20.md. Détection READ-ONLY, aucune décision de matching.

export type Axle = 'AV' | 'AR' | null;

/** Critères freinage d'un produit, extraits des article/linkageCriteria TecDoc. */
export interface BrakeCrit {
  axle: Axle;          // « Côté d'assemblage / Essieu » → AV | AR | null
  disc: number | null; // linkageCriteria « pour diamètre du disque de frein [mm] » (null si absent)
  w:    number | null; // largeur [mm]
  h:    number | null; // hauteur [mm]
}

export interface BrakeVariant {
  key:        string;      // identité de variante (essieu + cluster dimension)
  axle:       Axle;
  disc:       number | null; // Ø disque si homogène dans la variante (sinon null)
  size:       string | null; // "122×56"
  label:      string;        // "Arrière · Ø317 (122×56)"
  productIds: number[];
}

const AX_LABEL: Record<'AV' | 'AR', string> = { AV: 'Avant', AR: 'Arrière' };
const r1 = (n: number): number => Math.round(n * 10) / 10;

// Bucket de dimension (mm). Deux pièces de la MÊME variante varient de ≤~2 mm selon la marque, alors que
// deux variantes DIFFÉRENTES diffèrent de ≥~8 mm. Un bucket de 3 mm groupe donc les mêmes (122,4 & 122,5)
// sans fusionner les autres (106 vs 122) — évite un split qui créerait des FN. Déterministe par pièce.
export const BRAKE_DIM_BUCKET_MM = 3;
const bkt = (n: number): number => Math.round(n / BRAKE_DIM_BUCKET_MM) * BRAKE_DIM_BUCKET_MM;

const sizeOf = (c: BrakeCrit): string | null =>
  c.w != null && c.h != null ? `${r1(c.w)}×${r1(c.h)}` : null;

/**
 * Clé de variante = essieu + cluster DIMENSION (largeur×hauteur bucketées à {@link BRAKE_DIM_BUCKET_MM}).
 * La dimension est la clé primaire car TOUJOURS présente sur l'article ; le Ø disque (souvent absent) ne
 * sert qu'à enrichir le libellé. Produit sans essieu ni dims → bucket « non catégorisé ».
 */
export function variantKey(c: BrakeCrit): string {
  const ax = c.axle ?? '?';
  if (c.w != null && c.h != null) return `${ax}|s${bkt(c.w)}x${bkt(c.h)}`;
  if (c.disc != null)             return `${ax}|d${c.disc}`;
  return `${ax}|uncat`;
}

/** True si le produit n'a aucun critère exploitable → ne doit JAMAIS être masqué par le filtre. */
export const isUncategorized = (c?: BrakeCrit): boolean =>
  !c || (c.axle == null && c.w == null && c.h == null && c.disc == null);

function labelOf(axle: Axle, disc: number | null, size: string | null): string {
  const ax = axle ? AX_LABEL[axle] : 'Essieu ?';
  if (disc != null) return `${ax} · Ø${disc}${size ? ` (${size})` : ''}`;
  if (size)         return `${ax} · ${size} mm`;
  return `${ax} · non catégorisé`;
}

/**
 * Groupe les produits affichés en variantes de freinage.
 * @param productIds ids des produits AFFICHÉS (LINKED ∪ COMPATIBLE) de la catégorie freinage
 * @param critOf     accès aux critères freinage d'un produit (undefined = inconnu → ignoré ici)
 */
export function computeBrakeVariants(
  productIds: number[],
  critOf: (id: number) => BrakeCrit | undefined,
): BrakeVariant[] {
  const byKey = new Map<string, { axle: Axle; discs: Set<number>; size: string | null; ids: number[] }>();
  for (const id of productIds) {
    const c = critOf(id);
    if (!c || isUncategorized(c)) continue; // sans critère → hors chips (mais toujours affiché, cf. filterByVariant)
    const key = variantKey(c);
    let g = byKey.get(key);
    if (!g) { g = { axle: c.axle, discs: new Set(), size: sizeOf(c), ids: [] }; byKey.set(key, g); }
    if (c.disc != null) g.discs.add(c.disc);
    g.ids.push(id);
  }
  const out: BrakeVariant[] = [];
  for (const [key, g] of byKey) {
    const disc = g.discs.size === 1 ? [...g.discs][0] : null; // Ø homogène → label ; sinon on n'affiche pas de Ø
    out.push({ key, axle: g.axle, disc, size: g.size, label: labelOf(g.axle, disc, g.size), productIds: g.ids });
  }
  // tri : Avant avant Arrière, puis Ø croissant, puis taille
  return out.sort((a, b) =>
    (a.axle ?? 'z').localeCompare(b.axle ?? 'z')
    || (a.disc ?? 1e9) - (b.disc ?? 1e9)
    || (a.size ?? '').localeCompare(b.size ?? ''));
}

/**
 * Filtrage FN-safe : garde un produit SSI (a) sa variante == selectedKey, ou (b) il n'a aucun critère
 * exploitable (bucket « non catégorisé » → jamais masqué). selectedKey null = aucun filtre (tout).
 */
export function filterByVariant(
  productIds: number[],
  selectedKey: string | null,
  critOf: (id: number) => BrakeCrit | undefined,
): number[] {
  if (!selectedKey) return productIds;
  return productIds.filter(id => {
    const c = critOf(id);
    if (isUncategorized(c)) return true;      // garde-fou FN : jamais masquer sans critère
    return variantKey(c!) === selectedKey;
  });
}
