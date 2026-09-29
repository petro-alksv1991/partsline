/**
 * TecDoc Pegasus 3.0 API клієнт
 * JSON endpoint — Document Literal Bare (DLB)
 *
 * Обов'язкові змінні середовища:
 *   TECDOC_API_KEY      — статичний ключ від TecAlliance
 *   TECDOC_PROVIDER_ID  — числовий ProviderId
 *   TECDOC_BASE_URL     — за замовчуванням https://webservice.tecalliance.services/pegasus-3-0
 */

import logger from './logger';
import { getTecdocVersion } from './matching/tecdoc-version';

// ─── Типи ────────────────────────────────────────────────────────────────────

// Тип переміщений сюди з lib/vis.ts — getVehiclesByVIN тепер живе в tecdoc.ts,
// що уникає циклічного імпорту (vis.ts імпортує з tecdoc.ts, не навпаки)
export interface VISVehicle {
  kTypeNumber:   number;
  carName:       string;
  mfrName:       string;
  firstCountry?: string;
  vin?:          string;
  vrm?:          string;
}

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
  /** Реальний тип véhicule ('V'/'L'/'B'…) із subLinkageTargetType — точніше за агрегат 'P'. */
  subLinkageTargetType: LinkageTargetType;
}

export interface TecDocArticle {
  dataSupplierId: number;
  articleNumber: string;
  mfrId: number;
  mfrName: string;
  /** Назва групи збірки — людиночитана мітка */
  genericArticleDescription: string;
  genericArticleId: number;
  /** Внутрішній legacyArticleId TecDoc — використовується для cross-ref запитів */
  legacyArticleId: number;
  /** Пряме посилання на зображення (доступне при includeAll = true) */
  imageUrl?: string;
  // Статус статті TecDoc (misc.articleStatusId, includeAll). Дослідження Piste 2 (2026-07-01):
  // гіпотезу ВІДХИЛЕНО (45/47 джерел FP = статус 1 «Normal» → жодної кореляції). НЕ використовується скорингом.
  articleStatusId?: number;
  articleStatusDescription?: string;
  /** OEM cross-reference номери — наповнюються при includeAll = true */
  oemNumbers: Array<{
    articleNumber: string;
    brandName?: string;
    // Тип референса TecDoc — присутній ЛИШЕ при includeAll (не при fields:'oem').
    // Захоплено для дослідження Piste 1 (2026-07-01); гіпотезу ВІДХИЛЕНО (43/47 FP мають key='1'
    // «Échangeable» або відсутній → фільтр їх не заблокує). НЕ використовується скорингом.
    // Див. docs/pistes-structurelles-1-2-3.md.
    referenceTypeKey?: string;
    referenceTypeDescription?: string;
  }>;
}

export interface TecDocArticlesResult {
  totalMatchingArticles: number;
  articles: TecDocArticle[];
}

// Тип linkage target за Pegasus 3.0 (секція 8.1):
//   'P' = агрегат (Passenger + Moto + LCV) — рекомендований default для запиту за id
//   'V' = тільки VL, 'L' = LCV, 'B' = Moto, решта — спецтипи.
// subLinkageTargetType у відповіді getLinkageTargets дає РЕАЛЬНИЙ тип конкретного kType.
export type LinkageTargetType = 'P' | 'V' | 'L' | 'B' | 'O' | 'C' | 'T' | 'M' | 'A' | 'K';

export interface GetArticlesParams {
  /** TecDoc kTypeNumber (linkageTargetId) з VIS */
  kTypeNumber: number;
  /**
   * Тип linkage target.
   * 'P' = Passenger Car + Motorcycle + LCV (найширше — рекомендований default)
   * 'V' = тільки Passenger Car
   */
  linkageTargetType?: LinkageTargetType;
  /** ID вузлів груп збірки — фільтр по категорії запчастин */
  assemblyGroupNodeIds?: number | number[];
  /** ISO-код країни для даних артикулів */
  articleCountry?: string;
  lang?: string;
  page?: number;
  perPage?: number;
  /**
   * Набір полів артикула (мінімізація payload). includeAll роздуває відповідь ~8×
   * (articleCriteria, pdfs, accessoryList, partsList, links… — здебільшого невживані).
   *   'oem'  → лише articleNumber + oemNumbers (достатньо для buildOemSet; ~28КБ vs 227КБ).
   *   'full' → + generic + images (картки артикулів у /search). За замовч. 'full' (сумісність).
   */
  fields?: 'oem' | 'generic' | 'full';
  /** Скасовує запит, коли користувач перейшов на інше авто. */
  signal?: AbortSignal;
}

