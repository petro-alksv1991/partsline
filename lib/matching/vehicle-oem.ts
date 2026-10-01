/**
 * Пошук сумісності за crossCode і точною маркою авто.
 * Номери збираються з артикулів самого авто. Тип артикула і його
 * номер на рішення не впливають. Чистий числовий токен до 6 знаків відкидається.
 */
import { getRefs, normalize } from '../oem-match';

const OEM_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** Скільки артикулів TecDoc авто читаємо для одного kType. */
export const OEM_ARTICLE_CAP = 5000;
/** Розмір однієї сторінки getArticles. */
export const OEM_PAGE_SIZE = 1000;

/**
 * Сторінки після першої, які можна запитати разом.
 * Порожньо, коли перша сторінка вже закриває min(total, стеля).
 */
export function remainingArticlePages(total: number, firstPageCount: number): number[] {
  if (firstPageCount <= 0) return [];
  const target = Math.min(Math.max(total, 0), OEM_ARTICLE_CAP);
  if (firstPageCount >= target) return [];
  const pageCount = Math.ceil(target / OEM_PAGE_SIZE);
  if (pageCount <= 1) return [];
  return Array.from({ length: pageCount - 1 }, (_, i) => i + 2);
}

/** Добирає артикули, не переступаючи стелю. `capped` — стелю досягнуто. */
export function takeWithinCap<T>(incoming: T[]): { items: T[]; capped: boolean } {
  if (incoming.length < OEM_ARTICLE_CAP) return { items: incoming, capped: false };
  return { items: incoming.slice(0, OEM_ARTICLE_CAP), capped: true };
}

export interface OemCarrier {
  oemNumbers: Array<{ articleNumber: string; brandName?: string | null }>;
}

function isShortNumericOem(normalized: string): boolean {
  return normalized.length <= 6 && /^[0-9]+$/.test(normalized);
}

/** Номери, чий виробник точно збігається з маркою авто (AUDI ≠ VW ≠ VAG). */
export function collectExactMakeOems(articles: OemCarrier[], make: string): Set<string> {
  const want = make.trim().toUpperCase();
  const out = new Set<string>();
  if (!want) return out;
  for (const article of articles) {
    for (const oem of article.oemNumbers) {
      const brand = (oem.brandName ?? '').trim().toUpperCase();
      if (brand !== want) continue;
      const code = normalize(oem.articleNumber ?? '');
      if (!code || isShortNumericOem(code)) continue;
      out.add(code);
    }
  }
  return out;
}

/** Один нормалізований токен crossCode у наборі. sku і code не читаються. */
export function crossCodeMatches(crossCode: string | null, oems: Set<string>): boolean {
  if (!crossCode || oems.size === 0) return false;
  for (const raw of getRefs({ sku: null, code: null, crossCode })) {
    const code = normalize(raw);
    if (code && oems.has(code)) return true;
  }
  return false;
}

function isOemCacheFresh(createdAt: Date): boolean {
  return Date.now() - createdAt.getTime() < OEM_CACHE_TTL_MS;
}

/** Новий kType замінює поточний збір. Той самий kType збір не чіпає. */
export function oemBuildAction(active: number | null, requested: number): 'keep' | 'start' | 'replace' {
  if (active === requested) return 'keep';
  return active == null ? 'start' : 'replace';
}

export class OemBuildCancelled extends Error {
  constructor() {
    super('vehicle OEM build cancelled');
    this.name = 'OemBuildCancelled';
  }
}

/** Зупинка через нове авто не є збоєм TecDoc і не показується як помилка. */
export function isOemBuildCancelled(err: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  return err instanceof Error && err.name === 'OemBuildCancelled';
}

export function cacheVerdict(
  row: { createdAt: Date; numbers: unknown } | null,
): 'ready' | 'stale' | 'miss' {
  if (!row || !Array.isArray(row.numbers) || row.numbers.some(n => typeof n !== 'string')) return 'miss';
  return isOemCacheFresh(row.createdAt) ? 'ready' : 'stale';
}
