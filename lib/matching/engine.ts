/**
 * MATCHING_V2 — moteur de décision de compatibilité produit↔véhicule (source unique).
 * Consommé par /api/search/results ET /api/category/products (fin de la logique dupliquée).
 * Actif seulement si process.env.MATCHING_V2 === 'on' (rollout progressif) ; sinon ancien flux.
 *
 * Principe (cf. AUDIT_TECDOC.md, CLIENT_CASES.md) : la vérité = l'ensemble des articles
 * RÉELLEMENT liés au véhicule côté serveur TecDoc (P ∪ moteurs 'M'), PAS « partage ≥1 OE ».
 *
 * Phase 1 : fetchLinkedArticleSet — set de vérité (pagination réelle, P ∪ M).
 * Phase 2 : decideProduct — 4 tiers (LINKED > OE_MULTI > OE_SINGLE > NO_MATCH).
 */
import { normalizeRef } from './normalizeRef';
import { getRefs } from '../oem-match';

// ─── Transport TecDoc dédié (isolé du flux legacy pour le flag) ────────────────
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

// ─── Types ────────────────────────────────────────────────────────────────────
export interface LinkedArticleSet {
  linkedRefs: Set<string>;                 // "mfrId|artNoNorm" (identité forte)
  artNoIndex: Map<string, Set<string>>;    // artNoNorm → mfrNames (Tier 1, tolérant marque)
  oeIndex: Map<string, number>;            // oeNorm → nb d'articles liés le portant
  oeToConstructors: Map<string, Set<number>>; // oeNorm → mfrId constructeurs (bascule binaire OE_BRAND)
  genArtIds: Set<number>;
  meta: { kType: number; nodeIds: number[]; engineIds: number[]; pArticles: number; mArticles: number; mExtra: number; pages: number; truncatedHard: boolean };
}
export type Tier = 'LINKED' | 'OE_MULTI' | 'OE_SINGLE' | 'NO_MATCH';
// Sémantique UI (décision Andrij 2026-07-03, docs V2_CHECKPOINT.md option B) : 3 niveaux visibles + masqué.
// SEUL LINKED est « vendu comme sûr ». Les tiers OE sont heuristiques (le linkage serveur = vérité).
export const TIER_LABEL: Record<Tier, string | null> = {
  LINKED:    'Compatible',
  OE_MULTI:  'Compatibilité probable — à vérifier',
  OE_SINGLE: 'Compatibilité incertaine',
  NO_MATCH:  null,
};
export interface Decision {
  tier: Tier;
  label: string | null;         // libellé UI (null = masqué)
  visible: boolean;             // false uniquement pour NO_MATCH
  firm: boolean;                // true uniquement LINKED (seul niveau « compatible » ferme)
  sharedTotal: number;          // nb d'OE produit ∈ oeIndex → RANKING intra-tier (jamais un gate)
  matchedArtNo?: string;
  matchedOEs: string[];
  brandConsistent?: boolean;    // le mfrName du set contient-il la marque du titre ?
}
export interface StockLike { id: number; sku: string | null; code: string | null; crossCode: string | null; title: string }

const PER_PAGE = 1000;          // valeur max éprouvée (voir IMPLEMENTATION_REPORT) ; on pagine au-delà
const HARD_ARTICLE_CAP = 5000;  // garde-fou dur par (kType,nodeId)

type RawArticle = { articleNumber: string; mfrId?: number; mfrName?: string; oemNumbers?: { articleNumber: string; mfrId?: number }[]; genericArticles?: { genericArticleId?: number }[] };

// Version des données TecDoc (getPegasusVersionInfo2) — clé d'invalidation du cache. Cache mémoire 24h.
// Repli robuste : si l'appel échoue, bucket hebdomadaire (le cache s'invalide au pire chaque semaine).
let versionCache: { v: string; at: number } | null = null;
export async function getTecdocVersion(post: Poster = defaultPost): Promise<string> {
  if (versionCache && Date.now() - versionCache.at < 24 * 60 * 60 * 1000) return versionCache.v;
  const { provider } = cfg();
  let v = '';
  try {
    const j = await post({ getPegasusVersionInfo2: { provider } });
    // ex. { dataVersion:"07-2026", build:2044, revision:5 } → "07-2026-b2044r5"
    if (j?.dataVersion) v = `${j.dataVersion}-b${j.build ?? 0}r${j.revision ?? 0}`.slice(0, 40);
    else v = String(j?.pegasusVersion ?? j?.version ?? '').slice(0, 40);
  } catch { /* repli ci-dessous */ }
  if (!v) v = `wk-${new Date().getUTCFullYear()}-${Math.floor(Date.now() / (7 * 86400000))}`;
  versionCache = { v, at: Date.now() };
  return v;
}