export class TecDocError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
  ) {
    super(message);
    this.name = 'TecDocError';
  }
}

// ─── Сира форма відповіді API (часткова) ─────────────────────────────────────

interface RawGenericArticle {
  genericArticleId: number;
  genericArticleDescription: string;
  legacyArticleId: number;
}

// TecDoc renvoie plusieurs tailles d'image (imageURL50…3200), PAS un champ docURL.
interface RawArticleDoc {
  imageURL200?: string;
  imageURL400?: string;
  imageURL800?: string;
}

interface RawOemNumber {
  articleNumber: string;
  brandName?: string;
  mfrName?: string;
  referenceTypeKey?: string;          // присутнє лише за includeAll (див. Piste 1)
  referenceTypeDescription?: string;
}

interface RawArticle {
  dataSupplierId: number;
  articleNumber: string;
  mfrId: number;
  mfrName: string;
  // misc.articleStatusId — присутнє лише за includeAll. Дослідження Piste 2 (відхилено).
  misc?: { articleStatusId?: number; articleStatusDescription?: string };
  genericArticles?: RawGenericArticle[];
  images?: RawArticleDoc[];
  oemNumbers?: RawOemNumber[];
}

interface RawGetArticlesResponse {
  totalMatchingArticles?: number;
  articles?: RawArticle[];
  status?: number;
}

// ─── Кеш у пам'яті процесу (ВЕРСІОНОВАНИЙ) ─────────────────────────────────────
// getVehicleDetails/getAssemblyGroupFacets/inferLinkageTargetType повертають те саме
// для заданого kType, ПОКИ не зміниться версія даних TecDoc. Ключ префіксований
// getTecdocVersion() (getVersion → supplierDataVersion) → bump версії = нові ключі,
// старі записи стають недосяжні (нема змішування ст./нов. даних авто після оновлення TecDoc).
const vehicleDetailsCache  = new Map<string, VehicleDetails | null>();
const assemblyGroupCache   = new Map<string, Array<{ assemblyGroupNodeId: number; assemblyGroupName: string; count: number }>>();
// Кеш реального типу linkage (subLinkageTargetType) за (version,kType) — щоб не повторювати
// getLinkageTargets на кожен запит. Наповнюється inferLinkageTargetType і getVehicleDetails.
const kTypeLinkageCache    = new Map<string, LinkageTargetType>();

// ─── Дефолтні параметри ринку TecDoc (DRY) ───────────────────────────────────
// Один центральний об'єкт для параметрів, що залежать від РИНКУ: articleCountry + lang.
// Додавання ринку (напр. UK) → змінити тут одне місце замість N викликів.
// Шаблон вживання: { ...DEFAULT_TECDOC_PARAMS, ...autresParams }.
// УВАГА: provider НЕ тут — він читається з env (TECDOC_PROVIDER_ID) через getConfig()
// (ліниво, з валідацією); статична константа не може його безпечно тримати, а дубль
// зламав би перевизначення через env. Так само linkageTargetCountry (getLinkageTargets)
// має іншу назву поля й лишається поза цією константою.
export const DEFAULT_TECDOC_PARAMS = {
  articleCountry: 'FR',
  lang:           'fr',
} as const;

// ─── Конфігурація ─────────────────────────────────────────────────────────────

