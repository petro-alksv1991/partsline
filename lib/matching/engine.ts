/**
 * MATCHING_V2 — рушій рішення сумісності продукт↔авто (єдине джерело).
 * Споживається /api/search/results І /api/category/products (кінець дубльованої логіки).
 * Активний лише якщо la config MATCHING_V2 est on (getMatchingConfig, poступовий rollout); інакше старий флоу.
 *
 * Принцип: істина = множина артикулів,
 * РЕАЛЬНО зв'язаних з авто на сервері TecDoc (P ∪ двигуни 'M'), НЕ «спільна ≥1 OE».
 *
 * Крок 1: fetchLinkedArticleSet — set істини (реальна пагінація, P ∪ M).
 * Крок 2: рішення — бінарне (decideBinary) або застаріле 4-рівневе (decideProduct).
 */
import { normalizeRef } from './normalizeRef';
import { getRefs } from '../oem-match';
import { inCrossIndex, crossEquivalents, isShaferRef } from './shafer-cross';
import { brandNameGroups } from './constructor-groups';
import { getMatchingConfig } from './config';
import type { BrakeCrit } from './brake-variants';

// ─── Виділений транспорт TecDoc (ізольований від legacy для флага) ────────────
const BASE = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '');
const ENDPOINT = '/services/TecdocToCatDLB.jsonEndpoint';
function cfg() {
  const apiKey = process.env.TECDOC_API_KEY;
  const provider = parseInt(process.env.TECDOC_PROVIDER_ID ?? '', 10);
  if (!apiKey || Number.isNaN(provider)) throw new Error('TECDOC_API_KEY / TECDOC_PROVIDER_ID manquants');
  return { apiKey, provider };
}
export type Poster = (body: Record<string, unknown>) => Promise<any>;
const defaultPost: Poster = async (body) => {
  const { apiKey } = cfg();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(`${BASE}${ENDPOINT}`, { method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json', 'X-Api-Key': apiKey }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`TecDoc HTTP ${res.status}`);
    return await res.json();
  } finally { clearTimeout(timer); }
};

// ─── Типи ─────────────────────────────────────────────────────────────────────
export interface LinkedArticleSet {
  linkedRefs: Set<string>;                 // "mfrId|artNoNorm" (сильна ідентичність)
  artNoIndex: Map<string, Set<string>>;    // artNoNorm → mfrNames (Tier 1, толерантно до марки)
  oeIndex: Map<string, number>;            // oeNorm → к-сть зв'язаних артикулів з нею
  oeToConstructors: Map<string, Set<number>>; // oeNorm → mfrId виробників (бінарний OE_BRAND)
  oeToGroups: Map<string, Set<string>>;        // oeNorm → групи конструктора OE-марки (MATCHING_V3 gate, name-based)
  genArtIds: Set<number>;
  artNoToGenerics: Map<string, Set<number>>;  // artNoNorm → genericArticleId (SENSIBLE_V2, фільтр IAM_XREF)
  oeToGenerics: Map<string, Set<number>>;     // oeNorm → genericArticleId артикулів-носіїв (SENSIBLE_V2, фільтр OE_SET)
  meta: { kType: number; nodeIds: number[]; engineIds: number[]; pArticles: number; mArticles: number; mExtra: number; pages: number; truncatedHard: boolean };
}
export type Tier = 'LINKED' | 'OE_MULTI' | 'OE_SINGLE' | 'NO_MATCH';
// Семантика UI (застаріла 3-рівнева, до бінарного перемикача): 3 видимі рівні + приховано.
// ЛИШЕ LINKED «продається як певний». OE-рівні евристичні (linkage сервера = істина).
export const TIER_LABEL: Record<Tier, string | null> = {
  LINKED:    'Compatible',
  OE_MULTI:  'Compatibilité probable — à vérifier',
  OE_SINGLE: 'Compatibilité incertaine',
  NO_MATCH:  null,
};
export interface Decision {
  tier: Tier;
  label: string | null;         // підпис UI (null = приховано)
  visible: boolean;             // false лише для NO_MATCH
  firm: boolean;                // true лише LINKED (єдиний «певний» рівень)
  sharedTotal: number;          // к-сть OE продукту ∈ oeIndex → РАНЖУВАННЯ в межах рівня (не gate)
  matchedArtNo?: string;
  matchedOEs: string[];
  brandConsistent?: boolean;    // чи містить mfrName set-у марку з назви?
}
export interface StockLike { id: number; sku: string | null; code: string | null; crossCode: string | null; title: string }

const PER_PAGE = 1000;          // перевірене макс. значення; далі пагінуємо
const HARD_ARTICLE_CAP = 5000;  // жорсткий запобіжник на (kType,nodeId)

type RawArticle = { articleNumber: string; mfrId?: number; mfrName?: string; oemNumbers?: { articleNumber: string; mfrId?: number; mfrName?: string }[]; genericArticles?: { genericArticleId?: number; legacyArticleId?: number }[] };

// Версія даних TecDoc — ключ інвалідації кешу. Перенесено в ізольований `tecdoc-version.ts`
// (getVersion, не застарілий getPegasusVersionInfo2) + без циклу імпортів. Ре-експорт для сумісності
// (cache.ts імпортує getTecdocVersion саме звідси).
export { getTecdocVersion } from './tecdoc-version';
import { getTecdocVersion } from './tecdoc-version';   // usage interne (clé du cache engineIds)

// Резолюція двигунів (engineIds) — type:'P' резолвить VP І LCV (доведено Transit 101110 + Mégane 117855).
//
// CACHE MÉMOIRE (kType → engineIds), clé de version TecDoc — même stratégie d'invalidation que tous les
// autres caches du matching. Sans lui, CHAQUE recherche payait un getLinkageTargets (~200-400 ms), même
// tout-en-cache par ailleurs : la liste des moteurs d'un kType ne bouge qu'au refresh des données TecDoc.
// Deux garde-fous :
//   • uniquement avec le transport PAR DÉFAUT — un `post` injecté (tests, scripts d'audit) n'est jamais
//     servi depuis le cache et n'y écrit pas → isolation des mesures préservée ;
//   • on ne mémorise PAS un résultat vide (échec réseau → [] ) pour ne pas figer une panne transitoire
//     sur toute la vie du process.
const memEngineIds = new Map<number, { v: string; ids: number[] }>();
export async function getEngineIds(kType: number, post: Poster = defaultPost): Promise<number[]> {
  const cacheable = post === defaultPost;
  const version = cacheable ? await getTecdocVersion().catch(() => '') : '';
  if (cacheable) {
    const hit = memEngineIds.get(kType);
    if (hit && hit.v === version) return hit.ids;
  }
  const { provider } = cfg();
  const j = await post({ getLinkageTargets: { linkageTargetCountry: 'fr', lang: 'fr', provider, linkageTargetIds: { type: 'P', id: kType }, perPage: 5, page: 1 } }).catch(() => null);
  const engines = j?.linkageTargets?.[0]?.engines;
  const ids = Array.isArray(engines) ? engines.map((e: any) => e?.id).filter((x: any): x is number => typeof x === 'number') : [];
  if (cacheable && ids.length) memEngineIds.set(kType, { v: version, ids });
  return ids;
}
export function clearEngineIdsCache(): void { memEngineIds.clear(); }

// Отримує ВСІ артикули (linkageTargetId, type, nodeIds) з реальною пагінацією.
async function fetchAllArticles(linkageTargetId: number, linkageTargetType: 'P' | 'M', nodeIds: number[], post: Poster): Promise<{ articles: RawArticle[]; pages: number; hardCapped: boolean }> {
  const { provider } = cfg();
  const all: RawArticle[] = [];
  let page = 1, maxPage = 1, pages = 0, hardCapped = false;
  do {
    const body = { getArticles: { articleCountry: 'FR', provider, lang: 'fr', perPage: PER_PAGE, page, includeOEMNumbers: true, includeGenericArticles: true, linkageTargetId, linkageTargetType, ...(nodeIds.length ? { assemblyGroupNodeIds: nodeIds } : {}) } };
    const j = await post(body).catch(() => null);
    pages++;
    const arts: RawArticle[] = j?.articles ?? [];
    all.push(...arts);
    maxPage = j?.maxAllowedPage ?? 1;
    if (all.length >= HARD_ARTICLE_CAP) { hardCapped = true; break; }
    page++;
  } while (page <= maxPage);
  return { articles: all, pages, hardCapped };
}

/**
 * Set істини P ∪ M для (kType, nodeIds). Запитує ЛИШЕ oemNumbers + genericArticles
 * (мінімальний payload). engineIds передаються, щоб уникнути 2-го виклику, якщо вже резолвлені.
 */
export async function fetchLinkedArticleSet(kType: number, nodeIds: number[], opts: { engineIds?: number[]; post?: Poster } = {}): Promise<LinkedArticleSet> {
  const post = opts.post ?? defaultPost;
  const engineIds = opts.engineIds ?? await getEngineIds(kType, post);

  const p = await fetchAllArticles(kType, 'P', nodeIds, post);
  const mAll: RawArticle[] = [];
  let mPages = 0, hard = p.hardCapped;
  for (const eid of engineIds) { const m = await fetchAllArticles(eid, 'M', nodeIds, post); mAll.push(...m.articles); mPages += m.pages; hard = hard || m.hardCapped; }

  const linkedRefs = new Set<string>();
  const artNoIndex = new Map<string, Set<string>>();
  const oeIndex = new Map<string, number>();
  const oeToConstructors = new Map<string, Set<number>>();
  const oeToGroups = new Map<string, Set<string>>();
  const genArtIds = new Set<number>();
  const artNoToGenerics = new Map<string, Set<number>>();
  const oeToGenerics = new Map<string, Set<number>>();
  const pArtNos = new Set<string>();
  const ingest = (arts: RawArticle[]) => {
    for (const a of arts) {
      const an = normalizeRef(a.articleNumber);
      const gids: number[] = [];
      for (const g of a.genericArticles ?? []) if (g.genericArticleId) { genArtIds.add(g.genericArticleId); gids.push(g.genericArticleId); }
      if (an) {
        if (a.mfrId != null) linkedRefs.add(`${a.mfrId}|${an}`);
        const s = artNoIndex.get(an) ?? new Set<string>(); if (a.mfrName) s.add(a.mfrName.toUpperCase()); artNoIndex.set(an, s);
        if (gids.length) { const ag = artNoToGenerics.get(an) ?? new Set<number>(); for (const g of gids) ag.add(g); artNoToGenerics.set(an, ag); }
      }
      for (const o of a.oemNumbers ?? []) {
        const on = normalizeRef(o.articleNumber); if (!on) continue;
        oeIndex.set(on, (oeIndex.get(on) ?? 0) + 1);
        if (o.mfrId != null) { const c = oeToConstructors.get(on) ?? new Set<number>(); c.add(o.mfrId); oeToConstructors.set(on, c); }
        if (o.mfrName) { const grps = brandNameGroups(o.mfrName); if (grps.length) { const og = oeToGroups.get(on) ?? new Set<string>(); for (const g of grps) og.add(g); oeToGroups.set(on, og); } }
        if (gids.length) { const og = oeToGenerics.get(on) ?? new Set<number>(); for (const g of gids) og.add(g); oeToGenerics.set(on, og); }
      }
    }
  };
  for (const a of p.articles) pArtNos.add(normalizeRef(a.articleNumber));
  ingest(p.articles);
  ingest(mAll);
  const mExtra = new Set(mAll.map(a => normalizeRef(a.articleNumber)).filter(n => n && !pArtNos.has(n))).size;

  return { linkedRefs, artNoIndex, oeIndex, oeToConstructors, oeToGroups, genArtIds, artNoToGenerics, oeToGenerics, meta: { kType, nodeIds, engineIds, pArticles: p.articles.length, mArticles: mAll.length, mExtra, pages: p.pages + mPages, truncatedHard: hard } };
}

// ── MATCHING_V4 : pair-based комбінований виклик (getArticles legacyArticleIds × linkageTargetId) ──
// Pair-based ідентичність SKU = його legacyArticleId (розв'язані offline, lib/matching/sku-legacy-index.json).
// Тут питаємо TecDoc, які з переліку кандидатів legacyArticleId ЗВ'ЯЗАНІ з авто
// (P ∪ двигуни M). Повертається set зв'язаних legacyArticleId → викликач перевіряє перетин по SKU.
// БЕЗ nodeIds (legacyArticleId уже точно окреслюють артикули — жодної резолюції дерева).
export const V4_CHUNK = 1000; // ДОВЕДЕНА межа (scripts/v4_probe.py): ≥2000 = ТИХИЙ збій (0 результатів, без помилки).
export async function fetchLinkedLegacyIds(kType: number, candidateIds: number[], opts: { engineIds?: number[]; post?: Poster } = {}): Promise<Set<number>> {
  const post = opts.post ?? defaultPost;
  const { provider } = cfg();
  const engineIds = opts.engineIds ?? await getEngineIds(kType, post);
  const ids = [...new Set(candidateIds)].filter(n => Number.isFinite(n));
  const linked = new Set<number>();
  const targets: Array<[number, 'P' | 'M']> = [[kType, 'P'], ...engineIds.map(e => [e, 'M'] as [number, 'M'])];
  for (const [id, type] of targets) {
    for (let i = 0; i < ids.length; i += V4_CHUNK) {
      const chunk = ids.slice(i, i + V4_CHUNK);
      // ЗАПОБІЖНИК (за конструкцією недосяжний): НІКОЛИ не слати >1000 (пастка тихого збою ≥2000).
      if (chunk.length > V4_CHUNK) throw new Error(`V4 legacyArticleIds chunk=${chunk.length} > ${V4_CHUNK} (piège ≥2000)`);
      const j = await post({ getArticles: { articleCountry: 'FR', provider, lang: 'fr', perPage: 1000, page: 1, legacyArticleIds: chunk, linkageTargetId: id, linkageTargetType: type, includeGenericArticles: true } }).catch(() => null);
      for (const a of (j?.articles ?? []) as RawArticle[]) for (const g of a.genericArticles ?? []) if (g.legacyArticleId != null) linked.add(g.legacyArticleId);
    }
  }
  return linked;
}

// ── DIAGNOSTIC (sprint parity) : même jointure-inverse que fetchLinkedLegacyIds, mais garde le CANAL séparé ──
// P (véhicule) vs M (moteurs). READ-ONLY, JAMAIS sur le chemin prod (classifyStockV4 utilise la version
// fusionnée getLinkedLegacyIds). Sert à distinguer OWN_LINK (own ∩ P) de PROXY_M_ONLY (own ∩ M sans P).
// Merge(P,M) == fetchLinkedLegacyIds(mêmes candidats) (jointure-inverse candidat-indépendante, perPage≥chunk).
export async function fetchLinkedLegacyIdsByChannel(kType: number, candidateIds: number[], opts: { engineIds?: number[]; post?: Poster } = {}): Promise<{ P: Set<number>; M: Set<number> }> {
  const post = opts.post ?? defaultPost;
  const { provider } = cfg();
  const engineIds = opts.engineIds ?? await getEngineIds(kType, post);
  const ids = [...new Set(candidateIds)].filter(n => Number.isFinite(n));
  const P = new Set<number>(); const M = new Set<number>();
  const targets: Array<[number, 'P' | 'M', Set<number>]> = [[kType, 'P', P], ...engineIds.map(e => [e, 'M', M] as [number, 'M', Set<number>])];
  for (const [id, type, sink] of targets) {
    for (let i = 0; i < ids.length; i += V4_CHUNK) {
      const chunk = ids.slice(i, i + V4_CHUNK);
      if (chunk.length > V4_CHUNK) throw new Error(`V4 legacyArticleIds chunk=${chunk.length} > ${V4_CHUNK} (piège ≥2000)`);
      const j = await post({ getArticles: { articleCountry: 'FR', provider, lang: 'fr', perPage: 1000, page: 1, legacyArticleIds: chunk, linkageTargetId: id, linkageTargetType: type, includeGenericArticles: true } }).catch(() => null);
      for (const a of (j?.articles ?? []) as RawArticle[]) for (const g of a.genericArticles ?? []) if (g.legacyArticleId != null) sink.add(g.legacyArticleId);
    }
  }
  return { P, M };
}

// ── DIAGNOSTIC (sprint parity) : marque + n° article par legacyArticleId (enrichit les jumeaux dans l'endpoint
//    explain). Batch ≤1000, caché en mémoire. READ-ONLY, hors chemin prod. ──
const memArtMeta = new Map<number, { mfrName: string; articleNumber: string }>();
export async function fetchArticleMetaByLegacyId(legacyArticleIds: number[], opts: { post?: Poster } = {}): Promise<Map<number, { mfrName: string; articleNumber: string }>> {
  const post = opts.post ?? defaultPost; const { provider } = cfg();
  const out = new Map<number, { mfrName: string; articleNumber: string }>();
  const missing = [...new Set(legacyArticleIds)].filter(id => { const c = memArtMeta.get(id); if (c) { out.set(id, c); return false; } return Number.isFinite(id); });
  for (let i = 0; i < missing.length; i += V4_CHUNK) {
    const chunk = missing.slice(i, i + V4_CHUNK);
    const j = await post({ getArticles: { articleCountry: 'FR', provider, lang: 'fr', perPage: 1000, page: 1, legacyArticleIds: chunk, includeGenericArticles: true } }).catch(() => null);
    for (const a of (j?.articles ?? []) as RawArticle[]) {
      const meta = { mfrName: a.mfrName ?? '', articleNumber: a.articleNumber ?? '' };
      for (const g of a.genericArticles ?? []) { const lid = g.legacyArticleId; if (lid == null) continue; memArtMeta.set(lid, meta); out.set(lid, meta); }
    }
  }
  return out;
}

// ── OE constructeur : ensemble OE du véhicule + OE d'articles (pour le gate MATCHING_OE_GATE) ─────────
// Le signal le plus fiable de compatibilité = la pièce porte un OE constructeur du véhicule. Ces 2 fetchers
// alimentent le gate (post-filtre). Cachés en mémoire. N'affectent RIEN tant que le flag est off.
const normOe = (s: string): string => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
const memVehOe = new Map<string, Set<string>>();
export async function fetchVehicleOeSet(kType: number, nodeIds: number[], opts: { engineIds?: number[]; post?: Poster } = {}): Promise<Set<string>> {
  const key = `${kType}|${[...nodeIds].sort((a, b) => a - b).join(',')}`;
  const hit = memVehOe.get(key); if (hit) return hit;
  const post = opts.post ?? defaultPost; const { provider } = cfg();
  const engineIds = opts.engineIds ?? await getEngineIds(kType, post);
  const targets: Array<[number, 'P' | 'M']> = [[kType, 'P'], ...engineIds.map(e => [e, 'M'] as [number, 'M'])];
  const oe = new Set<string>();
  for (const [id, type] of targets) {
    for (let page = 1; page <= 6; page++) {
      const j = await post({ getArticles: { articleCountry: 'FR', provider, lang: 'fr', perPage: 100, page, linkageTargetId: id, linkageTargetType: type, ...(nodeIds.length ? { assemblyGroupNodeIds: nodeIds } : {}), includeOEMNumbers: true } }).catch(() => null);
      const arts = (j?.articles ?? []) as Array<{ oemNumbers?: { articleNumber?: string }[] }>;
      for (const a of arts) for (const o of a.oemNumbers ?? []) { const n = normOe(o.articleNumber ?? ''); if (n.length >= 6) oe.add(n); }
      if (arts.length < 100) break;
    }
  }
  memVehOe.set(key, oe); return oe;
}
const memArtOe = new Map<number, Set<string>>();
export async function fetchArticleOeSet(legacyArticleIds: number[], opts: { post?: Poster } = {}): Promise<Map<number, Set<string>>> {
  const post = opts.post ?? defaultPost; const { provider } = cfg();
  const out = new Map<number, Set<string>>();
  const missing = [...new Set(legacyArticleIds)].filter(id => { const c = memArtOe.get(id); if (c) { out.set(id, c); return false; } return Number.isFinite(id); });
  for (let i = 0; i < missing.length; i += V4_CHUNK) {
    const chunk = missing.slice(i, i + V4_CHUNK);
    const j = await post({ getArticles: { articleCountry: 'FR', provider, lang: 'fr', perPage: 1000, page: 1, legacyArticleIds: chunk, includeGenericArticles: true, includeOEMNumbers: true } }).catch(() => null);
    for (const a of (j?.articles ?? []) as Array<{ genericArticles?: { legacyArticleId?: number }[]; oemNumbers?: { articleNumber?: string }[] }>) {
      const oes = new Set<string>();
      for (const o of a.oemNumbers ?? []) { const n = normOe(o.articleNumber ?? ''); if (n.length >= 6) oes.add(n); }
      for (const g of a.genericArticles ?? []) { const lid = g.legacyArticleId; if (lid == null) continue; const prev = memArtOe.get(lid) ?? new Set<string>(); for (const x of oes) prev.add(x); memArtOe.set(lid, prev); out.set(lid, prev); }
    }
    for (const id of chunk) if (!memArtOe.has(id)) { const empty = new Set<string>(); memArtOe.set(id, empty); out.set(id, empty); } // pas d'article → set vide (pas de refetch)
  }
  return out;
}

// ── Критерії гальмування (вісь / Ø диска / розмір) за legacyArticleId — фасет варіантів ──────────
// Викликається ЛИШЕ під флагом BRAKE_VARIANT_FILTER + гальмівна категорія (route). Forward-запит P∪M з
// includeArticleCriteria+includeLinkages; ключ = genericArticles[].legacyArticleId (простір індексу, як
// fetchLinkedLegacyIds). Кеш у пам'яті за (kType,nodeIds). НІКОЛИ не впливає на рішення сумісності;
// помилка → порожня мапа (fail-open, фасет просто не з'явиться).
type BrakeRawArticle = RawArticle & {
  articleCriteria?: { criteriaDescription?: string; formattedValue?: string; rawValue?: string }[];
  linkages?: { linkageCriteria?: { criteriaDescription?: string; formattedValue?: string; rawValue?: string }[] }[];
};
const memBrakeCrit = new Map<string, Map<number, BrakeCrit>>();
const numOrNull = (v: unknown): number | null => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
function parseBrakeCrit(a: BrakeRawArticle): BrakeCrit {
  let axle: BrakeCrit['axle'] = null, disc: number | null = null, l: number | null = null, w: number | null = null, h: number | null = null;
  for (const c of a.articleCriteria ?? []) {
    const d = (c.criteriaDescription ?? '').toLowerCase();
    const v = c.formattedValue ?? c.rawValue ?? '';
    if (d.includes('côté') || d.includes('cote') || d.includes('essieu') || d.includes('axe')) {
      const s = String(v).toLowerCase();                 // « Côté d'assemblage » OU « Axe de carrosserie »
      if (s.includes('arrièr') || s.includes('arrier') || s.includes('rear')) axle = 'AR';
      else if (s.includes('avant') || s.includes('front') || s.includes('devant')) axle = 'AV';
    }
    if (l == null && (d.includes('longueur') || d.includes('length'))) l = numOrNull(v);
    if (w == null && (d.includes('largeur') || d.includes('width'))) w = numOrNull(v);
    if (h == null && (d.includes('hauteur') || d.includes('height'))) h = numOrNull(v);
  }
  for (const lk of a.linkages ?? [])
    for (const c of lk.linkageCriteria ?? []) {
      const d = (c.criteriaDescription ?? '').toLowerCase();
      const v = String(c.formattedValue ?? c.rawValue ?? '');
      if (d.includes('diamètre du disque') || d.includes('diametre du disque')) {
        const m = v.match(/\d{3}/); if (m) disc = parseInt(m[0], 10);
      }
      // l'essieu (« Côté d'assemblage » / « Axe de carrosserie ») est souvent porté par le LIEN → le lire ici aussi
      if (axle == null && (d.includes('côté') || d.includes('cote') || d.includes('essieu') || d.includes('axe'))) {
        const s = v.toLowerCase();
        if (s.includes('arrièr') || s.includes('arrier') || s.includes('rear')) axle = 'AR';
        else if (s.includes('avant') || s.includes('front') || s.includes('devant')) axle = 'AV';
      }
    }
  return { axle, disc, l, w, h };
}
const mergeBrakeCrit = (a: BrakeCrit, b: BrakeCrit): BrakeCrit => ({ axle: a.axle ?? b.axle, disc: a.disc ?? b.disc, l: a.l ?? b.l, w: a.w ?? b.w, h: a.h ?? b.h });

export async function fetchBrakeCritMap(kType: number, nodeIds: number[], opts: { engineIds?: number[]; post?: Poster } = {}): Promise<Map<number, BrakeCrit>> {
  const key = `${kType}|${[...nodeIds].sort((a, b) => a - b).join(',')}`;
  const hit = memBrakeCrit.get(key);
  if (hit) return hit;
  const post = opts.post ?? defaultPost;
  const { provider } = cfg();
  const engineIds = opts.engineIds ?? await getEngineIds(kType, post);
  const targets: Array<[number, 'P' | 'M']> = [[kType, 'P'], ...engineIds.map(e => [e, 'M'] as [number, 'M'])];
  const map = new Map<number, BrakeCrit>();
  for (const [id, type] of targets) {
    for (let page = 1; page <= 6; page++) {
      const j = await post({ getArticles: { articleCountry: 'FR', provider, lang: 'fr', perPage: 100, page, linkageTargetId: id, linkageTargetType: type, ...(nodeIds.length ? { assemblyGroupNodeIds: nodeIds } : {}), includeGenericArticles: true, includeArticleCriteria: true, includeLinkages: true } }).catch(() => null);
      const arts = (j?.articles ?? []) as BrakeRawArticle[];
      for (const a of arts) {
        const crit = parseBrakeCrit(a);
        for (const g of a.genericArticles ?? []) {
          if (g.legacyArticleId == null) continue;
          const prev = map.get(g.legacyArticleId);
          map.set(g.legacyArticleId, prev ? mergeBrakeCrit(prev, crit) : crit);
        }
      }
      if (arts.length < 100) break;
    }
  }
  memBrakeCrit.set(key, map);
  return map;
}

// ── T2 GATE : critères dimensionnels par legacyArticleId (transport pur, SANS DB). Sert à récupérer les dims
// PROPRES d'un SKU (own legacyIds) pour les comparer aux variantes liées du véhicule. Le cache PERSISTANT
// (ArticleCriteriaCache) est géré une couche au-dessus (lib/matching/t2-gate.ts), comme le cache V4 (v4.ts). ──
export async function fetchArticleBrakeCritRaw(legacyIds: number[], opts: { post?: Poster } = {}): Promise<Map<number, BrakeCrit>> {
  const post = opts.post ?? defaultPost; const { provider } = cfg();
  const out = new Map<number, BrakeCrit>();
  const ids = [...new Set(legacyIds)].filter(n => Number.isFinite(n));
  for (let i = 0; i < ids.length; i += V4_CHUNK) {
    const chunk = ids.slice(i, i + V4_CHUNK);
    const j = await post({ getArticles: { articleCountry: 'FR', provider, lang: 'fr', perPage: 1000, page: 1, legacyArticleIds: chunk, includeGenericArticles: true, includeArticleCriteria: true, includeLinkages: true } }).catch(() => null);
    for (const a of (j?.articles ?? []) as BrakeRawArticle[]) {
      const crit = parseBrakeCrit(a);
      for (const g of a.genericArticles ?? []) { const lid = g.legacyArticleId; if (lid != null) out.set(lid, crit); }
    }
  }
  return out;
}

// ── Критерії гальмування з ВЛАСНОГО артикула за SKU — для bridge-продуктів БЕЗ legacyId-ідентичності ──
// Продукт, показаний через міст OE (v3_fallback), не має legacyId в індексі → відсутній у fetchBrakeCritMap.
// Тягнемо вісь+розмір з ЙОГО артикула через searchType=exact. ДЕЗАМБІГУАЦІЯ МАРКИ: беремо статтю, чия
// mfrName присутня в назві продукту (title) — інакше (кілька марок, жодна не збігається) НЕ категоризуємо
// (лишається «некатегоризованим» = завжди показаний, FN-safe). Ø диска = критерій лінка → тут null. Кеш за ref.
const memSkuBrakeCrit = new Map<string, BrakeCrit | null>();
export async function fetchSkuBrakeCrit(items: { ref: string; title: string }[], opts: { post?: Poster } = {}): Promise<Map<string, BrakeCrit>> {
  const post = opts.post ?? defaultPost;
  const { provider } = cfg();
  const out = new Map<string, BrakeCrit>();
  for (const { ref, title } of items) {
    if (!ref) continue;
    if (memSkuBrakeCrit.has(ref)) { const c = memSkuBrakeCrit.get(ref); if (c) out.set(ref, c); continue; }
    const j = await post({ getArticles: { articleCountry: 'FR', provider, lang: 'fr', perPage: 5, page: 1, searchQuery: ref.replace(/\s+/g, ''), searchType: 0, searchMatchType: 'exact', includeArticleCriteria: true } }).catch(() => null);
    const arts = (j?.articles ?? []) as BrakeRawArticle[];
    const up = title.toUpperCase();
    const a = arts.find(x => x.mfrName && up.includes(x.mfrName.toUpperCase()))   // marque du titre → sûr
      ?? (arts.length === 1 ? arts[0] : undefined);                                // sinon 1 seul article = non-ambigu
    const crit = a ? parseBrakeCrit(a) : null;
    memSkuBrakeCrit.set(ref, crit);
    if (crit) out.set(ref, crit);
  }
  return out;
}

// Кандидат-марка(и) з назви продукту (токени ≥3, літерні).
// Для перевірки узгодженості марки (виродження Tier 1), НЕ жорсткий фільтр.
export function brandTokens(title: string): string[] {
  return (title.toUpperCase().match(/[A-ZÀ-Ü&]{3,}/g) ?? []).filter(w => !STOP_BRAND.has(w));
}
const STOP_BRAND = new Set(['JEU', 'KIT', 'FILTRE', 'DISQUE', 'PLAQUETTE', 'PLAQUETTES', 'FREIN', 'COURROIE', 'COMPRESSEUR', 'AIR', 'HUILE', 'CARBURANT', 'HABITACLE', 'CLIMATISATION', 'POUR', 'AVEC', 'DES', 'DE', 'LA', 'LE', 'ROUE', 'AVANT', 'ARRIERE', 'GAUCHE', 'DROITE']);

/**
 * Застаріле 4-рівневе рішення. Перший виконаний критерій перемагає.
 *  Tier 1 LINKED    : власний № артикула (sku|code) ∈ зв'язаний set (P∪M) → певна сумісність.
 *  Tier 2 OE_MULTI  : ≥2 різні OE продукту (crossCode) ∈ oeIndex → сумісний.
 *  Tier 3 OE_SINGLE : рівно 1 спільна OE → невизначено (бейдж «перевірити»).
 *  Tier 4 NO_MATCH  : приховано.
 */
export function decideProduct(p: StockLike, set: LinkedArticleSet): Decision {
  const artNos = [normalizeRef(p.sku), normalizeRef(p.code)].filter(Boolean);
  // Власні OE = лише crossCode (getRefs зрізає префікс марки; виключаємо sku/code).
  const selfArt = new Set(artNos);
  const oes = [...new Set(getRefs({ sku: null, code: null, crossCode: p.crossCode }).map(normalizeRef).filter(n => n && !selfArt.has(n)))];

  // Tier 1 — LINKED (власний № артикула ∈ зв'язаний set P∪M) → ЄДИНА певна сумісність.
  const hitArt = artNos.find(a => set.artNoIndex.has(a));
  if (hitArt) {
    const mfrs = set.artNoIndex.get(hitArt)!;
    const bt = brandTokens(p.title);
    const brandConsistent = bt.length === 0 ? undefined : bt.some(b => [...mfrs].some(m => m.includes(b) || b.includes(m)));
    return { tier: 'LINKED', label: TIER_LABEL.LINKED, visible: true, firm: true, sharedTotal: 0, matchedArtNo: hitArt, matchedOEs: [], brandConsistent };
  }
  // Tier 2/3 — спільні OE (евристика, ніколи «певна»). sharedTotal = сигнал ранжування.
  const sharedOE = oes.filter(o => set.oeIndex.has(o));
  if (sharedOE.length >= 2) return { tier: 'OE_MULTI', label: TIER_LABEL.OE_MULTI, visible: true, firm: false, sharedTotal: sharedOE.length, matchedOEs: sharedOE };
  if (sharedOE.length === 1) return { tier: 'OE_SINGLE', label: TIER_LABEL.OE_SINGLE, visible: true, firm: false, sharedTotal: 1, matchedOEs: sharedOE };
  return { tier: 'NO_MATCH', label: TIER_LABEL.NO_MATCH, visible: false, firm: false, sharedTotal: 0, matchedOEs: [] };
}

/**
 * Сортування списку: спершу LINKED, потім OE_MULTI за sharedTotal desc,
 * потім OE_SINGLE. Ранг рівня — порядок ВІДОБРАЖЕННЯ, ніколи фільтр присутності.
 * CDS/PDS (статус постачальника) — tie-breaker УСЕРЕДИНІ рівня, застосовується роутом.
 */
export const TIER_RANK: Record<Tier, number> = { LINKED: 0, OE_MULTI: 1, OE_SINGLE: 2, NO_MATCH: 3 };
export function compareDecisions(a: Decision, b: Decision): number {
  return TIER_RANK[a.tier] - TIER_RANK[b.tier] || b.sharedTotal - a.sharedTotal;
}

// ── БІНАРНИЙ ПЕРЕМИКАЧ (гібридний) — замінює 4 рівні у продакшні (аудит BINARY_REPORT) ─────
// COMPATIBLE якщо LINKED. Інакше: ЧУТЛИВА категорія → COMPATIBLE якщо OE_BRAND (OE виробника
// групи kType), інакше приховано. Нечутлива категорія → COMPATIBLE якщо OE_BRAND ∪ IAM_XREF, інакше приховано.
// Жодних рівнів «ймовірно/невизначено». reason = трасування для підтримки (ніколи не бейдж).
// LINKED/… = raisons d'AFFICHAGE ; strict_scoped_hidden/t2_dimension_mismatch = raisons de MASQUAGE par gate
// (compatible=false). Un seul champ : quand compatible, reason = pourquoi montré ; quand caché par gate, pourquoi caché.
export type BinaryReason = 'LINKED' | 'LINKED_BRIDGE' | 'OE_BRAND' | 'IAM_XREF' | 'strict_scoped_hidden' | 't2_dimension_mismatch' | null;
// MATCHING_V3 actif ? (pont de cross-référence Shafer inversé + gate). Éteint → comportement V2 inchangé.
const V3_ON = () => getMatchingConfig().v3;   // sprint E : lecture via config unique (plus de process.env ici)
export interface BinaryDecision { compatible: boolean; reason: BinaryReason }
const isNumericShort = (n: string) => n.length <= 6 && /^[0-9]+$/.test(n);

// ── SENSIBLE_V2 : фільтр за genericArticleId продукту-типу ────────────────────
// Обмежує OE_SET (і artNo-set для IAM_XREF) до артикулів курованих generic-id → виключає
// OE під-компонентів (коусинети/клапани/муфти multi-fit). `viable` = хоч один артикул типу-продукту
// присутній у set. Якщо !viable → гард (класифікатор робить fallback на поточну поведінку + WARN).
export interface GenericFilter { oeOk: (oe: string) => boolean; artNoOk: (a: string) => boolean; viable: boolean; matchedArticles: number; oeSetSize: number }
export function buildGenericFilter(set: LinkedArticleSet, genericIds: number[]): GenericFilter {
  const ids = new Set(genericIds);
  const hit = (s?: Set<number>): boolean => { if (!s) return false; for (const g of s) if (ids.has(g)) return true; return false; };
  const oe = new Set<string>(); const an = new Set<string>();
  for (const [k, gs] of set.artNoToGenerics) if (hit(gs)) an.add(k);
  for (const [k, gs] of set.oeToGenerics) if (hit(gs)) oe.add(k);
  return { oeOk: o => oe.has(o), artNoOk: a => an.has(a), viable: an.size > 0, matchedArticles: an.size, oeSetSize: oe.size };
}

/**
 * Бінарне рішення. Якщо `filter` наданий І виживний (курована категорія) → СУВОРО:
 * COMPATIBLE = LINKED ∪ (OE ∈ OE-set продукту-типу авто). БЕЗ IAM_XREF — crossCode забруднений
 * масовим імпортом, тож 1 колізія n° давала FP (напр. FEBI 19967 показувався на A4 через ref «CF116»
 * = n° справжнього фільтра A4, хоча 19967 не прив'язаний до цього авто). Той самий рівень доказу для
 * чутливих і нечутливих курованих категорій. Некуровані (гард !viable) → стара логіка (fallback).
 */
export function decideBinary(p: StockLike, set: LinkedArticleSet, ctx: { allowedConstructors: Set<number>; sensitive: boolean; filter?: GenericFilter | null; vehicleGroups?: Set<string>; engineStrict?: boolean; oeMulti?: boolean; bridgeShaferOnly?: boolean }): BinaryDecision {
  const artNos = [normalizeRef(p.sku), normalizeRef(p.code)].filter(Boolean);
  const self = new Set(artNos);
  if (artNos.some(a => set.artNoIndex.has(a))) return { compatible: true, reason: 'LINKED' };

  // ── MATCHING_V3 : PONT de cross-référence (article-niveau, autoritaire) ──────────
  // Si le n° du produit figure dans la table de cross-réf (Shafer inversée → couvre aussi
  // MANN/KNECHT/FEBI… cités comme équivalents) : COMPATIBLE ssi un équivalent est LIÉ (P∪M).
  // Sinon CACHÉ — le groupe d'équivalence n'a aucun membre lié = la pièce ne va pas sur ce véhicule.
  // Tranche même la « classe dure » (bon groupe, mauvais moteur : ex. MANN HU7012z sur A4). Hors
  // fichier → on retombe sur la logique OE existante ci-dessous (les ~75% non-Shafer non couverts).
  if (V3_ON()) {
    const known = artNos.filter(a => inCrossIndex(a));
    if (known.length) {
      // MATCHING_BRIDGE_SHAFER_ONLY : le pont existe pour les produits SHAFER (absents de TecDoc → aucune
      // autre voie). Un produit NON-Shafer est catalogué TecDoc : s'il allait sur ce véhicule, il serait
      // LINKED (déjà testé plus haut). Non-lié = ne va pas dessus. Donc si le flag est actif et que le
      // produit n'est pas Shafer, on le CACHE ici — surtout PAS de fall-through vers OE_BRAND (sinon les
      // non-Shafer que le pont cachait légitimement fuiraient en OE_BRAND = nouveaux FP).
      const shaferProduct = artNos.some(a => isShaferRef(a)) || /shafer/i.test(p.title || '');
      if (ctx.bridgeShaferOnly && !shaferProduct) return { compatible: false, reason: null };
      for (const a of known) for (const e of crossEquivalents(a)) if (set.artNoIndex.has(e)) return { compatible: true, reason: 'LINKED_BRIDGE' };
      return { compatible: false, reason: null };
    }
  }

  // ── MATCHING_ENGINE_STRICT : catégorie moteur-spécifique (filtre carburant/huile, injecteur) ──
  // La pièce dépend du moteur EXACT. Un OE partagé (chemin OE_BRAND) est trompeur ici — un même OE
  // est commun à plusieurs variantes moteur → si ni LINKED ni PONT ne confirme, on cache. Neutre tant
  // que le flag est off (engineStrict=false partout). Mesuré 101 véh : −328 FP, 0 FN réel.
  if (ctx.engineStrict) return { compatible: false, reason: null };

  const oes = [...new Set(getRefs({ sku: null, code: null, crossCode: p.crossCode }).map(normalizeRef).filter(x => x && !self.has(x)))];

  // Gate constructeur (MATCHING_V3, curé) : l'OE partagé doit appartenir au GROUPE du véhicule.
  // Retire les fuites « marque étrangère » hors-fichier (ex. MANN HU719/8y sur A4 : ses OE sont VOLVO,
  // mais un filtre A4 multi-fit liste aussi le n° Volvo → collision). name-based (couvre parapluie VAG)
  // OU id-based (allowedConstructors). OE sans aucune info marque → non gaté (évite FN). Off si V3 éteint.
  const gatePass = (oe: string): boolean => {
    if (!V3_ON()) return true;
    const grps = set.oeToGroups.get(oe);
    if (grps && ctx.vehicleGroups && ctx.vehicleGroups.size) for (const g of grps) if (ctx.vehicleGroups.has(g)) return true;
    const cons = set.oeToConstructors.get(oe);
    if (cons) for (const c of cons) if (ctx.allowedConstructors.has(c)) return true;
    return !grps && !cons; // aucune info marque/groupe → indécidable → on ne gate pas
  };
  const f = ctx.filter && ctx.filter.viable ? ctx.filter : null;
  if (f) {
    // Курована категорія = СУВОРА : OE ∈ set produit-type авто, БЕЗ IAM_XREF, І БЕЗ ≤6-знак чисто-числових
    // ref (колізії коротких номерів → FP : напр. VALEO 715635 показувався на DS5 через OE «647945» = OE
    // справжнього фільтра DS5, хоча 715635 не прив'язаний). Кожен TP має довшу/буквено-числову OE.
    // MATCHING_OE_MULTI : exiger ≥2 OE partagés distincts (au lieu de ≥1) → retire les matchs à 1
    // seul OE partagé (collision multi-fit, ex. STELLOX …SX). Off par défaut = ≥1 (comportement inchangé).
    const need = ctx.oeMulti ? 2 : 1;
    const matched = oes.filter(oe => f.oeOk(oe) && !isNumericShort(oe) && gatePass(oe));
    return matched.length >= need ? { compatible: true, reason: 'OE_BRAND' } : { compatible: false, reason: null };
  }

  // ── Fallback (немає курації, або фільтр невиживний — гард) = поточна поведінка ──
  const oeNeed = ctx.oeMulti ? 2 : 1;
  const oeBrand = oes.filter(oe => { const cons = set.oeToConstructors.get(oe); return cons ? [...cons].some(c => ctx.allowedConstructors.has(c)) : false; }).length >= oeNeed;
  if (ctx.sensitive) return oeBrand ? { compatible: true, reason: 'OE_BRAND' } : { compatible: false, reason: null };
  if (oeBrand) return { compatible: true, reason: 'OE_BRAND' };
  const iam = oes.some(oe => set.artNoIndex.has(oe) && !isNumericShort(oe));
  return iam ? { compatible: true, reason: 'IAM_XREF' } : { compatible: false, reason: null };
}
