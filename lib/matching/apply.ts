/**
 * MATCHING_V2 — ЄДИНА точка входу сумісності для роутів.
 * /api/search/results І /api/category/products проходять сюди (кінець дубльованої логіки).
 * ЖОДНОГО fallback «показати все»: за збою TecDoc помилка пробрасується у роут.
 *
 * classifyStockBinary — бінарне рішення (COMPATIBLE / приховано); роути фільтрують `compatible`.
 * Версіонований кеш вставляється на рівні getCachedLinkedSet.
 */
import { fetchLinkedArticleSet, decideProduct, decideBinary, compareDecisions, buildGenericFilter, type Decision, type BinaryDecision, type BinaryReason, type StockLike, type LinkedArticleSet, type GenericFilter } from './engine';
import { getCachedLinkedSet } from './cache';
import { kTypeAllowedConstructors, kTypeGroups } from './constructor-groups';
import { slugForGenericIds, isEngineSpecific } from './generic-ids';
import { recordGenericFallback } from './fallback-log';
import { recordGateHides } from './gate-log';
import { v4PathOf, productOwnIdentity, getLinkedLegacyIds, type V4Path, type V4Channel } from './v4';
import { isProxyJumeauOnly } from './explain';
import { t2GateHidden, isT2Slug } from './t2-gate';
import { getMatchingConfig } from './config';

// ── Config matching : SOURCE UNIQUE = lib/matching/config.ts (préréglage MATCHING_MODE + overrides debug). ──
// Les accesseurs restent l'API (routes/engine) mais lisent la config MÉMOÏSÉE — plus AUCUNE lecture
// process.env.MATCHING_* / BRAKE_VARIANT_FILTER ici (grep-prouvé, sprint E). Doctrine des flags : cf. config.ts.
export const MATCHING_V2 = () => getMatchingConfig().v2;
export const MATCHING_ENGINE_STRICT = () => getMatchingConfig().engineStrict;
export const MATCHING_OE_MULTI = () => getMatchingConfig().oeMulti;
export const MATCHING_BRIDGE_SHAFER_ONLY = () => getMatchingConfig().bridgeShaferOnly;
export const MATCHING_V4 = () => getMatchingConfig().v4;
export const MATCHING_V4_NO_TOLERANT = () => getMatchingConfig().v4NoTolerant;
export const BRAKE_VARIANT_FILTER = () => getMatchingConfig().brakeVariantFilter;
export const MATCHING_OE_GATE = () => getMatchingConfig().oeGate;                  // mort (repassé OFF le 21/07)
export const MATCHING_OWN_LINK_STRICT = () => getMatchingConfig().ownLinkStrict;   // déprécié/mort (forcé off par config)
export const MATCHING_STRICT_SCOPED = () => getMatchingConfig().strictScoped;
export const MATCHING_T2_GATE = () => getMatchingConfig().t2Gate;

// Boot : résout + logge la config effective UNE fois (config.ts logOnce ; secret JAMAIS loggé).
getMatchingConfig();

export interface Classified<T extends StockLike> { product: T; decision: Decision }

// ── БІНАРНИЙ ПЕРЕМИКАЧ (продакшн) — єдина точка входу роутів ──────────────────
export interface BinaryClassified<T extends StockLike> { product: T; decision: BinaryDecision }
const REASON_RANK: Record<string, number> = { LINKED: 0, OE_BRAND: 1, IAM_XREF: 2, strict_scoped_hidden: 8, t2_dimension_mismatch: 8 };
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

// ── MATCHING_V4 : pair-based класифікація (ідентичність legacyArticleId) ─────────
export interface V4Classified<T extends StockLike> { product: T; decision: BinaryDecision; path: V4Path; channel?: V4Channel }
/**
 * Класифікація V4. Розбиває сток:
 *   v4_pair            → рішення через перетин (комбінований виклик getLinkedLegacyIds). Тегований канал:
 *                        'primary' (первинна ідентичність) або 'own_ref_tolerant' (ref-only, вимикається флагом).
 *   v3_fallback + excluded_chemistry → шлях V3 БЕЗ ЗМІН (перевикористовує classifyStockBinary).
 * Повертає кожен продукт тегованим за шляхом+каналом (трасування, див. gap I8). Сортування як у бінарному.
 * Overrides (denylist/allowlist) застосовуються ПІСЛЯ, роутом (без змін).
 */
