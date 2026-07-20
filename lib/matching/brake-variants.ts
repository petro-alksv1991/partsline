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
  key:        string;      // identité STABLE de variante (essieu + ancre dimension du cluster)
  axle:       Axle;
  disc:       number | null; // Ø disque si homogène dans la variante (propagé au cluster), sinon null
  size:       string | null; // "122×56"
  label:      string;        // "Arrière · Ø317 (122×56)"
  productIds: number[];
}

// Tolérance de regroupement : deux pièces de la MÊME variante varient de ≤~3 mm selon la marque, alors
// que deux variantes DIFFÉRENTES diffèrent de ≥~8 mm. Clustering par proximité à l'ANCRE (pas de grille
// fixe) → pas de split à cheval sur une frontière (bug 106,2 vs 107), pas de chaînage (comparé à l'ancre).
export const BRAKE_DIM_TOL_MM = 4;

const AX_LABEL: Record<'AV' | 'AR', string> = { AV: 'Avant', AR: 'Arrière' };
const r1 = (n: number): number => Math.round(n * 10) / 10;

/** True si le produit n'a aucun critère exploitable → ne doit JAMAIS être masqué par le filtre. */
export const isUncategorized = (c?: BrakeCrit): boolean =>
  !c || (c.axle == null && c.w == null && c.h == null && c.disc == null);

function labelOf(axle: Axle, disc: number | null, size: string | null): string {
  const ax = axle ? AX_LABEL[axle] : 'Essieu ?';
  if (disc != null) return `${ax} · Ø${disc}${size ? ` (${size})` : ''}`;
  if (size)         return `${ax} · ${size} mm`;
  return `${ax} · non catégorisé`;
}

interface Cluster { w: number; h: number; discs: Set<number>; ids: number[] }

/**
 * Groupe les produits affichés en variantes de freinage. Par essieu, puis clustering par proximité des
 * dimensions (ancre ± {@link BRAKE_DIM_TOL_MM} mm). Le Ø disque est propagé au cluster pour l'étiquette
 * (souvent renseigné sur une partie seulement des pièces d'une même variante).
 * @param productIds ids des produits AFFICHÉS (LINKED ∪ COMPATIBLE) de la catégorie freinage
 * @param critOf     accès aux critères freinage d'un produit (undefined/vide = ignoré ici, jamais masqué)
 */
export function computeBrakeVariants(
  productIds: number[],
  critOf: (id: number) => BrakeCrit | undefined,
): BrakeVariant[] {
  // 1) regroupement par essieu ('AV' | 'AR' | '?' pour essieu inconnu)
  const byAxle = new Map<string, Array<{ id: number; c: BrakeCrit }>>();
  for (const id of productIds) {
    const c = critOf(id);
    if (!c || isUncategorized(c)) continue;      // sans critère → hors chips (mais toujours affiché, cf. filterByVariant)
    const k = c.axle ?? '?';
    (byAxle.get(k) ?? byAxle.set(k, []).get(k)!).push({ id, c });
  }
  const out: BrakeVariant[] = [];
  for (const [axKey, list] of byAxle) {
    // tri stable (w puis h) pour un clustering greedy déterministe
    list.sort((a, b) => (a.c.w ?? 0) - (b.c.w ?? 0) || (a.c.h ?? 0) - (b.c.h ?? 0));
    const clusters: Cluster[] = [];
    for (const { id, c } of list) {
      const near = clusters.find(cl =>
        (c.w == null || Math.abs(cl.w - c.w) <= BRAKE_DIM_TOL_MM) &&
        (c.h == null || Math.abs(cl.h - c.h) <= BRAKE_DIM_TOL_MM));
      const cl = near ?? (() => { const n = { w: c.w ?? 0, h: c.h ?? 0, discs: new Set<number>(), ids: [] as number[] }; clusters.push(n); return n; })();
      if (c.disc != null) cl.discs.add(c.disc);
      cl.ids.push(id);
    }
    const axle: Axle = axKey === '?' ? null : (axKey as Axle);
    for (const cl of clusters) {
      const disc = cl.discs.size === 1 ? [...cl.discs][0] : null; // Ø homogène → étiquette ; sinon pas de Ø
      const size = `${r1(cl.w)}×${r1(cl.h)}`;
      const key  = `${axKey}|s${Math.round(cl.w)}x${Math.round(cl.h)}`; // ancre du cluster = clé stable
      out.push({ key, axle, disc, size, label: labelOf(axle, disc, size), productIds: cl.ids });
    }
  }
  // tri : Avant avant Arrière, puis Ø croissant, puis taille
  return out.sort((a, b) =>
    (a.axle ?? 'z').localeCompare(b.axle ?? 'z')
    || (a.disc ?? 1e9) - (b.disc ?? 1e9)
    || (a.size ?? '').localeCompare(b.size ?? ''));
}

/**
 * Filtrage FN-safe par APPARTENANCE : garde un produit SSI (a) il est membre de la variante sélectionnée,
 * ou (b) il n'a aucun critère exploitable (bucket « non catégorisé » → jamais masqué). selectedKey null =
 * aucun filtre (tout). Recalcule les variantes du même set → clusters identiques → clés cohérentes.
 */
export function filterByVariant(
  productIds: number[],
  selectedKey: string | null,
  critOf: (id: number) => BrakeCrit | undefined,
): number[] {
  if (!selectedKey) return productIds;
  const variants = computeBrakeVariants(productIds, critOf);
  const selected = new Set(variants.find(v => v.key === selectedKey)?.productIds ?? []);
  return productIds.filter(id => selected.has(id) || isUncategorized(critOf(id)));
}
