// ─── Orchestration du facet « variante de freinage » (route-level) ──────────────────────────────
// Relie : identité produit (v4.productIdentity) → critères TecDoc (engine.fetchBrakeCritMap) →
// groupement/filtre (brake-variants). PUREMENT ADDITIF & FN-safe : fail-open (si les critères ne se
// récupèrent pas → aucune variante, tous les produits gardés). Ne modifie JAMAIS la décision de matching.
// Activé uniquement par le flag BRAKE_VARIANT_FILTER sur une catégorie freinage. Cf. SPEC 2026-07-20.
import { productIdentity } from './v4';
import { fetchBrakeCritMap, fetchSkuBrakeCrit } from './engine';
import type { StockLike } from './engine';
import { computeBrakeVariants, filterByVariant, isUncategorized, type BrakeVariant, type BrakeCrit } from './brake-variants';

// Catégories à granularité kType (un kType = plusieurs variantes physiques → filtre dimension utilisateur).
// Freins (essieu + Ø disque) ET filtres (L×l×H) : même mécanisme de chips par dimension.
const BRAKE_VARIANT_SLUGS = new Set([
  // freinage
  'plaquettes-de-frein', 'disques-de-frein', 'freinage', 'plaquettes-de-frein-de-stationnement',
  // filtration (multi-variante taille/forme selon motorisation)
  'filtres-air', 'filtres-huiles', 'filtres-carburant', 'filtre-d-habitacle',
]);
export const isBrakeVariantSlug = (slug: string): boolean => BRAKE_VARIANT_SLUGS.has(slug);

export interface BrakeFacet<T> { variants: BrakeVariant[]; filtered: T[] }

/**
 * Calcule les variantes cliquables des produits AFFICHÉS (compatibles) et applique le filtre `?variant=`.
 * @param products       produits compatibles de la catégorie freinage
 * @param selectedVariant clé de variante choisie (null = aucun filtre → tous)
 */
export async function brakeVariantFacet<T extends StockLike>(
  products: T[], kType: number, nodeIds: number[], selectedVariant: string | null, engineIds?: number[],
): Promise<BrakeFacet<T>> {
  let critMap: Map<number, BrakeCrit>;
  try {
    critMap = await fetchBrakeCritMap(kType, nodeIds, { engineIds });
  } catch {
    return { variants: [], filtered: products };            // fail-open : jamais bloquer l'affichage
  }
  // critère par produit = celui du 1er de ses legacyArticleId présent dans la mappe des LIÉS
  const critOfId = new Map<number, BrakeCrit>();
  for (const p of products) {
    const { primary, tolerant } = productIdentity(p);
    for (const id of [...primary, ...tolerant]) { const c = critMap.get(id); if (c && !isUncategorized(c)) { critOfId.set(p.id, c); break; } }
  }
  // P2 — les produits BRIDGE (montrés via pont OE, SANS legacyId → absents de critMap) restent non
  // catégorisés. On tente de les catégoriser via LEUR PROPRE article (searchType exact), avec
  // désambiguïsation par la marque du titre (FN-safe : si marque non concordante → on ne catégorise pas).
  const bridge = products.filter(p => !critOfId.has(p.id)).map(p => ({ ref: p.sku || p.code || '', title: p.title }));
  if (bridge.some(b => b.ref)) {
    let skuMap: Map<string, BrakeCrit>;
    try { skuMap = await fetchSkuBrakeCrit(bridge.filter(b => b.ref)); } catch { skuMap = new Map(); }
    for (const p of products) {
      if (critOfId.has(p.id)) continue;
      const c = skuMap.get(p.sku || p.code || '');
      if (c && !isUncategorized(c)) critOfId.set(p.id, c);
    }
  }
  const critOf = (id: number) => critOfId.get(id);
  const ids = products.map(p => p.id);
  const variants = computeBrakeVariants(ids, critOf);
  if (!selectedVariant) return { variants, filtered: products };
  const keep = new Set(filterByVariant(ids, selectedVariant, critOf));
  return { variants, filtered: products.filter(p => keep.has(p.id)) };
}
