/**
 * MATCHING_V4 — спостережуваність покриття (gap I8: «без ідентичності TecDoc» ≠ «несумісний»).
 * ЧИСТА СПОСТЕРЕЖУВАНІСТЬ: рахує для стоку шлях V4 кожного продукту з зафіксованого індексу
 * (lib/matching/sku-legacy-index.json) — ЖОДНОГО виклику TecDoc, ЖОДНОГО рішення matching, ЖОДНОГО VIS.
 *
 * Шляхи (див. lib/matching/v4.ts):
 *   v4_pair_primary    — є pair-based ідентичність (own branded + близнюки PRIMARY).
 *   v4_pair_tolerant   — ідентичність лише через own_ref_tolerant (SKU без марки в TecDoc).
 *   v3_fallback        — механічна деталь БЕЗ розв'язаної ідентичності → шлях V3 (НЕ «несумісна»).
 *   excluded_chemistry — консуматив/хімія (без fitment) → універсальний.
 */
import { v4PathOf } from './v4';

export type CovKey = 'v4_pair_primary' | 'v4_pair_tolerant' | 'v3_fallback' | 'excluded_chemistry';
export interface CatCoverage { v4_pair_primary: number; v4_pair_tolerant: number; v3_fallback: number; excluded_chemistry: number; total: number }
export interface V4Coverage {
  byCategory: Record<string, CatCoverage>;
  totals: CatCoverage;
  fallbackSkus: { sku: string; slug: string }[];   // «без ідентичності TecDoc» (v3_fallback), експортовані
}

export interface CoverageInput { sku: string | null; code: string | null; slug: string }

export function computeV4Coverage(products: CoverageInput[]): V4Coverage {
  const empty = (): CatCoverage => ({ v4_pair_primary: 0, v4_pair_tolerant: 0, v3_fallback: 0, excluded_chemistry: 0, total: 0 });
  const byCategory: Record<string, CatCoverage> = {};
  const totals = empty();
  const fallbackSkus: { sku: string; slug: string }[] = [];

  for (const p of products) {
    const slug = p.slug || '(без категорії)';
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
