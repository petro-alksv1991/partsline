/**
 * VIS TecAlliance клієнт — розшифровка номерних знаків та VIN
 * Перетворює номерний знак / VIN на TecDoc kTypeNumber (CATIP).
 *
 * Endpoint: GET {VIS_BASE_URL}/api/v1/vrm/fr/{plate}?lang=fr
 *
 * Обов'язкові змінні середовища:
 *   VIS_BASE_URL       — https://vehicle-identification.tecalliance.services
 *   TECDOC_API_KEY     — статичний ключ від TecAlliance (спільний для VIS і TecDoc)
 *   TECDOC_PROVIDER_ID — числовий ID провайдера (або VIS_PROVIDER_ID)
 *
 * Автентифікація: HTTP-заголовок X-Api-Key (підтверджено в Postman).
 * X-Provider — обов'язковий заголовок згідно Swagger TecAlliance.
 * §3.1 Onboarding Guide — три підтримуваних методи:
 *   1. ?api_key=KEY
 *   2. X-Api-Key header   ← використовується тут
 *   3. HTTP Basic Auth
 */

// ─── Типи ────────────────────────────────────────────────────────────────────

// VISVehicle визначений у lib/tecdoc.ts — ре-експортується тут для зворотної сумісності
export type { VISVehicle } from '@/lib/tecdoc';
import type { VISVehicle } from '@/lib/tecdoc';
import { getVehiclesByVIN } from '@/lib/tecdoc';
import logger from '@/lib/logger';
import { prisma } from '@/lib/prisma';
import { VISError } from '@/lib/vis-error';
import { fetchUkrainianVin, isUkrainianPlate } from '@/lib/regcheck';

export { VISError };

const log = logger.child({ module: 'vis' });

// ─── Конфігурація ─────────────────────────────────────────────────────────────

function getConfig(): { baseUrl: string; apiKey: string } {
  const baseUrl = process.env.VIS_BASE_URL;
  const apiKey = process.env.TECDOC_API_KEY;

  if (!baseUrl) throw new VISError('Відсутня змінна середовища: VIS_BASE_URL');
  if (!apiKey) throw new VISError('Відсутня змінна середовища: TECDOC_API_KEY');

  return { baseUrl: baseUrl.replace(/\/$/, ''), apiKey };
}


interface VISRawVehicleInformation {
  ktype?: number;
  make?: string;
  model?: string;
  firstCountry?: string;
  vin?: string;
  vrm?: string;
  [key: string]: unknown;
}

interface VISRawVehicleEntry {
  vehicleInformation?: VISRawVehicleInformation;
  engine?: unknown[];
}

interface VISRawResponse {
  vehicles?: VISRawVehicleEntry[];
  status?: number;
  lastClickCount?: number;
}

// ─── Mock-дані ────────────────────────────────────────────────────────────────

const MOCK_DATA: Record<string, VISVehicle> = {
  AA229TQ: {
    kTypeNumber: 23486,
    carName: 'RENAULT TWINGO II',
    mfrName: 'RENAULT',
    firstCountry: 'FR',
  },
  DR860EY: {
    kTypeNumber: 108006,
    carName: 'MERCEDES-BENZ C S205',
    mfrName: 'MERCEDES-BENZ',
    firstCountry: 'FR',
  },
  DB925NC: {
    kTypeNumber: 32161,
    carName: 'MERCEDES-BENZ E W212',
    mfrName: 'MERCEDES-BENZ',
    firstCountry: 'FR',
  },
  EP700EH: {
    kTypeNumber: 100829,
    carName: 'MERCEDES-BENZ V-Klasse (W447) V 220 CDI/d',
    mfrName: 'MERCEDES-BENZ',
    firstCountry: 'FR',
    vin: 'WDF4478131337473',
    vrm: 'EP700EH',
  },
  CJ983GM: {
    kTypeNumber: 25508,
    carName: 'AUDI A4 B8 Avant (8K5)',
    mfrName: 'AUDI',
    vin: 'WAUZZZ8K09A026593',
    vrm: 'CJ983GM',
    firstCountry: 'FR',
  },
  CS376LJ: {
    kTypeNumber: 25482,
    carName: 'BMW 3 Touring (E91)',
    mfrName: 'BMW',
    vrm: 'CS376LJ',
    vin: 'WBAUX31080A214111',
    firstCountry: 'FR',
  },
};