function getConfig(): { baseUrl: string; apiKey: string; providerId: number } {
  const apiKey       = process.env.TECDOC_API_KEY;
  const providerIdRaw = process.env.TECDOC_PROVIDER_ID;
  const baseUrl      =
    process.env.TECDOC_BASE_URL ??
    'https://webservice.tecalliance.services/pegasus-3-0';

  if (!apiKey)        throw new TecDocError('Відсутня змінна середовища: TECDOC_API_KEY');
  if (!providerIdRaw) throw new TecDocError('Відсутня змінна середовища: TECDOC_PROVIDER_ID');

  const providerId = parseInt(providerIdRaw, 10);
  if (isNaN(providerId)) throw new TecDocError('TECDOC_PROVIDER_ID має бути числом');

  return { baseUrl: baseUrl.replace(/\/$/, ''), apiKey, providerId };
}

// ─── Базовий fetch-хелпер ─────────────────────────────────────────────────────

// Єдиний endpoint для всіх TecDoc DLB запитів
const TECDOC_ENDPOINT = '/services/TecdocToCatDLB.jsonEndpoint';

async function tecDocPost<T>(
  path: string,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  const { baseUrl, apiKey } = getConfig();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  const onAbort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener('abort', onAbort);

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Api-Key':    apiKey,
      },
      body: JSON.stringify(body),
    });
  } catch (networkErr) {
    if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : new DOMException('aborted', 'AbortError');
    if (networkErr instanceof Error && networkErr.name === 'AbortError') {
      throw new TecDocError('TecDoc API timeout (8s)', 504);
    }
    throw new TecDocError(
      `Erreur réseau TecDoc: ${networkErr instanceof Error ? networkErr.message : String(networkErr)}`,
    );
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new TecDocError(`TecDoc API error ${response.status}: ${text}`, response.status);
  }

  return response.json() as Promise<T>;
}

// ─── Хелпери для безпечного приведення типів сирих полів TecDoc ──────────────

// Визначені на рівні модуля — використовуються в getVehicleDetails та getEngines
const str = (v: unknown): string => (v != null ? String(v) : '');
const num = (v: unknown): number => (v != null ? Number(v) : 0);

// ─── Маппінг сирого артикула TecDoc у публічний тип ─────────────────────────
// Спільна логіка для getArticlesByVehicle та searchArticlesByOem.
function mapRawArticles(rawArticles: RawArticle[]): TecDocArticle[] {
  return rawArticles.map((a) => {
    const generic = a.genericArticles?.[0];
    // Audit final 2026-06-29 : TecDoc expose imageURL{50..3200}, pas docURL.
    // On prend 400px (carte produit) avec repli 200/800.
    const img     = a.images?.[0];
    const image   = img?.imageURL400 ?? img?.imageURL200 ?? img?.imageURL800;
    return {
      dataSupplierId:            a.dataSupplierId,
      articleNumber:             a.articleNumber,
      mfrId:                     a.mfrId,
      mfrName:                   a.mfrName,
      genericArticleDescription: generic?.genericArticleDescription ?? '',
      genericArticleId:          generic?.genericArticleId ?? 0,
      legacyArticleId:           generic?.legacyArticleId ?? 0,
      ...(image && { imageUrl: image }),
      // Статус статті (інертний — Piste 2 відхилено): пробрасуємо якщо присутній (includeAll).
      ...(a.misc?.articleStatusId          !== undefined && { articleStatusId: a.misc.articleStatusId }),
      ...(a.misc?.articleStatusDescription !== undefined && { articleStatusDescription: a.misc.articleStatusDescription }),
      oemNumbers: (a.oemNumbers ?? []).map(o => ({
        articleNumber: o.articleNumber,
        brandName:     o.brandName ?? o.mfrName,
        // Пробрасуємо якщо присутні (includeAll) — інертні для скорингу (Piste 1 відхилено).
        ...(o.referenceTypeKey        !== undefined && { referenceTypeKey: o.referenceTypeKey }),
        ...(o.referenceTypeDescription !== undefined && { referenceTypeDescription: o.referenceTypeDescription }),
      })),
    };
  });
}

// ─── Публічний API ────────────────────────────────────────────────────────────

/**
 * Артикули TecDoc для автомобіля. Один виклик із великим perPage (1000 за замовч.):
 * TecDoc повертає весь набір артикулів за раз — без пагінації й без тихого відсікання.
 * Підтверджено емпірично: perPage=400 → 363 артикули в одному виклику (~330мс).
 * Якщо total перевищує perPage (екстремальна категорія) — WARN, не мовчимо.
 */
