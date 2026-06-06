/**
 * VIS TecAlliance client — plate + VIN resolution
 * Decodes a French license plate to a TecDoc kTypeNumber (CATIP).
 *
 * Endpoint: GET {VIS_BASE_URL}/api/v1/vrm/fr/{plate}?lang=fr&api_key={key}
 *
 * Env vars required:
 *   VIS_BASE_URL   — https://vehicle-identification.tecalliance.services
 *   TECDOC_API_KEY — static API key delivered by TecAlliance (same for VIS and TecDoc)
 *
 * Auth method: X-Api-Key HTTP header (confirmed working in Postman).
 * X-Provider header added as fallback per Swagger doc.
 * See TecDoc Pegasus Onboarding Guide §3.1 — three supported methods:
 *   1. ?api_key=KEY
 *   2. X-Api-Key header   ← used here
 *   3. HTTP Basic Auth
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export interface VISVehicle {
  kTypeNumber: number;
  carName: string;
  mfrName: string;
  firstCountry: string;
}

export class VISError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
  ) {
    super(message);
    this.name = 'VISError';
  }
}

// ─── Config ───────────────────────────────────────────────────────────────────

function getConfig(): { baseUrl: string; apiKey: string } {
  const baseUrl = process.env.VIS_BASE_URL;
  const apiKey = process.env.TECDOC_API_KEY;

  if (!baseUrl) throw new VISError('Missing env var: VIS_BASE_URL');
  if (!apiKey)  throw new VISError('Missing env var: TECDOC_API_KEY');

  return { baseUrl: baseUrl.replace(/\/$/, ''), apiKey };
}

// ─── Raw response shape (confirmed from live VIS response) ───────────────────
//
// {
//   "vehicles": [{
//     "vehicleInformation": {
//       "ktype": 23486,          ← NOT "kTypeNumber"
//       "make": "RENAULT",
//       "model": "TWINGO II",
//       ...
//     },
//     "engine": [...]
//   }]
// }

interface VISRawVehicleInformation {
  ktype?: number;       // TecDoc linkageTargetId — field name confirmed by live API
  make?: string;        // manufacturer name
  model?: string;       // model series name
  firstCountry?: string;
  [key: string]: unknown;
}

interface VISRawVehicleEntry {
  vehicleInformation?: VISRawVehicleInformation;
  engine?: unknown[];
}

interface VISRawResponse {
  vehicles?: VISRawVehicleEntry[];
  status?: number;
}

// ─── Mock data ────────────────────────────────────────────────────────────────

const MOCK_DATA: Record<string, VISVehicle> = {
  'AA229TQ': {
    kTypeNumber: 23486,
    carName: 'RENAULT TWINGO II',
    mfrName: 'RENAULT',
    firstCountry: 'FR',
  },
  'DR860EY': {
    kTypeNumber: 108006,
    carName: 'MERCEDES-BENZ C S205',
    mfrName: 'MERCEDES-BENZ',
    firstCountry: 'FR',
  },
  'DB925NC': {
    kTypeNumber: 32161,
    carName: 'MERCEDES-BENZ E W212',
    mfrName: 'MERCEDES-BENZ',
    firstCountry: 'FR',
  },
};

const DEFAULT_MOCK: VISVehicle = {
  kTypeNumber: 108006,
  carName: 'MERCEDES-BENZ C S205',
  mfrName: 'MERCEDES-BENZ',
  firstCountry: 'FR',
};

// ─── Main function ────────────────────────────────────────────────────────────

/**
 * Resolve a French license plate to one or more TecDoc vehicle identifiers.
 *
 * @param plate       Raw plate, e.g. "AB-123-CD" or "AB123CD"
 * @param lang        Language for vehicle descriptions (default: "fr")
 * @returns           Array of matched vehicles with kTypeNumber
 */
