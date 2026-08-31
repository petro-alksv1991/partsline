/**
 * Resolves car manufacturer logo URLs from TecDoc mfrName.
 * Logos: filippofilip95/car-logos-dataset (GitHub).
 */

const LOGO_BASE =
  'https://raw.githubusercontent.com/filippofilip95/car-logos-dataset/master/logos/thumb';

/** Normalized mfrName (lowercase, no accents) → logo slug */
const BRAND_SLUGS: Record<string, string> = {
  abarth: 'abarth',
  'alfa romeo': 'alfa-romeo',
  alfaromeo: 'alfa-romeo',
  alpine: 'alpine',
  audi: 'audi',
  bentley: 'bentley',
  bmw: 'bmw',
  bugatti: 'bugatti',
  buick: 'buick',
  cadillac: 'cadillac',
  chevrolet: 'chevrolet',
  chrysler: 'chrysler',
  citroen: 'citroen',
  cupra: 'cupra',
  dacia: 'dacia',
  daewoo: 'daewoo',
  daihatsu: 'daihatsu',
  dodge: 'dodge',
  ds: 'ds',
  'ds automobiles': 'ds',
  ferrari: 'ferrari',
  fiat: 'fiat',
  ford: 'ford',
  honda: 'honda',
  hummer: 'hummer',
  hyundai: 'hyundai',
  infiniti: 'infiniti',
  isuzu: 'isuzu',
  iveco: 'iveco',
  jaguar: 'jaguar',
  jeep: 'jeep',
  kia: 'kia',
  lada: 'lada',
  lamborghini: 'lamborghini',
  lancia: 'lancia',
  'land rover': 'land-rover',
  landrover: 'land-rover',
  lexus: 'lexus',
  lotus: 'lotus',
  maserati: 'maserati',
  mazda: 'mazda',
  mclaren: 'mclaren',
  mercedes: 'mercedes-benz',
  'mercedes benz': 'mercedes-benz',
  'mercedes-benz': 'mercedes-benz',
  mini: 'mini',
  mitsubishi: 'mitsubishi',
  nissan: 'nissan',
  opel: 'opel',
  peugeot: 'peugeot',
  porsche: 'porsche',
  renault: 'renault',
  rollsroyce: 'rolls-royce',
  'rolls-royce': 'rolls-royce',
  'rolls royce': 'rolls-royce',
  rover: 'rover',
  saab: 'saab',
  seat: 'seat',
  skoda: 'skoda',
  smart: 'smart',
  ssangyong: 'ssangyong',
  subaru: 'subaru',
  suzuki: 'suzuki',
  tesla: 'tesla',
  toyota: 'toyota',
  volkswagen: 'volkswagen',
  vw: 'volkswagen',
  volvo: 'volvo',
};

function normalizeBrand(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Logo URL for a manufacturer name, or null if unknown. */
export function getVehicleBrandLogoUrl(mfrName: string | null | undefined): string | null {
  if (!mfrName) return null;
  const key = normalizeBrand(mfrName);
  const slug = BRAND_SLUGS[key] ?? BRAND_SLUGS[key.replace(/-/g, ' ')];
  if (!slug) return null;
  return `${LOGO_BASE}/${slug}.png`;
}
