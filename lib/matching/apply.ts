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
import { v4PathOf, productOwnIdentity, getLinkedLegacyIds, type V4Path, type V4Channel } from './v4';
import { isProxyJumeauOnly } from './explain';
import { t2GateHidden, isT2Slug } from './t2-gate';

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
// MATCHING_V4 : рушій pair-based (ідентичність legacyArticleId, комбінований виклик). Off за замовч. = V3 без змін.
// Шляхи тегуються (v4_pair / v3_fallback / excluded_chemistry). Див. lib/matching/v4.ts.
export const MATCHING_V4 = () => FLAG_ON.has(String(process.env.MATCHING_V4 ?? '').trim().toLowerCase());
// MATCHING_V4_NO_TOLERANT : вимикає канал own_ref_tolerant (ref-only ідентичність SKU без марки в TecDoc)
// ЯКЩО він дає FP у QA. Off за замовч. = канал активний. Решта V4 (первинна ідентичність) без змін.
export const MATCHING_V4_NO_TOLERANT = () => FLAG_ON.has(String(process.env.MATCHING_V4_NO_TOLERANT ?? '').trim().toLowerCase());
// BRAKE_VARIANT_FILTER : facette « variante de freinage » (essieu + Ø disque/taille) sur catégories freinage.
// PUREMENT ADDITIF (ajoute `variants` à la réponse + filtre optionnel `?variant=`), 0 impact hors freinage,
// OFF par défaut = comportement inchangé. Ne modifie JAMAIS la décision de matching. Cf. lib/matching/brake-variants.ts.
export const BRAKE_VARIANT_FILTER = () => FLAG_ON.has(String(process.env.BRAKE_VARIANT_FILTER ?? '').trim().toLowerCase());
// MATCHING_OE_GATE : post-filtre anti sur-largeur (cache une pièce compatible qui n'a NI lien propre TecDoc
// NI OE constructeur du véhicule → montrée seulement via jumeau cross-réf = FP). OFF par défaut = comportement
// inchangé, INDÉPENDANT des autres flags (no-op total tant qu'off). Fail-open. Cf. lib/matching/oe-gate.ts.
export const MATCHING_OE_GATE = () => FLAG_ON.has(String(process.env.MATCHING_OE_GATE ?? '').trim().toLowerCase());
// ⚠️ MATCHING_OWN_LINK_STRICT — DÉPRÉCIÉ, MORT. Le strict GLOBAL retire 85% de collatéral (couverture Shafer
// sans own = S1b, mesuré sprint parity : 3452/4070). RESTE OFF À JAMAIS ; conservé pour la valeur harnais/test
// (shadow de référence). NE PAS activer, NE PAS retirer. Remplacé par MATCHING_STRICT_SCOPED (chirurgical).
export const MATCHING_OWN_LINK_STRICT = () => FLAG_ON.has(String(process.env.MATCHING_OWN_LINK_STRICT ?? '').trim().toLowerCase());
// MATCHING_STRICT_SCOPED (défaut OFF) : remplaçant CHIRURGICAL du strict global. Cache UNIQUEMENT les SKU à
// identité PROPRE présente (own.length>0) montrés via JUMEAU SEUL (proxy pur : own non lié ∧ tolerant non lié)
// → cible les 618 S1 (vraie sur-largeur, own existe mais non lié), ÉPARGNE les Shafer/aftermarket sans own
// (couverture S1b). NÉGATIF-only (ne peut que masquer → sentinel-safe). Overrides s'appliquent après, inchangés
// (allowlist rescousse la classe NRF 320024, denylist final). OFF = byte-identique. Cf. SHADOW_STRICT_SCOPED.
export const MATCHING_STRICT_SCOPED = () => FLAG_ON.has(String(process.env.MATCHING_STRICT_SCOPED ?? '').trim().toLowerCase());
// MATCHING_T2_GATE (défaut OFF) : gate dimensionnel runtime (freinage), NÉGATIF-only. Sur les SKU montrés via
// PROXY (own non lié) dans plaquettes/disques, cache ceux dont les dims PROPRES ne correspondent à AUCUNE
// variante liée du véhicule (mismatch dur, ex. SB24008). Fail-open sur donnée absente. Précédence : avant
// strict-scoped. OFF = byte-identique. Cf. lib/matching/t2-gate.ts + SHADOW_T2.
export const MATCHING_T2_GATE = () => FLAG_ON.has(String(process.env.MATCHING_T2_GATE ?? '').trim().toLowerCase());

// Лог один раз при старті — знімає будь-яку двозначність (прод і локально).
let mv2Logged = false;
function logMatchingV2Once(): void {
  if (mv2Logged) return; mv2Logged = true;
  // eslint-disable-next-line no-console
  console.log(`MATCHING_V2: ${MATCHING_V2() ? 'ON' : 'OFF'} · ENGINE_STRICT: ${MATCHING_ENGINE_STRICT() ? 'ON' : 'OFF'} · OE_MULTI: ${MATCHING_OE_MULTI() ? 'ON' : 'OFF'} · BRIDGE_SHAFER_ONLY: ${MATCHING_BRIDGE_SHAFER_ONLY() ? 'ON' : 'OFF'} · V4: ${MATCHING_V4() ? 'ON' : 'OFF'} · OWN_LINK_STRICT: ${MATCHING_OWN_LINK_STRICT() ? 'ON' : 'OFF'} · STRICT_SCOPED: ${MATCHING_STRICT_SCOPED() ? 'ON' : 'OFF'} · T2_GATE: ${MATCHING_T2_GATE() ? 'ON' : 'OFF'}`);
}
logMatchingV2Once();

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
