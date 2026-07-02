/**
 * MATCHING_V2 — cache du set d'articles liés (P∪M) par (kType, nodeIds).
 * Phase 1 : cache mémoire process + limiteur de concurrence TecDoc (≤3 builds simultanés).
 * Phase 3 (à venir) : persistance Prisma `TecdocLinkedSetCache` versionnée par `getPegasusVersionInfo2`
 *   (clé (kType, nodeIds, tecdocVersion), stale-while-revalidate, TTL 30j). L'interface reste identique.
 */
import { fetchLinkedArticleSet, getEngineIds, type LinkedArticleSet } from './engine';

const mem = new Map<string, { set: LinkedArticleSet; at: number }>();
const inflight = new Map<string, Promise<LinkedArticleSet>>();
const TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 jours (garde-fou)
const key = (kType: number, nodeIds: number[]) => `${kType}|${[...nodeIds].sort((a, b) => a - b).join(',')}`;

// ── Limiteur de concurrence (≤3 appels TecDoc de build simultanés) ────────────
const MAX_CONCURRENCY = 3;
let active = 0; const queue: Array<() => void> = [];
async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX_CONCURRENCY) await new Promise<void>(res => queue.push(res));
  active++;
  try { return await fn(); } finally { active--; queue.shift()?.(); }
}

/** Set lié (P∪M) avec cache mémoire + coalescing des requêtes concurrentes identiques. */
export async function getCachedLinkedSet(kType: number, nodeIds: number[], engineIds?: number[]): Promise<LinkedArticleSet> {
  const k = key(kType, nodeIds);
  const hit = mem.get(k);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.set;
  const running = inflight.get(k);
  if (running) return running;
  const build = withSlot(async () => {
    const eids = engineIds ?? await getEngineIds(kType);
    const set = await fetchLinkedArticleSet(kType, nodeIds, { engineIds: eids });
    mem.set(k, { set, at: Date.now() });
    return set;
  }).finally(() => inflight.delete(k));
  inflight.set(k, build);
  return build;
}

export function clearLinkedSetCache(): void { mem.clear(); }
