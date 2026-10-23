/**
 * Артикул TecDoc → назви сумісних марок легкових.
 */
import {
  DEFAULT_TECDOC_PARAMS,
  TECDOC_ENDPOINT,
  TecDocError,
  getConfig,
  tecDocPost,
} from './tecdoc';

export interface TecDocCatalogArticle {
  legacyArticleId: number;
  articleNumber: string;
  mfrName: string;
}

interface RawGenericArticle {
  legacyArticleId?: number;
  linkageTargetTypes?: string[];
}

interface RawCatalogArticle {
  articleNumber?: string;
  mfrName?: string;
  genericArticles?: RawGenericArticle[];
}

function asArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value && typeof value === 'object' && Array.isArray((value as { array?: T[] }).array)) {
    return (value as { array: T[] }).array;
  }
  return [];
}

function assertTecDocStatus(status: unknown, statusText: unknown, label: string) {
  if (typeof status === 'number' && status !== 200) {
    const detail = typeof statusText === 'string' && statusText ? `: ${statusText}` : '';
    throw new TecDocError(`${label} status ${status}${detail}`, status);
  }
}

function pickLegacyArticleId(generics: RawGenericArticle[]): number | null {
  const passenger = generics.find(item =>
    (item.linkageTargetTypes ?? []).some(type => type === 'V' || type === 'P'),
  );
  const id = (passenger ?? generics[0])?.legacyArticleId;
  return typeof id === 'number' && id > 0 ? id : null;
}

/**
 * Точний пошук артикула за номером (searchType 0).
 * legacyArticleId береться з generic article легкового типу (V/P), інакше з першого.
 */
export async function findArticlesByNumber(
  searchQuery: string,
  signal?: AbortSignal,
): Promise<TecDocCatalogArticle[]> {
  const query = searchQuery.trim();
  if (!query) return [];

  const { providerId } = getConfig();
  const raw = await tecDocPost<{
    status?: number;
    statusText?: string;
    articles?: RawCatalogArticle[];
  }>(TECDOC_ENDPOINT, {
    getArticles: {
      articleCountry: DEFAULT_TECDOC_PARAMS.articleCountry,
      provider: providerId,
      lang: DEFAULT_TECDOC_PARAMS.lang,
      searchQuery: query,
      searchType: 0,
      searchMatchType: 'exact',
      includeGenericArticles: true,
      perPage: 100,
      page: 1,
    },
  }, signal);

  assertTecDocStatus(raw.status, raw.statusText, 'getArticles');

  return (raw.articles ?? []).flatMap(article => {
    const legacyArticleId = pickLegacyArticleId(article.genericArticles ?? []);
    const mfrName = article.mfrName?.trim();
    const articleNumber = article.articleNumber?.trim();
    if (!legacyArticleId || !mfrName || !articleNumber) return [];
    return [{ legacyArticleId, articleNumber, mfrName }];
  });
}

/** Назви марок легкових (linkingTargetType P), до яких прив'язаний артикул. */
export async function getArticleLinkedManufacturers(
  articleId: number,
  signal?: AbortSignal,
): Promise<string[]> {
  const { providerId } = getConfig();
  const raw = await tecDocPost<{
    status?: number;
    statusText?: string;
    data?: unknown;
  }>(TECDOC_ENDPOINT, {
    getArticleLinkedAllLinkingTargetManufacturer: {
      articleCountry: DEFAULT_TECDOC_PARAMS.articleCountry,
      articleId,
      linkingTargetType: 'P',
      provider: providerId,
    },
  }, signal);

  assertTecDocStatus(raw.status, raw.statusText, 'getArticleLinkedAllLinkingTargetManufacturer');

  const seen = new Set<string>();
  const brands: string[] = [];
  for (const item of asArray<{ manuName?: string }>(raw.data)) {
    const name = item.manuName?.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    brands.push(name);
  }
  return brands.sort((a, b) => a.localeCompare(b, 'fr'));
}
