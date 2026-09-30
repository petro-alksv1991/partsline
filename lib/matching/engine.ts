/**
 * TecDoc-транспорт для чіпів варіантів (вісь / Ø диска / розмір).
 * Сумісність товару з авто рахує OEM-кеш (vehicle-oem-cache), не цей модуль.
 */
import { getTecdocVersion } from './tecdoc-version';
import type { BrakeCrit } from './brake-variants';

const BASE = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '');
const ENDPOINT = '/services/TecdocToCatDLB.jsonEndpoint';
function cfg() {
  const apiKey = process.env.TECDOC_API_KEY;
  const provider = parseInt(process.env.TECDOC_PROVIDER_ID ?? '', 10);
  if (!apiKey || Number.isNaN(provider)) throw new Error('TECDOC_API_KEY / TECDOC_PROVIDER_ID manquants');
  return { apiKey, provider };
}
export type Poster = (body: Record<string, unknown>) => Promise<any>;
async function postJson(body: Record<string, unknown>, signal?: AbortSignal) {
  const { apiKey } = cfg();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  const onAbort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener('abort', onAbort);
  try {
    const res = await fetch(`${BASE}${ENDPOINT}`, { method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json', 'X-Api-Key': apiKey }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`TecDoc HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : new DOMException('aborted', 'AbortError');
    throw err;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}
const defaultPost: Poster = (body) => postJson(body);

export interface StockLike { id: number; sku: string | null; code: string | null; crossCode: string | null; title: string }

type BrakeRawArticle = {
  mfrName?: string;
  genericArticles?: { legacyArticleId?: number }[];
  articleCriteria?: { criteriaDescription?: string; formattedValue?: string; rawValue?: string }[];
  linkages?: { linkageCriteria?: { criteriaDescription?: string; formattedValue?: string; rawValue?: string }[] }[];
};

const memEngineIds = new Map<number, { v: string; ids: number[] }>();
export async function getEngineIds(kType: number, post: Poster = defaultPost, signal?: AbortSignal): Promise<number[]> {
  const cacheable = post === defaultPost;
  const version = cacheable ? await getTecdocVersion().catch(() => '') : '';
  if (cacheable) {
    const hit = memEngineIds.get(kType);
    if (hit && hit.v === version) return hit.ids;
  }
  if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
  const { provider } = cfg();
  const send = cacheable ? (body: Record<string, unknown>) => postJson(body, signal) : post;
  const j = await send({ getLinkageTargets: { linkageTargetCountry: 'fr', lang: 'fr', provider, linkageTargetIds: { type: 'P', id: kType }, perPage: 5, page: 1 } }).catch((err) => {
    if (signal?.aborted) throw err;
    return null;
  });
  const engines = j?.linkageTargets?.[0]?.engines;
  const ids = Array.isArray(engines) ? engines.map((e: any) => e?.id).filter((x: any): x is number => typeof x === 'number') : [];
  if (cacheable && ids.length) memEngineIds.set(kType, { v: version, ids });
  return ids;
}

const memBrakeCrit = new Map<string, Map<number, BrakeCrit>>();
const numOrNull = (v: unknown): number | null => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
function parseBrakeCrit(a: BrakeRawArticle): BrakeCrit {
  let axle: BrakeCrit['axle'] = null, disc: number | null = null, l: number | null = null, w: number | null = null, h: number | null = null;
  for (const c of a.articleCriteria ?? []) {
    const d = (c.criteriaDescription ?? '').toLowerCase();
    const v = c.formattedValue ?? c.rawValue ?? '';
    if (d.includes('côté') || d.includes('cote') || d.includes('essieu') || d.includes('axe')) {
      const s = String(v).toLowerCase();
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
    const a = arts.find(x => x.mfrName && up.includes(x.mfrName.toUpperCase()))
      ?? (arts.length === 1 ? arts[0] : undefined);
    const crit = a ? parseBrakeCrit(a) : null;
    memSkuBrakeCrit.set(ref, crit);
    if (crit) out.set(ref, crit);
  }
  return out;
}
