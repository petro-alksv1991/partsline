/**
 * MATCHING_V2 — cache du set d'articles liés (P∪M) par (kType, nodeIds), VERSIONNÉ.
 * - Front mémoire process (rapide) + coalescing des builds concurrents.
 * - Persistance Prisma `TecdocLinkedSetCache`, clé (kType, nodeIds, tecdocVersion).
 *   Changement de version TecDoc (getPegasusVersionInfo2) = nouvelle clé → invalidation naturelle.
 * - Stale-while-revalidate : sert une entrée d'une version antérieure (si < TTL) et rafraîchit en fond.
 * - Concurrence des builds TecDoc plafonnée à 3. TTL de sécurité 30 jours.
 * - Robuste : toute erreur DB (table absente, migration non appliquée) → repli build direct (mémoire).
 * Le cache VIS plaque (30j) n'est pas touché.
 */
import { prisma } from '../prisma';
import { fetchLinkedArticleSet, getEngineIds, getTecdocVersion, type LinkedArticleSet } from './engine';

const TTL_MS = 30 * 24 * 60 * 60 * 1000;
const nodeKey = (kType: number, nodeIds: number[]) => `${kType}|${[...nodeIds].sort((a, b) => a - b).join(',')}`;

const mem = new Map<string, { set: LinkedArticleSet; version: string; at: number }>();
const inflight = new Map<string, Promise<LinkedArticleSet>>();

// ── Limiteur de concurrence (≤3 builds TecDoc simultanés) ─────────────────────
const MAX_CONCURRENCY = 3;
let active = 0; const waiters: Array<() => void> = [];
async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX_CONCURRENCY) await new Promise<void>(r => waiters.push(r));
  active++;
  try { return await fn(); } finally { active--; waiters.shift()?.(); }
}

// ── (dé)sérialisation Set/Map ↔ JSON ──────────────────────────────────────────
function serialize(s: LinkedArticleSet): unknown {
  return { linkedRefs: [...s.linkedRefs], artNoIndex: [...s.artNoIndex].map(([k, v]) => [k, [...v]]), oeIndex: [...s.oeIndex], oeToConstructors: [...s.oeToConstructors].map(([k, v]) => [k, [...v]]), genArtIds: [...s.genArtIds], meta: s.meta };
}
function deserialize(p: any): LinkedArticleSet {
  return { linkedRefs: new Set(p.linkedRefs), artNoIndex: new Map((p.artNoIndex as [string, string[]][]).map(([k, v]) => [k, new Set(v)])), oeIndex: new Map(p.oeIndex), oeToConstructors: new Map(((p.oeToConstructors ?? []) as [string, number[]][]).map(([k, v]) => [k, new Set(v)])), genArtIds: new Set(p.genArtIds), meta: p.meta };
}

async function build(kType: number, nodeIds: number[], version: string, engineIds?: number[]): Promise<LinkedArticleSet> {
  return withSlot(async () => {
    const eids = engineIds ?? await getEngineIds(kType);
    const set = await fetchLinkedArticleSet(kType, nodeIds, { engineIds: eids });
    const cacheKey = `${nodeKey(kType, nodeIds)}|${version}`;
    mem.set(nodeKey(kType, nodeIds), { set, version, at: Date.now() });
    // upsert DB (non bloquant pour le retour ; erreurs avalées → repli mémoire seule)
    prisma.tecdocLinkedSetCache.upsert({
      where: { cacheKey },
      update: { payload: serialize(set) as any, createdAt: new Date() },
      create: { cacheKey, kType, nodeIds: nodeKey(kType, nodeIds).split('|')[1] ?? '', tecdocVersion: version, payload: serialize(set) as any },
    }).catch(() => {});
    return set;
  });
}

export async function getCachedLinkedSet(kType: number, nodeIds: number[], engineIds?: number[]): Promise<LinkedArticleSet> {
  const nk = nodeKey(kType, nodeIds);
  const version = await getTecdocVersion();

  // 1) mémoire à jour ?
  const m = mem.get(nk);
  if (m && m.version === version && Date.now() - m.at < TTL_MS) return m.set;

  // 2) coalescing
  const running = inflight.get(nk);
  if (running) return running;

  const task = (async () => {
    // 3) DB
    try {
      const row = await prisma.tecdocLinkedSetCache.findFirst({ where: { kType, nodeIds: nk.split('|')[1] ?? '' }, orderBy: { createdAt: 'desc' } });
      if (row && Date.now() - row.createdAt.getTime() < TTL_MS) {
        const set = deserialize(row.payload);
        mem.set(nk, { set, version: row.tecdocVersion, at: Date.now() });
        if (row.tecdocVersion === version) return set;                    // frais
        void build(kType, nodeIds, version, engineIds).catch(() => {});    // SWR : sert le périmé, reconstruit en fond
        return set;
      }
    } catch { /* table absente / DB down → build direct */ }
    // 4) build synchrone
    return build(kType, nodeIds, version, engineIds);
  })().finally(() => inflight.delete(nk));

  inflight.set(nk, task);
  return task;
}

export function clearLinkedSetCache(): void { mem.clear(); }