// Mercedes C S205 обраний як DEFAULT_MOCK — повертає повні OEM-номери з TecDoc,
// що робить його найкращим варіантом для наскрізного тестування зіставлення зі складом
const DEFAULT_MOCK: VISVehicle = {
  kTypeNumber: 108006,
  carName: 'MERCEDES-BENZ C S205',
  mfrName: 'MERCEDES-BENZ',
  firstCountry: 'FR',
};

// ─── Спільний хелпер — HTTP GET + парсинг відповіді VIS ──────────────────────

// Витягнутий патерн: resolvePlate і resolveVin мають ідентичний fetch → перевірка статусу
// → парсинг JSON → map/filter. Різниця тільки в URL.
async function visGet(
  url: string,
  apiKey: string,
): Promise<{ vehicles: VISVehicle[]; lastClickCount?: number }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'X-Api-Key': apiKey,
        Accept: 'application/json',
      },
    });
  } catch (networkErr) {
    if (networkErr instanceof Error && networkErr.name === 'AbortError') {
      
      throw new VISError('VIS API timeout (8s)', 504);
    }
    throw new VISError(
      `Erreur réseau VIS: ${networkErr instanceof Error ? networkErr.message : String(networkErr)}`,
    );
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    log.error({ response }, 'VIS API error');
    throw new VISError(
      `VIS API ${response.status}: ${body || response.statusText}`,
      response.status,
    );
  }

  const raw = (await response.json()) as VISRawResponse;
  const lastClickCount = raw.lastClickCount;
  if (lastClickCount !== undefined) {
    log.info({ lastClickCount }, 'VIS quota remaining');
    // Персистимо останній відомий залишок (неблокуюче, не сповільнює відповідь) —
    // для GET /api/vis-quota. Оновлюється лише при реальному виклику VIS, не з кешу.
    prisma.visQuotaSnapshot
      .upsert({
        where: { id: 1 },
        update: { remaining: lastClickCount },
        create: { id: 1, remaining: lastClickCount },
      })
      .catch((err) => log.error({ err }, 'VIS quota snapshot write failed'));
  }
  const entries = raw?.vehicles ?? [];

  const result: VISVehicle[] = [];
  for (const entry of entries) {
    const info = entry.vehicleInformation;
    const ktype = info?.ktype ?? 0;
    if (ktype === 0) continue;
    const vehicle: VISVehicle = {
      kTypeNumber: ktype,
      carName: [info?.make, info?.model].filter(Boolean).join(' '),
      mfrName: info?.make ?? '',
      firstCountry: info?.firstCountry,
      vin: info?.vin,
      vrm: info?.vrm,
    };
    result.push(vehicle);
  }
  return { vehicles: result, lastClickCount };
}

// ─── normalizePlate ───────────────────────────────────────────────────────────

// Кириличні літери, дозволені на українських номерах, → латинські відповідники
const CYRILLIC_TO_LATIN: Record<string, string> = {
  А: 'A', В: 'B', Е: 'E', І: 'I', К: 'K', М: 'M',
  Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X',
};

/** Видаляє розділювачі, приводить до верхнього регістру, кирилицю → латиниця. */
export function normalizePlate(plate: string): string {
  return plate
    .replace(/[\s\-_.]/g, '')
    .toUpperCase()
    .replace(/[АВЕІКМНОРСТХ]/g, (ch) => CYRILLIC_TO_LATIN[ch] ?? ch);
}

