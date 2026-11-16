/**
 * RegCheck клієнт — розшифровка українських номерних знаків у VIN.
 * RegCheck не повертає kType, тому VIN далі розшифровується через TecDoc (resolveVin).
 *
 * Endpoint: GET {REGCHECK_BASE_URL}/CheckUkraine?RegistrationNumber={plate}&username={REGCHECK_USER}
 *
 * Обов'язкові змінні середовища:
 *   REGCHECK_BASE_URL — базова адреса API RegCheck
 *   REGCHECK_USER     — ім'я користувача RegCheck
 */

import logger from '@/lib/logger';
import { VISError } from '@lib/vis-error';

const log = logger.child({ module: 'regcheck' });

// Український формат: 2 літери + 4 цифри + 2 літери (AA1234BB).
// Французький SIV (AA123AA) має 3 цифри — конфлікту немає.
const UKRAINIAN_PLATE_RE = /^[A-Z]{2}\d{4}[A-Z]{2}$/;

export function isUkrainianPlate(normalisedPlate: string): boolean {
  return UKRAINIAN_PLATE_RE.test(normalisedPlate);
}

function getConfig(): { baseUrl: string; username: string } {
  const baseUrl  = process.env.REGCHECK_BASE_URL;
  const username = process.env.REGCHECK_USER;

  if (!baseUrl)  throw new VISError('Відсутня змінна середовища: REGCHECK_BASE_URL');
  if (!username) throw new VISError('Відсутня змінна середовища: REGCHECK_USER');

  return { baseUrl: baseUrl.replace(/\/$/, ''), username };
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

interface RegCheckVehicleJson {
  Description?: string;
  VIN?: string;
}

/** Повертає VIN авто за українським номерним знаком. */
export async function fetchUkrainianVin(normalisedPlate: string): Promise<string> {
  const { baseUrl, username } = getConfig();
  const url =
    `${baseUrl}/CheckUkraine?RegistrationNumber=${encodeURIComponent(normalisedPlate)}` +
    `&username=${encodeURIComponent(username)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);

  let response: Response;
  try {
    response = await fetch(url, { method: 'GET', signal: controller.signal });
  } catch (networkErr) {
    if (networkErr instanceof Error && networkErr.name === 'AbortError') {
      throw new VISError('RegCheck API timeout (8s)', 504);
    }
    throw new VISError(
      `Erreur réseau RegCheck: ${networkErr instanceof Error ? networkErr.message : String(networkErr)}`,
    );
  } finally {
    clearTimeout(timer);
  }

  const body = await response.text().catch(() => '');

  if (!response.ok) {
    log.error({ status: response.status, body }, 'RegCheck API error');
    throw new VISError(`Aucun véhicule trouvé pour la plaque: ${normalisedPlate}`, 404);
  }

  const match = body.match(/<vehicleJson>([\s\S]*?)<\/vehicleJson>/);
  if (!match?.[1]?.trim()) {
    throw new VISError(`Aucun véhicule trouvé pour la plaque: ${normalisedPlate}`, 404);
  }

  let data: RegCheckVehicleJson;
  try {
    data = JSON.parse(decodeXmlEntities(match[1])) as RegCheckVehicleJson;
  } catch (err) {
    log.error({ err, plate: normalisedPlate }, 'RegCheck vehicleJson parse failed');
    throw new VISError('Réponse RegCheck invalide', 502);
  }

  const vin = data.VIN?.replace(/\s/g, '').toUpperCase();
  if (!vin) {
    throw new VISError(`VIN introuvable pour la plaque: ${normalisedPlate}`, 404);
  }

  log.info({ plate: normalisedPlate, description: data.Description }, 'RegCheck plate resolved');
  return vin;
}
