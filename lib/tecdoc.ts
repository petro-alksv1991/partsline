/**
 * TecDoc Pegasus 3.0 API client
 * JSON endpoint — Document Literal Bare (DLB)
 *
 * Env vars required:
 *   TECDOC_API_KEY      — static API key delivered by TecAlliance
 *   TECDOC_PROVIDER_ID  — your numeric ProviderId (e.g. 25902)
 *   TECDOC_BASE_URL     — defaults to https://webservice.tecalliance.services/pegasus-3-0
 */

// ─── Types ───────────────────────────────────────────────────────────────────

export interface VehicleDetails {
  mfrName: string;
  vehicleModelSeriesName: string;
  description: string;
  constructionIntervalFrom: string;
  constructionIntervalTo: string;
  powerKw: number;
  powerHp: number;
  cylinderCapacityCcm: number;
  cylinderCapacityLiter: number;
  cylinders: number;
  valves: number | null;
  engineType: string;
  bodyStyle: string;
  driveType: string;
  engineCode: string;
}

export interface TecDocArticle {
  dataSupplierId: number;
  articleNumber: string;
  mfrId: number;
  mfrName: string;
  /** Human-readable assembly group label */
  genericArticleDescription: string;
  genericArticleId: number;
  /** Internal TecDoc legacy article id — used for cross-ref calls */
  legacyArticleId: number;
  /** Direct image URL when includeAll = true */
  imageUrl?: string;
  /** OEM cross-reference numbers — populated when includeAll = true */
  oemNumbers: Array<{ articleNumber: string; brandName?: string }>;
}

export interface TecDocArticlesResult {
  totalMatchingArticles: number;
  articles: TecDocArticle[];
}

export interface GetArticlesParams {
  /** TecDoc kTypeNumber (linkageTargetId) from VIS */
  kTypeNumber: number;
  /** Passenger car linkage type.
   * 'P' = Passenger Car + Motorcycle + LCV (broadest — recommended default)
   * 'V' = Passenger Car only
   * Use 'P' unless you need strict filtering.
   */
  linkageTargetType?: 'P' | 'V' | 'L' | 'B' | 'O' | 'C' | 'T' | 'M' | 'A' | 'K';
  /** Assembly group node ids — filter by specific part category */
  assemblyGroupNodeIds?: number | number[];
  /** ISO country code for article data */
  articleCountry?: string;
  lang?: string;
  page?: number;
  perPage?: number;
}

export class TecDocError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
  ) {
    super(message);
    this.name = "TecDocError";
  }
}

// ─── Raw API response shapes (partial) ───────────────────────────────────────

interface RawGenericArticle {
  genericArticleId: number;
  genericArticleDescription: string;
  legacyArticleId: number;
}

interface RawArticleDoc {
  docURL?: string;
}

interface RawOemNumber {
  articleNumber: string;
  brandName?: string;
  mfrName?: string;
}

interface RawArticle {
  dataSupplierId: number;
  articleNumber: string;
  mfrId: number;
  mfrName: string;
  genericArticles?: RawGenericArticle[];
  images?: RawArticleDoc[];
  oemNumbers?: RawOemNumber[];
}

interface RawGetArticlesResponse {
  totalMatchingArticles?: number;
  articles?: RawArticle[];
  status?: number;
}

// ─── Config ──────────────────────────────────────────────────────────────────

function getConfig(): {
  baseUrl: string;
  apiKey: string;
  providerId: number;
} {
  const apiKey = process.env.TECDOC_API_KEY;
  const providerIdRaw = process.env.TECDOC_PROVIDER_ID;
  const baseUrl =
    process.env.TECDOC_BASE_URL ??
    "https://webservice.tecalliance.services/pegasus-3-0";

  if (!apiKey) throw new TecDocError("Missing env var: TECDOC_API_KEY");
  if (!providerIdRaw)
    throw new TecDocError("Missing env var: TECDOC_PROVIDER_ID");

  const providerId = parseInt(providerIdRaw, 10);
  if (isNaN(providerId))
    throw new TecDocError("TECDOC_PROVIDER_ID must be a number");

  return { baseUrl: baseUrl.replace(/\/$/, ""), apiKey, providerId };
}

// ─── Core fetch helper ───────────────────────────────────────────────────────

async function tecDocPost<T>(
  path: string,
  body: Record<string, unknown>,
): Promise<T> {
  const { baseUrl, apiKey } = getConfig();

  const url = `${baseUrl}${path}`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Api-Key": apiKey,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new TecDocError(
      `TecDoc API error ${response.status}: ${text}`,
      response.status,
    );
  }

  return response.json() as Promise<T>;
}

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Fetch articles (spare parts) for a given vehicle identified by kTypeNumber.
 *
 * Steps performed internally:
 *  1. getArticles with linkageTargetId → assemblyGroupFacets (when no nodeId provided)
 *  2. getArticles with assemblyGroupNodeIds → full article list
 *
 * For the Partsline flow, call with a specific assemblyGroupNodeIds to get
 * directly actionable results to cross-match against PostgreSQL stock.
 */