export async function getArticlesByVehicle(
  params: GetArticlesParams,
): Promise<TecDocArticlesResult> {
  const { providerId } = getConfig();

  const {
    kTypeNumber,
    linkageTargetType = 'P', // 'P' покриває Passenger + Moto + LCV згідно специфікації TecDoc
    assemblyGroupNodeIds,
    articleCountry = DEFAULT_TECDOC_PARAMS.articleCountry,
    lang = DEFAULT_TECDOC_PARAMS.lang,
    page = 1,
    perPage = 1000,
    fields = 'full',
    signal,
  } = params;

  // Флаги include* адитивні: includeAll = все (важко); тут додаємо лише потрібне.
  // 'oem'  → buildOemSet (articleNumber+oemNumbers), payload minimal (route produits).
  // 'full' → ще generic + images (картки артикулів /search). mapRawArticles лит тепер
  //   imageURL400 (фікс docURL — audit final 2026-06-29), тож images знову корисні.
  // 'generic' → oemNumbers + genericArticleDescription (БЕЗ зображень) — для запобіжника sharePartType
  //   універсального гейта (route.ts): проміжний payload, не 8× як 'full'.
  const includeFlags = fields === 'oem'
    ? { includeOEMNumbers: true }
    : fields === 'generic'
      ? { includeOEMNumbers: true, includeGenericArticles: true }
      : { includeOEMNumbers: true, includeGenericArticles: true, includeImages: true };

  const buildBody = (p: number, pp: number): Record<string, unknown> => ({
    getArticles: {
      articleCountry,
      provider: providerId,
      lang,
      perPage: pp,
      page:    p,
      ...includeFlags,
      linkageTargetId: kTypeNumber,
      linkageTargetType,
      ...(assemblyGroupNodeIds !== undefined && { assemblyGroupNodeIds }),
    },
  });

  // Один виклик: із perPage=1000 TecDoc повертає весь набір артикулів за раз.
  const raw = await tecDocPost<RawGetArticlesResponse>(TECDOC_ENDPOINT, buildBody(page, perPage), signal);

  if (!raw.articles) {
    throw new TecDocError(
      `TecDoc не повернув артикули для kType ${kTypeNumber} (linkageTargetType=${linkageTargetType}). ` +
      `Перевірте, що ktype з VIS є валідним TecDoc linkageTargetId.`,
    );
  }

  const total = raw.totalMatchingArticles ?? raw.articles.length;

  // Залишкове відсікання: total > perPage → набір неповний (екстремальна категорія
  // або пошук без assemblyGroupNodeId). Не мовчимо — щоб знати, якщо це колись станеться.
  if (total > perPage) {
    logger.warn(
      `[TecDoc] totalMatchingArticles=${total} > perPage=${perPage} ` +
      `(kType=${kTypeNumber}, assemblyGroupNodeIds=${JSON.stringify(assemblyGroupNodeIds)}) — ` +
      `fetch partiel ${raw.articles.length}/${total}. Augmenter perPage ou affiner la catégorie.`,
    );
  }

  return {
    totalMatchingArticles: total,
    articles:              mapRawArticles(raw.articles),
  };
}

// Виводить assemblyGroupType із linkageTargetType згідно специфікації Pegasus 3.0:
// 'B' (вантажівки/Bus) → 'B'; легкові/LCV ('V','L','P', …) → 'P'.
function assemblyGroupTypeFor(linkageTargetType: GetArticlesParams['linkageTargetType']): 'P' | 'B' {
  return linkageTargetType === 'B' ? 'B' : 'P';
}

// Валідні значення типу linkage (Pegasus 3.0 §8.1). Невідоме/порожнє → 'P' (агрегат).
const VALID_LINKAGE_TYPES = new Set<string>(['P', 'V', 'L', 'B', 'O', 'C', 'T', 'M', 'A', 'K']);
function normalizeLinkageTargetType(v: unknown): LinkageTargetType {
  const s = typeof v === 'string' ? v.toUpperCase() : '';
  return VALID_LINKAGE_TYPES.has(s) ? (s as LinkageTargetType) : 'P';
}

