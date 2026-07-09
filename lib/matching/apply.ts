/**
 * MATCHING_V2 — ЄДИНА точка входу сумісності для роутів.
 * /api/search/results І /api/category/products проходять сюди (кінець дубльованої логіки).
 * ЖОДНОГО fallback «показати все»: за збою TecDoc помилка пробрасується у роут.
 *
 * classifyStockBinary — бінарне рішення (COMPATIBLE / приховано); роути фільтрують `compatible`.
 * Версіонований кеш вставляється на рівні getCachedLinkedSet.
 */
import { fetchLinkedArticleSet, decideProduct, decideBinary, compareDecisions, buildGenericFilter, type Decision, type BinaryDecision, type StockLike, type LinkedArticleSet, type GenericFilter } from './engine';
import { getCachedLinkedSet } from './cache';
import { kTypeAllowedConstructors, kTypeGroups } from './constructor-groups';
import { slugForGenericIds, isEngineSpecific } from './generic-ids';
import { recordGenericFallback } from './fallback-log';

// Флаг толерантний: 'on' | 'true' | '1' (незалежно від регістру) = активний; решта = off.
const FLAG_ON = new Set(['on', 'true', '1']);
export const MATCHING_V2 = () => FLAG_ON.has(String(process.env.MATCHING_V2 ?? '').trim().toLowerCase());
// MATCHING_ENGINE_STRICT : catégories moteur-spécifiques (filtre carburant/huile, injecteur) →
// interdit le chemin OE_BRAND (OE partagé trompeur). Off par défaut = comportement inchangé.
export const MATCHING_ENGINE_STRICT = () => FLAG_ON.has(String(process.env.MATCHING_ENGINE_STRICT ?? '').trim().toLowerCase());
// MATCHING_OE_MULTI : OE_BRAND exige ≥2 OE partagés distincts (au lieu de ≥1) → retire les matchs
// à 1 seul OE partagé (collision multi-fit, ex. STELLOX …SX). Off par défaut = comportement inchangé.
export const MATCHING_OE_MULTI = () => FLAG_ON.has(String(process.env.MATCHING_OE_MULTI ?? '').trim().toLowerCase());
// MATCHING_BRIDGE_SHAFER_ONLY : le pont Shafer ne s'applique qu'aux produits Shafer (absents de TecDoc).
// Un non-Shafer, catalogué TecDoc, doit être LINKED — pas repêché par le pont. Off par défaut = inchangé.
export const MATCHING_BRIDGE_SHAFER_ONLY = () => FLAG_ON.has(String(process.env.MATCHING_BRIDGE_SHAFER_ONLY ?? '').trim().toLowerCase());

// Лог один раз при старті — знімає будь-яку двозначність (прод і локально).
let mv2Logged = false;
function logMatchingV2Once(): void {
  if (mv2Logged) return; mv2Logged = true;
  // eslint-disable-next-line no-console
  console.log(`MATCHING_V2: ${MATCHING_V2() ? 'ON' : 'OFF'} · ENGINE_STRICT: ${MATCHING_ENGINE_STRICT() ? 'ON' : 'OFF'} · OE_MULTI: ${MATCHING_OE_MULTI() ? 'ON' : 'OFF'} · BRIDGE_SHAFER_ONLY: ${MATCHING_BRIDGE_SHAFER_ONLY() ? 'ON' : 'OFF'}`);
}
logMatchingV2Once();

export interface Classified<T extends StockLike> { product: T; decision: Decision }

// ── БІНАРНИЙ ПЕРЕМИКАЧ (продакшн) — єдина точка входу роутів ──────────────────
export interface BinaryClassified<T extends StockLike> { product: T; decision: BinaryDecision }
const REASON_RANK: Record<string, number> = { LINKED: 0, OE_BRAND: 1, IAM_XREF: 2 };
/**
 * Бінарне гібридне рішення на продукт. `sensitiveOf(product)` → чутлива категорія (лише OE_BRAND) чи ні
 * (OE_BRAND ∪ IAM_XREF). Повертає ВІДСОРТОВАНО (LINKED, потім OE_BRAND, потім IAM_XREF). Роути фільтрують `compatible`.
 */
export async function classifyStockBinary<T extends StockLike>(
  kType: number, nodeIds: number[], stock: T[],
  opts: { engineIds?: number[]; sensitiveOf: (p: T) => boolean; genericIdsOf?: (p: T) => number[] | null },
): Promise<BinaryClassified<T>[]> {
  const [set, allowedConstructors, vehicleGroups] = await Promise.all([getCachedLinkedSet(kType, nodeIds, opts.engineIds), kTypeAllowedConstructors(kType), kTypeGroups(kType)]);

  // SENSIBLE_V2 : фільтр generic-id мемоїзований за сигнатурою GENERIC_IDS. Гард (point 3) :
  // куровано, але set фільтрований порожній для цього kType → WARN + fallback (null), НІКОЛИ не ховаємо
  // мовчки цілу категорію. `null` у мапі = гард спрацював → decideBinary іде поточною логікою.
  const filterCache = new Map<string, GenericFilter | null>();
  const getFilter = (gids: number[] | null): GenericFilter | null => {
    if (!gids || gids.length === 0) return null;
    const key = gids.join(',');
    if (!filterCache.has(key)) {
      const f = buildGenericFilter(set, gids);
      if (!f.viable) {
        const slug = slugForGenericIds(gids);
        // eslint-disable-next-line no-console
        console.warn(`SENSIBLE_V2 WARN: GENERIC_IDS {${key}} (${slug}) → 0 article filtré pour kType=${kType} nodeIds=[${nodeIds.join(',')}] — fallback comportement actuel (aucune catégorie masquée).`);
        void recordGenericFallback(kType, slug, gids, nodeIds); // journal P2 (fire-and-forget, tolérant)
        filterCache.set(key, null);
      } else filterCache.set(key, f);
    }
    return filterCache.get(key) ?? null;
  };

  const strictOn = MATCHING_ENGINE_STRICT();
  const oeMulti = MATCHING_OE_MULTI();
  const bridgeShaferOnly = MATCHING_BRIDGE_SHAFER_ONLY();
  return stock
    .map(product => {
      const gids = opts.genericIdsOf ? opts.genericIdsOf(product) : null;
      return { product, decision: decideBinary(product, set, { allowedConstructors, vehicleGroups, sensitive: opts.sensitiveOf(product), filter: gids ? getFilter(gids) : null, engineStrict: strictOn && isEngineSpecific(gids), oeMulti, bridgeShaferOnly }) };
    })
    .sort((a, b) => (Number(b.decision.compatible) - Number(a.decision.compatible)) || (REASON_RANK[a.decision.reason ?? 'IAM_XREF'] - REASON_RANK[b.decision.reason ?? 'IAM_XREF']));
}

/** Отримує зв'язаний set (через версіонований кеш) і вирішує кожен продукт. Відсортовано. (застаріле 3-рівневе) */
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

/** Варіант без кешу (тести / скрипти аудиту). */
export async function classifyStockNoCache<T extends StockLike>(kType: number, nodeIds: number[], stock: T[], engineIds?: number[]): Promise<Classified<T>[]> {
  const set = await fetchLinkedArticleSet(kType, nodeIds, { engineIds });
  return stock.map(product => ({ product, decision: decideProduct(product, set) })).sort((a, b) => compareDecisions(a.decision, b.decision));
}