// Résolution des moteurs (engineIds) — type:'P' résout VP ET LCV (prouvé Transit 101110 + Mégane 117855).
export async function getEngineIds(kType: number, post: Poster = defaultPost): Promise<number[]> {
  const { provider } = cfg();
  const j = await post({ getLinkageTargets: { linkageTargetCountry: 'fr', lang: 'fr', provider, linkageTargetIds: { type: 'P', id: kType }, perPage: 5, page: 1 } }).catch(() => null);
  const engines = j?.linkageTargets?.[0]?.engines;
  return Array.isArray(engines) ? engines.map((e: any) => e?.id).filter((x: any): x is number => typeof x === 'number') : [];
}

// Récupère TOUS les articles d'un (linkageTargetId, type, nodeIds) avec pagination réelle.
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
 * Set de vérité P ∪ M pour (kType, nodeIds). Ne demande QUE oemNumbers + genericArticles
 * (payload minimal). engineIds passés pour éviter un 2e appel si déjà résolus (cache véhicule).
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
  const genArtIds = new Set<number>();
  const pArtNos = new Set<string>();
  const ingest = (arts: RawArticle[]) => {
    for (const a of arts) {
      const an = normalizeRef(a.articleNumber);
      if (an) {
        if (a.mfrId != null) linkedRefs.add(`${a.mfrId}|${an}`);
        const s = artNoIndex.get(an) ?? new Set<string>(); if (a.mfrName) s.add(a.mfrName.toUpperCase()); artNoIndex.set(an, s);
      }
      for (const g of a.genericArticles ?? []) if (g.genericArticleId) genArtIds.add(g.genericArticleId);
      for (const o of a.oemNumbers ?? []) {
        const on = normalizeRef(o.articleNumber); if (!on) continue;
        oeIndex.set(on, (oeIndex.get(on) ?? 0) + 1);
        if (o.mfrId != null) { const c = oeToConstructors.get(on) ?? new Set<number>(); c.add(o.mfrId); oeToConstructors.set(on, c); }
      }
    }
  };
  for (const a of p.articles) pArtNos.add(normalizeRef(a.articleNumber));
  ingest(p.articles);
  ingest(mAll);
  const mExtra = new Set(mAll.map(a => normalizeRef(a.articleNumber)).filter(n => n && !pArtNos.has(n))).size;

  return { linkedRefs, artNoIndex, oeIndex, oeToConstructors, genArtIds, meta: { kType, nodeIds, engineIds, pArticles: p.articles.length, mArticles: mAll.length, mExtra, pages: p.pages + mPages, truncatedHard: hard } };
}

// Marque(s) candidate(s) extraite(s) du titre produit (tokens ≥3, alphabétiques).
// Sert au contrôle de cohérence marque (dégénérescence Tier 1), PAS de filtre dur.
export function brandTokens(title: string): string[] {
  return (title.toUpperCase().match(/[A-ZÀ-Ü&]{3,}/g) ?? []).filter(w => !STOP_BRAND.has(w));
}
const STOP_BRAND = new Set(['JEU', 'KIT', 'FILTRE', 'DISQUE', 'PLAQUETTE', 'PLAQUETTES', 'FREIN', 'COURROIE', 'COMPRESSEUR', 'AIR', 'HUILE', 'CARBURANT', 'HABITACLE', 'CLIMATISATION', 'POUR', 'AVEC', 'DES', 'DE', 'LA', 'LE', 'ROUE', 'AVANT', 'ARRIERE', 'GAUCHE', 'DROITE']);

/**
 * Décision 4 tiers. Premier critère satisfait gagne.
 *  Tier 1 LINKED    : n° d'article propre (sku|code) ∈ set lié (P∪M) → compatible ferme.
 *  Tier 2 OE_MULTI  : ≥2 OE distinctes du produit (crossCode) ∈ oeIndex → compatible.
 *  Tier 3 OE_SINGLE : exactement 1 OE partagée → uncertain (badge « à vérifier »).
 *  Tier 4 NO_MATCH  : masqué.
 */