export async function getArticlesByVehicle(
  params: GetArticlesParams,
): Promise<TecDocArticlesResult> {
  const { providerId } = getConfig();

  const {
    kTypeNumber,
    linkageTargetType = 'P',   // 'P' covers Passenger + Moto + LCV per TecDoc spec
    assemblyGroupNodeIds,
    articleCountry = 'FR',
    lang = 'fr',
    page = 1,
    perPage = 100,
  } = params;

  const requestBody: Record<string, unknown> = {
    getArticles: {
      articleCountry,
      provider: providerId,
      lang,
      perPage,
      page,
      includeAll: true,
      linkageTargetId: kTypeNumber,
      linkageTargetType,
      ...(assemblyGroupNodeIds !== undefined && { assemblyGroupNodeIds }),
    },
  };

  const raw = await tecDocPost<RawGetArticlesResponse>(
    '/services/TecdocToCatDLB.jsonEndpoint',
    requestBody,
  );

  // Debug log — remove once TecDoc articles confirmed working
  if (!raw.articles || raw.articles.length === 0) {
    console.warn('[TecDoc] getArticlesByVehicle — no articles returned. Raw response:', JSON.stringify(raw));
  }

  if (!raw.articles) {
    throw new TecDocError(
      `TecDoc returned no articles for kType ${kTypeNumber} (linkageTargetType=${linkageTargetType}). ` +
      `Check that the ktype from VIS is a valid TecDoc linkageTargetId.`
    );
  }

  const articles: TecDocArticle[] = raw.articles.map((a) => {
    const generic = a.genericArticles?.[0];
    const image = a.images?.[0]?.docURL;

    return {
      dataSupplierId: a.dataSupplierId,
      articleNumber: a.articleNumber,
      mfrId: a.mfrId,
      mfrName: a.mfrName,
      genericArticleDescription: generic?.genericArticleDescription ?? "",
      genericArticleId: generic?.genericArticleId ?? 0,
      legacyArticleId: generic?.legacyArticleId ?? 0,
      ...(image && { imageUrl: image }),
      oemNumbers: (a.oemNumbers ?? []).map(o => ({
        articleNumber: o.articleNumber,
        brandName: o.brandName ?? o.mfrName,
      })),
    };
  });

  return {
    totalMatchingArticles: raw.totalMatchingArticles ?? articles.length,
    articles,
  };
}

/**
 * Fetch assembly group facets for a vehicle — useful to build a category tree
 * before fetching articles.
 *
 * Returns a flat list of { assemblyGroupNodeId, assemblyGroupName, count }.
 */
export async function getAssemblyGroupFacets(
  kTypeNumber: number,
  linkageTargetType: GetArticlesParams["linkageTargetType"] = "V",
  articleCountry = "FR",
  lang = "fr",
): Promise<Array<{ assemblyGroupNodeId: number; assemblyGroupName: string; count: number }>> {
  const { providerId } = getConfig();

  const raw = await tecDocPost<{
    assemblyGroupFacets?: {
      counts?: Array<{
        assemblyGroupNodeId: number;
        assemblyGroupName: string;
        count: number;
      }>;
    };
  }>("/services/TecdocToCatDLB.jsonEndpoint", {
    getArticles: {
      articleCountry,
      provider: providerId,
      lang,
      perPage: 0,
      page: 1,
      linkageTargetId: kTypeNumber,
      linkageTargetType,
      assemblyGroupFacetOptions: {
        enabled: true,
        assemblyGroupType: "P",
        includeCompleteTree: true,
      },
    },
  });

  return raw.assemblyGroupFacets?.counts ?? [];
}

/**
 * Fetch rich vehicle details (power, displacement, engine code, etc.)
 * via getLinkageTargets. Returns null on any error — always non-fatal.
 */
export async function getVehicleDetails(
  kTypeNumber: number,
): Promise<VehicleDetails | null> {
  const { providerId } = getConfig();

  try {
    const raw = await tecDocPost<{ linkageTargets?: Record<string, unknown>[] }>(
      '/services/TecdocToCatDLB.jsonEndpoint',
      {
        getLinkageTargets: {
          articleCountry: 'FR',
          provider: providerId,
          lang: 'fr',
          linkageTargetType: 'P',
          // linkageTargetIds requires objects — plain integers are rejected by Pegasus 3.0
          linkageTargetIds: [{ linkageTargetId: kTypeNumber, linkageTargetType: 'P' }],
          includeAll: true,
        },
      },
    );

    const t = raw.linkageTargets?.[0];
    if (!t) return null;

    const str = (v: unknown) => (v != null ? String(v) : '');
    const num = (v: unknown) => (v != null ? Number(v) : 0);

    return {
      mfrName:                  str(t.mfrName),
      vehicleModelSeriesName:   str(t.vehicleModelSeriesName),
      description:              str(t.description),
      constructionIntervalFrom: str(t.constructionIntervalFrom),
      constructionIntervalTo:   str(t.constructionIntervalTo),
      powerKw:                  num(t.powerKw),
      powerHp:                  num(t.powerHp),
      cylinderCapacityCcm:      num(t.cylinderCapacityCcm),
      cylinderCapacityLiter:    num(t.cylinderCapacityLiter),
      cylinders:                num(t.cylinders),
      valves:                   t.valves != null ? num(t.valves) : null,
      engineType:               str(t.engineType),
      bodyStyle:                str(t.bodyStyle),
      driveType:                str(t.driveType),
      engineCode:               str(t.engineCode),
    };
  } catch (err) {
    console.warn('[TecDoc] getVehicleDetails failed (test account limitation?):', err instanceof Error ? err.message : err);
    return null;
  }
}