/**
 * Реальний тип linkage (subLinkageTargetType) для kType — напр. Sprinter 32870 → 'L',
 * Golf 59067 → 'V'. Кешується per-process. Якщо getVehicleDetails уже виконувався для
 * цього kType, повертається з кешу БЕЗ додаткового виклику. Будь-яка помилка → 'P'.
 *
 * NB: для запиту артикулів за конкретним linkageTargetId результат ідентичний при 'P'/'L'/'V'
 * (id фіксує véhicule). Точний тип потрібен для коректного логування й крайових випадків
 * (Moto 'B', колізії id між namespace).
 */
export async function inferLinkageTargetType(kType: number): Promise<LinkageTargetType> {
  const vkey = `${await getTecdocVersion()}:${kType}`;
  const cached = kTypeLinkageCache.get(vkey);
  if (cached) return cached;

  const { providerId } = getConfig();
  let type: LinkageTargetType = 'P';
  try {
    const raw = await tecDocPost<{ linkageTargets?: Array<{ subLinkageTargetType?: string }> }>(
      TECDOC_ENDPOINT,
      {
        getLinkageTargets: {
          linkageTargetCountry: 'fr',
          lang:                 'fr',
          provider:             providerId,
          linkageTargetIds:     { type: 'P', id: kType },
          perPage:              1,
          page:                 1,
        },
      },
    );
    type = normalizeLinkageTargetType(raw.linkageTargets?.[0]?.subLinkageTargetType);
  } catch (err) {
    logger.warn({ kType, err: err instanceof Error ? err.message : err }, '[TecDoc] inferLinkageTargetType помилка → fallback P');
  }
  kTypeLinkageCache.set(vkey, type);
  return type;
}

/**
 * Отримати дерево категорій (assembly group facets) для автомобіля.
 * Використовується для побудови бічної панелі до виклику getArticlesByVehicle.
 * Повертає плаский список { assemblyGroupNodeId, assemblyGroupName, count }.
 *
 * Відповідає специфікації Pegasus 3.0, секція 8.3 (Step 1): це НЕ окремий метод API —
 * це getArticles із assemblyGroupFacetOptions на єдиному DLB endpoint. perPage:0 →
 * повертаються лише фасети (дерево), без артикулів. assemblyGroupType виводиться з
 * linkageTargetType (див. assemblyGroupTypeFor) — 'B' для вантажівок, 'P' інакше.
 */
export async function getAssemblyGroupFacets(
  kTypeNumber: number,
  linkageTargetType: GetArticlesParams['linkageTargetType'] = 'V',
  // Тип явно string: інакше дефолт із DEFAULT_TECDOC_PARAMS (літерал 'FR'/'fr' через
  // `as const`) звузив би тип параметра й заборонив lang='en' (репли при відсутності FR).
  articleCountry: string = DEFAULT_TECDOC_PARAMS.articleCountry,
  lang: string = DEFAULT_TECDOC_PARAMS.lang,
): Promise<Array<{ assemblyGroupNodeId: number; assemblyGroupName: string; count: number }>> {
  const cacheKey = `${await getTecdocVersion()}:${kTypeNumber}:${linkageTargetType}:${articleCountry}:${lang}`;
  if (assemblyGroupCache.has(cacheKey)) return assemblyGroupCache.get(cacheKey)!;

  const { providerId } = getConfig();

  const raw = await tecDocPost<{
    assemblyGroupFacets?: {
      counts?: Array<{
        assemblyGroupNodeId: number;
        assemblyGroupName: string;
        count: number;
      }>;
    };
  }>(TECDOC_ENDPOINT, {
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
        assemblyGroupType: assemblyGroupTypeFor(linkageTargetType),
        includeCompleteTree: true,
      },
    },
  });

  const result = raw.assemblyGroupFacets?.counts ?? [];
  assemblyGroupCache.set(cacheKey, result);
  return result;
}

// ─── normalizeBodyStyle ───────────────────────────────────────────────────────

