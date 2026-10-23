/**
 * Сумісні марки для картки товару.
 * Кеш TecdocLinkedSetCache: TTL 30 днів, ключ містить версію TecDoc.
 * Промах іде в TecDoc і записується. Порожній результат теж кешується.
 */
import { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import logger from './logger';
import { getTecdocVersion } from './matching/tecdoc-version';
import { findArticlesByNumber, getArticleLinkedManufacturers } from './tecdoc-vehicles';

const TTL_MS = 30 * 24 * 60 * 60 * 1000;
const log = logger.child({ module: 'product-vehicles' });

type LookupInput = {
  sku?: string | null;
  code?: string | null;
  brand: string;
};

function foldBrand(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function cacheToken(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '');
}

function articleQueries(sku?: string | null, code?: string | null): string[] {
  const queries: string[] = [];
  const push = (value: string | null | undefined) => {
    const trimmed = value?.trim();
    if (!trimmed || /^SKU-/i.test(trimmed)) return;
    if (!queries.includes(trimmed)) queries.push(trimmed);
    const compact = trimmed.replace(/[^A-Za-z0-9]/g, '');
    if (compact && !queries.includes(compact)) queries.push(compact);
  };
  push(sku);
  push(code);
  return queries;
}

function brandsKey(version: string, input: LookupInput): string {
  return [
    'article-vehicles',
    version,
    cacheToken(input.sku),
    cacheToken(input.code),
    cacheToken(input.brand),
  ].join('|');
}

function isFresh(createdAt: Date): boolean {
  return Date.now() - createdAt.getTime() < TTL_MS;
}

async function readPayload(cacheKey: string): Promise<unknown | null> {
  const row = await prisma.tecdocLinkedSetCache.findUnique({ where: { cacheKey } }).catch(() => null);
  if (!row) return null;
  if (!isFresh(row.createdAt)) {
    await prisma.tecdocLinkedSetCache.delete({ where: { cacheKey } }).catch(() => {});
    return null;
  }
  return row.payload;
}

async function writePayload(
  cacheKey: string,
  brands: string[],
  nodeIds: string,
  tecdocVersion: string,
): Promise<void> {
  const data = {
    payload: { brands } satisfies Prisma.InputJsonValue,
    createdAt: new Date(),
    kType: 0,
    nodeIds,
    tecdocVersion,
  };
  await prisma.tecdocLinkedSetCache.upsert({
    where: { cacheKey },
    update: data,
    create: { cacheKey, ...data },
  });
}

function parseBrands(payload: unknown): string[] | null {
  if (!payload || typeof payload !== 'object') return null;
  const brands = (payload as { brands?: unknown }).brands;
  if (!Array.isArray(brands) || brands.some(item => typeof item !== 'string')) return null;
  return brands;
}

async function resolveBrands(input: LookupInput, signal?: AbortSignal): Promise<string[]> {
  const brand = foldBrand(input.brand);
  if (!brand) return [];

  for (const query of articleQueries(input.sku, input.code)) {
    if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : new DOMException('aborted', 'AbortError');
    const articles = await findArticlesByNumber(query, signal);
    const match = articles.find(article => foldBrand(article.mfrName) === brand);
    if (!match) continue;
    return getArticleLinkedManufacturers(match.legacyArticleId, signal);
  }

  return [];
}

export async function readCompatibleBrands(
  input: LookupInput,
  signal?: AbortSignal,
): Promise<string[]> {
  const version = await getTecdocVersion();
  const cacheKey = brandsKey(version, input);
  const cached = parseBrands(await readPayload(cacheKey));
  if (cached) return cached;

  const brands = await resolveBrands(input, signal);
  if (signal?.aborted) return brands;

  await writePayload(
    cacheKey,
    brands,
    `${cacheToken(input.sku)}|${cacheToken(input.brand)}`,
    version,
  ).catch(err => {
    log.warn({ err: err instanceof Error ? err.message : err }, 'article vehicles cache write failed');
  });
  return brands;
}
