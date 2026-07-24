/**
 * MATCHING_V2 — кеш зв'язаного set артикулів (P∪M) за (kType, nodeIds), ВЕРСІОНОВАНИЙ.
 * - Фронт у пам'яті процесу (швидко) + coalescing одночасних builds.
 * - Персистенція Prisma `TecdocLinkedSetCache`, ключ (kType, nodeIds, tecdocVersion).
 *   Зміна версії TecDoc (`getVersion` → supplierDataVersion) = новий ключ → природна інвалідація.
 *   Схема payload (SCHEMA) НЕ змінена міграцією getPegasus→getVersion → старі рядки лишаються
 *   десеріалізовними й витісняються через SWR (нема змішування форматів payload).
 * - Stale-while-revalidate: віддає запис попередньої версії (якщо < TTL) і оновлює у фоні.
 * - Одночасність builds TecDoc обмежена 3. Запобіжний TTL 30 днів.
 * - Стійкість: будь-яка помилка DB (немає таблиці, міграцію не застосовано) → прямий build (пам'ять).
 * Кеш плаки VIS (30д) не чіпається.
 */
import { prisma } from '../prisma';
import { fetchLinkedArticleSet, getEngineIds, getTecdocVersion, type LinkedArticleSet } from './engine';
import { recordGateHides } from './gate-log';

const TTL_MS = 30 * 24 * 60 * 60 * 1000;
const nodeKey = (kType: number, nodeIds: number[]) => `${kType}|${[...nodeIds].sort((a, b) => a - b).join(',')}`;

const mem = new Map<string, { set: LinkedArticleSet; version: string; at: number }>();
const inflight = new Map<string, Promise<LinkedArticleSet>>();

// ── Обмежувач одночасності (≤3 builds TecDoc водночас) ────────────────────────
const MAX_CONCURRENCY = 3;
let active = 0; const waiters: Array<() => void> = [];
async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX_CONCURRENCY) await new Promise<void>(r => waiters.push(r));
  active++;
  try { return await fn(); } finally { active--; waiters.shift()?.(); }
}

// ── (де)серіалізація Set/Map ↔ JSON ───────────────────────────────────────────
// Схема payload : bump інвалідує старі рядки (без generic-мап SENSIBLE_V2) через новий ключ версії.
const SCHEMA = 's3'; // s2→s3 : ajout oeToGroups (MATCHING_V3 gate) → bump invalide les anciens rows
function serialize(s: LinkedArticleSet): unknown {
  return { linkedRefs: [...s.linkedRefs], artNoIndex: [...s.artNoIndex].map(([k, v]) => [k, [...v]]), oeIndex: [...s.oeIndex], oeToConstructors: [...s.oeToConstructors].map(([k, v]) => [k, [...v]]), oeToGroups: [...s.oeToGroups].map(([k, v]) => [k, [...v]]), genArtIds: [...s.genArtIds], artNoToGenerics: [...s.artNoToGenerics].map(([k, v]) => [k, [...v]]), oeToGenerics: [...s.oeToGenerics].map(([k, v]) => [k, [...v]]), meta: s.meta };
}
function deserialize(p: any): LinkedArticleSet {
  return { linkedRefs: new Set(p.linkedRefs), artNoIndex: new Map((p.artNoIndex as [string, string[]][]).map(([k, v]) => [k, new Set(v)])), oeIndex: new Map(p.oeIndex), oeToConstructors: new Map(((p.oeToConstructors ?? []) as [string, number[]][]).map(([k, v]) => [k, new Set(v)])), oeToGroups: new Map(((p.oeToGroups ?? []) as [string, string[]][]).map(([k, v]) => [k, new Set(v)])), genArtIds: new Set(p.genArtIds), artNoToGenerics: new Map(((p.artNoToGenerics ?? []) as [string, number[]][]).map(([k, v]) => [k, new Set(v)])), oeToGenerics: new Map(((p.oeToGenerics ?? []) as [string, number[]][]).map(([k, v]) => [k, new Set(v)])), meta: p.meta };
}

async function build(kType: number, nodeIds: number[], version: string, engineIds?: number[]): Promise<LinkedArticleSet> {
  return withSlot(async () => {
    const eids = engineIds ?? await getEngineIds(kType);
    const set = await fetchLinkedArticleSet(kType, nodeIds, { engineIds: eids });
    // QUANTIFICATION FN-caps : le HARD_ARTICLE_CAP (5000) tronque silencieusement le set de vérité
    // du chemin v3_fallback → tout SKU dont l'article tombe après la coupe = FN invisible. Jamais
    // journalisé jusqu'ici. Log structuré (grep prod, pattern NODEID_FALLBACK) + journal DB durable
    // (MatchingGateLog, reason='linked_set_truncated') → le dossier « FN dus aux plafonds Pegasus »
    // se chiffre depuis la prod, sans campagne de mesure dédiée.
    if (set.meta.truncatedHard) {
      console.warn(`LINKED_SET_TRUNCATED kType=${kType} nodeIds=[${nodeIds.join(',')}] p=${set.meta.pArticles} m=${set.meta.mArticles} pages=${set.meta.pages} cap=5000`);
      void recordGateHides(kType, nodeKey(kType, nodeIds).split('|')[1] ?? '', 'linked_set_truncated',
        [`p=${set.meta.pArticles};m=${set.meta.mArticles};pages=${set.meta.pages}`]);
    }
    const cacheKey = `${nodeKey(kType, nodeIds)}|${version}`;
    mem.set(nodeKey(kType, nodeIds), { set, version, at: Date.now() });
    // upsert DB (не блокує повернення; помилки поглинаються → лише пам'ять)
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
  const version = `${SCHEMA}-${await getTecdocVersion()}`;

  // 1) свіжа пам'ять?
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
        if (row.tecdocVersion === version) return set;                    // свіжий
        void build(kType, nodeIds, version, engineIds).catch(() => {});    // SWR: віддає застарілий, оновлює у фоні
        return set;
      }
    } catch { /* немає таблиці / DB недоступна → прямий build */ }
    // 4) синхронний build
    return build(kType, nodeIds, version, engineIds);
  })().finally(() => inflight.delete(nk));

  inflight.set(nk, task);
  return task;
}

export function clearLinkedSetCache(): void { mem.clear(); }
