/**
 * MATCHING_V4 — рушій pair-based (ідентичність TecDoc `legacyArticleId`).
 *
 * Принцип (дизайн docs/I4_DESIGN_PAIR_BASED.md, gate Stage 1): кожен SKU стоку має pair-based
 * ідентичність = його `legacyArticleId`, розв'язані OFFLINE (scripts/v4_build_index.py, own-ref +
 * близнюки відомих марок) і зафіксовані в lib/matching/sku-legacy-index.json. У runtime комбінований
 * виклик getArticles(legacyArticleIds, linkageTargetId=kType, P∪M) повертає ID, ЗВ'ЯЗАНІ з авто; SKU
 * сумісний тоді, коли хоч один його legacyArticleId зв'язаний. Марку несе сам ID → кінець FP через
 * спільний номер.
 *
 * Шляхи (тегуються для трасування — жодного тихого fallback, див. gap I8):
 *   v4_pair            — SKU з pair-based ідентичністю → рішення через перетин (авторитетне).
 *   v3_fallback        — механічний SKU БЕЗ розв'язаної ідентичності → шлях V3 без змін.
 *   excluded_chemistry — категорія-консуматив/хімія (без fitment TecDoc) → шлях V3 без змін.
 *
 * Індекс перебудовується щомісяця (refresh TecDoc): resolutionVersion змінюється → кеш інвалідується,
 * а популяція v3_fallback спадає. Overrides (denylist/allowlist) лишаються ОСТАННІМ фільтром роуту
 * (route.ts:179-181), без змін.
 */
import rawIndex from './sku-legacy-index.json';
import { normalizeRef } from './normalizeRef';
import { fetchLinkedLegacyIds, getEngineIds, getTecdocVersion, type StockLike } from './engine';

interface RuntimeIndex {
  meta: { resolutionVersion: string; built: string; covered: number; noIdentityMechanical: number };
  chemicalCats: string[];
  skus: Record<string, number[]>;
  skusTolerant?: Record<string, number[]>;   // канал own_ref_tolerant (ОКРЕМИЙ, вимикається окремо)
  noIdentity: Record<string, { cat: string; cause: string; shafer: boolean }>;
}
const IDX = rawIndex as RuntimeIndex;
const CHEM = new Set(IDX.chemicalCats);
const TOL = IDX.skusTolerant ?? {};

export const V4_RESOLUTION_VERSION = IDX.meta.resolutionVersion;
export type V4Path = 'v4_pair' | 'v3_fallback' | 'excluded_chemistry';
export type V4Channel = 'primary' | 'own_ref_tolerant' | null;

/** Категорія-консуматив/хімія (жодного fitment авто в TecDoc) → поза периметром V4. */
export function isChemicalCategory(slug: string): boolean { return CHEM.has(slug); }

/** Pair-based ідентичність продукту: { primary (own branded + близнюки PRIMARY), tolerant (own_ref_tolerant) }. */
export function productIdentity(p: StockLike): { primary: number[]; tolerant: number[] } {
  const keys = [normalizeRef(p.sku), normalizeRef(p.code)].filter(Boolean) as string[];
  const primary = new Set<number>(); const tolerant = new Set<number>();
  for (const k of keys) {
    for (const id of IDX.skus[k] ?? []) primary.add(id);
    for (const id of TOL[k] ?? []) tolerant.add(id);
  }
  return { primary: [...primary], tolerant: [...tolerant] };
}

/** Шлях V4 продукту ПЕРЕД будь-яким мережевим викликом (для розбиття + тегування). */
export function v4PathOf(p: StockLike, slug: string): { path: V4Path; primary: number[]; tolerant: number[] } {
  if (isChemicalCategory(slug)) return { path: 'excluded_chemistry', primary: [], tolerant: [] };
  const { primary, tolerant } = productIdentity(p);
  if (primary.length || tolerant.length) return { path: 'v4_pair', primary, tolerant };
  return { path: 'v3_fallback', primary: [], tolerant: [] };
}

// ── Кеш у пам'яті ЗВ'ЯЗАНОГО set за kType (ключ s4-{tecdocVersion}-{resolutionVersion}) ─────────
// Зв'язок legacyArticleId з kType є внутрішнім → накопичуємо за kType уже опитані ID (queried)
// та зв'язану підмножину (linked). Інвалідація зміною версії (refresh TecDoc АБО перебудова
// індексу). Персистенція в DB = питання деплою (Stage 3+), тут — пам'ять.
interface KtEntry { version: string; queried: Set<number>; linked: Set<number> }
const memLinked = new Map<number, KtEntry>();
async function v4Version(): Promise<string> { return `s4-${await getTecdocVersion()}-${V4_RESOLUTION_VERSION}`; }

/**
 * Set legacyArticleId (серед `candidates`), ЗВ'ЯЗАНИХ з авто (P∪M). Мемоїзовано за kType:
 * лише ніколи не опитані ID запускають комбінований виклик (chunk 1000, engine.fetchLinkedLegacyIds).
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
  // повертаємо лише перетин із запитаними кандидатами (релевантна зв'язана підмножина)
  const out = new Set<number>();
  for (const id of new Set(candidates)) if (e.linked.has(id)) out.add(id);
  return out;
}

export function clearV4Cache(): void { memLinked.clear(); }