export function decideProduct(p: StockLike, set: LinkedArticleSet): Decision {
  const artNos = [normalizeRef(p.sku), normalizeRef(p.code)].filter(Boolean);
  // OE propres = crossCode uniquement (getRefs strip le préfixe marque ; on exclut sku/code).
  const selfArt = new Set(artNos);
  const oes = [...new Set(getRefs({ sku: null, code: null, crossCode: p.crossCode }).map(normalizeRef).filter(n => n && !selfArt.has(n)))];

  // Tier 1 — LINKED (n° article propre ∈ set lié P∪M) → SEULE compatibilité ferme.
  const hitArt = artNos.find(a => set.artNoIndex.has(a));
  if (hitArt) {
    const mfrs = set.artNoIndex.get(hitArt)!;
    const bt = brandTokens(p.title);
    const brandConsistent = bt.length === 0 ? undefined : bt.some(b => [...mfrs].some(m => m.includes(b) || b.includes(m)));
    return { tier: 'LINKED', label: TIER_LABEL.LINKED, visible: true, firm: true, sharedTotal: 0, matchedArtNo: hitArt, matchedOEs: [], brandConsistent };
  }
  // Tier 2/3 — OE partagées (heuristique, jamais « ferme »). sharedTotal = signal de ranking.
  const sharedOE = oes.filter(o => set.oeIndex.has(o));
  if (sharedOE.length >= 2) return { tier: 'OE_MULTI', label: TIER_LABEL.OE_MULTI, visible: true, firm: false, sharedTotal: sharedOE.length, matchedOEs: sharedOE };
  if (sharedOE.length === 1) return { tier: 'OE_SINGLE', label: TIER_LABEL.OE_SINGLE, visible: true, firm: false, sharedTotal: 1, matchedOEs: sharedOE };
  return { tier: 'NO_MATCH', label: TIER_LABEL.NO_MATCH, visible: false, firm: false, sharedTotal: 0, matchedOEs: [] };
}

/**
 * Tri intra-liste (décision Andrij) : LINKED d'abord, puis OE_MULTI par sharedTotal desc,
 * puis OE_SINGLE. Le rang de tier est un ordre d'AFFICHAGE, jamais un filtre de présence.
 * CDS/PDS (statut fournisseur) reste un tie-breaker INTRA-tier appliqué en amont par la route.
 */
export const TIER_RANK: Record<Tier, number> = { LINKED: 0, OE_MULTI: 1, OE_SINGLE: 2, NO_MATCH: 3 };
export function compareDecisions(a: Decision, b: Decision): number {
  return TIER_RANK[a.tier] - TIER_RANK[b.tier] || b.sharedTotal - a.sharedTotal;
}

// ── BASCULE BINAIRE (hybride) — remplace les 4 tiers en production (audit BINARY_REPORT) ─────
// COMPATIBLE si LINKED. Sinon : catégorie SENSIBLE → COMPATIBLE si OE_BRAND (OE d'un constructeur du
// groupe du kType), sinon masqué. Catégorie non sensible → COMPATIBLE si OE_BRAND ∪ IAM_XREF, sinon masqué.
// Plus aucun niveau « probable/incertaine ». reason = traçabilité support (jamais affiché comme badge).
export type BinaryReason = 'LINKED' | 'OE_BRAND' | 'IAM_XREF' | null;
export interface BinaryDecision { compatible: boolean; reason: BinaryReason }
const isNumericShort = (n: string) => n.length <= 6 && /^[0-9]+$/.test(n);
export function decideBinary(p: StockLike, set: LinkedArticleSet, ctx: { allowedConstructors: Set<number>; sensitive: boolean }): BinaryDecision {
  const artNos = [normalizeRef(p.sku), normalizeRef(p.code)].filter(Boolean);
  const self = new Set(artNos);
  if (artNos.some(a => set.artNoIndex.has(a))) return { compatible: true, reason: 'LINKED' };
  const oes = [...new Set(getRefs({ sku: null, code: null, crossCode: p.crossCode }).map(normalizeRef).filter(x => x && !self.has(x)))];
  const oeBrand = oes.some(oe => { const cons = set.oeToConstructors.get(oe); return cons ? [...cons].some(c => ctx.allowedConstructors.has(c)) : false; });
  if (ctx.sensitive) return oeBrand ? { compatible: true, reason: 'OE_BRAND' } : { compatible: false, reason: null };
  if (oeBrand) return { compatible: true, reason: 'OE_BRAND' };
  const iam = oes.some(oe => set.artNoIndex.has(oe) && !isNumericShort(oe));
  return iam ? { compatible: true, reason: 'IAM_XREF' } : { compatible: false, reason: null };
}