// TecDoc повертає назви кузовів англійською/німецькою — маппінг на французькі мітки
// для відображення в картці автомобіля
const BODY_STYLE_MAP: Record<string, string> = {
  'T-Model':     'Break',
  'Combi':       'Break',
  'Estate':      'Break',
  'Wagon':       'Break',
  'Saloon':      'Berline',
  'Berline':     'Berline',
  'Sedan':       'Berline',
  'Hatchback':   'Hayon',
  'Coupe':       'Coupé',
  'Coupé':       'Coupé',
  'Cabriolet':   'Cabriolet',
  'Convertible': 'Cabriolet',
  'SUV':         'SUV',
  'Crossover':   'SUV',
  'MPV':         'Monospace',
  'Van':         'Utilitaire',
  'Pickup':      'Pick-up',
};

function normalizeBodyStyle(raw: string): string {
  return BODY_STYLE_MAP[raw] ?? raw;
}

/**
 * Отримати розширені технічні дані автомобіля (потужність, об'єм, код двигуна тощо)
 * через getLinkageTargets з офіційним форматом TecAlliance.
 *
 * ВАЖЛИВО: формат linkageTargetIds відрізняється від getArticlesByVehicle:
 *   getArticlesByVehicle → linkageTargetId: kTypeNumber  (число)
 *   getVehicleDetails    → linkageTargetIds: { type, id } (об'єкт)
 *
 * Помилка мережі повертає null. Скасування збору (AbortSignal) прокидається далі і не кешується.
 */
export async function getVehicleDetails(
  kTypeNumber: number,
  signal?: AbortSignal,
): Promise<VehicleDetails | null> {
  const vkey = `${await getTecdocVersion()}:${kTypeNumber}`;
  if (vehicleDetailsCache.has(vkey)) return vehicleDetailsCache.get(vkey)!;

  const { providerId } = getConfig();

  try {
    const raw = await tecDocPost<{ linkageTargets?: Record<string, unknown>[] }>(
      TECDOC_ENDPOINT,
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
      signal,
    );

    const t = raw.linkageTargets?.[0];
    if (!t) {
      vehicleDetailsCache.set(vkey, null);
      return null;
    }

    const engines = t.engines as Array<{ id?: number; code?: string }> | undefined;

    // Реальний тип véhicule — береться тут «безкоштовно» (та сама відповідь) і
    // кешується для inferLinkageTargetType (уникає повторного getLinkageTargets).
    const subType = normalizeLinkageTargetType(t.subLinkageTargetType);

    const details: VehicleDetails = {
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
      subLinkageTargetType:     subType,
    };
    vehicleDetailsCache.set(vkey, details);
    kTypeLinkageCache.set(vkey, subType);
    return details;
  } catch (err) {
    if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) throw err;
    logger.warn({ err: err instanceof Error ? err.message : err }, '[TecDoc] getVehicleDetails помилка');
    vehicleDetailsCache.set(vkey, null);
    return null;
  }
}

// ─── Каскадний пошук за автомобілем ──────────────────────────────────────────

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

