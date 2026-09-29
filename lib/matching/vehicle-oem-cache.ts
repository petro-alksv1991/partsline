/**
 * Набір OEM авто (лише linkage P, не більше 5000 артикулів), відфільтрований точною маркою.
 * Сторінки лише читають кеш. Збір стартує у фоні при першому kType і не
 * записує неповний або зірваний результат. Новий kType зупиняє попередній збір.
 * Рядок старший за 30 днів не віддається.
 */
import { prisma } from '../prisma';
import { getArticlesByVehicle, getVehicleDetails } from '../tecdoc';
import { cacheVerdict, collectExactMakeOems, isOemBuildCancelled, OEM_ARTICLE_CAP, OemBuildCancelled, oemBuildAction, takeWithinCap, type OemCarrier } from './vehicle-oem';
import logger from '../logger';

const KEY = (kType: number) => `vehicle-oem-p|${kType}`;
const log = logger.child({ module: 'vehicle-oem-cache' });

export type VehicleOemRead =
  | { status: 'ready'; numbers: Set<string> }
  | { status: 'pending' }
  | { status: 'error'; error: string };

const inflight = new Map<number, Promise<void>>();
const failed = new Map<number, string>();
let active: { kType: number; controller: AbortController } | null = null;

async function fetchAll(
  kType: number,
  signal: AbortSignal,
): Promise<{ articles: OemCarrier[]; capped: boolean }> {
  if (signal.aborted) throw new OemBuildCancelled();
  const all: OemCarrier[] = [];
  let page = 1;
  let total = 0;
  for (;;) {
    if (signal.aborted) throw new OemBuildCancelled();
    const result = await getArticlesByVehicle({
      kTypeNumber: kType,
      linkageTargetType: 'P',
      fields: 'oem',
      page,
      perPage: 1000,
      signal,
    });
    total = result.totalMatchingArticles;
    const taken = takeWithinCap(all.length, result.articles, OEM_ARTICLE_CAP);
    all.push(...taken.items);
    if (taken.capped || result.articles.length === 0 || all.length >= total) {
      if (!taken.capped && all.length < total) {
        throw new Error(`TecDoc incomplet P:${kType} ${all.length}/${total}`);
      }
      return { articles: all, capped: taken.capped };
    }
    page += 1;
    if (page > 100) {
      throw new Error(`TecDoc incomplet P:${kType} ${all.length}/${total}`);
    }
  }
}

async function build(kType: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) throw new OemBuildCancelled();
  const details = await getVehicleDetails(kType, signal);
  const make = details?.mfrName?.trim() ?? '';
  if (!make) throw new Error(`marque TecDoc absente pour kType ${kType}`);
  const vehicle = await fetchAll(kType, signal);
  if (signal.aborted) throw new OemBuildCancelled();
  if (vehicle.capped) log.warn({ kType, articles: vehicle.articles.length, cap: OEM_ARTICLE_CAP }, 'vehicle OEM fetch capped');
  const numbers = [...collectExactMakeOems(vehicle.articles, make)];
  const cacheKey = KEY(kType);
  await prisma.tecdocLinkedSetCache.upsert({
    where: { cacheKey },
    update: { payload: { numbers }, createdAt: new Date(), tecdocVersion: 'oem', nodeIds: '', kType },
    create: { cacheKey, kType, nodeIds: '', tecdocVersion: 'oem', payload: { numbers } },
  });
  log.info({ kType, make, numbers: numbers.length }, 'vehicle OEM set cached');
}

function start(kType: number): void {
  const action = oemBuildAction(active?.kType ?? (inflight.has(kType) ? kType : null), kType);
  if (action === 'keep') return;
  if (action === 'replace' && active) {
    active.controller.abort(new OemBuildCancelled());
    failed.delete(active.kType);
    log.info({ kType: active.kType, next: kType }, 'vehicle OEM build cancelled');
  }
  const controller = new AbortController();
  active = { kType, controller };
  const task = Promise.resolve()
    .then(() => build(kType, controller.signal))
    .catch((err: unknown) => {
      if (isOemBuildCancelled(err, controller.signal)) return;
      const error = err instanceof Error ? err.message : 'Erreur TecDoc';
      failed.set(kType, error);
      log.warn({ kType, error }, 'vehicle OEM build failed');
    })
    .finally(() => {
      inflight.delete(kType);
      if (active?.controller === controller) active = null;
    });
  inflight.set(kType, task);
}

export async function readVehicleOemSet(kType: number): Promise<VehicleOemRead> {
  const cacheKey = KEY(kType);
  const row = await prisma.tecdocLinkedSetCache.findUnique({ where: { cacheKey } }).catch(() => null);
  const numbers = (row?.payload as { numbers?: unknown } | null)?.numbers;
  const verdict = cacheVerdict(row ? { createdAt: row.createdAt, numbers } : null);
  if (verdict === 'ready' && Array.isArray(numbers)) {
    return { status: 'ready', numbers: new Set(numbers as string[]) };
  }
  if (verdict === 'stale') {
    await prisma.tecdocLinkedSetCache.delete({ where: { cacheKey } }).catch(() => {});
  }
  const error = failed.get(kType);
  if (error && !inflight.has(kType)) {
    failed.delete(kType);
    return { status: 'error', error };
  }
  start(kType);
  return { status: 'pending' };
}

/** Для тестів: скинути пам'ять збою і фонового збору. */
export function resetVehicleOemMemory(): void {
  active?.controller.abort(new OemBuildCancelled());
  active = null;
  inflight.clear();
  failed.clear();
}
