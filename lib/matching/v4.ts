/**
 * Ідентичність SKU з offline-індексу sku-legacy-index.json.
 *
 * На вітрині індекс потрібен для двох речей:
 *   - isChemicalCategory — хімія і консуматив поза OEM-фільтром
 *   - productIdentity — чіпи варіантів (вісь, Ø) через legacyArticleId
 *
 * Шляхи v4PathOf лишаються для сторінки покриття /matching-health:
 *   v4_pair            — в індексі є legacyArticleId
 *   v3_fallback        — механічний SKU без ідентичності в індексі
 *   excluded_chemistry — категорія-консуматив/хімія
 */
import rawIndex from './sku-legacy-index.json';
import { normalizeRef } from './normalizeRef';

interface RefLike { sku: string | null; code: string | null }

interface RuntimeIndex {
  chemicalCats: string[];
  skus: Record<string, number[]>;
  skusTolerant?: Record<string, number[]>;
}
const IDX = rawIndex as RuntimeIndex;
const CHEM = new Set(IDX.chemicalCats);
const TOL = IDX.skusTolerant ?? {};

export type V4Path = 'v4_pair' | 'v3_fallback' | 'excluded_chemistry';

/** Категорія-консуматив/хімія (жодного fitment авто в TecDoc) → поза OEM-фільтром. */
export function isChemicalCategory(slug: string): boolean { return CHEM.has(slug); }

/** Pair-based ідентичність продукту: primary і tolerant legacyArticleId. */
export function productIdentity(p: RefLike): { primary: number[]; tolerant: number[] } {
  const keys = [normalizeRef(p.sku), normalizeRef(p.code)].filter(Boolean) as string[];
  const primary = new Set<number>(); const tolerant = new Set<number>();
  for (const k of keys) {
    for (const id of IDX.skus[k] ?? []) primary.add(id);
    for (const id of TOL[k] ?? []) tolerant.add(id);
  }
  return { primary: [...primary], tolerant: [...tolerant] };
}

/** Шлях продукту за індексом, без виклику TecDoc. */
export function v4PathOf(p: RefLike, slug: string): { path: V4Path; primary: number[]; tolerant: number[] } {
  if (isChemicalCategory(slug)) return { path: 'excluded_chemistry', primary: [], tolerant: [] };
  const { primary, tolerant } = productIdentity(p);
  if (primary.length || tolerant.length) return { path: 'v4_pair', primary, tolerant };
  return { path: 'v3_fallback', primary: [], tolerant: [] };
}
