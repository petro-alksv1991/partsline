/**
 * MATCHING_V4 — moteur pair-based (identité TecDoc `legacyArticleId`).
 *
 * Principe (design docs/I4_DESIGN_PAIR_BASED.md, gate Stage 1) : chaque SKU du stock a une identité
 * pair-based = ses `legacyArticleId`, résolus OFFLINE (scripts/v4_build_index.py, own-ref + jumeaux
 * marque-connue) et figés dans lib/matching/sku-legacy-index.json. Au runtime, un appel combiné
 * getArticles(legacyArticleIds, linkageTargetId=kType, P∪M) rend les IDs LIÉS au véhicule ; un SKU est
 * compatible ssi un de ses legacyArticleId est lié. La marque est portée par l'ID → fin des FP réf-partagée.
 *
 * Chemins (tagués pour la traçabilité — pas de fallback silencieux, cf. gap I8) :
 *   v4_pair            — SKU avec identité pair-based → décision par intersection (autoritaire).
 *   v3_fallback        — SKU mécanique SANS identité résolue (171 au 2026-07-11) → chemin V3 inchangé.
 *   excluded_chemistry — catégorie consommable/chimie (pas de fitment TecDoc) → chemin V3 inchangé.
 *
 * L'index est re-buildé mensuellement (refresh TecDoc) : resolutionVersion change → cache invalidé,
 * et la population v3_fallback décroît. Overrides (denylist/allowlist) restent le DERNIER filtre du
 * route (route.ts:179-181), inchangés.
 */
import rawIndex from './sku-legacy-index.json';
import { normalizeRef } from './normalizeRef';
import { fetchLinkedLegacyIds, getEngineIds, getTecdocVersion, type StockLike } from './engine';

interface RuntimeIndex {
  meta: { resolutionVersion: string; built: string; covered: number; noIdentityMechanical: number };
  chemicalCats: string[];
  skus: Record<string, number[]>;
  skusTolerant?: Record<string, number[]>;   // canal own_ref_tolerant (SÉPARÉ, cuttable seul)
  noIdentity: Record<string, { cat: string; cause: string; shafer: boolean }>;
}
const IDX = rawIndex as RuntimeIndex;
const CHEM = new Set(IDX.chemicalCats);
const TOL = IDX.skusTolerant ?? {};

export const V4_RESOLUTION_VERSION = IDX.meta.resolutionVersion;
export type V4Path = 'v4_pair' | 'v3_fallback' | 'excluded_chemistry';
export type V4Channel = 'primary' | 'own_ref_tolerant' | null;

/** Catégorie consommable/chimie (aucun fitment véhicule TecDoc) → hors périmètre V4. */
export function isChemicalCategory(slug: string): boolean { return CHEM.has(slug); }

/** Identité pair-based d'un produit : { primary (own branded + jumeaux PRIMARY), tolerant (own_ref_tolerant) }. */
export function productIdentity(p: StockLike): { primary: number[]; tolerant: number[] } {
  const keys = [normalizeRef(p.sku), normalizeRef(p.code)].filter(Boolean) as string[];
  const primary = new Set<number>(); const tolerant = new Set<number>();
  for (const k of keys) {
    for (const id of IDX.skus[k] ?? []) primary.add(id);
    for (const id of TOL[k] ?? []) tolerant.add(id);
  }
  return { primary: [...primary], tolerant: [...tolerant] };
}

/** Chemin V4 d'un produit AVANT tout appel réseau (pour la partition + le tag). */
export function v4PathOf(p: StockLike, slug: string): { path: V4Path; primary: number[]; tolerant: number[] } {
  if (isChemicalCategory(slug)) return { path: 'excluded_chemistry', primary: [], tolerant: [] };
  const { primary, tolerant } = productIdentity(p);
  if (primary.length || tolerant.length) return { path: 'v4_pair', primary, tolerant };
  return { path: 'v3_fallback', primary: [], tolerant: [] };
}

// ── Cache mémoire du set LIÉ par kType (clé s4-{tecdocVersion}-{resolutionVersion}) ───────────────
// Le lien d'un legacyArticleId à un kType est intrinsèque → on accumule par kType les IDs déjà
// interrogés (queried) et le sous-ensemble lié (linked). Invalidation par changement de version
// (refresh TecDoc OU re-build de l'index). Persistance DB = concern déploiement (Stage 3+), ici mémoire.
interface KtEntry { version: string; queried: Set<number>; linked: Set<number> }
const memLinked = new Map<number, KtEntry>();
async function v4Version(): Promise<string> { return `s4-${await getTecdocVersion()}-${V4_RESOLUTION_VERSION}`; }

/**
 * Set des legacyArticleId (parmi `candidates`) LIÉS au véhicule (P∪M). Mémoïsé par kType :
 * seuls les IDs jamais interrogés déclenchent un appel combiné (chunk 1000, engine.fetchLinkedLegacyIds).
 */
export async function getLinkedLegacyIds(kType: number, candidates: number[], engineIds?: number[]): Promise<Set<number>> {
  const version = await v4Version();
  let e = memLinked.get(kType);
  if (!e || e.version !== version) { e = { version, queried: new Set(), linked: new Set() }; memLinked.set(kType, e); }
  const missing = [...new Set(candidates)].filter(id => Number.isFinite(id) && !e!.queried.has(id));
  if (missing.length) {
    const eids = engineIds ?? await getEngineIds(kType);
    const linked = await fetchLinkedLegacyIds(kType, missing, { engineIds: eids });
    for (const id of missing) e.queried.add(id);
    for (const id of linked) e.linked.add(id);
  }
  // ne renvoie que l'intersection avec les candidats demandés (sous-ensemble lié pertinent)
  const out = new Set<number>();
  for (const id of new Set(candidates)) if (e.linked.has(id)) out.add(id);
  return out;
}

export function clearV4Cache(): void { memLinked.clear(); }
