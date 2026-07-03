/**
 * MATCHING_V2 — point d'entrée unique de compatibilité pour les routes.
 * /api/search/results ET /api/category/products passent par ici (fin de la logique dupliquée).
 * Ne fait AUCUN fallback « montrer tout » : en cas d'échec TecDoc, propage l'erreur à la route.
 *
 * classifyStock(kType, nodeIds, stock) → décision par produit (Compatible / probable / incertaine / masqué),
 * déjà TRIÉE (LINKED, puis OE_MULTI par évidence desc, puis OE_SINGLE). Le cache versionné (Phase 3)
 * s'insère au niveau de getLinkedSet.
 */
import { fetchLinkedArticleSet, decideProduct, decideBinary, compareDecisions, type Decision, type BinaryDecision, type StockLike, type LinkedArticleSet } from './engine';
import { getCachedLinkedSet } from './cache';
import { kTypeAllowedConstructors } from './constructor-groups';

export const MATCHING_V2 = () => process.env.MATCHING_V2 === 'on';

export interface Classified<T extends StockLike> { product: T; decision: Decision }

// ── BASCULE BINAIRE (production) — point d'entrée unique des routes ────────────
export interface BinaryClassified<T extends StockLike> { product: T; decision: BinaryDecision }
const REASON_RANK: Record<string, number> = { LINKED: 0, OE_BRAND: 1, IAM_XREF: 2 };
/**
 * Décision binaire hybride par produit. `sensitiveOf(product)` → catégorie sensible (OE_BRAND seul) ou non
 * (OE_BRAND ∪ IAM_XREF). Retour TRIÉ (LINKED, puis OE_BRAND, puis IAM_XREF). Les routes filtrent `compatible`.
 */
export async function classifyStockBinary<T extends StockLike>(
  kType: number, nodeIds: number[], stock: T[], opts: { engineIds?: number[]; sensitiveOf: (p: T) => boolean },
): Promise<BinaryClassified<T>[]> {
  const [set, allowedConstructors] = await Promise.all([getCachedLinkedSet(kType, nodeIds, opts.engineIds), kTypeAllowedConstructors(kType)]);
  return stock
    .map(product => ({ product, decision: decideBinary(product, set, { allowedConstructors, sensitive: opts.sensitiveOf(product) }) }))
    .sort((a, b) => (Number(b.decision.compatible) - Number(a.decision.compatible)) || (REASON_RANK[a.decision.reason ?? 'IAM_XREF'] - REASON_RANK[b.decision.reason ?? 'IAM_XREF']));
}

/** Récupère le set lié (via cache versionné si dispo) puis décide chaque produit. Trié. */
export async function classifyStock<T extends StockLike>(
  kType: number,
  nodeIds: number[],
  stock: T[],
  opts: { engineIds?: number[] } = {},
): Promise<{ set: LinkedArticleSet; results: Classified<T>[] }> {
  const set = await getCachedLinkedSet(kType, nodeIds, opts.engineIds);
  const results = stock
    .map(product => ({ product, decision: decideProduct(product, set) }))
    .sort((a, b) => compareDecisions(a.decision, b.decision));
  return { set, results };
}

/** Variante sans cache (tests / scripts d'audit). */
export async function classifyStockNoCache<T extends StockLike>(kType: number, nodeIds: number[], stock: T[], engineIds?: number[]): Promise<Classified<T>[]> {
  const set = await fetchLinkedArticleSet(kType, nodeIds, { engineIds });
  return stock.map(product => ({ product, decision: decideProduct(product, set) })).sort((a, b) => compareDecisions(a.decision, b.decision));
}