export async function classifyStockV4<T extends StockLike>(
  kType: number, nodeIds: number[], stock: T[], slug: string,
  opts: { engineIds?: number[]; sensitiveOf: (p: T) => boolean; genericIdsOf?: (p: T) => number[] | null },
): Promise<V4Classified<T>[]> {
  const pair: { p: T; own: number[]; primary: number[]; tolerant: number[] }[] = [];
  const v3: T[] = [];
  const pathOf = new Map<T, V4Path>();
  for (const p of stock) {
    const r = v4PathOf(p, slug);
    pathOf.set(p, r.path);
    if (r.path === 'v4_pair') pair.push({ p, own: productOwnIdentity(p), primary: r.primary, tolerant: r.tolerant });
    else v3.push(p);
  }

  const out: V4Classified<T>[] = [];
  if (pair.length) {
    const noTol = MATCHING_V4_NO_TOLERANT();
    const strict = MATCHING_OWN_LINK_STRICT();       // ⚠️ déprécié/mort (voir flag) — laissé pour le harnais
    const scopedStrict = MATCHING_STRICT_SCOPED();
    const cand = pair.flatMap(x => noTol ? x.primary : [...x.primary, ...x.tolerant]);
    const linked = await getLinkedLegacyIds(kType, cand, opts.engineIds);
    const isLinked = (id: number) => linked.has(id);
    // Gate T2 (négatif-only, freinage) — pré-calcul de l'ensemble à cacher (mismatch dimensionnel dur sur proxy).
    // OFF ou hors freinage → set vide → aucun effet (byte-identique). Fail-open à l'intérieur (voir t2-gate).
    let t2Hidden = new Set<number>();
    if (MATCHING_T2_GATE() && isT2Slug(slug)) {
      const r = await t2GateHidden(pair.map(x => ({ id: x.p.id, sku: x.p.sku, code: x.p.code, title: x.p.title, own: x.own, primary: x.primary, tolerant: x.tolerant })), kType, nodeIds, opts.engineIds, linked).catch(() => null);
      if (r) t2Hidden = r.hidden;
    }
    for (const { p, own, primary, tolerant } of pair) {
      const pMatch = primary.some(isLinked);
      const tMatch = !noTol && tolerant.some(isLinked);
      // MATCHING_OWN_LINK_STRICT (off = inchangé) : en strict, le canal primaire ne compte QUE si un
      // legacyId PROPRE est lié (own ∩ linked) → retire les matchs uniquement-jumeau. Tolerant CONSERVÉ.
      const primaryOk = strict ? own.some(isLinked) : pMatch;
      let ok = primaryOk || tMatch;
      let reason: BinaryReason = ok ? 'LINKED' : null;
      const channel: V4Channel = primaryOk ? 'primary' : tMatch ? 'own_ref_tolerant' : null;
      // ── Précédence des gates (négatif-only) : T2 (dimension PROUVÉE) AVANT strict-scoped (heuristique). Puis
      //   la couche override du route (denylist>allowlist>gates, INCHANGÉE) tranche en dernier. T2 donne la
      //   raison dimensionnelle ; strict-scoped rattrape les fail-open own-présent. isProxyJumeauOnly partagé.
      if (ok && t2Hidden.has(p.id)) { ok = false; reason = 't2_dimension_mismatch'; }
      else if (ok && scopedStrict && own.length > 0 && isProxyJumeauOnly(own, primary, tolerant, isLinked)) { ok = false; reason = 'strict_scoped_hidden'; }
      out.push({ product: p, decision: { compatible: ok, reason }, path: 'v4_pair', channel });
    }
    // Observabilité v4_1 : journalise les masquages PAR GATE (fire-and-forget, throttlé — gate-log.ts).
    // Zéro effet sur le verdict ; en v4_0 (gates OFF) les deux listes sont vides → aucune écriture.
    for (const gateReason of ['strict_scoped_hidden', 't2_dimension_mismatch'] as const) {
      const skus = out.filter(r => r.decision.reason === gateReason).map(r => r.product.sku ?? r.product.code ?? String(r.product.id));
      if (skus.length) void recordGateHides(kType, slug, gateReason, skus);
    }
  }
  if (v3.length) {
    const v3res = await classifyStockBinary(kType, nodeIds, v3, opts);
    for (const r of v3res) out.push({ product: r.product, decision: r.decision, path: pathOf.get(r.product) ?? 'v3_fallback' });
  }
  return out.sort((a, b) => (Number(b.decision.compatible) - Number(a.decision.compatible)) || (REASON_RANK[a.decision.reason ?? 'IAM_XREF'] - REASON_RANK[b.decision.reason ?? 'IAM_XREF']));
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