/** Отримати всі марки легкових авто з каталогу TecDoc. */
export async function getMakes(): Promise<TecDocMake[]> {
  const { providerId } = getConfig();

  const raw = await tecDocPost<{
    mfrFacets?: { counts?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;
  }>(
    TECDOC_ENDPOINT,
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

  // mfrFacets у відповіді — об'єкт { total, counts: [...] }, НЕ голий масив
  // (це підтверджено через raw-логування — пряме .map() викличе помилку)
  const counts = Array.isArray(raw.mfrFacets)
    ? raw.mfrFacets
    : (raw.mfrFacets as { counts?: Array<Record<string, unknown>> } | undefined)?.counts ?? [];

  return counts
    .map(m => ({
      mfrId:   Number(m.mfrId   ?? m.id),
      mfrName: String(m.mfrName ?? m.name ?? ''),
    }))
    .filter(m => m.mfrName)
    .sort((a, b) => a.mfrName.localeCompare(b.mfrName));
}

/**
 * Отримати серії моделей для заданої марки.
 * TecDoc обмежує perPage до 100 — функція автоматично пагінує для повернення всіх результатів.
 * Наприклад: Mercedes має 306 моделей → 4 сторінки.
 */
export async function getModelSeries(mfrId: number): Promise<TecDocModelSeries[]> {
  const { providerId } = getConfig();

  const fetchPage = (page: number) =>
    tecDocPost<{ total?: number; linkageTargets?: Array<Record<string, unknown>> }>(
      TECDOC_ENDPOINT,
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

  const first    = await fetchPage(1);
  const total    = first.total ?? 0;
  const allItems = [...(first.linkageTargets ?? [])];

  // Якщо є більше 100 результатів — завантажити решту сторінок паралельно
  if (total > 100) {
    const pages = Math.ceil(total / 100);
    const rest  = await Promise.all(
      Array.from({ length: pages - 1 }, (_, i) => fetchPage(i + 2)),
    );
    for (const p of rest) allItems.push(...(p.linkageTargets ?? []));
  }

  // ВАЖЛИВО: реальні поля відповіді TecDoc — linkageTargetId і description
  // (поля vehicleModelSeriesId та vehicleModelSeriesName у відповіді відсутні)
  return allItems
    .map(t => ({
      vehicleModelSeriesId:   Number(t.linkageTargetId),
      vehicleModelSeriesName: String(t.description ?? ''),
    }))
    .filter(t => t.vehicleModelSeriesName && t.vehicleModelSeriesId > 0)
    .sort((a, b) => a.vehicleModelSeriesName.localeCompare(b.vehicleModelSeriesName));
}

/** Отримати варіанти двигунів/комплектацій для заданої марки + серії моделей. */
export async function getEngines(
  mfrId: number,
  vehicleModelSeriesId: number,
): Promise<TecDocEngine[]> {
  const { providerId } = getConfig();

  const raw = await tecDocPost<{ linkageTargets?: Array<Record<string, unknown>> }>(
    TECDOC_ENDPOINT,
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

  // Порядок сортування за типом пального: Diesel → Essence → Hybride → інші
  // Потім за потужністю (powerKw) за зростанням
  const FUEL_ORDER: Record<string, number> = { 'Diesel': 0, 'Essence': 1, 'Hybride': 2 };

  // ВАЖЛИВО: реальні назви полів у відповіді TecDoc відрізняються від очікуваних
  // beginYearMonth ≠ constructionIntervalFrom, kiloWattsFrom ≠ powerKw, і т.д.
  return (raw.linkageTargets ?? [])
    .map(t => ({
      kTypeNumber:              num(t.linkageTargetId),
      description:              str(t.description),
      constructionIntervalFrom: str(t.beginYearMonth),
      constructionIntervalTo:   str(t.endYearMonth),
      powerKw:                  num(t.kiloWattsFrom),
      powerHp:                  num(t.horsePowerFrom),
      engineType:               str(t.engineType),
      cylinderCapacityCcm:      num(t.capacityCC),
    }))
    .filter(t => t.kTypeNumber > 0)
    .sort((a, b) => {
      const fa = FUEL_ORDER[a.engineType] ?? 3;
      const fb = FUEL_ORDER[b.engineType] ?? 3;
      return fa !== fb ? fa - fb : a.powerKw - b.powerKw;
    });
}

// ─── getVehiclesByVIN ─────────────────────────────────────────────────────────

/**
 * Розшифровує VIN через TecDoc Pegasus — альтернатива VIS /api/v1/vin/
 * (endpoint VIS повертає 403 на sandbox-акаунті без підписки на VIN-розшифровку).
 *
 * TecDoc повертає linkageTargets — ті самі поля, що й getLinkageTargets.
 * Використовується в lib/vis.ts → resolveVin() як основний шлях.
 */
// Сира форма відповіді TecDoc getVehiclesByVIN (підтверджено живим API)
// data.matchingVehicles.array — НЕ linkageTargets
interface RawVINResponse {
  data?: {
    matchingManufacturers?: { array?: Array<{ manuId: number; manuName: string }> };
    matchingVehicles?: {
      array?: Array<{
        carId: number;
        carName: string;
        vehicleTypeDescription?: string;
      }>;
    };
    matchingVehiclesCount?: number;
  };
  status?: number;
}

export async function getVehiclesByVIN(vin: string): Promise<VISVehicle[]> {
  const { providerId } = getConfig();

  const raw = await tecDocPost<RawVINResponse>(
    TECDOC_ENDPOINT,
    {
      getVehiclesByVIN: {
        provider:             providerId,
        vin,
        lang:                 'fr',
        linkageTargetCountry: 'fr',
      },
    },
  );

  const vehicles = raw.data?.matchingVehicles?.array ?? [];
  // mfrName: перший виробник із відповіді (як правило, один для кожного VIN)
  const mfrName = raw.data?.matchingManufacturers?.array?.[0]?.manuName ?? '';

  return vehicles
    .map(v => {
      if (!v.carId) return null;
      return {
        kTypeNumber: v.carId,
        carName:     v.carName,
        mfrName,
      };
    })
    .filter((v): v is VISVehicle => v !== null);
}

// OEM text search (searchType=1) — fallback коли vehicle linkage не покриває всі cross-ref.
export async function searchArticlesByOem(
  oemNumber: string,
  options: {
    kTypeNumber?:         number;
    assemblyGroupNodeIds?: number;
    lang?:                string;
    articleCountry?:      string;
    perPage?:             number;
  } = {},
): Promise<TecDocArticle[]> {
  const { providerId } = getConfig();
  const {
    kTypeNumber,
    assemblyGroupNodeIds,
    lang           = DEFAULT_TECDOC_PARAMS.lang,
    articleCountry = DEFAULT_TECDOC_PARAMS.articleCountry,
    perPage        = 50,
  } = options;

  const raw = await tecDocPost<RawGetArticlesResponse>(TECDOC_ENDPOINT, {
    getArticles: {
      articleCountry,
      provider:    providerId,
      lang,
      perPage,
      page:        1,
      // Обидва споживачі (route Step C, /search fallback) лише buildOemSet → достатньо OEM.
      includeOEMNumbers: true,
      searchQuery: oemNumber,
      searchType:  1,
      ...(kTypeNumber           !== undefined && { linkageTargetId: kTypeNumber, linkageTargetType: 'P' }),
      ...(assemblyGroupNodeIds  !== undefined && { assemblyGroupNodeIds }),
    },
  });

  return mapRawArticles(raw.articles ?? []);
}

/**
 * Кількість артикулів TecDoc, що ТОЧНО відповідають номеру артикула (searchType=0,
 * exact) — за бажанням відфільтровано за авто (kType). Це еталонний тест linkage
 * репозиторію (scripts/diag-prob12.ts, full-qa-validation.ts):
 *   countArticleVehicleLinkage(num, kType) > 0  → артикул РЕАЛЬНО прив'язаний до авто
 *   countArticleVehicleLinkage(num, kType) === 0 → НЕ прив'язаний (збіг лише через спільний OE)
 *   countArticleVehicleLinkage(num)              → артикул існує в TecDoc глобально?
 *
 * Використовується універсальним гейтом linkage у route.ts (для будь-якого продукту з ризиковим
 * патерном) і скриптами Phase 1/Phase 3.
 * Повертає -1 при помилці/порожньому запиті (щоб НЕ ховати продукт через мережеву помилку).
 */
export async function countArticleVehicleLinkage(
  articleNumber: string,
  kType?: number,
  linkageTargetType: LinkageTargetType = 'P',
): Promise<number> {
  if (!articleNumber || articleNumber.trim().length === 0) return -1;
  const { providerId } = getConfig();
  try {
    const raw = await tecDocPost<{ totalMatchingArticles?: number; articles?: unknown[] }>(TECDOC_ENDPOINT, {
      getArticles: {
        articleCountry: DEFAULT_TECDOC_PARAMS.articleCountry,
        provider:       providerId,
        lang:           DEFAULT_TECDOC_PARAMS.lang,
        perPage:        5,
        page:           1,
        searchQuery:    articleNumber,
        searchType:     0,            // 0 = пошук за номером артикула (не за OE)
        searchMatchType: 'exact',
        ...(kType !== undefined && { linkageTargetId: kType, linkageTargetType }),
      },
    });
    return raw.totalMatchingArticles ?? raw.articles?.length ?? 0;
  } catch {
    return -1; // мережева помилка/timeout → не тлумачимо як «не прив'язано»
  }
}