export async function resolvePlate(
  plate: string,
  lang = 'fr',
): Promise<VISVehicle[]> {
  // Normalise: remove separators, uppercase — VIS expects clean alphanumeric
  const normalisedPlate = plate.replace(/[\s\-_.]/g, '').toUpperCase();

  if (!normalisedPlate) {
    throw new VISError('Plate is empty after normalisation', 400);
  }

  // Check if VIS_MOCK mode is enabled
  if (process.env.VIS_MOCK === 'true') {
    console.log('[VIS] Mock mode enabled, using hardcoded data for plate:', normalisedPlate);
    const mockVehicle = MOCK_DATA[normalisedPlate] ?? DEFAULT_MOCK;
    return [mockVehicle];
  }

  const { baseUrl, apiKey } = getConfig();

  // Auth via headers only — api_key in URL param is NOT supported by VIS
  const url = `${baseUrl}/api/v1/vrm/fr/${encodeURIComponent(normalisedPlate)}?lang=${lang}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: {
        'X-Api-Key': apiKey,           // confirmed working in Postman
        'X-Provider': process.env.TECDOC_PROVIDER_ID ?? '25902', // fallback per Swagger doc
        'Accept': 'application/json',
      },
    });
  } catch (networkErr) {
    throw new VISError(
      `VIS network error: ${networkErr instanceof Error ? networkErr.message : String(networkErr)}`,
    );
  }

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new VISError(
      `VIS API ${response.status}: ${body || response.statusText}`,
      response.status,
    );
  }

  const raw = (await response.json()) as VISRawResponse;

  const entries = raw?.vehicles ?? [];

  if (entries.length === 0) {
    throw new VISError(`No vehicle found for plate: ${normalisedPlate}`, 404);
  }

  return entries
    .map((entry) => {
      const info = entry.vehicleInformation;
      const ktype = info?.ktype ?? 0;

      if (ktype === 0) return null; // skip entries without a usable ktype

      return {
        kTypeNumber: ktype,                          // mapped from "ktype"
        carName:     [info?.make, info?.model].filter(Boolean).join(' '),
        mfrName:     info?.make ?? '',
        firstCountry: info?.firstCountry ?? 'FR',
      };
    })
    .filter((v): v is VISVehicle => v !== null);
}

// ─── resolveVin ───────────────────────────────────────────────────────────────

/**
 * Resolve a 17-character VIN to one or more TecDoc vehicle identifiers.
 *
 * Endpoint: GET {VIS_BASE_URL}/api/v1/vin/{VIN}?lang=fr
 * Same auth and response shape as resolvePlate.
 */
export async function resolveVin(
  vin: string,
  lang = 'fr',
): Promise<VISVehicle[]> {
  const normalised = vin.replace(/\s/g, '').toUpperCase();

  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(normalised)) {
    throw new VISError(
      'VIN invalide — 17 caractères alphanumériques requis (I, O, Q exclus)',
      400,
    );
  }

  if (process.env.VIS_MOCK === 'true') {
    console.log('[VIS] Mock mode, resolveVin:', normalised);
    return [DEFAULT_MOCK];
  }

  const { baseUrl, apiKey } = getConfig();
  const url = `${baseUrl}/api/v1/vin/${encodeURIComponent(normalised)}?lang=${lang}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: {
        'X-Api-Key': apiKey,
        'X-Provider': process.env.TECDOC_PROVIDER_ID ?? '25902',
        'Accept': 'application/json',
      },
    });
  } catch (networkErr) {
    throw new VISError(
      `VIS network error: ${networkErr instanceof Error ? networkErr.message : String(networkErr)}`,
    );
  }

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new VISError(
      `VIS API ${response.status}: ${body || response.statusText}`,
      response.status,
    );
  }

  const raw = (await response.json()) as VISRawResponse;
  const entries = raw?.vehicles ?? [];

  if (entries.length === 0) {
    throw new VISError(`Aucun véhicule trouvé pour le VIN: ${normalised}`, 404);
  }

  return entries
    .map((entry) => {
      const info = entry.vehicleInformation;
      const ktype = info?.ktype ?? 0;
      if (ktype === 0) return null;
      return {
        kTypeNumber: ktype,
        carName: [info?.make, info?.model].filter(Boolean).join(' '),
        mfrName: info?.make ?? '',
        firstCountry: info?.firstCountry ?? 'FR',
      };
    })
    .filter((v): v is VISVehicle => v !== null);
}
