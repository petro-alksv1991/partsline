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
  fuelType: string;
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
 * via getLinkageTargets with the official TecAlliance format.
 * Returns null on any error — always non-fatal.
 */
const BODY_STYLE_MAP: Record<string, string> = {
  'T-Model':    'Break',
  'Combi':      'Break',
  'Estate':     'Break',
  'Wagon':      'Break',
  'Saloon':     'Berline',
  'Berline':    'Berline',
  'Sedan':      'Berline',
  'Hatchback':  'Hayon',
  'Coupe':      'Coupé',
  'Coupé':      'Coupé',
  'Cabriolet':  'Cabriolet',
  'Convertible':'Cabriolet',
  'SUV':        'SUV',
  'Crossover':  'SUV',
  'MPV':        'Monospace',
  'Van':        'Utilitaire',
  'Pickup':     'Pick-up',
};

function normalizeBodyStyle(raw: string): string {
  return BODY_STYLE_MAP[raw] ?? raw;
}

export async function getVehicleDetails(
  kTypeNumber: number,
): Promise<VehicleDetails | null> {
  const { providerId } = getConfig();

  try {
    const raw = await tecDocPost<{ linkageTargets?: Record<string, unknown>[] }>(
      '/services/TecdocToCatDLB.jsonEndpoint',
      {
        getLinkageTargets: {
          linkageTargetCountry: 'fr',
          lang: 'fr',
          provider: providerId,
          linkageTargetIds: {
            type: 'P',
            id: kTypeNumber,
          },
          includeAllFacets: true,
        },
      },
    );

    const t = raw.linkageTargets?.[0];
    if (!t) return null;

    const str = (v: unknown) => (v != null ? String(v) : '');
    const num = (v: unknown) => (v != null ? Number(v) : 0);

    const engines = t.engines as Array<{ id?: number; code?: string }> | undefined;

    return {
      mfrName:                  str(t.mfrName),
      vehicleModelSeriesName:   str(t.vehicleModelSeriesName),
      description:              str(t.description),
      constructionIntervalFrom: str(t.beginYearMonth),
      constructionIntervalTo:   str(t.endYearMonth),
      powerKw:                  num(t.kiloWattsFrom),
      powerHp:                  num(t.horsePowerFrom),
      cylinderCapacityCcm:      num(t.capacityCC),
      cylinderCapacityLiter:    num(t.capacityLiters),
      cylinders:                num(t.cylinders),
      valves:                   t.valves != null ? num(t.valves) : null,
      fuelType:                 str(t.fuelType),
      engineType:               str(t.engineType),
      bodyStyle:                normalizeBodyStyle(str(t.bodyStyle)),
      driveType:                str(t.driveType),
      engineCode:               str(engines?.[0]?.code),
    };
  } catch (err) {
    console.warn('[TecDoc] getVehicleDetails failed:', err instanceof Error ? err.message : err);
    return null;
  }
}

// ─── Cascade vehicle search ───────────────────────────────────────────────────

export interface TecDocMake {
  mfrId: number;
  mfrName: string;
}

export interface TecDocModelSeries {
  vehicleModelSeriesId: number;
  vehicleModelSeriesName: string;
}

export interface TecDocEngine {
  kTypeNumber: number;
  description: string;
  constructionIntervalFrom: string;
  constructionIntervalTo: string;
  powerKw: number;
  powerHp: number;
  engineType: string;
  cylinderCapacityCcm: number;
}

/** Fetch all passenger car makes available in the TecDoc catalogue. */
export async function getMakes(): Promise<TecDocMake[]> {
  const { providerId } = getConfig();

  const raw = await tecDocPost<{
    mfrFacets?: { counts?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;
  }>(
    '/services/TecdocToCatDLB.jsonEndpoint',
    {
      getLinkageTargets: {
        linkageTargetCountry: 'fr',
        lang: 'fr',
        provider: providerId,
        perPage: 0,
        includeMfrFacets: true,
      },
    },
  );

  // mfrFacets is { total, counts: [...] } not a bare array
  const counts = Array.isArray(raw.mfrFacets)
    ? raw.mfrFacets
    : (raw.mfrFacets as { counts?: Array<Record<string, unknown>> } | undefined)?.counts ?? [];

  return counts.map(m => ({
    mfrId:   Number(m.mfrId   ?? m.id),
    mfrName: String(m.mfrName ?? m.name ?? ''),
  })).filter(m => m.mfrName).sort((a, b) => a.mfrName.localeCompare(b.mfrName));
}

/** Fetch model series for a given make — paginates to return all results (max 100/page). */
export async function getModelSeries(mfrId: number): Promise<TecDocModelSeries[]> {
  const { providerId } = getConfig();

  const fetchPage = (page: number) =>
    tecDocPost<{ total?: number; linkageTargets?: Array<Record<string, unknown>> }>(
      '/services/TecdocToCatDLB.jsonEndpoint',
      {
        getLinkageTargets: {
          linkageTargetCountry: 'fr',
          lang: 'fr',
          provider: providerId,
          linkageTargetType: 'S',
          mfrIds: mfrId,
          perPage: 100,
          page,
        },
      },
    );

  const first = await fetchPage(1);
  const total = first.total ?? 0;
  const allItems = [...(first.linkageTargets ?? [])];

  if (total > 100) {
    const pages = Math.ceil(total / 100);
    const rest = await Promise.all(
      Array.from({ length: pages - 1 }, (_, i) => fetchPage(i + 2)),
    );
    for (const p of rest) allItems.push(...(p.linkageTargets ?? []));
  }

  return allItems.map(t => ({
    vehicleModelSeriesId:   Number(t.linkageTargetId),
    vehicleModelSeriesName: String(t.description ?? ''),
  })).filter(t => t.vehicleModelSeriesName && t.vehicleModelSeriesId > 0)
    .sort((a, b) => a.vehicleModelSeriesName.localeCompare(b.vehicleModelSeriesName));
}

/** Fetch individual engine/trim variants for a given make + model series. */
export async function getEngines(
  mfrId: number,
  vehicleModelSeriesId: number,
): Promise<TecDocEngine[]> {
  const { providerId } = getConfig();

  const raw = await tecDocPost<{ linkageTargets?: Array<Record<string, unknown>> }>(
    '/services/TecdocToCatDLB.jsonEndpoint',
    {
      getLinkageTargets: {
        linkageTargetCountry: 'fr',
        lang: 'fr',
        provider: providerId,
        linkageTargetType: 'P',
        mfrIds: mfrId,
        vehicleModelSeriesIds: vehicleModelSeriesId,
        perPage: 100,
      },
    },
  );

  const str = (v: unknown) => (v != null ? String(v) : '');
  const num = (v: unknown) => (v != null ? Number(v) : 0);

  const FUEL_ORDER: Record<string, number> = { 'Diesel': 0, 'Essence': 1, 'Hybride': 2 };

  return (raw.linkageTargets ?? []).map(t => ({
    kTypeNumber:              num(t.linkageTargetId),
    description:              str(t.description),
    constructionIntervalFrom: str(t.beginYearMonth),
    constructionIntervalTo:   str(t.endYearMonth),
    powerKw:                  num(t.kiloWattsFrom),
    powerHp:                  num(t.horsePowerFrom),
    engineType:               str(t.engineType),
    cylinderCapacityCcm:      num(t.capacityCC),
  })).filter(t => t.kTypeNumber > 0)
    .sort((a, b) => {
      const fa = FUEL_ORDER[a.engineType] ?? 3;
      const fb = FUEL_ORDER[b.engineType] ?? 3;
      return fa !== fb ? fa - fb : a.powerKw - b.powerKw;
    });
}