/** Чи витратить розшифровка номера кредит VIS (українські номери йдуть у RegCheck, mock — нікуди). */
export function plateUsesVis(normalisedPlate: string): boolean {
  return process.env.VIS_MOCK !== 'true' && normalisedPlate !== '' && !isUkrainianPlate(normalisedPlate);
}

// ─── resolvePlate ─────────────────────────────────────────────────────────────

/**
 * Розшифровує номерний знак — повертає список авто і залишок квоти VIS.
 *
 * @param plate  Сирий номер, напр. "AB-123-CD" або "AB123CD"
 * @param lang   Мова для назв автомобілів (за замовчуванням: "fr")
 * @returns      Масив знайдених авто + visQuotaRemaining (залишок із 2500)
 */
export async function resolvePlateWithMeta(
  plate: string,
  lang = 'fr',
): Promise<{ vehicles: VISVehicle[]; visQuotaRemaining?: number }> {
  const normalisedPlate = normalizePlate(plate);

  if (!normalisedPlate) {
    throw new VISError('Plaque vide après normalisation', 400);
  }

  if (process.env.VIS_MOCK === 'true') {
    return { vehicles: [MOCK_DATA[normalisedPlate] ?? DEFAULT_MOCK] };
  }

  // Українські номери: RegCheck → VIN → TecDoc (RegCheck не повертає kType)
  if (isUkrainianPlate(normalisedPlate)) {
    const vin = await fetchUkrainianVin(normalisedPlate);
    const vehicles = await resolveVin(vin);
    return { vehicles: vehicles.map((v) => ({ ...v, vrm: normalisedPlate })) };
  }

  const { baseUrl, apiKey } = getConfig();
  // Автентифікація тільки через X-Api-Key — X-Provider non requis (confirmé sandbox)
  const url = `${baseUrl}/api/v1/vrm/fr/${encodeURIComponent(normalisedPlate)}?lang=${lang}`;

  const { vehicles, lastClickCount } = await visGet(url, apiKey);

  if (vehicles.length === 0) {
    throw new VISError(`Aucun véhicule trouvé pour la plaque: ${normalisedPlate}`, 404);
  }

  return { vehicles, visQuotaRemaining: lastClickCount };
}

/**
 * Розшифровує номерний знак у список ідентифікаторів TecDoc.
 * Делегує до resolvePlateWithMeta — зовнішній тип не змінюється.
 */
export async function resolvePlate(plate: string, lang = 'fr'): Promise<VISVehicle[]> {
  const { vehicles } = await resolvePlateWithMeta(plate, lang);
  return vehicles;
}

// ─── resolveVin ───────────────────────────────────────────────────────────────

/**
 * Розшифровує 17-символьний VIN у список ідентифікаторів TecDoc.
 *
 * Endpoint: GET {VIS_BASE_URL}/api/v1/vin/{VIN}?lang=fr
 * Ті самі заголовки та форма відповіді, що й у resolvePlate.
 */
export async function resolveVin(
  vin: string,
  _lang = 'fr', // зарезервовано для симетрії з resolvePlate; resolveVin делегує в TecDoc без lang
): Promise<VISVehicle[]> {
  const normalised = vin.replace(/\s/g, '').toUpperCase();

  // ISO 3779 — символи I, O, Q виключені зі стандарту VIN
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(normalised)) {
    throw new VISError('VIN invalide — 17 caractères alphanumériques requis (I, O, Q exclus)', 400);
  }

  // VIS_MOCK тут не застосовується — resolveVin використовує TecDoc, а не VIS
  const vehicles = await getVehiclesByVIN(normalised);

  if (vehicles.length === 0) {
    throw new VISError(`Aucun véhicule trouvé pour le VIN: ${normalised}`, 404);
  }

  // TecDoc не повертає VIN у відповіді — вставляємо його з вхідного параметра
  return vehicles.map((v) => ({ ...v, vin: normalised }));
}
