// ─── Variantes par dimension (freinage : essieu+Ø disque ; filtres : L×l×H) ──────────────────────
// Un même kType est lié par TecDoc à plusieurs variantes physiques (freins : 2-3 Ø disque/essieu ;
// filtres à air/huile : plusieurs tailles/formes selon la motorisation). L'identification véhicule
// (kType/VIN) ne descend pas à la variante → on affiche tout. Ce module GROUPE les produits affichés en
// variantes cliquables (par dimension) ; le filtrage est INITIÉ par l'utilisateur et ne fait que
// RESTREINDRE. Il ne masque JAMAIS un produit sans critère (FN-safe). Générique freins + filtres.
// Cf. docs/SPEC_FILTRE_DISQUE_FREINAGE_2026-07-20.md. Détection READ-ONLY, aucune décision de matching.

export type Axle = 'AV' | 'AR' | null;

/** Critères dimensionnels d'un produit, extraits des article/linkageCriteria TecDoc. */
export interface BrakeCrit {
  axle: Axle;          // freins : « Côté d'assemblage / Essieu » → AV | AR | null (filtres : null)
  disc: number | null; // freins : « pour Ø disque de frein [mm] » (null si absent)
  l:    number | null; // longueur [mm] (filtres : dim discriminante ; freins : null)
  w:    number | null; // largeur [mm]
  h:    number | null; // hauteur [mm]
  // ── Cotes CYLINDRIQUES (filtres à huile / carburant) — ajoutées le 2026-08-02 ──────────────────
  // Absentes des critères TecDoc (qui ne décrivent que l/w/h et le Ø disque) : elles ne sont peuplées
  // que par l'extraction locale (lib/matching/dimension-extract). Optionnelles ⇒ tout critère existant
  // reste inchangé (undefined = comme avant), donc aucun regroupement de freinage n'est modifié.
  od?:  number | null; // diamètre extérieur [mm]
  id?:  number | null; // diamètre intérieur [mm]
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
  !c || (c.axle == null && c.l == null && c.w == null && c.h == null && c.disc == null
         && c.od == null && c.id == null);

const sizeStr = (l: number | null, w: number | null, h: number | null): string | null => {
  const parts = [l, w, h].filter((x): x is number => x != null).map(r1);
  return parts.length ? parts.join('×') : null;
};
/** Étiquette d'une variante CYLINDRIQUE (filtre huile/carburant) : « Ø64×115 » / « Ø64/ø31×115 ». */
const cylStr = (od: number, id: number | null, h: number | null): string => {
  const head = id != null ? `Ø${r1(od)}/ø${r1(id)}` : `Ø${r1(od)}`;
  return h != null ? `${head}×${r1(h)}` : head;
};
function labelOf(axle: Axle, disc: number | null, size: string | null): string {
  const ax = axle ? AX_LABEL[axle] : null;
  const head = ax ? `${ax} · ` : '';
  if (disc != null) return `${head}Ø${disc}${size ? ` (${size})` : ''}`;
  if (size)         return `${head}${size} mm`;
  return `${head || 'Variante '}non catégorisé`;
}

interface Cluster { l: number | null; w: number | null; h: number | null; od: number | null; id: number | null; discs: Set<number>; ids: number[] }
// dimension exploitable pour le clustering : ≥2 cotes présentes (une seule ne discrimine pas).
// Panneau/plaquette → (l,w,h) ; cylindrique (filtre huile/carburant) → (od,id,h).
const dimN = (c: BrakeCrit): number => [c.l, c.w, c.h, c.od, c.id].filter(x => x != null).length;

/**
 * Groupe les produits affichés en variantes par DIMENSION (freins : par essieu ; filtres : essieu null).
 * Clustering par proximité à l'ancre (± {@link BRAKE_DIM_TOL_MM} mm sur chaque dim présente des DEUX côtés).
 * Le Ø disque (freins) est propagé au cluster pour l'étiquette. Générique freins + filtres (L×l×H).
 * @param productIds ids des produits AFFICHÉS (LINKED ∪ COMPATIBLE) de la catégorie
 * @param critOf     accès aux critères d'un produit (undefined/vide/1-dim = ignoré ici, jamais masqué)
 */
export function computeBrakeVariants(
  productIds: number[],
  critOf: (id: number) => BrakeCrit | undefined,
): BrakeVariant[] {
  const byAxle = new Map<string, Array<{ id: number; c: BrakeCrit }>>();
  for (const id of productIds) {
    const c = critOf(id);
    if (!c || isUncategorized(c) || dimN(c) < 2) continue; // <2 dims → pas de chip mais toujours affiché
    const k = c.axle ?? '?';
    (byAxle.get(k) ?? byAxle.set(k, []).get(k)!).push({ id, c });
  }
  const T = BRAKE_DIM_TOL_MM;
  const close = (a: number | null, b: number | null): boolean => a == null || b == null || Math.abs(a - b) <= T;
  const out: BrakeVariant[] = [];
  for (const [axKey, list] of byAxle) {
    list.sort((a, b) => (a.c.l ?? 0) - (b.c.l ?? 0) || (a.c.w ?? 0) - (b.c.w ?? 0) || (a.c.h ?? 0) - (b.c.h ?? 0)
      || (a.c.od ?? 0) - (b.c.od ?? 0) || (a.c.id ?? 0) - (b.c.id ?? 0));
    const clusters: Cluster[] = [];
    for (const { id, c } of list) {
      const near = clusters.find(cl => close(cl.l, c.l) && close(cl.w, c.w) && close(cl.h, c.h)
        && close(cl.od, c.od ?? null) && close(cl.id, c.id ?? null));
      const cl = near ?? (() => {
        const n: Cluster = { l: c.l, w: c.w, h: c.h, od: c.od ?? null, id: c.id ?? null, discs: new Set<number>(), ids: [] };
        clusters.push(n); return n;
      })();
      if (c.disc != null) cl.discs.add(c.disc);
      cl.ids.push(id);
    }
    const axle: Axle = axKey === '?' ? null : (axKey as Axle);
    for (const cl of clusters) {
      const disc = cl.discs.size === 1 ? [...cl.discs][0] : null;
      // Cylindrique : l'étiquette parle en Ø×hauteur (« Ø64×115 mm »), plus lisible qu'un triplet vide.
      const size = cl.od != null ? cylStr(cl.od, cl.id, cl.h) : sizeStr(cl.l, cl.w, cl.h);
      const b = (x: number | null) => x == null ? 'n' : Math.round(x);
      const key  = `${axKey}|s${b(cl.l)}_${b(cl.w)}_${b(cl.h)}_${b(cl.od)}_${b(cl.id)}`; // ancre = clé stable
      out.push({ key, axle, disc, size, label: labelOf(axle, disc, size), productIds: cl.ids });
    }
  }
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
