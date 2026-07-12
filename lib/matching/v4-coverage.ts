/**
 * MATCHING_V4 — observabilité de couverture (gap I8 : « sans identité TecDoc » ≠ « incompatible »).
 * PURE OBSERVABILITÉ : calcule, pour le stock, le chemin V4 de chaque produit à partir de l'index figé
 * (lib/matching/sku-legacy-index.json) — AUCUN appel TecDoc, AUCUNE décision de matching, AUCUN VIS.
 *
 * Chemins (cf. lib/matching/v4.ts) :
 *   v4_pair_primary    — identité pair-based (own branded + jumeaux PRIMARY) présente.
 *   v4_pair_tolerant   — identité seulement via own_ref_tolerant (SKU sans marque TecDoc).
 *   v3_fallback        — pièce mécanique SANS identité résolue → chemin V3 (PAS « incompatible »).
 *   excluded_chemistry — consommable/chimie (pas de fitment) → universel.
 */
import { v4PathOf } from './v4';

export type CovKey = 'v4_pair_primary' | 'v4_pair_tolerant' | 'v3_fallback' | 'excluded_chemistry';
export interface CatCoverage { v4_pair_primary: number; v4_pair_tolerant: number; v3_fallback: number; excluded_chemistry: number; total: number }
export interface V4Coverage {
  byCategory: Record<string, CatCoverage>;
  totals: CatCoverage;
  fallbackSkus: { sku: string; slug: string }[];   // les « sans identité TecDoc » (v3_fallback), exportables
}

export interface CoverageInput { sku: string | null; code: string | null; slug: string }

export function computeV4Coverage(products: CoverageInput[]): V4Coverage {
  const empty = (): CatCoverage => ({ v4_pair_primary: 0, v4_pair_tolerant: 0, v3_fallback: 0, excluded_chemistry: 0, total: 0 });
  const byCategory: Record<string, CatCoverage> = {};
  const totals = empty();
  const fallbackSkus: { sku: string; slug: string }[] = [];

  for (const p of products) {
    const slug = p.slug || '(sans catégorie)';
    const r = v4PathOf({ id: 0, sku: p.sku, code: p.code, crossCode: null, title: '' }, slug);
    let key: CovKey;
    if (r.path === 'v4_pair') key = r.primary.length ? 'v4_pair_primary' : 'v4_pair_tolerant';
    else key = r.path;                                       // v3_fallback | excluded_chemistry

    const cat = (byCategory[slug] ??= empty());
    cat[key]++; cat.total++;
    totals[key]++; totals.total++;
    if (key === 'v3_fallback') fallbackSkus.push({ sku: p.sku ?? p.code ?? '', slug });
  }
  return { byCategory, totals, fallbackSkus };
}
